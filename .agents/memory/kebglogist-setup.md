---
name: KeBgLogist fresh-clone setup
description: Steps needed after a fresh checkout/import before the app runs on Replit, plus security and test notes.
---

## Steps to get running on Replit

1. `pnpm install`
2. `pnpm --filter @workspace/db run push` — applies schema (DATABASE_URL is auto-managed by Replit)
3. Set secrets: `ADMIN_PASSWORD`, `LOGISTIC_PASSWORD`, `PURCHASING_PASSWORD` (SESSION_SECRET also required)
4. `pnpm --filter @workspace/scripts run seed-admin` — creates the three users
5. Workflows need explicit env vars (app throws without them):
   - API Server: `PORT=8080 pnpm --filter @workspace/api-server run dev` (console, port 8080)
   - Frontend: `PORT=25553 BASE_PATH=/ pnpm --filter @workspace/kebglogist run dev` (webview, port 25553)

**Why:** artifact.toml files exist in repo but Replit doesn't auto-register them on import. Once registered via Replit UI the managed workflow names are `artifacts/api-server: API Server` and `artifacts/kebglogist: web`.

## Vite proxy (added during setup)

`artifacts/kebglogist/vite.config.ts` proxies `/api → http://127.0.0.1:8080` in dev. If missing after a fresh clone, add it to the `server` block.

## Auth security

- `requireAuth` middleware in `artifacts/api-server/src/middlewares/auth.ts` accepts **only** `Authorization: Bearer` — query-param tokens are not accepted.
- All three export endpoints (materials, products, summary) use `fetch()` + header, not `<a href="?token=...">` links.

## Test suite

- Framework: Vitest + Supertest in `artifacts/api-server/src/test/`
- Run: `pnpm run test` from workspace root
- 19 tests covering: auth (all roles, bad password, query-param rejection, bearer acceptance), imports (auth/validation errors, role restrictions), export (auth, 404, 200+xlsx)
- Tests need the three role passwords set as secrets and a live DATABASE_URL.
- `export.test.ts` creates a throwaway week (`__vitest-summary-export__`) and deletes it in `afterAll`.

## Pre-existing TS issues fixed

- `req.params.*` typed `string | string[]` in Express 5 — wrapped with `String()` cast where `parseInt` was called directly
- Frontend hooks passed `{ enabled: bool }` without `queryKey` to Orval-generated hooks — cast with `as any` (runtime is fine, internal queryKey generation handles it)
- `SummaryRow` type lacks `stock5`, `stock1b`, `partOf` fields — UI cells show "—" as placeholder
- `week-detail.tsx`: `useGetWeek` call moved above `isActiveWeek` declaration to fix use-before-declaration
