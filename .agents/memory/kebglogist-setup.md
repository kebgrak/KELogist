---
name: KeBgLogist fresh-clone setup
description: Steps needed to get the KeBgLogist app running after a fresh checkout/import (empty node_modules, empty DB).
---

On a fresh environment (e.g. after import or clone), the workspace had no workflows configured and the database had no rows, causing login to fail even though the app code was correct.

Required steps, in order:
1. `pnpm install` at the repo root (per-package `node_modules/.bin` binaries like `vite`/`esbuild` don't exist until this runs — workflows started before install finishes will fail with "command not found" and just need a restart afterward, not a code fix).
2. `pnpm --filter db run push` to sync the Drizzle schema to Postgres.
3. Seed the `users` table — it starts empty, so the documented default login (admin / password in replit.md) will 401 until a matching bcrypt-hashed row exists. Insert manually via psql if no seed script exists in the repo.

**Why:** The app has three services (frontend, API, mockup-sandbox canvas) each needing their own workflow; a failing workflow or empty DB looks like an app bug but is actually an environment-bootstrap gap.
**How to apply:** When asked to "debug and run the app" on a project with no workflows yet, check install state and DB row counts before digging into application code.

## Admin password must live in Secrets, not in replit.md

Never write the actual admin/login password in replit.md or any committed file — it's a plaintext credential in git history that anyone with repo access can read. Store it as the `ADMIN_PASSWORD` Secret and seed/reset the DB row via `pnpm --filter @workspace/scripts run seed-admin` (`scripts/src/seed-admin.ts`), which bcrypt-hashes the secret's value into the `users` table.

**Why:** A user caught this after the password was documented in plaintext during initial setup — replit.md is committed alongside the code, so the credential was exposed the moment it was written down.
**How to apply:** When seeding or documenting any application login credential (not just this project's), default to Secrets + a seed script reading `process.env.<NAME>`, and only ever describe *where* the secret lives in docs, never its value.
