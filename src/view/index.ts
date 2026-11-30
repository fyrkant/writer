import { Option } from 'effect'
import type { Document, HtmlBuilder } from 'foldkit/html'

import type { Message } from '../message'
import type { Model } from '../model'
import { editorView, emptyEditorView } from './editor'
import { loginView } from './login'
import { sidebarView } from './sidebar'
import { toastView } from './toast'
import { topbarView } from './topbar'

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
  title: 'blog.editor',
  body: Option.match(model.maybeToken, {
    onNone: () => loginView(model, h),
    onSome: () =>
      h.div(
        [],
        [
          h.div(
            [h.Id('app'), h.Class('visible')],
            [
              topbarView(model, h),
              h.div(
                [h.Class(`main${Option.isSome(model.maybeDraft) ? ' has-post' : ''}`)],
                [
                  sidebarView(model, h),
                  Option.match(model.maybeDraft, {
                    onNone: () => emptyEditorView(h),
                    onSome: (draft) => editorView(draft, h),
                  }),
                ],
              ),
            ],
          ),
          toastView(model, h),
        ],
      ),
  }),
})
