# Infrastructure budget

Target additional monthly operating cost is zero. Use Cloudflare Workers Free, Static Assets, D1 Free and GitHub source control. Paid Supabase, subscriptions and automatic upgrades are prohibited. The owner registered browsergameradar.com with Namecheap for a reported registration subtotal of EUR 11.37, valid through December 6, 2027. This registration cost is separate from the EUR 0 additional monthly hosting subscription budget. Any future paid infrastructure needs explicit owner approval.

| Resource | Published free limits checked 2026-12-06 |
| --- | --- |
| Workers | 100,000 requests/day per account, 10 ms CPU, 50 subrequests per invocation, 6 simultaneous outbound connections and 5 Cron Triggers per account. |
| Static Assets | Direct asset requests are free and unlimited. Limit of 20,000 files per Worker version and 25 MiB per file. |
| D1 | 5 million row reads and 100,000 row writes daily, 5 GB storage per account, 500 MB per database, 10 databases, 50 queries per invocation and 7 days of Time Travel. |
| GitHub Actions | Confirm hosting visibility, included runner and storage usage and hard spending controls before enabling. Use local testing if zero-cost operation cannot be enforced. |

Sources for the published limits. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

Plan for other workloads sharing account limits. Initially investigate at 70% consumption and pause optional work at 85%. Check measured row costs including index updates and retry writes. One daily check per title gives 100 or 500 scheduled checks before redirects and retries. The proposed ceiling of five due targets per tick every five minutes allows up to 1,440 daily attempts before competing work and runtime limits. Validate real CPU, query and network costs before committing to cadence.

## NEXUS-005 infrastructure confirmation

The authenticated read-only subscriptions endpoint was rechecked before the production migration and deployment on 2026-12-06. It returned only `Cloudflare Free Plan`; no paid plan or add-on was activated. The existing D1 remained in EU region EEUR and the production Worker uses the existing Free-compatible binding. The package added no recurring subscription cost. Production schema/import writes were limited to the approved additive migration and three catalogue records. Local and hosted test traffic is not surfaced as genuine visitor analytics; the public counter remains unavailable.

Model daily usage as dynamic requests plus scheduled jobs, indexed read cost times traffic and write amplification per vote, click, delivery and check. Reuse cached public pages and ranking snapshots, keep click storage aggregated, and bound test runs and retries. When D1 rejects writes, preserve verified click-throughs, signal vote failures and pause optional capture. Worker invocation exhaustion can still block dynamic routes at the platform. Record quota consumption and verify free settings again at setup and launch.

## Pilot cost

NEXUS-003C through NEXUS-003E incurred zero additional monthly expense. Wrangler used local workerd, local D1 and local static assets. Git commits were local. No Cloudflare account, hosted database, GitHub repository, paid service or domain was provisioned during the pilot. Verify account-level free-plan settings if hosted infrastructure is authorized later.

## Production database plan verification

The authenticated read-only Cloudflare account subscriptions API returned a complete empty list on 2026-12-06. Workers Free is the documented default and D1 uses the account's Workers plan. The existing EU D1 database is within the Free tier. This package authorizes EUR 0 in additional monthly expense. Billing settings, subscriptions and paid features require no changes for this migration. Recheck account plan and quota headroom before subsequent remote work. [Account subscriptions API](https://developers.cloudflare.com/api/resources/accounts/subresources/subscriptions/methods/get/) ? [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) ? [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)

## Hosted preview Free tier

Custom-domain preflight confirmed the account had only a zero-priced Free Website plan and that the EU D1 target was the existing Free-compatible database. The active zone uses april.ns.cloudflare.com and kirk.ns.cloudflare.com. The owner-reported registrar subtotal is separate from Cloudflare subscriptions. The account had one D1 database. After hosted acceptance, the production database reported 61,440 bytes, 93 rows read and 41 rows written in its preceding 24 hours, including prior migration activity. This package used read-only SQL. Apply the quotas above to the technical preview. Production assets pass through the Worker for canonical routing, so their requests count toward the Workers Free invocation allowance. The post-deployment subscription API still showed only the zero-priced Free Website plan. Workers and D1 remain on Free. Additional monthly subscription cost is EUR 0.
