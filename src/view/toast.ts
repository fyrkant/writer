import type { Html, HtmlBuilder } from 'foldkit/html'

import type { Message } from '../message'
import type { Model } from '../model'

export const toastView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Id('toast'), h.Class(model.toast.isVisible ? `show ${model.toast.kind}` : '')],
    [model.toast.message],
  )
