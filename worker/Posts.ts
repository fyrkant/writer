import { Context, DateTime, Effect, Layer, Option, Schema } from 'effect'
import { SqlClient, SqlSchema } from 'effect/sql'

import { PostNotFound } from '../shared/Api'
import { Post, PostId, type PostInput } from '../shared/Post'

/** Row shape: tags are stored as a JSON string. */
const PostRow = Schema.Struct({
  ...Post.fields,
  tags: Schema.fromJsonString(Post.fields.tags),
})

export class Posts extends Context.Service<
  Posts,
  {
    readonly list: Effect.Effect<ReadonlyArray<Post>>
    readonly get: (id: PostId) => Effect.Effect<Post, PostNotFound>
    readonly create: (input: PostInput) => Effect.Effect<Post>
    readonly update: (id: PostId, input: PostInput) => Effect.Effect<Post, PostNotFound>
    readonly remove: (id: PostId) => Effect.Effect<void, PostNotFound>
  }
>()('writer/Posts') {
  static readonly layer = Layer.effect(
    Posts,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient

      const findAll = SqlSchema.findAll({
        Request: Schema.Void,
        Result: PostRow,
        execute: () => sql`SELECT * FROM posts ORDER BY date DESC, created_at DESC`,
      })

      const findById = SqlSchema.findOneOption({
        Request: PostId,
        Result: PostRow,
        execute: (id) => sql`SELECT * FROM posts WHERE id = ${id}`,
      })

      const toRow = (input: PostInput) => ({
        title: input.title,
        date: input.date,
        tags: JSON.stringify(input.tags),
        layout: input.layout,
        body: input.body,
      })

      const now = DateTime.now.pipe(Effect.map(DateTime.formatIso))

      const get = Effect.fn('Posts.get')(function* (id: PostId) {
        const maybePost = yield* Effect.orDie(findById(id))
        return yield* Option.match(maybePost, {
          onNone: () => Effect.fail(new PostNotFound({ id })),
          onSome: Effect.succeed,
        })
      })

      const create = Effect.fn('Posts.create')(function* (input: PostInput) {
        const id = PostId.make(crypto.randomUUID())
        const timestamp = yield* now
        yield* sql`INSERT INTO posts ${sql.insert({
          id,
          ...toRow(input),
          createdAt: timestamp,
          updatedAt: timestamp,
        })}`.pipe(Effect.orDie)
        return yield* Effect.orDie(get(id))
      })

      const update = Effect.fn('Posts.update')(function* (id: PostId, input: PostInput) {
        yield* get(id)
        const timestamp = yield* now
        yield* sql`UPDATE posts SET ${sql.update({
          ...toRow(input),
          updatedAt: timestamp,
        })} WHERE id = ${id}`.pipe(Effect.orDie)
        return yield* get(id)
      })

      const remove = Effect.fn('Posts.remove')(function* (id: PostId) {
        yield* get(id)
        yield* sql`DELETE FROM posts WHERE id = ${id}`.pipe(Effect.orDie)
      })

      return Posts.of({
        list: Effect.orDie(findAll()).pipe(Effect.withSpan('Posts.list')),
        get,
        create,
        update,
        remove,
      })
    }),
  )
}
