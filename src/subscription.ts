import { Option, Schema, Stream } from 'effect'
import { Dom, Subscription } from 'foldkit'

import { Message } from './message'
import type { Model } from './model'

/** Ctrl/Cmd+S saves while a post is open. */
export const subscriptions = Subscription.make<Model, Message>()((entry) => ({
  saveShortcut: entry(
    { isEditing: Schema.Boolean },
    {
      modelToDependencies: (model) => ({ isEditing: Option.isSome(model.maybeDraft) }),
      dependenciesToStream: ({ isEditing }) =>
        isEditing
          ? Dom.streamFromEventFilterMapPreventDefault({
              target: window,
              type: 'keydown',
              filterMapEvent: (event) =>
                (event.metaKey || event.ctrlKey) && event.key === 's'
                  ? Option.some(Message.RequestedSave())
                  : Option.none(),
            })
          : Stream.empty,
    },
  ),
}))
