import { Schema } from 'effect'
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
  HttpApiSecurity,
} from 'effect/http-api'

import { Post, PostId, PostInput } from './Post'

// ERRORS

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  'Unauthorized',
  {},
  { httpApiStatus: 401 },
) {}

export class PostNotFound extends Schema.TaggedError<PostNotFound>()(
  'PostNotFound',
  { id: PostId },
  { httpApiStatus: 404 },
) {}

export class BuildHookFailed extends Schema.TaggedError<BuildHookFailed>()(
  'BuildHookFailed',
  { message: Schema.String },
  { httpApiStatus: 502 },
) {}

// MIDDLEWARE

/** Bearer-token auth for every write endpoint. */
export class Authorization extends HttpApiMiddleware.Service<Authorization>()(
  'writer/Authorization',
  {
    requiredForClient: true,
    security: { bearer: HttpApiSecurity.bearer },
    error: Unauthorized,
  },
) {}

// GROUPS

const Ok = Schema.Struct({ ok: Schema.Boolean })

/** Read-only endpoints, consumed by the public blog build. */
export class PublicGroup extends HttpApiGroup.make('public')
  .add(HttpApiEndpoint.get('listPosts', '/posts', { success: Schema.Array(Post) }))
  .add(
    HttpApiEndpoint.get('getPost', '/posts/:id', {
      params: { id: PostId },
      success: Post,
      error: PostNotFound,
    }),
  )
  .prefix('/api') {}

/** Authenticated endpoints used by the editor. */
export class AdminGroup extends HttpApiGroup.make('admin')
  .add(HttpApiEndpoint.get('verifyAuth', '/auth', { success: Ok }))
  .add(
    HttpApiEndpoint.post('createPost', '/posts', {
      payload: PostInput,
      success: Post.pipe(HttpApiSchema.status(201)),
    }),
  )
  .add(
    HttpApiEndpoint.put('updatePost', '/posts/:id', {
      params: { id: PostId },
      payload: PostInput,
      success: Post,
      error: PostNotFound,
    }),
  )
  .add(
    HttpApiEndpoint.delete('deletePost', '/posts/:id', {
      params: { id: PostId },
      success: Ok,
      error: PostNotFound,
    }),
  )
  .add(
    HttpApiEndpoint.post('triggerBuild', '/build', {
      success: Ok,
      error: BuildHookFailed,
    }),
  )
  .middleware(Authorization)
  .prefix('/api') {}

export class Api extends HttpApi.make('writer').add(PublicGroup).add(AdminGroup) {}
