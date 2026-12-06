# Functional requirements

| ID | Required behavior | Delivery |
| --- | --- | --- |
| FR-01 | Browse published listings, search names and descriptions, filter by category and supported attributes, and paginate results. Each profile shows metadata, reviews and a link to the approved official destination. | NEXUS-005, NEXUS-007 |
| FR-02 | Homepage surfaces staff-selected featured games, a deterministic Game of the Day and links to current rankings and discovery. Unpublished games are excluded. | NEXUS-004B |
| FR-03 | Eligible players can vote and receive a clear accepted or duplicate result. Publish monthly, category and all-time rankings with stable tie-breaking. Use UTC month boundaries. | NEXUS-008 |
| FR-04 | Developers register and authenticate, manage owned submissions and approved listing changes, and see review status and reasons in the Developer Control Center. | NEXUS-006 |
| FR-05 | Administrators verify ownership, destinations and media rights, approve or request revisions, suspend listings, moderate reviews and manage editorial features with an audit trail. The Administrator Control Center also exposes test configuration and reports. | NEXUS-007, NEXUS-022 |
| FR-06 | Eligible players submit reviews and report abuse. Publish reviews only after the configured moderation workflow permits it. Provide a report and removal process. | NEXUS-006, NEXUS-007 |
| FR-07 | Publish gaming news and a release calendar with dated entries, status and date-change handling. | NEXUS-011 |
| FR-08 | Developers see aggregate outbound traffic for their own games. Administrators can distinguish attribution, synthetic activity and quota-related collection gaps. | NEXUS-010 |
| FR-09 | Developers manage opt-in cross-promotion placements and attribution. Administrators can approve, pause and revoke placements. Public placements disclose the relationship. | NEXUS-009 |
| FR-10 | Deliver authenticated vote reward callbacks for eligible accepted votes with an opaque reward reference, replay protection, idempotency and bounded retries. | NEXUS-010 |
| FR-11 | Check verified destinations automatically, retain recent results and surface persistent failures or changed redirect destinations for administrator review. | NEXUS-018 |
| FR-12 | Provide crawlable public HTML, stable URLs, canonical metadata and sitemap, locale-aware routes and externalized UI copy. Launch in English with German legal pages. Emit hreflang only for published equivalents. | NEXUS-012, NEXUS-015 |
| FR-13 | Launch with 100 distinct verified games, then support 500+ listings with measured budget headroom. | NEXUS-013, NEXUS-016 |

Submissions move from draft to submitted and then to approved, revision requested or rejected. Approved revisions publish only after approval. Published listings may be suspended and restored by administrators. Destination changes require fresh verification. Roles and ownership are enforced server-side.

Voting eligibility, vote window, review eligibility and verification evidence are defined in the [decision register](TECHNICAL_ARCHITECTURE.md#decision-register).
