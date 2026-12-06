# BrowserGameRadar

BrowserGameRadar is an international browser-game directory for discovery, community voting and developer cross-promotion. Players visit verified official game websites to play. Project Nexus is the internal project name.

The local infrastructure pilot serves a placeholder page through Cloudflare Workers and uses local D1. The launch target is 100 verified games, with expansion to 500+.

## Local development

Use Node.js 24 LTS. The pilot was verified with Node.js 24.23.0, npm 11.21.3, Wrangler 4.171.0 and TypeScript 7.0.2.

```powershell
npm ci
npm run db:migrate
npm run dev
```

Open http://127.0.0.1:8787/ for the homepage and http://127.0.0.1:8787/health for readiness. Wrangler persists local D1 under `.wrangler/local`. The health route returns 503 when the local schema is unavailable.

```powershell
npm run typecheck
npm run build
npm test
```

The build produces a local bundle in `dist/` using Wrangler dry-run. Tests apply the migration to disposable state, exercise D1 through prepared statements, and restart the Worker. Cloudflare account credentials are unnecessary for these commands.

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
