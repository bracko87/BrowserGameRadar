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

## Application SQL compatibility milestone

The shared catalogue and account modules retain compatibility with the original D1 runtime while the optional Node adapter translation layer handles the reviewed SQLite expressions (UTC dates, keyword matching, conflict handling, period casts, JSON arrays and platform aggregation). The migration branch is still not wired into the production or localhost request pipeline. No deployment should be attempted.

Verification in Neon development: 28 captured catalogue/ranking/profile/homepage SELECT queries executed in a read-only transaction with controlled literal test parameters; 177 additional statements from the backend were accepted by PREPARE in read-only transactions, including 23 concatenated SQL templates. PREPARE is not an execution or behavioural test of writes. Seven compatibility checks passed in an isolated JavaScript harness; all 17 adapter/SQL Node tests and the read-only pg smoke passed on the owner's machine.

Run these separately in the migration worktree:

    node --test test/postgres-d1.test.mjs test/postgres-application-sql.test.mjs
    node scripts/neon-application-sql-smoke.mjs

The smoke test uses the development-only connection from the Windows clipboard and opens a read-only PostgreSQL session. It tests the real driver and shared TypeScript catalogue functions. It does not create editorial picks or change existing application records. Remaining: dynamically assembled queries not yet covered, transaction/concurrency parity, full write workflow tests, Node/Netlify runtime wiring, localhost and production parity, scheduled tasks, cutover rehearsal, and explicit owner approval.

## Netlify in-process backend (9.3)

The existing Netlify gateway remains responsible for origin checks, owner sessions, credential preflight, cookie filtering, uploads and redirects. Its future default entry invokes the same shared backend handler in process through server/neon-runtime.mjs, with the PostgreSQL adapter and SQL compatibility layer. There is no HTTP fallback to the old Worker. The historical API hostname is solely an internal Request identity in this mode. The production-only pool is lazy, pins the production endpoint, enforces TLS, and refuses use unless BGR_NEON_CUTOVER=approved. Do not set that flag or the production URI now. The existing hosted production build guard is unchanged.

The production dependency pg is pinned to 8.23.1; esbuild 0.28.2 is pinned as a development dependency. The owner regenerated package-lock.json via npm install; the verified file is committed as e755d7c. Existing package versions remain unchanged. Do not publish from this branch. Run in the migration checkout:

    npm install --no-audit --no-fund
    node --test test/netlify-gateway.test.mjs test/neon-runtime.test.mjs test/postgres-d1.test.mjs test/postgres-application-sql.test.mjs
    node scripts/neon-netlify-smoke.mjs

The smoke test bundles the Netlify entry and shared handler, uses only the existing development connection (clipboard), enforces a read-only database session, and blocks all mail/OAuth provider traffic. It verifies public routes, owner login and dashboard, cross-origin rejection and unsigned voting. The homepage is intentionally omitted because it can create a daily editorial pick. Actual Netlify hosting/packaging, writable localhost, provider credentials, scheduled daily points, full SQL write and concurrency tests, and cutover remain pending. No production service or database was changed.

## Localhost with Neon development (9.4)

Owner's Node tests passed 35/35, including all 18 gateway/runtime tests. The Netlify integration smoke passed 28 routes and security checks with no real provider calls. The uploaded lockfile was committed and verified against the Git blob (Windows CRLF normalized to LF).

An explicit `npm run dev:neon` command now uses the same Node gateway, shared backend and PostgreSQL adapter as the planned Netlify runtime. The Windows clipboard connection is pinned to Neon development. It does not import, migrate or seed the database. It starts only on loopback port 8787, isolates cookies from legacy D1, uses a random local signing key each run, and captures test email in memory at /__dev-mail. Google sign-in is deliberately disabled in local mode; no real mail or OAuth provider calls are made. Automated five-minute local monitoring is disabled in this mode to avoid unnecessary Neon compute usage. The old `npm run dev` remains available for legacy D1 tests until acceptance. Do not use actual customer accounts for write tests. The homepage may create today's editorial pick and interactive edits affect development only. No production deployment is authorized.

    git fetch origin migration/neon-postgres
    git checkout --detach origin/migration/neon-postgres
    npm run dev:neon

Copy the development URI when prompted and press Enter. Wait for NEON LOCAL READY and open http://127.0.0.1:8787/. Ctrl+C closes the local server and pool. If port 8787 is already in use, stop the prior local server first. Runtime startup and write workflows still require real local verification; cutover lock and production build guard remain unchanged.

## Scheduled daily platform points (9.6)

Netlify function daily-points uses inline config schedule "5 0 * * *" (UTC), invokes the existing awardPlatformPoints routine and the existing PostgreSQL trigger, and has no public HTTP route. It fails closed unless the Neon cutover and the separate BGR_NEON_DAILY_POINTS=enabled flag are set and the function belongs to the currently published deploy. To preserve no-backfill behavior, execution is allowed only from 00:05 through 00:59 UTC; late invocations outside that window do not award points. Database uniqueness prevents repeat awards for the same UTC day. The old Cloudflare schedule remains untouched. At the final cutover, coordinate the last D1 award, fresh database snapshot, shutdown of the old writer and scheduler, and activation of the new scheduler; never activate both writers.

Five isolated JS logic checks passed; the actual Node tests and bundling remain to be verified locally. Read-only Neon inspection confirmed the development trigger is enabled, 2 historical runs, 9 point records and 4 genuine vote records remain, and the production branch still contains zero public tables. No scheduled job was executed on production. Legacy release and Cloudflare deploy commands on this migration branch now fail closed before any deployment; the existing main branch is not changed. The new one-step manual Netlify release procedure will need explicit acceptance after local testing and cutover preparation.

    npm run test:daily-points
    node scripts/neon-netlify-smoke.mjs

The second command is optional if the prior read-only route verification passed, but must be run before release to verify bundling of both functions. Do not set the activation flags yet.

## Guest voting and voting page — December 11

The original 44-table D1 import remains the baseline. Apply migrations-neon/05-guest-voting.sql **after** the original snapshot import on any target database, before running the new backend. The migration is applied to Neon development only. It adds two tables, combined public voting views, and atomic PostgreSQL guest/account ballot functions. Never deploy the new application against a database missing these objects.

Local `npm run dev:neon` enables guest voting with a development-only signing key and uses the loopback connection address supplied by the local HTTP server. The future production Netlify gateway reads the platform-provided context.ip, not caller-supplied forwarding headers. Keep BGR_GUEST_VOTING disabled in production until explicit acceptance and cutover. Enable it only once the migration has been applied; use a stable server-only signing key (BGR_GUEST_VOTE_KEY or the existing gateway key). No production flag or credentials have been changed.

One guest ballot per UTC day across the entire portal, enforced by unique daily browser and network keys. IPv4-mapped IPv6 is canonicalized; native IPv6 uses /64. A shared network can use one guest vote; verified accounts on distinct browsers retain individual account limits. The same browser cannot vote once as guest and again as a verified member. This is a practical anti-abuse control, not proof of unique humans. The cookie is signed, short-lived, and separate from optional analytics. No raw IP is stored by the application; HMAC keys are day-scoped and removed on subsequent voting and scheduled daily cleanup. Guest events retain game/date, and public totals and ranking periods combine guest and member ballots without modifying the original member ledger. Annual awards continue to use verified member ballots only. The privacy notice has been updated; confirm the legal basis, cookie handling and hosting log retention before production activation.

Database verification: real Neon development function tests within a deliberately rolled-back subtransaction passed first vote, same browser on another network, same network with another browser, expired day, ineligible game, independent guest, guest-to-member and member-to-guest browser guards, member account daily guard, and combined public totals and period view. All fixture ballots, keys and the temporary account were rolled back: 0 guest ballots, 0 guest daily keys, 4 original member events and 4 original accounts remained. Identity sequence values may advance during rollback. Concurrent HTTP requests, real Netlify context, browser rendering and local HTTP acceptance still need testing.

Local acceptance commands:

    git fetch origin migration/neon-postgres
    git checkout --detach origin/migration/neon-postgres
    node --test test/guest-voting-gateway.test.mjs test/netlify-gateway.test.mjs test/neon-runtime.test.mjs
    npm run dev:neon

Open /vote/propeloton-manager or /vote/tennis-legacy-rise-to-glory while logged out, explicitly cast a vote, check success, refresh and check duplicate rejection, check another game and an incognito browser on the same local network. Local votes change only the development database. The old site, original Cloudflare backend and production database have not been changed.
