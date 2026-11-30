import { Option } from 'effect'
import type { Html, HtmlBuilder } from 'foldkit/html'

import { Message } from '../message'

import { Layout } from '../../shared/Post'
import type { Draft, DraftField, SaveStatus } from '../model'

const saveStatusLabel: Record<SaveStatus, string> = {
  Unsaved: 'unsaved changes',
  Saving: 'saving…',
  Saved: 'saved',
  Error: 'error saving',
}

const saveStatusDot: Record<SaveStatus, string> = {
  Unsaved: '',
  Saving: ' saving',
  Saved: ' saved',
  Error: ' error',
}

const editField = (field: DraftField) => (value: string) => Message.EditedField({ field, value })
export const editorView = (draft: Draft, h: HtmlBuilder<Message>): Html => {
  const isNew = Option.isNone(draft.maybeId)
  return h.keyed('div')(
    `editor-${draft.key}`,
    [h.Class('editor-pane')],
    [
      h.div(
        [h.Class('mobile-back')],
        [
          h.button(
            [h.Type('button'), h.Class('btn btn-ghost'), h.OnClick(Message.ClickedBack())],
            ['← Posts'],
          ),
        ],
      ),
      h.div(
        [h.Class('editor-content')],
        [
          h.div(
            [h.Class('meta-bar')],
            [
              h.label(
                [],
                [
                  h.span([h.Class('label-text')], ['Title']),
                  h.input([
                    h.Type('text'),
                    h.Class('title-input'),
                    h.Placeholder('Post title…'),
                    h.Value(draft.title),
                    h.OnInput(editField('title')),
                  ]),
                ],
              ),
              h.label(
                [],
                [
                  h.span([h.Class('label-text')], ['Date']),
                  h.input([h.Type('date'), h.Value(draft.date), h.OnInput(editField('date'))]),
                ],
              ),
              h.label(
                [],
                [
                  h.span([h.Class('label-text')], ['Layout']),
                  h.select(
                    [h.Value(draft.layout), h.OnChange(editField('layout'))],
                    Layout.literals.map((layout) =>
                      h.option([h.Value(layout), h.Selected(layout === draft.layout)], [layout]),
                    ),
                  ),
                ],
              ),
            ],
          ),
          h.div(
            [h.Class('meta-bar-row2')],
            [
              h.span([h.Class('label-text')], ['Tags']),
              h.input([
                h.Type('text'),
                h.Placeholder('comma separated: tech, writing, etc'),
                h.Value(draft.tags),
                h.OnInput(editField('tags')),
              ]),
            ],
          ),
          h.textarea(
            [
              h.Class('markdown-editor'),
              h.Placeholder('Write in markdown…'),
              h.Spellcheck(false),
              h.Value(draft.body),
              h.OnInput(editField('body')),
            ]),
          h.div(
            [h.Class('editor-footer')],
            [
              h.div(
                [h.Class('editor-footer-left')],
                [
                  h.button(
                    [
                      h.Type('button'),
                      h.Class('btn btn-primary'),
                      h.Disabled(draft.saveStatus === 'Saving'),
                      h.OnClick(Message.RequestedSave()),
                    ],
                    ['Save'],
                  ),
                  h.div(
                    [h.Class('status')],
                    [
                      h.span([h.Class(`status-dot${saveStatusDot[draft.saveStatus]}`)], []),
                      h.span([], [saveStatusLabel[draft.saveStatus]]),
                    ],
                  ),
                ],
              ),
              isNew
                ? h.empty
                : h.button(
                    [h.Type('button'), h.Class('btn btn-danger'), h.OnClick(Message.ClickedDelete())],
                    ['Delete'],
                  ),
            ],
          ),
        ],
      ),
    ],
  )
}

export const emptyEditorView = (h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Class('editor-pane')],
    [h.div([h.Class('empty-state')], ['select a post or create a new one'])],
  )
