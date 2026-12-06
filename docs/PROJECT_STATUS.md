# Project status

Updated 2026-12-06.

| Item | Status | Evidence |
| --- | --- | --- |
| NEXUS-001 | Pending verification | Competition and domain findings remain outside the pilot. |
| NEXUS-001A | Complete | BrowserGameRadar is official. Project Nexus is the internal name. |
| NEXUS-002 | Accepted | Revalidated 13 files, 24 internal links and anchors and 25 packages with acyclic dependencies. Foundation commit `3f7b3027d0baa526b0ca2b09a43f557c4ad2470d`. |
| NEXUS-003A and NEXUS-003B | Accepted | Owner confirmed acceptance before the pilot. |
| NEXUS-003C | Complete locally | Node.js 24.23.0, npm 11.21.3, Wrangler 4.171.0 and TypeScript 7.0.2 verified. Type-check and dry-run build passed. |
| NEXUS-003D | Complete locally | Migration, idempotent rerun, bound CRUD, unique constraints, foreign keys and cascading deletion passed. |
| NEXUS-003E | Complete locally | Homepage, static CSS and D1-backed readiness passed over loopback. Restart recovered the original synthetic marker in isolated state. Credential-free execution verified. |
| NEXUS-003H | Complete | Verified the accepted baseline on GitHub main, Wrangler OAuth, EU D1 target and default Workers Free with no account subscriptions. Isolated the two DB environments. |
| NEXUS-003I | Complete | Applied catalog and taxonomy migrations to the existing EU D1. Read-only verification matched shared schema, columns, keys, indexes and taxonomy. Production contains zero games and relationships, with no preview or test tables. |
| NEXUS-003J | Complete | Local and remote SQL passed. The production entry point ignored a forced preview flag in a local simulation. Type-check, both dry-run builds, six HTTP/infrastructure checks and eight Edge browser checks passed. |
| NEXUS-003K | Complete | The Free browsergameradar.com zone is active. Type-check, production dry run, six infrastructure and homepage checks, eight Playwright checks, and the local redirect rehearsal passed. The production preview is configured for both Custom Domains. The owner removed the two parking records. Cloudflare deployed both Custom Domains with version `897f0651-6810-4581-889d-46744209f185` at 100%. Both TLS endpoints validated. Direct DNS API access returned HTTP 403, so custom-domain state and public DNS were verified separately. |
| NEXUS-003L | Complete | The apex returns 308 to the canonical HTTPS www origin, which returns 200. Five hosted checks passed, including Edge at 1366px and 390px. Production D1 has four tables, six categories and zero games or relationships. Preview protections, local isolation and Free billing passed. |
| NEXUS-004A | Complete locally | Original SVG brand assets and visual tokens verified. Playwright 1.65.2 with Edge 158.0.4370.45 passed at 1920, 1366, 1024, 768, 390 and 360px. |
| NEXUS-004B | Complete locally | Type-check, dry-run build, infrastructure and homepage tests passed. Local D1 search, profiles and placeholder destinations verified. Published catalog and live rankings remain integration gates. |
| NEXUS-004C | Complete locally | Compact homepage, animated and reduced-motion radar, editorial carousel, thumbnail catalog preview, unavailable visitor count and informational partnership and advertising pages. |
| NEXUS-004 | Complete | Public directory, profiles, ranking periods, categories, game discovery, editorial history, partnership filters, advertising and account information deployed as preview. TypeScript, both dry runs, seven local HTTP and infrastructure tests, eight local Edge tests and five hosted checks passed. Worker version `bb3ca8b8-46b8-453e-8637-20a6698e0749`. |
| NEXUS-005 and later packages | Pending | Verified catalog intake and approval, live voting, reviews, partnerships, visitor analytics, news publishing, reservations and the official launch remain separate work. |

Recommended next package is NEXUS-005 for verified catalog data and profile integration. See [Technical architecture](TECHNICAL_ARCHITECTURE.md) and [Development timeline](DEVELOPMENT_TIMELINE.md).
