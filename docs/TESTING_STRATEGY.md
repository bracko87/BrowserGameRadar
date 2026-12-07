# Testing strategy

Run Playwright functional tests against local Worker and isolated D1 using synthetic fixtures. Use a separate production-like test environment only if authorized and within quota. Restrict its access, disable indexing, and use test-only callback receivers. Fail setup if the environment cannot prove it has synthetic bindings. Keep synthetic traffic, reports and votes outside genuine analytics and public rankings.

| Coverage | Required evidence |
| --- | --- |
| Functional | Directory, filters, profiles, sign-in, submission, review and approval, role boundaries, partnerships, analytics, rewards and monitor state changes. |
| Voting | Confirm persisted votes survive Worker restart. Exercise duplicates, concurrent submissions, UTC boundaries, ranking updates and failure atomicity. Verify replayed callbacks produce one reward. |
| Destination integrity | Check registered HTTPS host and redirects against verified destinations. Cover expiration, host changes, unsafe targets and transient failures with controlled fixtures. |
| Geographic | Run bounded public smoke checks from approved EU, North America and Asia-Pacific vantage points where available. Record actual region and response evidence. Simulated locale, timezone and network conditions exercise interface behavior alongside regional runs. |
| Browser and device | Run pinned Playwright Chromium, Firefox and WebKit across desktop, tablet and phone viewports. Check current Chrome, Edge, Firefox and Safari and selected previous major releases on available real installations or devices. Record engine, version, OS, viewport and actual device coverage. |
| Quotas and recovery | Validate degraded behavior, indexed queries, migration/restore and representative 100- and 500-game loads using local infrastructure. Cap any remote smoke traffic and stop near budget thresholds. |

Administrator configuration defines allowed environments, suites, schedules and run budgets. Reports include revision, timestamp, environment, regional/browser matrix, failures and skipped cases, with sensitive data removed and short retention. Surface gaps for explicit launch review.

## NEXUS-005 catalogue evidence

`test/approved-catalogue.test.mjs` applies the local 0004 migration, repeats the owner-approved import, checks uniqueness and category relationships, verifies all three lifecycle profiles, and asserts that upcoming games do not appear in released discovery or the empty ranking panel. `test/catalogue-responsive.test.mjs` checks Coming Soon and Airlinerra profile layout at 1920, 1366, 1024, 768, 390 and 360px. On 2026-12-06, all 8 local functional/infrastructure tests and all 15 Playwright tests passed with Edge 158.0.4370.45. Four local screenshots were generated and visually inspected at `.wrangler/screenshots/coming-soon-desktop.png`, `coming-soon-mobile.png`, `airlinerra-profile-desktop.png` and `airlinerra-profile-mobile.png`.

After deploying Worker version `c46a85cf-6a60-4976-88ac-9f0b1e433400`, `test/hosted-preview.test.mjs` passed five hosted checks on 2026-12-07. It verified both HTTPS hostnames, canonical redirect/path handling, production catalog and profiles, noindex and preview isolation, and Edge 158 at 1366px and 390px. Hosted requests are read-only and do not write votes, reviews or analytics.
