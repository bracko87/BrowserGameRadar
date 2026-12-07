# Functional requirements

| ID | Required behavior | Delivery |
| --- | --- | --- |
| FR-01 | Browse published listings, search names and descriptions, filter by category and supported attributes, and paginate results. Profiles show verified metadata, development and publication status, primary and additional categories, ownership disclosure, reviews and an approved official destination when verified. | NEXUS-004, NEXUS-005, NEXUS-007 |
| FR-02 | Homepage provides header search, category discovery, a manually controlled editorial carousel, community rankings and a compact directory preview. Keep catalog intake dates separate from verified game release dates. Unpublished games are excluded at launch. | NEXUS-004B, NEXUS-004C, NEXUS-011 |
| FR-03 | Eligible players can vote and receive a clear accepted or duplicate result. Publish weekly, monthly, category and all-time rankings with stable tie-breaking and a previous monthly winners view. Use UTC month boundaries. | NEXUS-008 |
| FR-04 | Developers register and authenticate, manage owned submissions and approved listing changes, and see review status and reasons in the Developer Control Center. | NEXUS-006 |
| FR-05 | Administrators verify ownership, destinations and media rights, approve or request revisions, suspend listings, moderate reviews and manage editorial features with an audit trail. The Administrator Control Center also exposes test configuration and reports. | NEXUS-007, NEXUS-022 |
| FR-06 | Eligible players submit reviews and report abuse. Publish reviews only after the configured moderation workflow permits it. Provide a report and removal process. | NEXUS-006, NEXUS-007 |
| FR-07 | Publish gaming news and a release calendar with dated entries, status and date-change handling. | NEXUS-011 |
| FR-08 | Developers see aggregate outbound traffic for their own games. Administrators can distinguish attribution, synthetic activity and quota-related collection gaps. | NEXUS-010 |
| FR-09 | Developers can propose banner exchanges, reciprocal game recommendations and campaign exchanges. Both partners agree to terms before administrator approval. Placements can be paused or revoked and must disclose the relationship publicly. The marketplace preview provides offer-type filters and an empty state while transaction functionality is pending. | NEXUS-004C, NEXUS-009 |
| FR-10 | Deliver authenticated vote reward callbacks for eligible accepted votes with an opaque reward reference, replay protection, idempotency and bounded retries. | NEXUS-010 |
| FR-11 | Check verified destinations automatically, retain recent results and surface persistent failures or changed redirect destinations for administrator review. | NEXUS-018 |
| FR-12 | Provide crawlable public HTML, stable URLs, canonical metadata and sitemap, locale-aware routes and externalized UI copy. Launch in English with German legal pages. Emit hreflang only for published equivalents. | NEXUS-012, NEXUS-015 |
| FR-13 | Launch with 100 distinct verified games, then support 500+ listings with measured budget headroom. | NEXUS-013, NEXUS-016 |
| FR-14 | Show an unavailable Visitors Today state until privacy-reviewed daily aggregates from genuine visits are available. Exclude synthetic tests and automated activity from public counts. | NEXUS-004C, NEXUS-010 |
| FR-15 | Preview monthly inventory for a premium homepage banner, sponsored game slot, ranking page promotion, category sponsorship and game profile advertising. Future reservations use monthly windows following owner approval and placement review. Label activated sponsorships and exclude paid placement from organic ranking calculations. Pricing, reservations and payment remain pending. | NEXUS-004C, NEXUS-017 |
| FR-16 | List Released games separately from recently added listings and provide a Coming Soon directory for In Development, Alpha, Beta, Early Access and Coming Soon entries. Filter by category, stage and planned release month. Unknown release dates remain unannounced. | NEXUS-005 |
| FR-17 | Keep development lifecycle, publication approval and destination verification independent. Publishing requires owner/administrator approval. A planned date cannot change lifecycle automatically; a confirmed release preserves the existing ID, slug, profile and verified metadata. Only Released listings qualify for organic community rankings. | NEXUS-005, NEXUS-007, NEXUS-008 |

Submissions move from draft to submitted and then to approved, revision requested or rejected. Approved revisions publish only after approval. Published listings may be suspended and restored by administrators. Destination changes require fresh verification. Roles and ownership are enforced server-side.

Voting eligibility, vote window, review eligibility and verification evidence are defined in the [decision register](TECHNICAL_ARCHITECTURE.md#decision-register).

## Expanded discovery and community requirements (owner approved)
- Support browser, PC (including Steam), mobile and console titles; allow multiple platforms, independent of genre and online/offline play.
- Free guest submissions without account creation and registered developer self-service; verify contact and ownership before approval. Capture title, studio, descriptions, genre, platforms, business model, status, flexible release period, website/store links, screenshots, cover, logo and optional video links.
- Guest submissions must not publish immediately; protect private contact details and provide a safe ownership claim workflow.
- Registered players can follow released and upcoming games; release-date changes, releases and developer updates appear in their personal feed and in-platform notifications.
- Verified developers can post news, patch notes and release announcements; published posts appear on profiles, homepage news and the news page. Moderation applies.
- Daily, weekly, monthly, annual and all-time voting, with platform and genre filters. Annual awards and permanent Hall of Fame use eligible genuine votes only; no sponsored or synthetic influence.
- Keep BrowserGameRadar branding, readable white headline on dark hero, unobstructed animated radar and modern system typography.
