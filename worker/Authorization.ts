import { Effect, Layer, Redacted } from 'effect'

import { Authorization, Unauthorized } from '../shared/Api'
import { Settings } from './Env'

const encoder = new TextEncoder()

const tokensMatch = (expected: string, actual: string): boolean => {
  if (expected.length === 0) return false
  const a = encoder.encode(expected)
  const b = encoder.encode(actual)
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b)
}

export const AuthorizationLive = Layer.effect(
  Authorization,
  Effect.gen(function* () {
    const settings = yield* Settings
    return Authorization.of({
      bearer: (httpEffect, { credential }) =>
        tokensMatch(Redacted.value(settings.authToken), Redacted.value(credential))
          ? httpEffect
          : Effect.fail(new Unauthorized()),
    })
  }),
)
