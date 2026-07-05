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
