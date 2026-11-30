import { Option } from 'effect'
import type { Runtime } from 'foldkit'

import { LoadPosts } from './command'
import type { Flags } from './flags'
import type { Message } from './message'
import { initialModel, type Model } from './model'

export { Flags, flags } from './flags'
export { Message } from './message'
export { Model } from './model'
export { subscriptions } from './subscription'
export { update } from './update'
export { view } from './view'

export const init: Runtime.ApplicationInit<Model, Message, Flags> = (flags) => ({
  model: initialModel(flags.maybeToken),
  commands: Option.match(flags.maybeToken, {
    onNone: () => [],
    onSome: (token) => [LoadPosts({ token })],
  }),
})
