import { D1Client } from '@effect/sql-d1'
import { env } from 'cloudflare:workers'
import { Effect, Layer, String } from 'effect'
import { FetchHttpClient, HttpClient, HttpClientResponse, HttpRouter, HttpServer } from 'effect/http'
import { HttpApiBuilder, HttpApiScalar } from 'effect/http-api'

import { Api, BuildHookFailed } from '../shared/Api'
import { AuthorizationLive } from './Authorization'
import { Settings } from './Env'
import { Posts } from './Posts'

const SqlLive = D1Client.layer({
  db: env.DB,
  transformQueryNames: String.camelToSnake,
  transformResultNames: String.snakeToCamel,
})

const PublicLive = HttpApiBuilder.group(
  Api,
  'public',
  Effect.fn(function* (handlers) {
    const posts = yield* Posts
    return handlers.handleAll({
      listPosts: () => posts.list,
      getPost: ({ params }) => posts.get(params.id),
    })
  }),
)

const AdminLive = HttpApiBuilder.group(
  Api,
  'admin',
  Effect.fn(function* (handlers) {
    const posts = yield* Posts
    const settings = yield* Settings
    const http = yield* HttpClient.HttpClient

    const triggerBuild = Effect.fn('triggerBuild')(function* () {
      if (!settings.buildHookUrl) {
        return yield* new BuildHookFailed({ message: 'NETLIFY_BUILD_HOOK is not configured' })
      }
      yield* http.post(settings.buildHookUrl).pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.mapError((error) => new BuildHookFailed({ message: error.message })),
      )
      return { ok: true }
    })

    return handlers.handleAll({
      verifyAuth: () => Effect.succeed({ ok: true }),
      createPost: ({ payload }) => posts.create(payload),
      updatePost: ({ params, payload }) => posts.update(params.id, payload),
      deletePost: ({ params }) => posts.remove(params.id).pipe(Effect.as({ ok: true })),
      triggerBuild,
    })
  }),
)

const ApiLive = HttpApiBuilder.layer(Api, { openapiPath: '/api/openapi.json' }).pipe(
  Layer.provide([PublicLive, AdminLive]),
  Layer.provide(AuthorizationLive),
  Layer.provide(Posts.layer),
  Layer.provide([SqlLive, Settings.layer, FetchHttpClient.layer]),
)

const DocsLive = HttpApiScalar.layer(Api, { path: '/api/docs' })

const { handler } = HttpRouter.toWebHandler(
  Layer.mergeAll(ApiLive, DocsLive).pipe(Layer.provide(HttpServer.layerServices)),
)

export default {
  fetch: (request) => handler(request),
} satisfies ExportedHandler<Env>
