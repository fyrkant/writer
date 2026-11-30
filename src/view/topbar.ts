import type { Html, HtmlBuilder } from 'foldkit/html'

import { Message } from '../message'
import type { Model } from '../model'

export const topbarView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const dot = { Idle: '', Building: ' saving', Triggered: ' saved' }[model.buildStatus]
  const label = { Idle: 'idle', Building: 'building…', Triggered: 'build triggered' }[
    model.buildStatus
  ]
  return h.div(
    [h.Class('topbar')],
    [
      h.div([h.Class('topbar-title')], ['blog', h.span([], ['.']), 'editor']),
      h.div(
        [h.Class('topbar-actions')],
        [
          h.span(
            [h.Class('status')],
            [h.span([h.Class(`status-dot${dot}`)], []), h.span([], [label])],
          ),
          h.button(
            [
              h.Type('button'),
              h.Class('btn btn-primary'),
              h.Disabled(model.buildStatus === 'Building'),
              h.OnClick(Message.ClickedBuild()),
            ],
            ['build'],
          ),
          h.button(
            [h.Type('button'), h.Class('btn btn-ghost'), h.OnClick(Message.ClickedLogout())],
            ['logout'],
          ),
        ],
      ),
    ],
  )
}
