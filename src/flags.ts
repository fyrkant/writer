import { BrowserKeyValueStore } from '@effect/platform-browser'
import { Effect, Option, Schema, String } from 'effect'
import { KeyValueStore } from 'effect/persistence'

import { TOKEN_STORAGE_KEY } from './constant'

/** Read once at boot: the token persisted by a previous login, if any. */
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
