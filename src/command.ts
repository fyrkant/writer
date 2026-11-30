import { BrowserKeyValueStore } from '@effect/platform-browser'
import { DateTime, Effect, Option, Schema } from 'effect'
import { KeyValueStore } from 'effect/persistence'
import { Command, Dom } from 'foldkit'

import { PostId, PostInput } from '../shared/Post'
import { isUnauthorized, withClient } from './api'
import { TOAST_DURATION, TOKEN_STORAGE_KEY } from './constant'
import { Message } from './message'
import { NavigationTarget } from './model'

const storeEffect = <A>(f: (store: KeyValueStore.KeyValueStore) => Effect.Effect<A, unknown>) =>
  KeyValueStore.KeyValueStore.pipe(
    Effect.flatMap(f),
    Effect.ignore,
    Effect.provide(BrowserKeyValueStore.layerLocalStorage),
  )

export const StoreToken = Command.define('StoreToken', {
  args: { token: Schema.String },
  messages: [Message.CompletedStoreToken],
  execute: ({ token }) =>
    storeEffect((store) => store.set(TOKEN_STORAGE_KEY, token)).pipe(
      Effect.as(Message.CompletedStoreToken()),
    ),
})

export const ClearToken = Command.define('ClearToken', {
  messages: [Message.CompletedStoreToken],
  execute: storeEffect((store) => store.remove(TOKEN_STORAGE_KEY)).pipe(
    Effect.as(Message.CompletedStoreToken()),
  ),
})

export const VerifyAuth = Command.define('VerifyAuth', {
  args: { token: Schema.String },
  messages: [Message.SucceededVerifyAuth, Message.FailedVerifyAuth],
  execute: ({ token }) =>
    withClient(token, (client) => client.admin.verifyAuth()).pipe(
      Effect.as(Message.SucceededVerifyAuth({ token })),
      Effect.catch(() => Effect.succeed(Message.FailedVerifyAuth())),
    ),
})

export const LoadPosts = Command.define('LoadPosts', {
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

export const ConfirmDiscard = Command.define('ConfirmDiscard', {
  args: { target: NavigationTarget },
  messages: [Message.ConfirmedDiscard, Message.CancelledDiscard],
  execute: ({ target }) =>
    Effect.sync(() =>
      window.confirm('Discard unsaved changes?')
        ? Message.ConfirmedDiscard({ target })
        : Message.CancelledDiscard(),
    ),
})

export const GetToday = Command.define('GetToday', {
  messages: [Message.GotToday],
  execute: DateTime.now.pipe(
    Effect.map((now) => Message.GotToday({ today: DateTime.formatIsoDate(now) })),
  ),
})

export const FocusTitle = Command.define('FocusTitle', {
  messages: [Message.CompletedFocusTitle],
  execute: Dom.focus('input.title-input').pipe(
    Effect.ignore,
    Effect.as(Message.CompletedFocusTitle()),
  ),
})

export const SavePost = Command.define('SavePost', {
  args: {
    token: Schema.String,
    maybeId: Schema.Option(PostId),
    input: PostInput,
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

export const ConfirmDelete = Command.define('ConfirmDelete', {
  args: { id: PostId, title: Schema.String },
  messages: [Message.ConfirmedDelete, Message.CancelledDelete],
  execute: ({ id, title }) =>
    Effect.sync(() =>
      window.confirm(`Delete "${title || 'this post'}"?`)
        ? Message.ConfirmedDelete({ id })
        : Message.CancelledDelete(),
    ),
})

export const DeletePost = Command.define('DeletePost', {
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

export const TriggerBuild = Command.define('TriggerBuild', {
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

export const HideToast = Command.define('HideToast', {
  args: { id: Schema.Number },
  messages: [Message.ElapsedToast],
  execute: ({ id }) => Effect.sleep(TOAST_DURATION).pipe(Effect.as(Message.ElapsedToast({ id }))),
})
