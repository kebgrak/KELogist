---
name: KeBgLogist fresh-clone setup
description: Steps needed after a fresh checkout/import before the app runs on Replit.
---

## Steps to get running on Replit

1. `pnpm install` — installs all workspace packages
2. `pnpm --filter @workspace/db run push` — applies DB schema (Replit's built-in PostgreSQL; DATABASE_URL is auto-managed)
3. Set secrets: `ADMIN_PASSWORD`, `LOGISTIC_PASSWORD`, `PURCHASING_PASSWORD` (SESSION_SECRET is also required but already present in most repls)
4. `pnpm --filter @workspace/scripts run seed-admin` — creates the three user accounts
5. Configure workflows with explicit env vars (the app throws at startup without them):
   - API Server: `PORT=8080 pnpm --filter @workspace/api-server run dev` (console, port 8080)
   - Frontend: `PORT=25553 BASE_PATH=/ pnpm --filter @workspace/kebglogist run dev` (webview, port 25553)

**Why:** The artifact.toml files exist in the repo but Replit's workflow system doesn't auto-register them on import. Workflows must be configured via `configureWorkflow` with PORT and BASE_PATH injected explicitly — the app throws if either is missing.

## Vite proxy
`artifacts/kebglogist/vite.config.ts` proxies `/api → http://127.0.0.1:8080` in dev. This was added during setup (not in the original repo) so that relative API calls from the frontend reach the Express server.

**How to apply:** After any fresh clone/import, verify this proxy block is present in the `server` section of vite.config.ts. If missing, add it.

## Known issues (not yet fixed)
- JWT tokens accepted via query params on export routes — leaks credentials into browser history/logs (see tech debt task)
- No automated tests for auth / import / export flows
