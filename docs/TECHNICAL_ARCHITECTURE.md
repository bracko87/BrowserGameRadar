# Technical architecture

## Local inspection and runtime selection

Checked on 2026-12-06. Windows x64 build 26300, PowerShell 5.1.26100.9711, Git 2.51.0.windows.1 and ripgrep are available. The repository is on an unborn main branch with no configured remotes. NVM for Windows reports active Node 20.20.0 and installed Node 22.19.0. npm 10.8.2 was confirmed through an escalated read-only check after the sandbox blocked path resolution. No runtime was switched or installed.

Node 20 is end-of-life. Wrangler supports supported Current and LTS Node releases, and Playwright lists the latest releases in Node 22, 24 and 26. Propose the latest patched Node 24 LTS for local development and CI. The pilot verifies the Node, npm, TypeScript and Wrangler pins below. The production Worker runs in workerd. [Node.js releases](https://nodejs.org/en/about/previous-releases) · [Wrangler requirements](https://developers.cloudflare.com/workers/wrangler/install-and-update/) · [Playwright requirements](https://playwright.dev/docs/intro)

## Local pilot

NEXUS-003C through NEXUS-003E verified Node.js 24.23.0, npm 11.21.3, Wrangler 4.171.0 and TypeScript 7.0.2. Wrangler 4.171.0 was the registry's stable release at validation and requires Node 22.12.0 or later. Playwright remains deferred to the browser-testing work.

Wrangler binds 127.0.0.1:8787 and runs `src/worker.ts` in workerd with compatibility date 2026-12-06. It serves `public/` as static assets and renders the placeholder at `/`. The `DB` binding explicitly disables remote connectivity. Its database name and placeholder UUID identify local D1 configuration. `/health` verifies schema access and returns only generic readiness. Database test operations run through an isolated binding, outside HTTP handlers.

The npm lockfile pins the dependency tree. Generated runtime declarations, bundles and D1 state are excluded from Git. See [local commands](../README.md#local-development).

## Database environment isolation

The top-level environment uses local `DB` and the accepted local UUID. Development and fixture scripts use `--local` with separate persisted paths. Tests use disposable state and disable remote bindings. The explicit `production` environment uses the existing EU D1 database and the reviewed `migrations-production/` directory. Both bindings set `remote: false` for Wrangler development. Explicit D1 `--remote` operations and a future deployed Worker binding use the target online database.

The production entry point always disables preview behavior. The same application health route checks schema readiness and returns a generic status. Pilot data is only in the local migration stream. OAuth connectivity and GitHub `origin/main` were verified for this package. The hosted technical preview uses the existing production environment and Cloudflare Custom Domains for browsergameradar.com and www.browsergameradar.com. The apex redirects to the HTTPS www hostname before asset or application routing. Worker-first production routing applies the canonical redirect to static assets as well. Local development retains its existing asset routing. It adds a technical preview notice and `X-Robots-Tag: noindex, nofollow`. HTML also carries a robots meta tag. Static Assets use the same header via `public/_headers`. Crawlers can retrieve the directives. The first preview deployment was accepted at https://www.browsergameradar.com/ on version `897f0651-6810-4581-889d-46744209f185`. The two Custom Domains are enabled and version preview URLs are disabled. The apex returned 308 with the path and query preserved. The canonical endpoint returned 200. The certificate observed at acceptance expired March 6, 2027, at 20:43:42 UTC. Cloudflare manages certificate renewal.

## Proposed application

- Use TypeScript, standards-based Request/Response handlers and server-rendered HTML with progressive enhancement. Begin without an application framework or adapter. Use Wrangler for local Worker emulation and D1 migrations. Use npm with a committed lockfile once dependencies are selected.
- Serve CSS, scripts and licensed listing art through Workers Static Assets. Keep eligible asset requests on the asset-first path. Serve public HTML through the Worker with short, bounded cache lifetimes and versioned invalidation for publication changes. Leave private, personalized and write responses uncached. [Static Assets billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- Bind D1 separately for production and synthetic testing. Use local D1 for development and CI. Production bindings and secrets are absent from tests. Use indexed queries and bounded pagination for discovery, materialized scores for ranking reads, and daily aggregates for traffic. See [Database design](DATABASE_DESIGN.md).
- Resolve outbound links by published listing ID and server-side approved destination. Let clicks continue to an approved URL when analytics writes fail. Return a clear failure for votes when durable acceptance cannot be confirmed.
- Use a scheduled Worker handler with indexed due-time queues for availability checks and callback retries. Cap batch sizes, network timeouts, redirects and concurrency. Keep work recoverable through persisted due times and retry state. [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- Use GitHub for tracked source and budget-limited CI when authorized. Keep release and migration execution owner-controlled. The owner registered browsergameradar.com. The public origin is configured as https://www.browsergameradar.com.

## Decision register

| Decision | Resolve by | Required evidence |
| --- | --- | --- |
| Toolchain pins, hosting hostname and Worker/D1 smoke path | NEXUS-003 | Supported versions, reproducible local run and free-plan settings. Owner confirms public hostname by launch. |
| Public assets and cache invalidation | NEXUS-005 | Rights provenance, asset limits and withdrawal behavior that promptly removes unsafe listings. |
| Authentication, recovery, administrator MFA and review eligibility | NEXUS-006 | Validate a free identity path and account recovery with supported providers or an explicit owner-approved process. Decide player identity and review limits. |
| Official destination ownership and redirect trust | NEXUS-007 | Define acceptable verification evidence, approved host boundaries, revocation and re-verification. |
| Voter identity, vote window and anti-abuse rules | NEXUS-008 | Agree eligibility, duplicate key, UTC boundary semantics, dispute handling and privacy impact. |
| Reward endpoint contract and analytics accuracy | NEXUS-010 | Confirm partner handshake, signing and retry rules, aggregation semantics and expected undercount under load. |
| German legal content, retention, processing basis and transfers | NEXUS-015 | Owner review of operator details, tracking choices, provider terms and applicable obligations. Start before identity design. |
| Monitoring cadence and safe outbound fetching | NEXUS-018 | Prove network restrictions and budget at 100 and 500 listings. |
| Regional access and previous browser matrix | NEXUS-020 / NEXUS-021 | Confirm actual regional vantage points, available binaries/devices and documented coverage gaps. |

## NEXUS-005 catalogue implementation

The additive 0004 migration stores development lifecycle, listing approval and official-site verification as separate constrained fields. It preserves current game IDs/slugs, joins multiple categories through `game_categories`, and records a primary category reference for profile presentation. Public queries still bind search/filter data, cap pages at 25 results and now require `listing_status='published'` plus effective `published_at`. Coming Soon date filters accept only a year-month and bind it into indexed planned-release lookups. The three-title import uses stable owner-prefixed IDs and does not include local preview fixtures. Do not auto-transition by date. A confirmed release remains an administrator-reviewed operation with audit requirements scheduled for NEXUS-007.

The NEXUS-005 production deployment is Worker version `c46a85cf-6a60-4976-88ac-9f0b1e433400`. It serves `https://www.browsergameradar.com/` on the existing two custom domains. Hosted acceptance returned HTTP 200 for listings/profiles and verified HTTP 404 for missing game routes, noindex headers, and no synthetic records. ProPeloton remains Coming Soon per the owner-provided planned date and exposes an official-site registration link; current account availability does not itself auto-promote it to Released.
