import { Option, Schema } from 'effect'

import { Layout, Post, PostId } from '../shared/Post'

export const LoginStatus = Schema.Literals(['Idle', 'Checking', 'Failed'])

export const SaveStatus = Schema.Literals(['Unsaved', 'Saving', 'Saved', 'Error'])
export type SaveStatus = typeof SaveStatus.Type

export const BuildStatus = Schema.Literals(['Idle', 'Building', 'Triggered'])

export const ToastKind = Schema.Literals(['success', 'error'])
export type ToastKind = typeof ToastKind.Type

/** The post being edited. `maybeId` is none until a new post is first saved. */
export const Draft = Schema.Struct({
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
export type Draft = typeof Draft.Type

export const Toast = Schema.Struct({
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
export const NavigationTarget = Schema.Union([
  Schema.TaggedStruct('OpenPost', { id: PostId }),
  Schema.TaggedStruct('NewPost', {}),
])
export type NavigationTarget = typeof NavigationTarget.Type

export const DraftField = Schema.Literals(['title', 'date', 'layout', 'tags', 'body'])
export type DraftField = typeof DraftField.Type

export const initialModel = (maybeToken: Option.Option<string>): Model => ({
  maybeToken,
  password: '',
  loginStatus: 'Idle',
  posts: [],
  isLoadingPosts: Option.isSome(maybeToken),
  maybeDraft: Option.none(),
  buildStatus: 'Idle',
  toast: { id: 0, message: '', kind: 'success', isVisible: false },
})
