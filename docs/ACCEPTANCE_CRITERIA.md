# Acceptance criteria

Use the [master dependency table](MASTER_PROJECT_PLAN.md#package-dependencies) to check prerequisites. Record the evidence and any launch-blocking gaps in [Project status](PROJECT_STATUS.md).

| Package | Exit evidence |
| --- | --- |
| NEXUS-001 | Dated competitor comparison and domain availability evidence with no purchase. |
| NEXUS-001A | Official commercial and internal names recorded and used consistently. |
| NEXUS-002 | Root instructions, README and 11 linked docs cover scope, dependencies, requirements, budget, runtime compatibility, open decisions and completion status. Git and file validation recorded. |
| NEXUS-003 | Exact supported tool versions reproduce a local Worker and isolated D1 migration/persistence smoke test. Free-plan settings and source-control workflow verified. |
| NEXUS-004 | Responsive directory and profiles support search, category and language filters, stable sorting, list/grid views and 25-result pages. New games, editorial history, rankings, marketplace, advertising and account information have accessible routes and honest empty states. Shared schema applies without seeding production. Hosted tests verify preview and noindex safeguards. |
| NEXUS-004A | Approved logo, palette, typography and component guidance pass contrast and legibility checks. |
| NEXUS-004B | Homepage displays approved featured games, Game of the Day and live discovery and ranking entry points. |
| NEXUS-004C | Compact local homepage and manual editorial carousel verified. Radar scans clockwise in seven seconds, can be paused and remains static with reduced motion. Search, profiles, viewport layout, and informational promotions pass validation. Public votes, visitor totals, verified releases and reservations remain pending. |
| NEXUS-005 | Versioned additive migrations add lifecycle and approval metadata without rewriting existing migrations. The idempotent approved import contains only Tennis Legacy, ProPeloton Manager and Airlinerra. Profiles expose verified values and ownership, and coming-soon filtering supports category, development status and expected month. Upcoming titles are excluded from released discovery and NEXUS-008 rankings. Responsive browser tests pass and production readback confirms exactly the authorized records. Hosted HTTP/Edge acceptance passes with technical-preview/noindex protections retained. |
| NEXUS-006 | Verified developer sign-in and recovery, role-safe submissions and review intake work end to end. |
| NEXUS-007 | Administrators verify destinations and rights, approve revisions, moderate reviews and suspend listings with an audit trail. |
| NEXUS-008 | Concurrent duplicate votes are rejected atomically, ranking scopes reconcile with accepted votes, and UTC boundaries are tested. |
| NEXUS-009 | Opt-in placements are approved, attributable and revocable, with public disclosure. |
| NEXUS-010 | Owner-scoped aggregate traffic and signed reward callbacks pass replay, retry, idempotency and synthetic isolation tests. |
| NEXUS-011 | Published news and release calendar handle dates, edits and changed release status. |
| NEXUS-012 | Public HTML has verified canonical URLs, crawlable links, sitemap and locale handling. Private and test routes are excluded. |
| NEXUS-013 | Inventory contains at least 100 distinct published games with current verification, rights and working official links. |
| NEXUS-014 | Owner approves outreach material and partnership onboarding records demonstrate the opt-in workflow. |
| NEXUS-015 | Owner approves hostname, legal pages, launch evidence, free-plan settings and rollback. Release smoke checks pass. |
| NEXUS-016 | At least 500 verified listings with acceptable query, availability-check and quota measurements. |
| NEXUS-017 | Owner approves optional scope and terms before any monetization is enabled. |
| NEXUS-018 | Bounded scheduled checks record results, flag repeated failures or redirect changes and demonstrate safe quota operation. |
| NEXUS-019 | Organic traffic work has an indexed-content baseline, a measured outcome and a documented iteration plan. |
| NEXUS-020 | Functional and regional runs document persistence, isolation, destination safety and actual vantage points. |
| NEXUS-021 | Current and selected prior browser versions plus desktop, tablet and mobile coverage recorded and launch blockers resolved. |
| NEXUS-022 | Administrator settings and reports show environment, coverage, failure evidence, quota controls and retention. |

## Local infrastructure pilot evidence

| Package | Exit evidence |
| --- | --- |
| NEXUS-003C | Package 002 revalidated and checkpointed. Node 24, exact dev dependencies, lockfile, type-check, dry-run build and loopback Worker with static assets verified. |
| NEXUS-003D | Local D1 migration applied and rerun idempotently. Parameterized CRUD, duplicate rejection, foreign keys and cascading deletion verified using fictional test data. |
| NEXUS-003E | HTTP and D1 readiness passed without account credentials. Exact persisted marker recovered after Wrangler restart. State and dependencies excluded from Git. |

NEXUS-003 local acceptance covers configuration and local execution. Account-level free-plan settings remain a gate for any future hosted setup.

## Brand and homepage preview evidence

- NEXUS-004A delivers the local SVG logo, favicon, radar artwork, color tokens and responsive component conventions. Playwright checks text contrast and keyboard navigation at 1920, 1366, 1024, 768, 390 and 360px.
- The NEXUS-004B local scope delivers the homepage, an editorial pick, disclosed promotions, an empty rankings table, preview catalog search, categories and initial game profiles. The ranking integration and verified catalog prerequisites in the master plan still apply to public acceptance.
- The preview seed is separate from migrations and standard local state. Profile lookup and search use bound values. Tests check missing listings, escaped HTML, valid internal destinations and fixture isolation. The news section contains a development update. Account, contact, submissions and legal routes use explicit placeholders.

## Production database configuration and synchronization

| Package | Exit evidence |
| --- | --- |
| NEXUS-003H | Verify baseline and GitHub main, Wrangler OAuth, EU D1 UUID, Workers Free and D1 Free. Keep local and production bindings isolated and prevent preview activation in production. |
| NEXUS-003I | Review migrations, apply only the production-safe catalog and taxonomy files, match shared schema and constraints and confirm pilot and synthetic data are absent. |
| NEXUS-003J | Verify independent local and remote connectivity, production preview guard and local regressions. Confirm local test writes are isolated. Record evidence and synchronize GitHub main after all checks pass. |

## First online infrastructure preview

| Package | Exit evidence |
| --- | --- |
| NEXUS-003K | Free zone and parking record cutover verified. Production dry run passes and the approved Worker deploys against the existing EU D1 on both custom hostnames. |
| NEXUS-003L | Hosted HTTP and desktop/mobile tests pass, preview indexing and fixture isolation are verified, post-deployment plan and D1 counts confirmed, and deployment evidence pushed to main. |

## NEXUS-023 owner beta gate
Pass typecheck, dry-run, local tests and browser tests before deployment. Apply only numbered production migrations; preserve existing owner listings. Verify HTTPS canonical redirect, unauthorized submission/admin denied, authenticated form accepts real contact and rejects .invalid, approved real owner listing retains existing slug and no duplicate, image display, rejection and noindex. No public registration, verification email or external user intake until separate security acceptance.

## NEXUS-024
Run typecheck, existing API/browser suites, gateway tests and backend dry-run; verify real Netlify staging and separate backend. Anonymous protected routes must not reach submission or review; direct backend access rejected without gateway key. Confirm ordinary owner login, valid session, upload and real D1 storage, manual approval with no duplicated owner game, logout, existing games/data preserved. Only then merge main and switch apex/www DNS; verify TLS and automatic builds. No migration of synthetic data, new subscriptions, or unrestricted public intake.
