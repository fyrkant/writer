import { env } from 'cloudflare:workers'
import { Context, Layer, Redacted } from 'effect'

/** Secrets and vars from the Worker environment. */
export class Settings extends Context.Service<
  Settings,
  {
    readonly authToken: Redacted.Redacted<string>
    readonly buildHookUrl: string | undefined
  }
>()('writer/Settings') {
  static readonly layer = Layer.sync(Settings, () =>
    Settings.of({
      authToken: Redacted.make(env.AUTH_TOKEN ?? ''),
      buildHookUrl: env.NETLIFY_BUILD_HOOK || undefined,
    }),
  )
}
