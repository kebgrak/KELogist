# AGENTS.md

## Workspace structure

pnpm monorepo with two package groups:
- `lib/` — shared libraries (db, api-spec, api-zod, api-client-react)
- `artifacts/` — deployable apps (api-server, kebglogist frontend, mockup-sandbox)

Package names: `@workspace/*`

## Commands

```bash
# Typecheck (must run in order)
pnpm run typecheck:libs    # lib packages first (db → api-zod → api-client-react)
pnpm run typecheck         # full typecheck including artifacts

# Build
pnpm run build             # typecheck + build all packages

# Dev servers
pnpm --filter @workspace/api-server run dev   # API on port 8080
pnpm --filter @workspace/kebglogist run dev   # Frontend on port 25553

# Codegen (after changing openapi.yaml)
pnpm --filter @workspace/api-spec run codegen

# DB schema changes
pnpm --filter @workspace/db run push
```

## Critical order dependencies

1. After changing `lib/db/src/schema/` → run `pnpm run typecheck:libs` before typechecking leaf packages
2. After changing `lib/api-spec/openapi.yaml` → run codegen first, then typecheck
3. Multipart upload body schemas in OpenAPI must use `$ref` (never inline) — Orval generates `OperationIdPascalBody` Zod schemas that collide with inline type names

## Required env

- `DATABASE_URL` — Postgres connection string
- `SESSION_SECRET` — JWT signing key (required, server throws if missing)
- `CORS_ORIGIN` — Frontend URL for CORS (default: `http://localhost:25553`)

## Stack

- Node.js 24, TypeScript 5.9, pnpm workspaces
- Frontend: React 19.1 + Vite + Tailwind 4 + shadcn/ui + React Query + wouter
- API: Express 5 + JWT auth (jsonwebtoken + bcryptjs)
- DB: PostgreSQL 16 + Drizzle ORM
- Validation: Zod (zod/v4), drizzle-zod
- API codegen: Orval (OpenAPI → React Query hooks + Zod schemas)
- Build: esbuild (CJS bundle for API), Vite for frontend
- pnpm minimumReleaseAge: 1440 minutes (1 day) — do not disable

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (single source of truth)
- `lib/db/src/schema/` — DB schema files
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/api-server/src/middlewares/auth.ts` — JWT middleware
- `artifacts/kebglogist/src/` — React frontend

## Key conventions

- JWT stored in localStorage (`kebg_token`), sent as `Authorization: Bearer`
- File uploads use Multer `memoryStorage()` — no disk writes
- Material summary computed on-demand: orders → BOM → inventory
- Excel import supports English + Bulgarian column headers
- Default credentials: `admin` / `KeAdm26!`
