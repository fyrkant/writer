import { Array, DateTime, Duration, Effect, Option, Schema, Stream, String } from 'effect'
import { KeyValueStore } from 'effect/persistence'
import { BrowserKeyValueStore } from '@effect/platform-browser'
import { Command, Dom, type Runtime, Subscription, type Update } from 'foldkit'
import type { Document, Html, HtmlBuilder } from 'foldkit/html'
import { defineMessageUnion } from 'foldkit/message'
import { modifyFields } from 'foldkit/struct'

import { Layout, Post, PostId, type PostInput } from '../shared/Post'
import { isUnauthorized, withClient } from './api'

const TOKEN_STORAGE_KEY = 'blog_token'
const TOAST_DURATION = Duration.seconds(3)

// MODEL

const LoginStatus = Schema.Literals(['Idle', 'Checking', 'Failed'])

const SaveStatus = Schema.Literals(['Unsaved', 'Saving', 'Saved', 'Error'])
type SaveStatus = typeof SaveStatus.Type

const BuildStatus = Schema.Literals(['Idle', 'Building', 'Triggered'])

const ToastKind = Schema.Literals(['success', 'error'])
type ToastKind = typeof ToastKind.Type

/** The post being edited. `maybeId` is none until a new post is first saved. */
const Draft = Schema.Struct({
  maybeId: Schema.Option(PostId),
  /** Bumped whenever a different post is opened, so the editor remounts. */
  key: Schema.Number,
  title: Schema.String,
  date: Schema.String,
  layout: Layout,
  /** Comma separated, as typed. */
  tags: Schema.String,
  body: Schema.String,
  saveStatus: SaveStatus,
  isDirty: Schema.Boolean,
})
type Draft = typeof Draft.Type

const Toast = Schema.Struct({
  id: Schema.Number,
  message: Schema.String,
  kind: ToastKind,
  isVisible: Schema.Boolean,
})

export const Model = Schema.Struct({
  maybeToken: Schema.Option(Schema.String),
  password: Schema.String,
  loginStatus: LoginStatus,
  posts: Schema.Array(Post),
  isLoadingPosts: Schema.Boolean,
  maybeDraft: Schema.Option(Draft),
  buildStatus: BuildStatus,
  toast: Toast,
})
export type Model = typeof Model.Type

/** Where to go once unsaved changes have been discarded. */
const NavigationTarget = Schema.Union([
  Schema.TaggedStruct('OpenPost', { id: PostId }),
  Schema.TaggedStruct('NewPost', {}),
])
type NavigationTarget = typeof NavigationTarget.Type

const DraftField = Schema.Literals(['title', 'date', 'layout', 'tags', 'body'])
type DraftField = typeof DraftField.Type

// MESSAGE

export const Message = defineMessageUnion({
  UpdatedPassword: { value: Schema.String },
  SubmittedLogin: {},
  SucceededVerifyAuth: { token: Schema.String },
  FailedVerifyAuth: {},
  ClickedLogout: {},
  CompletedStoreToken: {},

  SucceededLoadPosts: { posts: Schema.Array(Post) },
  FailedLoadPosts: { isUnauthorized: Schema.Boolean },

  ClickedPost: { id: PostId },
  ClickedNewPost: {},
  ClickedBack: {},
  ConfirmedDiscard: { target: NavigationTarget },
  CancelledDiscard: {},
  GotToday: { today: Schema.String },
  CompletedFocusTitle: {},

  EditedField: { field: DraftField, value: Schema.String },
  RequestedSave: {},
  SucceededSave: { post: Post },
  FailedSave: { isUnauthorized: Schema.Boolean },

  ClickedDelete: {},
  ConfirmedDelete: { id: PostId },
  CancelledDelete: {},
  SucceededDelete: { id: PostId },
  FailedDelete: { isUnauthorized: Schema.Boolean },

  ClickedBuild: {},
  SucceededBuild: {},
  FailedBuild: { isUnauthorized: Schema.Boolean },

  ElapsedToast: { id: Schema.Number },
})
export type Message = typeof Message.Type

// FLAGS

export const Flags = Schema.Struct({ maybeToken: Schema.Option(Schema.String) })
export type Flags = typeof Flags.Type

export const flags: Effect.Effect<Flags> = Effect.gen(function* () {
  const store = yield* KeyValueStore.KeyValueStore
  const maybeToken = yield* store.get(TOKEN_STORAGE_KEY)
  return Flags.make({
    maybeToken: Option.fromNullishOr(maybeToken).pipe(Option.filter(String.isNonEmpty)),
  })
}).pipe(
  Effect.catch(() => Effect.succeed(Flags.make({ maybeToken: Option.none() }))),
  Effect.provide(BrowserKeyValueStore.layerLocalStorage),
)

// INIT

const initialModel = (maybeToken: Option.Option<string>): Model => ({
  maybeToken,
  password: '',
  loginStatus: 'Idle',
  posts: [],
  isLoadingPosts: Option.isSome(maybeToken),
  maybeDraft: Option.none(),
  buildStatus: 'Idle',
  toast: { id: 0, message: '', kind: 'success', isVisible: false },
})

export const init: Runtime.ApplicationInit<Model, Message, Flags> = (flags) => ({
  model: initialModel(flags.maybeToken),
  commands: Option.match(flags.maybeToken, {
    onNone: () => [],
    onSome: (token) => [LoadPosts({ token })],
  }),
})

// COMMAND

const storeEffect = <A>(f: (store: KeyValueStore.KeyValueStore) => Effect.Effect<A, unknown>) =>
  KeyValueStore.KeyValueStore.pipe(
    Effect.flatMap(f),
    Effect.ignore,
    Effect.provide(BrowserKeyValueStore.layerLocalStorage),
  )

const StoreToken = Command.define('StoreToken', {
  args: { token: Schema.String },
  messages: [Message.CompletedStoreToken],
  execute: ({ token }) =>
    storeEffect((store) => store.set(TOKEN_STORAGE_KEY, token)).pipe(
      Effect.as(Message.CompletedStoreToken()),
    ),
})

const ClearToken = Command.define('ClearToken', {
  messages: [Message.CompletedStoreToken],
  execute: storeEffect((store) => store.remove(TOKEN_STORAGE_KEY)).pipe(
    Effect.as(Message.CompletedStoreToken()),
  ),
})

const VerifyAuth = Command.define('VerifyAuth', {
  args: { token: Schema.String },
  messages: [Message.SucceededVerifyAuth, Message.FailedVerifyAuth],
  execute: ({ token }) =>
    withClient(token, (client) => client.admin.verifyAuth()).pipe(
      Effect.as(Message.SucceededVerifyAuth({ token })),
      Effect.catch(() => Effect.succeed(Message.FailedVerifyAuth())),
    ),
})

const LoadPosts = Command.define('LoadPosts', {
  args: { token: Schema.String },
  messages: [Message.SucceededLoadPosts, Message.FailedLoadPosts],
  execute: ({ token }) =>
    withClient(token, (client) => client.public.listPosts()).pipe(
      Effect.map((posts) => Message.SucceededLoadPosts({ posts })),
      Effect.catch((error) =>
        Effect.succeed(Message.FailedLoadPosts({ isUnauthorized: isUnauthorized(error) })),
      ),
    ),
})

const ConfirmDiscard = Command.define('ConfirmDiscard', {
  args: { target: NavigationTarget },
  messages: [Message.ConfirmedDiscard, Message.CancelledDiscard],
  execute: ({ target }) =>
    Effect.sync(() =>
      window.confirm('Discard unsaved changes?')
        ? Message.ConfirmedDiscard({ target })
        : Message.CancelledDiscard(),
    ),
})

const GetToday = Command.define('GetToday', {
  messages: [Message.GotToday],
  execute: DateTime.now.pipe(
    Effect.map((now) => Message.GotToday({ today: DateTime.formatIsoDate(now) })),
  ),
})

const FocusTitle = Command.define('FocusTitle', {
  messages: [Message.CompletedFocusTitle],
  execute: Dom.focus('input.title-input').pipe(
    Effect.ignore,
    Effect.as(Message.CompletedFocusTitle()),
  ),
})

const SavePost = Command.define('SavePost', {
  args: {
    token: Schema.String,
    maybeId: Schema.Option(PostId),
    input: Schema.Struct({
      title: Schema.String,
      date: Schema.String,
      tags: Schema.Array(Schema.String),
      layout: Layout,
      body: Schema.String,
    }),
  },
  messages: [Message.SucceededSave, Message.FailedSave],
  execute: ({ token, maybeId, input }) =>
    withClient(token, (client) =>
      Option.match(maybeId, {
        onNone: () => client.admin.createPost({ payload: input }),
        onSome: (id) => client.admin.updatePost({ params: { id }, payload: input }),
      }),
    ).pipe(
      Effect.map((post) => Message.SucceededSave({ post })),
      Effect.catch((error) =>
        Effect.succeed(Message.FailedSave({ isUnauthorized: isUnauthorized(error) })),
      ),
    ),
})

const ConfirmDelete = Command.define('ConfirmDelete', {
  args: { id: PostId, title: Schema.String },
  messages: [Message.ConfirmedDelete, Message.CancelledDelete],
  execute: ({ id, title }) =>
    Effect.sync(() =>
      window.confirm(`Delete "${title || 'this post'}"?`)
        ? Message.ConfirmedDelete({ id })
        : Message.CancelledDelete(),
    ),
})

const DeletePost = Command.define('DeletePost', {
  args: { token: Schema.String, id: PostId },
  messages: [Message.SucceededDelete, Message.FailedDelete],
  execute: ({ token, id }) =>
    withClient(token, (client) => client.admin.deletePost({ params: { id } })).pipe(
      Effect.as(Message.SucceededDelete({ id })),
      Effect.catch((error) =>
        Effect.succeed(Message.FailedDelete({ isUnauthorized: isUnauthorized(error) })),
      ),
    ),
})

const TriggerBuild = Command.define('TriggerBuild', {
  args: { token: Schema.String },
  messages: [Message.SucceededBuild, Message.FailedBuild],
  execute: ({ token }) =>
    withClient(token, (client) => client.admin.triggerBuild()).pipe(
      Effect.as(Message.SucceededBuild()),
      Effect.catch((error) =>
        Effect.succeed(Message.FailedBuild({ isUnauthorized: isUnauthorized(error) })),
      ),
    ),
})

const HideToast = Command.define('HideToast', {
  args: { id: Schema.Number },
  messages: [Message.ElapsedToast],
  execute: ({ id }) => Effect.sleep(TOAST_DURATION).pipe(Effect.as(Message.ElapsedToast({ id }))),
})

// UPDATE

type UpdateReturn = Update.Return<Model, Message>

const showToast = (model: Model, message: string, kind: ToastKind): UpdateReturn => {
  const id = model.toast.id + 1
  return {
    model: modifyFields(model, { toast: () => ({ id, message, kind, isVisible: true }) }),
    commands: [HideToast({ id })],
  }
}

/** Adds the toast's model change and command on top of an existing update. */
const withToast = (result: UpdateReturn, message: string, kind: ToastKind): UpdateReturn => {
  const toasted = showToast(result.model, message, kind)
  return { model: toasted.model, commands: [...(result.commands ?? []), ...(toasted.commands ?? [])] }
}

const logout = (): UpdateReturn => ({
  model: initialModel(Option.none()),
  commands: [ClearToken()],
})

/** Shared failure handling for authenticated requests. */
const failRequest = (
  model: Model,
  isUnauthorized: boolean,
  message: string,
): UpdateReturn => (isUnauthorized ? logout() : showToast(model, message, 'error'))

const nextDraftKey = (model: Model) =>
  Option.match(model.maybeDraft, { onNone: () => 1, onSome: (draft) => draft.key + 1 })

const draftFromPost = (post: Post, key: number): Draft => ({
  maybeId: Option.some(post.id),
  key,
  title: post.title,
  date: post.date,
  layout: post.layout,
  tags: post.tags.join(', '),
  body: post.body,
  saveStatus: 'Saved',
  isDirty: false,
})

const openTarget = (model: Model, target: NavigationTarget): UpdateReturn => {
  switch (target._tag) {
    case 'OpenPost': {
      const maybePost = Array.findFirst(model.posts, (post) => post.id === target.id)
      return {
        model: modifyFields(model, {
          maybeDraft: () => Option.map(maybePost, (post) => draftFromPost(post, nextDraftKey(model))),
        }),
      }
    }
    case 'NewPost':
      return { model, commands: [GetToday()] }
  }
}

const isDirty = (model: Model) =>
  Option.match(model.maybeDraft, { onNone: () => false, onSome: (draft) => draft.isDirty })

const navigate = (model: Model, target: NavigationTarget): UpdateReturn =>
  isDirty(model) ? { model, commands: [ConfirmDiscard({ target })] } : openTarget(model, target)

const modifyDraft = (model: Model, f: (draft: Draft) => Draft): Model =>
  modifyFields(model, { maybeDraft: (maybeDraft) => Option.map(maybeDraft, f) })

const parseTags = (raw: string): ReadonlyArray<string> =>
  raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(String.isNonEmpty)

const draftToInput = (draft: Draft): PostInput => ({
  title: draft.title,
  date: draft.date,
  layout: draft.layout,
  tags: parseTags(draft.tags),
  body: draft.body,
})

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match<UpdateReturn>(message, {
    UpdatedPassword: ({ value }) => ({
      model: modifyFields(model, { password: () => value }),
    }),

    SubmittedLogin: () =>
      String.isEmpty(model.password) || model.loginStatus === 'Checking'
        ? { model }
        : {
            model: modifyFields(model, { loginStatus: () => 'Checking' as const }),
            commands: [VerifyAuth({ token: model.password })],
          },

    SucceededVerifyAuth: ({ token }) => ({
      model: initialModel(Option.some(token)),
      commands: [StoreToken({ token }), LoadPosts({ token })],
    }),

    FailedVerifyAuth: () => ({
      model: modifyFields(model, { loginStatus: () => 'Failed' as const }),
    }),

    ClickedLogout: logout,

    CompletedStoreToken: () => ({ model }),

    SucceededLoadPosts: ({ posts }) => ({
      model: modifyFields(model, { posts: () => posts, isLoadingPosts: () => false }),
    }),

    FailedLoadPosts: ({ isUnauthorized }) =>
      failRequest(
        modifyFields(model, { isLoadingPosts: () => false }),
        isUnauthorized,
        'Failed to load posts',
      ),

    ClickedPost: ({ id }) => navigate(model, { _tag: 'OpenPost', id }),

    ClickedNewPost: () => navigate(model, { _tag: 'NewPost' }),

    ClickedBack: () => ({ model: modifyFields(model, { maybeDraft: () => Option.none() }) }),

    ConfirmedDiscard: ({ target }) => openTarget(model, target),

    CancelledDiscard: () => ({ model }),

    GotToday: ({ today }) => ({
      model: modifyFields(model, {
        maybeDraft: () =>
          Option.some<Draft>({
            maybeId: Option.none(),
            key: nextDraftKey(model),
            title: '',
            date: today,
            layout: 'post',
            tags: '',
            body: '',
            saveStatus: 'Unsaved',
            isDirty: false,
          }),
      }),
      commands: [FocusTitle()],
    }),

    CompletedFocusTitle: () => ({ model }),

    EditedField: ({ field, value }) => ({
      model: modifyDraft(model, (draft) => ({
        ...draft,
        ...(field === 'layout'
          ? { layout: Schema.is(Layout)(value) ? value : draft.layout }
          : { [field]: value }),
        saveStatus: 'Unsaved',
        isDirty: true,
      })),
    }),

    RequestedSave: () =>
      Option.match(Option.all({ token: model.maybeToken, draft: model.maybeDraft }), {
        onNone: () => ({ model }),
        onSome: ({ token, draft }) =>
          draft.saveStatus === 'Saving'
            ? { model }
            : {
                model: modifyDraft(model, (draft) => ({ ...draft, saveStatus: 'Saving' })),
                commands: [
                  SavePost({ token, maybeId: draft.maybeId, input: draftToInput(draft) }),
                ],
              },
      }),

    SucceededSave: ({ post }) => {
      const exists = model.posts.some((existing) => existing.id === post.id)
      return showToast(
        modifyFields(model, {
          posts: (posts) =>
            exists ? posts.map((existing) => (existing.id === post.id ? post : existing)) : [post, ...posts],
          maybeDraft: (maybeDraft) =>
            Option.map(maybeDraft, (draft) => ({
              ...draft,
              maybeId: Option.some(post.id),
              saveStatus: 'Saved' as const,
              isDirty: false,
            })),
        }),
        'Saved',
        'success',
      )
    },

    FailedSave: ({ isUnauthorized }) =>
      failRequest(
        modifyDraft(model, (draft) => ({ ...draft, saveStatus: 'Error' })),
        isUnauthorized,
        'Save failed',
      ),

    ClickedDelete: () =>
      Option.match(model.maybeDraft, {
        onNone: () => ({ model }),
        onSome: (draft) =>
          Option.match(draft.maybeId, {
            onNone: () => ({ model }),
            onSome: (id) => ({ model, commands: [ConfirmDelete({ id, title: draft.title })] }),
          }),
      }),

    ConfirmedDelete: ({ id }) =>
      Option.match(model.maybeToken, {
        onNone: () => ({ model }),
        onSome: (token) => ({ model, commands: [DeletePost({ token, id })] }),
      }),

    CancelledDelete: () => ({ model }),

    SucceededDelete: ({ id }) =>
      showToast(
        modifyFields(model, {
          posts: (posts) => posts.filter((post) => post.id !== id),
          maybeDraft: () => Option.none(),
        }),
        'Deleted',
        'success',
      ),

    FailedDelete: ({ isUnauthorized }) => failRequest(model, isUnauthorized, 'Delete failed'),

    ClickedBuild: () =>
      Option.match(model.maybeToken, {
        onNone: () => ({ model }),
        onSome: (token) => ({
          model: modifyFields(model, { buildStatus: () => 'Building' as const }),
          commands: [TriggerBuild({ token })],
        }),
      }),

    SucceededBuild: () =>
      withToast(
        { model: modifyFields(model, { buildStatus: () => 'Triggered' as const }) },
        'Build triggered',
        'success',
      ),

    FailedBuild: ({ isUnauthorized }) =>
      failRequest(
        modifyFields(model, { buildStatus: () => 'Idle' as const }),
        isUnauthorized,
        'Build trigger failed',
      ),

    ElapsedToast: ({ id }) =>
      id === model.toast.id
        ? { model: modifyFields(model, { toast: (toast) => ({ ...toast, isVisible: false }) }) }
        : { model },
  })

// SUBSCRIPTION

export const subscriptions = Subscription.make<Model, Message>()((entry) => ({
  saveShortcut: entry(
    { isEditing: Schema.Boolean },
    {
      modelToDependencies: (model) => ({ isEditing: Option.isSome(model.maybeDraft) }),
      dependenciesToStream: ({ isEditing }) =>
        isEditing
          ? Dom.streamFromEventFilterMapPreventDefault({
              target: window,
              type: 'keydown',
              filterMapEvent: (event) =>
                (event.metaKey || event.ctrlKey) && event.key === 's'
                  ? Option.some(Message.RequestedSave())
                  : Option.none(),
            })
          : Stream.empty,
    },
  ),
}))

// VIEW

const saveStatusLabel: Record<SaveStatus, string> = {
  Unsaved: 'unsaved changes',
  Saving: 'saving…',
  Saved: 'saved',
  Error: 'error saving',
}

const saveStatusDot: Record<SaveStatus, string> = {
  Unsaved: '',
  Saving: ' saving',
  Saved: ' saved',
  Error: ' error',
}

const loginView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Id('login-screen')],
    [
      h.form(
        [h.Class('login-box'), h.OnSubmit(Message.SubmittedLogin())],
        [
          h.h1([], ['blog', h.span([], ['.']), 'editor']),
          h.label(
            [],
            [
              h.span([h.Class('label-text')], ['Password']),
              h.input([
                h.Type('password'),
                h.Placeholder('••••••••••••'),
                h.Autocomplete('current-password'),
                h.Autofocus(true),
                h.Value(model.password),
                h.OnInput((value) => Message.UpdatedPassword({ value })),
              ]),
            ],
          ),
          h.div(
            [h.Style({ 'margin-top': '16px' })],
            [
              h.button(
                [
                  h.Type('submit'),
                  h.Class('btn btn-primary'),
                  h.Style({ width: '100%' }),
                  h.Disabled(model.loginStatus === 'Checking'),
                ],
                [model.loginStatus === 'Checking' ? 'Checking...' : 'Enter'],
              ),
            ],
          ),
          model.loginStatus === 'Failed'
            ? h.div([h.Class('login-error')], ['Wrong password.'])
            : h.empty,
        ],
      ),
    ],
  )

const sidebarView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const currentId = Option.flatMap(model.maybeDraft, (draft) => draft.maybeId)
  const count = model.posts.length
  return h.div(
    [h.Class('sidebar')],
    [
      h.div(
        [h.Class('sidebar-header')],
        [
          h.span([], [`${count} post${count === 1 ? '' : 's'}`]),
          h.button(
            [h.Type('button'), h.Class('btn btn-primary'), h.OnClick(Message.ClickedNewPost())],
            ['+ New'],
          ),
        ],
      ),
      h.div(
        [h.Class('posts-list')],
        model.isLoadingPosts
          ? [h.div([h.Class('empty-state list-placeholder')], [h.span([h.Class('spinner')], [])])]
          : count === 0
            ? [h.div([h.Class('empty-state list-placeholder')], ['no posts yet'])]
            : model.posts.map((post) => {
                const isActive = Option.contains(currentId, post.id)
                return h.keyed('button')(
                  post.id,
                  [
                    h.Type('button'),
                    h.Class(`post-item${isActive ? ' active' : ''}`),
                    h.OnClick(Message.ClickedPost({ id: post.id })),
                  ],
                  [
                    h.div([h.Class('post-item-title')], [post.title || 'Untitled']),
                    h.div(
                      [h.Class('post-item-meta')],
                      [
                        h.span([], [post.date]),
                        ...post.tags.slice(0, 2).map((tag) => h.span([h.Class('tag-pill')], [tag])),
                      ],
                    ),
                  ],
                )
              }),
      ),
    ],
  )
}

const editField = (field: DraftField) => (value: string) => Message.EditedField({ field, value })

const editorView = (draft: Draft, h: HtmlBuilder<Message>): Html => {
  const isNew = Option.isNone(draft.maybeId)
  return h.keyed('div')(
    `editor-${draft.key}`,
    [h.Class('editor-pane')],
    [
      h.div(
        [h.Class('mobile-back')],
        [
          h.button(
            [h.Type('button'), h.Class('btn btn-ghost'), h.OnClick(Message.ClickedBack())],
            ['← Posts'],
          ),
        ],
      ),
      h.div(
        [h.Class('editor-content')],
        [
          h.div(
            [h.Class('meta-bar')],
            [
              h.label(
                [],
                [
                  h.span([h.Class('label-text')], ['Title']),
                  h.input([
                    h.Type('text'),
                    h.Class('title-input'),
                    h.Placeholder('Post title…'),
                    h.Value(draft.title),
                    h.OnInput(editField('title')),
                  ]),
                ],
              ),
              h.label(
                [],
                [
                  h.span([h.Class('label-text')], ['Date']),
                  h.input([h.Type('date'), h.Value(draft.date), h.OnInput(editField('date'))]),
                ],
              ),
              h.label(
                [],
                [
                  h.span([h.Class('label-text')], ['Layout']),
                  h.select(
                    [h.Value(draft.layout), h.OnChange(editField('layout'))],
                    Layout.literals.map((layout) =>
                      h.option([h.Value(layout), h.Selected(layout === draft.layout)], [layout]),
                    ),
                  ),
                ],
              ),
            ],
          ),
          h.div(
            [h.Class('meta-bar-row2')],
            [
              h.span([h.Class('label-text')], ['Tags']),
              h.input([
                h.Type('text'),
                h.Placeholder('comma separated: tech, writing, etc'),
                h.Value(draft.tags),
                h.OnInput(editField('tags')),
              ]),
            ],
          ),
          h.textarea(
            [
              h.Class('markdown-editor'),
              h.Placeholder('Write in markdown…'),
              h.Spellcheck(false),
              h.Value(draft.body),
              h.OnInput(editField('body')),
            ]),
          h.div(
            [h.Class('editor-footer')],
            [
              h.div(
                [h.Class('editor-footer-left')],
                [
                  h.button(
                    [
                      h.Type('button'),
                      h.Class('btn btn-primary'),
                      h.Disabled(draft.saveStatus === 'Saving'),
                      h.OnClick(Message.RequestedSave()),
                    ],
                    ['Save'],
                  ),
                  h.div(
                    [h.Class('status')],
                    [
                      h.span([h.Class(`status-dot${saveStatusDot[draft.saveStatus]}`)], []),
                      h.span([], [saveStatusLabel[draft.saveStatus]]),
                    ],
                  ),
                ],
              ),
              isNew
                ? h.empty
                : h.button(
                    [h.Type('button'), h.Class('btn btn-danger'), h.OnClick(Message.ClickedDelete())],
                    ['Delete'],
                  ),
            ],
          ),
        ],
      ),
    ],
  )
}

const emptyEditorView = (h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Class('editor-pane')],
    [h.div([h.Class('empty-state')], ['select a post or create a new one'])],
  )

const topbarView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const dot = { Idle: '', Building: ' saving', Triggered: ' saved' }[model.buildStatus]
  const label = { Idle: 'idle', Building: 'building…', Triggered: 'build triggered' }[
    model.buildStatus
  ]
  return h.div(
    [h.Class('topbar')],
    [
      h.div([h.Class('topbar-title')], ['blog', h.span([], ['.']), 'editor']),
      h.div(
        [h.Class('topbar-actions')],
        [
          h.span(
            [h.Class('status')],
            [h.span([h.Class(`status-dot${dot}`)], []), h.span([], [label])],
          ),
          h.button(
            [
              h.Type('button'),
              h.Class('btn btn-primary'),
              h.Disabled(model.buildStatus === 'Building'),
              h.OnClick(Message.ClickedBuild()),
            ],
            ['build'],
          ),
          h.button(
            [h.Type('button'), h.Class('btn btn-ghost'), h.OnClick(Message.ClickedLogout())],
            ['logout'],
          ),
        ],
      ),
    ],
  )
}

const toastView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Id('toast'), h.Class(model.toast.isVisible ? `show ${model.toast.kind}` : '')],
    [model.toast.message],
  )

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
  title: 'blog.editor',
  body: Option.match(model.maybeToken, {
    onNone: () => loginView(model, h),
    onSome: () =>
      h.div(
        [],
        [
          h.div(
            [h.Id('app'), h.Class('visible')],
            [
              topbarView(model, h),
              h.div(
                [h.Class(`main${Option.isSome(model.maybeDraft) ? ' has-post' : ''}`)],
                [
                  sidebarView(model, h),
                  Option.match(model.maybeDraft, {
                    onNone: () => emptyEditorView(h),
                    onSome: (draft) => editorView(draft, h),
                  }),
                ],
              ),
            ],
          ),
          toastView(model, h),
        ],
      ),
  }),
})
