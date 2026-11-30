import { Array, Option, Schema, String } from 'effect'
import type { Update } from 'foldkit'
import { modifyFields } from 'foldkit/struct'

import { Layout } from '../shared/Post'
import {
  ClearToken,
  ConfirmDelete,
  ConfirmDiscard,
  DeletePost,
  FocusTitle,
  GetToday,
  HideToast,
  LoadPosts,
  SavePost,
  StoreToken,
  TriggerBuild,
  VerifyAuth,
} from './command'
import { draftFromPost, draftToInput } from './draft'
import { Message } from './message'
import { type Draft, initialModel, type Model, type NavigationTarget, type ToastKind } from './model'

export type UpdateReturn = Update.Return<Model, Message>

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
