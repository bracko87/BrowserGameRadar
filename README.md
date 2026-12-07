# BrowserGameRadar

**Current architecture transition:** see [NEXUS-024 Netlify setup](docs/NEXUS-024-NETLIFY.md). Netlify becomes the public host; a dedicated Cloudflare Worker retains the existing D1 database connection. Until staging passes, the old Cloudflare apex/www deployment remains the fallback. Standard local commands: `npm ci`, `npm run db:migrate`, `npm run dev`. The older preview and direct production deployment instructions below are retained for existing environments and rollback, not the new daily deployment workflow.

BrowserGameRadar is an international browser-game directory for discovery, community voting and developer cross-promotion. Players visit verified official game websites to play. Project Nexus is the internal project name.

The website includes editorial picks, platform promotions, a searchable directory with list/grid views and 25-game pages, game profiles, category pages, release discovery and ranking views. The launch target is 100 verified games, with expansion to 500+.

## Local development

Use Node.js 24 LTS. The pilot was verified with Node.js 24.23.0, npm 11.21.3, Wrangler 4.171.0 and TypeScript 7.0.2.

```powershell
npm ci
npm run db:preview
npm run dev:preview
```

Open http://127.0.0.1:8787/ for the homepage and http://127.0.0.1:8787/health for readiness. The preview loads promotional entries and marked fictional examples into `.wrangler/preview`. It enables those entries only in the preview command. To use the standard unseeded local store, run `npm run db:migrate` and `npm run dev` instead. Standard local D1 state lives under `.wrangler/local`.

```powershell
npm run typecheck
npm run build
npm test
npm run test:browser
```

The build produces a local bundle in `dist/` using Wrangler dry-run. Tests use disposable D1 state and verify Worker health, migration, persistence, search, filtering, profile routing and HTML escaping. The browser suite uses pinned Playwright 1.65.2 with installed Microsoft Edge. Set `BROWSER_CHANNEL=chrome` in the environment to use installed Chrome. Full-page screenshots are written to `.wrangler/screenshots/homepage-desktop.png` and `.wrangler/screenshots/homepage-mobile.png`. Cloudflare account credentials are unnecessary for these commands.

Open `/games`, `/categories`, `/rankings`, `/new-games`, `/coming-soon`, or `/game-of-the-day` to explore the public interface. Rankings, marketplace transactions, advertising reservations, login and submissions await their feature packages.

## Production D1

The `production` Wrangler environment binds `DB` to `browser-game-radar-prod` in jurisdiction EU, region EEUR, with database UUID `d9b42730-9625-438a-b2cc-ad034c32076c`. Ordinary local commands use the existing local UUID and local state. The production entry point forces preview mode off.

Before a remote migration, confirm Workers Free and review the SQL under `migrations-production/`. Verify the database UUID with `wrangler d1 info`. Use the following commands with the repository's pinned Wrangler and an authorized Cloudflare session.

```powershell
npm exec -- wrangler d1 info browser-game-radar-prod --env production --json
npm exec -- wrangler d1 execute DB --env production --remote --command "SELECT 1 AS connected"
npm exec -- wrangler d1 migrations list DB --env production --remote
npm exec -- wrangler d1 migrations apply DB --env production --remote
npm exec -- wrangler d1 execute DB --env production --remote --file imports/nexus-005-authorized-catalogue.sql
```

The migration list command can initialize the migration history table. Use it only after confirming the plan and target. Apply reviewed pending files only. NEXUS-005 adds `0004_catalogue_lifecycle.sql` to both migration streams; apply production migrations before deploying code that reads those columns. Then run the owner-authorized catalogue import above. The SQL inserts exactly three approved records and is idempotent. Do not send `fixtures/catalog-preview.sql` to production. Verify schema, migration history and records with read-only queries after applying. Production migration commands are independent of Worker deployment. Worker rollback does not roll back data; unpublish a listing by changing its listing state after an approved recovery review.

## Catalogue status and release operations

`/coming-soon` filters published development-stage listings by category, stage and planned release month. `/games/tennis-legacy-rise-to-glory`, `/games/propeloton-manager` and `/games/airlinerra` are the approved profile paths. Tennis Legacy has no public verified release date recorded. ProPeloton Manager retains the supplied planned official release date of 2026-12-10 and stays out of released discovery until its release is confirmed. Airlinerra is In Development with no date or official URL published. The Coming Soon and profile artwork uses locally authored illustrations or the generic radar placeholder; no third-party art is copied.

Do not automatically promote a game when a planned date passes. An authorized administrator must verify the official release, preserve the current `games.id` and slug, update the development stage to `Released`, set the legacy `upcoming` flag to 0, add a verified release date only when evidence provides one, and update the verification timestamp. The administrator approval and audit workflow is part of NEXUS-007.

`/submit` describes required released/upcoming listing information but has no write form or public write endpoint. Developer registration, authenticated submission, screenshot uploads and admin review remain pending under NEXUS-006 and NEXUS-007.

## Hosted technical preview

[Open BrowserGameRadar](https://www.browsergameradar.com/). The latest NEXUS-005 preview deployment serves Worker version `c46a85cf-6a60-4976-88ac-9f0b1e433400` on Cloudflare. The certificate presented on both hostnames validated on 2026-12-06 and covered `browsergameradar.com` and `*.browsergameradar.com`.

The `production` environment targets the Worker `browser-game-radar` and two Cloudflare Custom Domains. The canonical address is `https://www.browsergameradar.com`. The apex is configured to redirect to the canonical HTTPS address with status 308 and preserve the path and query string. The preview notice and `noindex` directives stay active until the official launch.

Confirm the Free plan, active Cloudflare zone and existing EU D1 UUID before deploying. In Cloudflare DNS, verify and remove only the obsolete apex A record pointing to `162.255.119.98` and the `www` CNAME pointing to `parkingpage.namecheap.com`, if present. Preserve MX, TXT and all unrelated records. For the first preview, the owner removed the two confirmed Namecheap parking records. Cloudflare provisioned the two Custom Domains. Public DNS verified both proxied hosts, five MX records and the TXT record. Cloudflare manages the web DNS records and certificates.

```powershell
npm run typecheck
npm test
npm run test:browser
npm exec -- wrangler deploy --env production --dry-run --outdir .wrangler/production-dry-run
npm exec -- wrangler deploy --env production
```

Run `node --test test/hosted-preview.test.mjs` with installed Edge. This suite checks HTTPS on both hostnames, canonical redirects, assets, preview safeguards, the three authorized profiles, Coming Soon discovery, and desktop and mobile layouts using read-only requests. The NEXUS-005 hosted run passed HTTP checks and Edge 158 at 1366px and 390px. The site remains a technical preview with noindex protection.

Roll back to an earlier deployable Worker version with `npm exec -- wrangler rollback VERSION_ID --env production`. Worker rollback leaves D1 data and migrations in place. If the first deployment has no prior version, remove only the two Custom Domains under Workers & Pages, browser-game-radar, Settings, Domains & Routes. Keep any removed routes out of the production config before the next deployment. Confirm the outcome with HTTPS and DNS checks. [Workers rollback documentation](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Documentation

| Document | Scope |
| --- | --- |
| [Master project plan](docs/MASTER_PROJECT_PLAN.md) | Scope, packages and dependencies |
| [Functional requirements](docs/FUNCTIONAL_REQUIREMENTS.md) | Public, developer and administrator workflows |
| [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md) | Runtime proposal, environment findings and decision register |
| [Development timeline](docs/DEVELOPMENT_TIMELINE.md) | Delivery sequence and launch gates |
| [Design guidelines](docs/DESIGN_GUIDELINES.md) | Brand, layout and accessibility |
| [Database design](docs/DATABASE_DESIGN.md) | Logical schema and invariants |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Test matrix, isolation and evidence |
| [Security and privacy](docs/SECURITY_AND_PRIVACY.md) | Security controls and legal readiness |
| [Infrastructure budget](docs/INFRASTRUCTURE_BUDGET.md) | Free limits and quota controls |
| [Project status](docs/PROJECT_STATUS.md) | Completed checks and pending work |
| [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md) | Exit criteria for every package |

See [repository instructions](AGENTS.md) before starting a package.
