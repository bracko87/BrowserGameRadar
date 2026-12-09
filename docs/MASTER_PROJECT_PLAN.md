# Master project plan

Build a professional international platform for browser, PC, mobile and console game discovery, voting and developer partnerships. Publish 100 verified listings at launch and plan capacity for 500+. English is the initial product language. German legal pages are a launch requirement. Games run at their official destinations.

Keep additional monthly operating costs at zero. Use GitHub for source control, Netlify Free for website hosting, a Cloudflare Worker for the D1 backend, and the existing D1 Free database (NEXUS-024; migration subject to acceptance). Paid Supabase, subscriptions and automatic upgrades are out of scope. Paid infrastructure requires explicit owner approval. The owner registered browsergameradar.com. Use the existing Free zone and the canonical HTTPS www origin for the hosted preview.

## Package dependencies

Prerequisites below apply to package acceptance. Drafting, design and independent spikes may overlap. See [Acceptance criteria](ACCEPTANCE_CRITERIA.md) for exit evidence and [Development timeline](DEVELOPMENT_TIMELINE.md) for sequencing.

| Package | Scope | Prerequisites |
| --- | --- | --- |
| NEXUS-001 | Competition analysis and domain verification | None |
| NEXUS-001A | Official BrowserGameRadar naming | None |
| NEXUS-002 | Master project design and requirements | NEXUS-001A |
| NEXUS-003 | Technical infrastructure setup | NEXUS-002 |
| NEXUS-004 | Public directory, profiles, rankings, discovery and partnership interfaces | NEXUS-003, NEXUS-004A |
| NEXUS-004A | Brand identity and visual system | NEXUS-002 |
| NEXUS-004B | Homepage implementation | NEXUS-004, NEXUS-005, NEXUS-008 |
| NEXUS-004C | Local homepage refinement, animated radar and promotional previews | NEXUS-004A, NEXUS-004B local scope |
| NEXUS-005 | Verified game catalogue, lifecycle profiles and Coming Soon discovery | NEXUS-003, NEXUS-004 |
| NEXUS-006 | Developer registration and submissions | NEXUS-005 |
| NEXUS-007 | Administrator approval system | NEXUS-006 |
| NEXUS-008 | Voting, rankings and anti-abuse protection | NEXUS-005, NEXUS-007 |
| NEXUS-009 | Cross-promotion marketplace and partnership workflows | NEXUS-007 |
| NEXUS-010 | Analytics, genuine visitor aggregates and voting callback API | NEXUS-008, NEXUS-009 |
| NEXUS-011 | News and release calendar | NEXUS-004, NEXUS-007 |
| NEXUS-012 | SEO and multilingual architecture | NEXUS-004B, NEXUS-011 |
| NEXUS-013 | First 100 verified games | NEXUS-001, NEXUS-007 |
| NEXUS-014 | Developer outreach and partnerships | NEXUS-009 |
| NEXUS-015 | Official launch | NEXUS-010, NEXUS-012, NEXUS-013, NEXUS-014, NEXUS-018, NEXUS-022 |
| NEXUS-016 | Expansion toward 500 games | NEXUS-015 |
| NEXUS-017 | Optional monetization and monthly advertising reservations | NEXUS-015, owner opt-in |
| NEXUS-018 | Automated game availability monitoring | NEXUS-007 |
| NEXUS-019 | Organic traffic growth engine | NEXUS-015 |
| NEXUS-020 | Functional and geographic testing | NEXUS-010, NEXUS-012, NEXUS-018 |
| NEXUS-021 | Cross-browser and device testing | NEXUS-020 |
| NEXUS-022 | Automated test reporting | NEXUS-020, NEXUS-021 |

## NEXUS-005 permanent catalogue rules

Store development lifecycle separately from listing approval and website verification. Supported stages are In Development, Alpha, Beta, Early Access, Coming Soon, Released and Discontinued. A planned date never advances a game automatically. An administrator confirms an official release, records evidence and changes the stage while preserving the game ID, slug, profile and verified details. Only Released games are eligible for NEXUS-008 organic rankings. Platform ownership is disclosed and does not change vote eligibility. Upcoming games appear in Coming Soon discovery and stay out of released rankings.

## Owner-approved scope expansion (2026-12-07)

| Package | Scope | Prerequisites |
| --- | --- | --- |
| NEXUS-004D | Modern high-contrast homepage and public frontend | NEXUS-004 |
| NEXUS-005B | Multi-platform catalogue, platform filters and store links | NEXUS-005 |
| NEXUS-006A | Guest submission, email verification, moderation queue | NEXUS-005B |
| NEXUS-006B | Registered developer submissions and profile management | NEXUS-006 |
| NEXUS-006C | Ownership verification and claiming existing listings | NEXUS-006A, NEXUS-006B |
| NEXUS-008A | Annual awards by platform and genre | NEXUS-008 |
| NEXUS-008B | Permanent annual results and Hall of Fame | NEXUS-008A |
| NEXUS-011A | Follow games | NEXUS-006 |
| NEXUS-011B | Developer updates and personal feed | NEXUS-006C, NEXUS-011A |
| NEXUS-011C | Release and news notifications | NEXUS-011B |

Platform, genre, online/offline and business model are distinct classifications. Guest and registered submissions are free and enter moderation; contact details are private. Only verified owners can manage published profiles and news. Keep preview protections until acceptance. No synthetic traffic, votes or sponsored influence on rankings. No paid services without owner approval.

| NEXUS-024 | Netlify/GitHub workflow and protected hosted beta cutover | NEXUS-023, validated staging |

## Public community expansion (2026-12-09)
See [Public community expansion design](PUBLIC_COMMUNITY_EXPANSION.md) for the owner's requested moderated member news, cross-promotion marketplace, €9 advertising proposal, four annual awards, portal-wide daily vote policy and embeddable vote buttons. The specification distinguishes requested rules from recommended defaults; implementation and production acceptance are pending. It supersedes the older direct-publication news and launch platform/genre-award scope when the new packages are implemented. Synthetic testing is isolated from real metrics.
