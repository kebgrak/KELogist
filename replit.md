# KeBgLogist

A full-stack production order and materials management system for manufacturing companies. Handles weekly MRP (Material Requirements Planning) cycles — from importing warehouse stock and orders to computing exact material shortages and exporting summary reports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/kebglogist run dev` — run the frontend (port 25553)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — JWT signing key

## Default credentials

- Username: `admin`
- Password: stored in the `ADMIN_PASSWORD` Secret — never write the actual value in this file or in code. To (re)seed/reset the admin user with the current value of that secret, run `pnpm --filter @workspace/scripts run seed-admin`.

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

## Gotchas

- After changing `lib/db/src/schema/`, always run `pnpm run typecheck:libs` before typechecking leaf packages — stale declarations cause false TS2305 errors
- After changing `lib/api-spec/openapi.yaml`, always run codegen before anything else
- Multipart upload body schemas in OpenAPI must use `$ref` to entity-named components (never inline) — Orval generates `<OperationIdPascal>Body` Zod schemas that collide with inline type names, causing TS2308

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
