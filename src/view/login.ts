import type { Html, HtmlBuilder } from 'foldkit/html'

import { Message } from '../message'
import type { Model } from '../model'

export const loginView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Id('login-screen')],
    [
      h.form(
        [h.Class('login-box'), h.OnSubmit(Message.SubmittedLogin())],
        [
          h.h1([], ['blog', h.span([], ['.']), 'editor']),
          h.label(
            [],
            [
              h.span([h.Class('label-text')], ['Password']),
              h.input([
                h.Type('password'),
                h.Placeholder('••••••••••••'),
                h.Autocomplete('current-password'),
                h.Autofocus(true),
                h.Value(model.password),
                h.OnInput((value) => Message.UpdatedPassword({ value })),
              ]),
            ],
          ),
          h.div(
            [h.Style({ 'margin-top': '16px' })],
            [
              h.button(
                [
                  h.Type('submit'),
                  h.Class('btn btn-primary'),
                  h.Style({ width: '100%' }),
                  h.Disabled(model.loginStatus === 'Checking'),
                ],
                [model.loginStatus === 'Checking' ? 'Checking...' : 'Enter'],
              ),
            ],
          ),
          model.loginStatus === 'Failed'
            ? h.div([h.Class('login-error')], ['Wrong password.'])
            : h.empty,
        ],
      ),
    ],
  )
