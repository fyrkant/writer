import { Effect, Layer } from 'effect'
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http'
import { HttpApiClient, HttpApiMiddleware } from 'effect/http-api'

import { Api, Authorization } from '../shared/Api'

/**
 * Runs `f` with a typed client for the writer API, authenticated with `token`.
 * The client is derived from the same `Api` definition the Worker serves.
 */
export const withClient = <A, E, R>(
  token: string,
  f: (client: HttpApiClient.ForApi<typeof Api>) => Effect.Effect<A, E, R>,
) =>
  HttpApiClient.make(Api, {
    transformClient: HttpClient.mapRequest(HttpClientRequest.prependUrl(window.location.origin)),
  }).pipe(
    Effect.flatMap(f),
    Effect.provide(
      Layer.mergeAll(
        FetchHttpClient.layer,
        HttpApiMiddleware.layerClient(Authorization, ({ next, request }) =>
          next(HttpClientRequest.bearerToken(request, token)),
        ),
      ),
    ),
  )

/** True when the failure means the token was rejected. */
export const isUnauthorized = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false
  if ('_tag' in error && error._tag === 'Unauthorized') return true
  if ('response' in error) {
    const response = error.response as { status?: unknown } | undefined
    if (response?.status === 401) return true
  }
  if ('reason' in error) return isUnauthorized(error.reason)
  if ('cause' in error) return isUnauthorized(error.cause)
  return false
}
