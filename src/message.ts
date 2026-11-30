import { Schema } from 'effect'
import { defineMessageUnion } from 'foldkit/message'

import { Post, PostId } from '../shared/Post'
import { DraftField, NavigationTarget } from './model'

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
