import { Option, String } from 'effect'

import type { Post, PostInput } from '../shared/Post'
import type { Draft } from './model'

/** Pure helpers for converting between posts and the editable draft. */

export const draftFromPost = (post: Post, key: number): Draft => ({
  maybeId: Option.some(post.id),
  key,
  title: post.title,
  date: post.date,
  layout: post.layout,
  tags: post.tags.join(', '),
  body: post.body,
  saveStatus: 'Saved',
  isDirty: false,
})

export const parseTags = (raw: string): ReadonlyArray<string> =>
  raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(String.isNonEmpty)

export const draftToInput = (draft: Draft): PostInput => ({
  title: draft.title,
  date: draft.date,
  layout: draft.layout,
  tags: parseTags(draft.tags),
  body: draft.body,
})
