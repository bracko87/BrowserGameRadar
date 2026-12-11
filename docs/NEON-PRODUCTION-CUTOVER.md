# One-time Neon production cutover (manual owner release)

**Do not publish the migration branch using the old release:production command or a hosted Git build.** The current live site is still using D1. The original Cloudflare deployment and database must be retained for recovery. No automatic deployments are enabled by this procedure.

## 1. Prepare without downtime

Stop the local dev server, fetch the branch, checkout the latest detached revision and run npm ci only if dependencies need reinstalling. The root lockfile is already committed.

    git fetch origin migration/neon-postgres
    git checkout --detach origin/migration/neon-postgres
    npm run prepare:neon

This runs TypeScript checks, targeted adapter/gateway/security/scheduler/cutover unit tests, esbuild and actual Netlify CLI local function packaging, verifies the exact existing Netlify site and performs a maintenance Worker dry run. It records the checked commit locally. It does NOT deploy, freeze, export, or import. Resolve all failures before continuing. The original 44-table, 14-trigger Neon production schema was created and verified empty on December 11. The fresh production data has not been imported. The development database is not a production source.

## 2. Configure existing Netlify site (production Functions scope only)

Use the existing BrowserGameRadar project, not a new site. Keep automatic Git builds stopped. Set the following in Netlify project environment variables, production context and Functions scope (where scopes are available).

- BGR_NEON_DATABASE_URL: actual **production** Neon URI, preferably pooled for functions; endpoint ep-square-hall-bhib0clw. Never development URI. Rotate any previously exposed password first.
- BGR_GATEWAY_KEY: preserve the exact existing gateway/Worker signing key. Do not generate a different one; signed verification links depend on it.
- BGR_OWNER_PASSWORD and BGR_ADMIN_EMAIL: preserve the existing real production administrator credentials, not synthetic localhost credentials.
- BGR_MAIL_PROVIDER=brevo (the previously selected production provider).
- BGR_BREVO_API_KEY: existing real Brevo API key; enter privately, or create a replacement key in Brevo if the original is unavailable. Do not print it.
- BGR_MAIL_FROM=noreply@browsergameradar.com
- BGR_SUPPORT_EMAIL=support@browsergameradar.com
- BGR_PUBLIC_INTAKE=enabled
- BGR_ACCOUNTS_LIVE=enabled
- BGR_NEON_CUTOVER=approved
- BGR_GUEST_VOTING=enabled
- BGR_NEON_DAILY_POINTS=enabled
- BGR_GOOGLE_CLIENT_ID and BGR_GOOGLE_CLIENT_SECRET only if the existing Google integration was configured. Preserve both if present.
- BGR_VISITOR_ANALYTICS: preserve existing opt-in choice. No need to enable analytics for guest voting.
- Optional BGR_GUEST_VOTE_KEY: separate stable secret if desired. Otherwise the server-only gateway key is used. Do not change the secret during a UTC voting day.
- Do not use any localhost or rehearsal credentials. Do not put secret values in Git, CMD command arguments, screenshots, or chat.

These flags are for the forthcoming new release, not a request to redeploy now. Verify actual secrets privately; the script only reads nonsecret settings.

    npm run prepare:neon -- --check-config

## 3. One-time write freeze and fresh snapshot (requires downtime)

Only after the previous checks pass, schedule a short maintenance window. Check in Cloudflare that no other Worker, scheduled trigger or external automation writes to the production D1 database. In particular inspect the historical browser-game-radar Worker and its bindings/routes. Record the current production Worker version ID, current Netlify deploy ID, original Worker settings and 00:05 UTC cron. Do not delete the D1 database or revoke old credentials.

    npx wrangler deployments list --env netlify_backend

The following command deliberately puts the old API into maintenance. The prepared config targets only browser-game-radar-backend, retains its api.browsergameradar.com custom domain and supplies an empty cron list. The maintenance code has no D1 access and its scheduled handler is a no-op.

    npx wrangler deploy --config wrangler.cutover.json --keep-vars
    curl -I https://api.browsergameradar.com/health

Require HTTP 503 and X-BGR-Cutover: d1-frozen-v1. Verify the Cloudflare trigger is removed, old requests have drained and no other writer remains. If the freeze cannot be verified, do not export. The old live site's dynamic routes will be unavailable during migration.

    npx wrangler d1 export browser-game-radar-prod --remote --env netlify_backend --output "%USERPROFILE%\Desktop\BGR-production-final.sql"

Keep the SQL file private; it contains private account information. Export a fresh file, not the old rehearsal file. The importer refuses a file older than 30 minutes and checks the freeze marker before and after the import. The maintenance Worker never accesses D1.

## 4. Import exactly once

    node scripts\neon-import-d1.mjs "%USERPROFILE%\Desktop\BGR-production-final.sql" --production --clipboard --confirm-frozen-production

Open the production branch in Neon, turn off pooling for the copy, copy its full URI (do not paste into CMD), return to CMD and press Enter. The script checks the exact production endpoint, source integrity, all 44 table and column definitions and empty target, then imports in a transaction with foreign keys maintained. It verifies all source/target row hashes and counts, resets sequences, reenables triggers, and applies 05-guest-voting.sql in the same transaction. It creates a private local receipt in .wrangler. Require IMPORT SUCCESS. The resulting target has 46 base tables and 14 original triggers; guest tables start empty.

If a failure occurs, do not overwrite data or attempt an automatic retry after uncertain commit. Inspect actual Neon counts first. Do not copy the development database. Do not reopen D1 if new Neon writes may already exist.

## 5. Manual publish

    npm run release:neon -- --confirm-publish

This checks the exact preflight commit, original D1 freeze, existing Netlify project, production function flags, production Neon endpoint and snapshot row counts. Copy the production URI again if prompted. It then uses the existing Netlify project and publishes the website plus both functions in one production deploy. It verifies live health, matching release hashes and public routes including both guest-voting landing pages. No automatic rollback or further Cloudflare deployment is attempted.

## 6. Production acceptance and recovery

Confirm administrator access, registration/email with Brevo, catalogue, news, images, approvals, actual release dates, and the two public guest-voting pages. A genuine manually submitted production vote counts; refreshing or reopening another game in the same browser/network must not add another. Avoid artificial votes. Confirm the scheduled function appears as Scheduled in Netlify and the old Cloudflare cron remains disabled. Guest voting limits are pseudonymous and not proof of unique humans. Review privacy notice, necessary-cookie legal basis and hosting logs before enabling the feature. Retain the D1 export and old deployment for recovery. If deployment fails BEFORE any new Neon writes, a manual rollback to the recorded old Netlify/Cloudflare versions and restoration of the old cron can restore D1 service, provided the target is inspected first. If any Neon writes may have occurred, keep D1 frozen and repair forward or reconcile both datasets; rolling back blindly would lose those changes.

After successful acceptance, merge the approved migration into main and prepare the ordinary single-Netlify release command. That subsequent workflow is deliberately not activated by this one-time script. The legacy release guard and auto-build stop remain active.

Verification status: original production schema created successfully (148 statements, 44 tables, 14 triggers). New release script and importer syntax checked; latest Node tests, TypeScript build, Netlify CLI packaging, provider settings, source freeze, actual final import and live publishing remain unverified. No live service was changed during preparation.
