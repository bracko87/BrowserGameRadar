# BrowserGameRadar

BrowserGameRadar is an international browser-game directory for discovery, community voting and developer cross-promotion. Players visit verified official game websites to play. Project Nexus is the internal project name.

The local homepage includes editorial picks, platform promotions, search, categories and game profiles. The launch target is 100 verified games, with expansion to 500+.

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

## Production D1

The `production` Wrangler environment binds `DB` to `browser-game-radar-prod` in jurisdiction EU, region EEUR, with database UUID `d9b42730-9625-438a-b2cc-ad034c32076c`. Ordinary local commands use the existing local UUID and local state. The production entry point forces preview mode off.

Before a remote migration, confirm Workers Free and review the SQL under `migrations-production/`. Verify the database UUID with `wrangler d1 info`. Use the following commands with the repository's pinned Wrangler and an authorized Cloudflare session.

```powershell
npm exec -- wrangler d1 info browser-game-radar-prod --env production --json
npm exec -- wrangler d1 execute DB --env production --remote --command "SELECT 1 AS connected"
npm exec -- wrangler d1 migrations list DB --env production --remote
npm exec -- wrangler d1 migrations apply DB --env production --remote
```

The migration list command can initialize the migration history table. Use it only after confirming the plan and target. Apply reviewed pending files only. Verify schema, migration history and table contents with read-only queries after applying. Production migration commands are independent of Worker deployment.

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
