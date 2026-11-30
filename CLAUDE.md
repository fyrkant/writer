# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev               # Vite dev server: Foldkit frontend + Worker (local D1)
npm run build             # Typecheck + Vite build
npm run typecheck         # tsc -b (app, worker, tooling projects)
npm run lint              # Biome
npm run deploy            # Build, apply remote D1 migrations, wrangler deploy
npm run db:migrate:local  # Apply D1 migrations locally (needed before first `dev`)
npm run cf-typegen        # Regenerate worker-configuration.d.ts after wrangler.jsonc changes
npm test                  # Playwright e2e tests
```

## Testing

**Always run `npm run typecheck`, `npm run lint` and `npm test` to validate changes before committing.**

E2e tests live in `e2e/` and use Playwright with `page.route()` to mock all API calls — no real D1 or auth token needed. Note: later `page.route()` registrations take precedence, so register per-test overrides *after* `setupApiRoutes()`.

If the installed Playwright can't find its browser, point it at an existing Chromium with `PW_CHROMIUM_PATH=/path/to/chrome npm test`.

## Architecture

Blog editor + API, all Effect: Effect `HttpApi` on a Cloudflare Worker, D1 storage, Foldkit frontend.

**Shared (`shared/`)** — single source of truth for the wire contract:
- `Post.ts` — `Post`, `PostInput`, `PostId` (branded), `Layout` schemas
- `Api.ts` — `HttpApi` with `public` group (list/get) and `admin` group (auth, CRUD, build) guarded by the `Authorization` bearer middleware; tagged errors carry HTTP status

**Worker (`worker/`)**:
- `index.ts` — builds handler layers, serves via `HttpRouter.toWebHandler`; also `/api/docs` (Scalar) and `/api/openapi.json`
- `Posts.ts` — `Posts` service over `SqlClient` (D1). Tags stored as JSON text. Columns snake_case, mapped to camelCase by the D1 client transforms
- `Authorization.ts` — constant-time bearer token check against `AUTH_TOKEN`
- `Env.ts` — `Settings` service reading bindings from `cloudflare:workers`

**Frontend (`src/`)** — Foldkit (Elm architecture):
- `main.ts` — wires the program together: `init` plus re-exports for `entry.ts`
- `model.ts` — Model schema (`Draft`, `Toast`, statuses, `NavigationTarget`) and `initialModel`
- `message.ts` — the `Message` union (fact-named: `Clicked*`, `Succeeded*`, `Failed*`, …)
- `update.ts` — exhaustive `update` plus helpers (toasts, dirty-guard navigation, logout on 401)
- `command.ts` — all side effects as Commands: API calls, localStorage, `confirm()`, focus, toast timers
- `subscription.ts` — Ctrl/Cmd+S save shortcut
- `draft.ts` — pure Post ⇄ Draft conversions
- `flags.ts` — token loaded from localStorage (`blog_token`) at boot
- `view/` — `index.ts` (layout) + `login`, `topbar`, `sidebar`, `editor`, `toast`
- `api.ts` — `withClient(token, f)` derives a typed `HttpApiClient` from `shared/Api.ts`
- `constant.ts` — storage key, toast duration
- `entry.ts` — boots the runtime
- `styles.css` — all styling

**Storage** — D1 database `writer` (binding `DB`); migrations in `migrations/`.

**Secrets** (`wrangler secret put`; locally in `.dev.vars`):
- `AUTH_TOKEN` — bearer token for write endpoints
- `NETLIFY_BUILD_HOOK` — webhook URL hit by `POST /api/build`
