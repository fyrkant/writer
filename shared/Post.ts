import { Schema } from 'effect'

export const PostId = Schema.String.pipe(Schema.brand('PostId'))
export type PostId = typeof PostId.Type

export const Layout = Schema.Literals(['post', 'page', 'note'])
export type Layout = typeof Layout.Type

/** Fields the client controls when creating or updating a post. */
export const PostInput = Schema.Struct({
  title: Schema.String,
  /** Publication date, `YYYY-MM-DD`. */
  date: Schema.String,
  tags: Schema.Array(Schema.String),
  layout: Layout,
  /** Markdown body. */
  body: Schema.String,
})
export type PostInput = typeof PostInput.Type

export const Post = Schema.Struct({
  id: PostId,
  ...PostInput.fields,
  createdAt: Schema.String,
  updatedAt: Schema.String,
})
export type Post = typeof Post.Type
