# blog.editor

Editor + API backing my blog. Runs entirely on Cloudflare Workers.

## Stack

- **Backend** — [Effect](https://effect.website) `HttpApi` on a Cloudflare Worker
- **Storage** — Cloudflare D1 (SQLite), via `@effect/sql-d1`
- **Frontend** — [Foldkit](https://foldkit.dev) (Elm architecture on Effect)
- **Shared contract** — `shared/Api.ts` defines the API once; the Worker implements it and the frontend derives a typed client from it
- **Auth** — Bearer token (single shared secret)
- **Lint / tests** — Biome, Playwright e2e

## Layout

```
shared/      Post schema + HttpApi definition (used by both sides)
worker/      Worker entry, Posts repository (D1), auth middleware
src/         Foldkit app: main.ts (model/update/view), api.ts (typed client)
migrations/  D1 SQL migrations
e2e/         Playwright tests (API mocked with page.route)
```

## Getting started

```bash
npm install
cp .dev.vars.example .dev.vars     # AUTH_TOKEN=dev-token
npm run db:migrate:local
npm run dev
```

Open http://localhost:5173 and log in with your `AUTH_TOKEN`.
API docs: http://localhost:5173/api/docs (OpenAPI at `/api/openapi.json`).

## First deploy

```bash
npx wrangler d1 create writer          # copy database_id into wrangler.jsonc
npx wrangler secret put AUTH_TOKEN
npx wrangler secret put NETLIFY_BUILD_HOOK
npm run deploy                          # build, apply remote migrations, deploy
```

## Commands

| Command | Description |
|---|---|
| `npm run dev` | Vite dev server (frontend + Worker with local D1) |
| `npm run build` | Typecheck + Vite build |
| `npm run typecheck` | `tsc -b` across app, worker and tooling |
| `npm run lint` | Biome |
| `npm run deploy` | Build, migrate remote D1, deploy |
| `npm run db:migrate:local` / `:remote` | Apply D1 migrations |
| `npm test` | Playwright e2e |

## API

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/posts` | — | List posts (newest first) |
| GET | `/api/posts/:id` | — | Get one post |
| GET | `/api/auth` | ✓ | Verify token |
| POST | `/api/posts` | ✓ | Create post |
| PUT | `/api/posts/:id` | ✓ | Update post |
| DELETE | `/api/posts/:id` | ✓ | Delete post |
| POST | `/api/build` | ✓ | Trigger Netlify build hook |
