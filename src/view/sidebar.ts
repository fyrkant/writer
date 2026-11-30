import { Option } from 'effect'
import type { Html, HtmlBuilder } from 'foldkit/html'

import { Message } from '../message'
import type { Model } from '../model'

export const sidebarView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const currentId = Option.flatMap(model.maybeDraft, (draft) => draft.maybeId)
  const count = model.posts.length
  return h.div(
    [h.Class('sidebar')],
    [
      h.div(
        [h.Class('sidebar-header')],
        [
          h.span([], [`${count} post${count === 1 ? '' : 's'}`]),
          h.button(
            [h.Type('button'), h.Class('btn btn-primary'), h.OnClick(Message.ClickedNewPost())],
            ['+ New'],
          ),
        ],
      ),
      h.div(
        [h.Class('posts-list')],
        model.isLoadingPosts
          ? [h.div([h.Class('empty-state list-placeholder')], [h.span([h.Class('spinner')], [])])]
          : count === 0
            ? [h.div([h.Class('empty-state list-placeholder')], ['no posts yet'])]
            : model.posts.map((post) => {
                const isActive = Option.contains(currentId, post.id)
                return h.keyed('button')(
                  post.id,
                  [
                    h.Type('button'),
                    h.Class(`post-item${isActive ? ' active' : ''}`),
                    h.OnClick(Message.ClickedPost({ id: post.id })),
                  ],
                  [
                    h.div([h.Class('post-item-title')], [post.title || 'Untitled']),
                    h.div(
                      [h.Class('post-item-meta')],
                      [
                        h.span([], [post.date]),
                        ...post.tags.slice(0, 2).map((tag) => h.span([h.Class('tag-pill')], [tag])),
                      ],
                    ),
                  ],
                )
              }),
      ),
    ],
  )
}
