# KeBgLogist

A full-stack production order and materials management system for manufacturing companies. Handles weekly MRP (Material Requirements Planning) cycles — from importing warehouse stock and orders to computing exact material shortages and exporting summary reports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/kebglogist run dev` — run the frontend (port 25553)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm run test` — run the API integration test suite (vitest)
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — JWT signing key

## Default credentials

- Usernames: `admin`, `logistic`, `purchasing`
- Passwords: stored in the `ADMIN_PASSWORD`, `LOGISTIC_PASSWORD`, `PURCHASING_PASSWORD` Secrets — never write the actual values in this file or in code. To (re)seed/reset users with the current secret values, run `pnpm --filter @workspace/scripts run seed-admin`.
- There is no username field on login — the password alone identifies the user, and the backend derives the account (and its role) from which password matched.

## Roles & permissions

There is no `role` DB column — role is literally the username, both in the JWT payload and in frontend checks (`role === "admin" | "logistic" | "purchasing"`).

- **admin** — full access to everything, including Users/Settings. Reserved/Secrets-only account: its password can never be changed in-app (`/auth/change-password` and `/admin/users/:id/password` both reject with 403 if the target is `admin`). The Settings page only shows an informational card for this reason.
- **logistic** — sees and can operate all operational menus (Dashboard, Materials, Products, Weekly Cycles, Summary). Can only *view* "Purchasing отговор" in the week Summary — cannot submit/edit it (enforced both by hiding edit UI and by `requireRole("admin","purchasing")` on the purchasing-responses write routes).
- **purchasing** — sees only Dashboard + Weekly Cycles (which links into Summary). Cannot manage inventory imports, orders, or materials/products (frontend hides those controls; backend blocks with `requireRole("admin","logistic")` on materials/products/bom/orders/inventory routes and `POST /weeks`). Can only give/edit "Purchasing отговор".
- Users/Settings menus are admin-only in the sidebar and route guard (`app-layout.tsx` ALLOWED_PATHS).

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind + shadcn/ui + React Query + wouter
- API: Express 5 + JWT auth (jsonwebtoken + bcryptjs)
- DB: PostgreSQL + Drizzle ORM
- File handling: Multer (upload) + XLSX (Excel import/export)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (single source of truth)
- `lib/db/src/schema/` — DB schema files (users, materials, products, bom_entries, weeks, orders, inventory_items)
- `artifacts/api-server/src/routes/` — Express route handlers (auth, materials, products, bom, weeks, orders, inventory, summary)
- `artifacts/api-server/src/middlewares/auth.ts` — JWT auth middleware + token signing
- `artifacts/kebglogist/src/` — React frontend

## Architecture decisions

- JWT stored in localStorage (key: `kebg_token`), sent as `Authorization: Bearer` header
- PostgreSQL used instead of MongoDB — Replit provides PostgreSQL natively; functionality is identical
- All file uploads processed in-memory with Multer's `memoryStorage()` — no disk writes needed
- Material summary is computed on-demand by joining orders → BOM → inventory
- Excel import uses flexible column name matching (English + Bulgarian column headers)

## Product

- **Materials** — import part numbers from Excel or manage manually (CRUD)
- **Products (Изделия)** — each product has a Bill of Materials (BOM), importable from Excel
- **Weekly processing** — every Monday: import warehouse inventory (File 5) + production orders (File 1B), add urgent/future orders manually
- **Summary table** — computed material requirements vs. stock, with color-coded differences (green = OK, red = shortage)
- **Excel export** — download the summary as a formatted .xlsx file

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Tests

Integration tests live in `artifacts/api-server/src/test/`. Run with `pnpm run test` from the workspace root.

- `auth.test.ts` — login for all 3 roles, bad/missing password, query-param token rejection, bearer header acceptance
- `imports.test.ts` — inventory + orders import: auth errors, missing file/weekId, role restrictions
- `export.test.ts` — summary export: auth, 404 on nonexistent week, 200+xlsx on valid week

Tests require `ADMIN_PASSWORD`, `LOGISTIC_PASSWORD`, `PURCHASING_PASSWORD`, and `SESSION_SECRET` to be set (they are, as Replit Secrets).

## Security

- Auth is header-only: `Authorization: Bearer <token>`. Query-param tokens (`?token=...`) are rejected with 401.
- Export buttons (Materials, Products, Summary) use `fetch()` with an `Authorization` header — tokens are never exposed in URLs, browser history, or server logs.

## Gotchas

- After changing `lib/db/src/schema/`, always run `pnpm run typecheck:libs` before typechecking leaf packages — stale declarations cause false TS2305 errors
- After changing `lib/api-spec/openapi.yaml`, always run codegen before anything else
- Multipart upload body schemas in OpenAPI must use `$ref` to entity-named components (never inline) — Orval generates `<OperationIdPascal>Body` Zod schemas that collide with inline type names, causing TS2308

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
