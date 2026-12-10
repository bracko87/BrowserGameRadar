# Browser Game Radar – Neon migration rehearsal

The existing live D1 site remains untouched. This branch is not production-ready. Never merge or deploy it until the application backend has been converted, the test matrix passes, and the owner approves. Neon project weathered-mode-92374827: development br-shy-night-bhnu6e4g, production br-little-cake-bh4lkz9n. The 44-table PostgreSQL schema is installed only in development.

## Private backup import (Windows CMD)

From the original checkout:
    git fetch origin migration/neon-postgres
    git worktree add ..\browser-game-radar-neon origin/migration/neon-postgres
    cd ..\browser-game-radar-neon
    mkdir .wrangler\neon-import
    npm install --prefix .wrangler\neon-import --no-save --ignore-scripts --package-lock=false --no-audit --no-fund pg@8.23.1

In Neon, select Browser Game Radar > Connect > development > neondb. Disable pooling if available. Copy the connection string privately. Never paste it in chat, in GitHub or in CMD command-line arguments. The script accepts the development host only and prompts without echo.

    node scripts\neon-import-d1.mjs "%USERPROFILE%\Desktop\BGR-migration-backup.sql"

For source-only audit append --audit-only (no Neon connection needed). A successful import requires every target application table to be empty and every source table and column to match the target. An old production schema must be reconciled explicitly, not silently ignored. SQLite restore is in memory; historical triggers are omitted during replay. The importer keeps PostgreSQL foreign keys active, inserts dependency-first, temporarily disables user triggers to avoid duplicating historical counters, verifies every table by row count and canonical content hash, restarts identity counters and reenables triggers before committing. A failure before commit rolls back. No live D1 writes or Netlify builds are performed. The original backup stays on the owner's desktop, outside the repo. Development data is private; never expose it publicly or enable live email or OAuth side effects from localhost. Do not retry a successful import over nonempty tables.

## Remaining work

- Verify snapshot counts and trigger state directly in Neon.
- Port SQL runtime queries and D1 binding semantics to PostgreSQL, including changes/row count, parameter binding, atomic batches, case-insensitive lookup, date functions, BLOB handling and concurrent vote limits.
- Route localhost and Netlify through the same backend source and separate dev/live PostgreSQL endpoints. Test email and OAuth in safe development mode; preserve production authentication configuration.
- Test schema and application behaviour with representative cases, including all unresolved website changes and all 26 migrated D1 schema revisions.
- Before approved production cutover, take a fresh consistent D1 backup with writes quiesced, verify migration into a clean production target, verify counts and hashes, switch only once; keep old live system recoverable. This rehearsal snapshot is not the final cutover snapshot.

## Adapter milestone (development only)

`server/postgres-d1.mjs` now implements the used prepared-statement methods and transaction batches with a PostgreSQL pool, including numbered placeholders, parameter binding, bigint/numeric results, binary media and affected row counts. It is not wired into the live application. The SQL dialect still requires a separate port, and concurrency semantics must be tested before cutover.

From the separate migration checkout:

    node --test test/postgres-d1.test.mjs
    node scripts/neon-adapter-smoke.mjs

The second command reads the development-only connection string from the clipboard when Enter is pressed. It uses the already-installed private pg dependency and only reads application rows and writes session-local temporary tables. Never paste passwords into chat or console. Expect ADAPTER SMOKE PASS. No deployment occurs.
