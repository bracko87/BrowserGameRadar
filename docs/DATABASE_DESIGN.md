# Database design

Use D1 with versioned SQL migrations and foreign keys. Store UTC timestamps, stable opaque record IDs and unique public slugs. Keep shared catalog tables equivalent across separate database bindings. Keep preview and infrastructure-test tables in the local stream.

| Entities | Purpose and constraints |
| --- | --- |
| users, sessions, developer_profiles | Identity and role references. Unique provider subject, expiring sessions and revocation when applicable. |
| games, game_revisions, verified_destinations | Publication state and immutable approved revision history. Keep host and verification evidence privately with review timestamps. Index published slug and owner. |
| categories, game_categories | Stable category slugs and unique game/category memberships. Index category-first discovery. |
| reviews, audit_events | Review ownership and moderation states. Append administrator decisions with actor, entity and timestamp. |
| votes, ranking_totals | Unique vote on game, voter key and policy-defined window. Totals keyed by scope, UTC period and game. Index score and stable tie-break. |
| feature_slots, news, releases, translations | Scheduled placements and editorial content. Unique locale per translated entity. |
| partnerships, placements, traffic_daily | Consent and approval history. Daily counts keyed by game, day and bounded attribution source. |
| callback_endpoints, callback_outbox | Verified partner endpoints and unique event per accepted vote and partner. Index due time and retry state. Signing secrets live in secret bindings or a separately approved secret store. |
| availability_state, availability_checks | Indexed next-check time, failure streak and bounded historical results. |
| test_runs, test_settings | Synthetic environment only. Store sanitized reporting metadata and versioned settings. |

Apply vote insertion, ranking increment and eligible outbox insertion atomically. Use a database-enforced unique key and a transaction or equivalent atomic batch whose side effects are conditional on insertion. Duplicate requests leave totals and rewards unchanged. Prove concurrent behavior in D1 before release. Define reconciliation and correction paths before purging pseudonymous vote keys.

Use bounded indexed lookups, cursor pagination where useful and execution-plan measurements at 100 and 500 games. Separate public fields from private evidence. Test migration and restore against isolated data. Retention and deletion rules require owner approval.

## Local pilot migration

`migrations/0001_local_pilot.sql` defines `games`, `categories`, `game_categories` and `infrastructure_test_records`. Game and category slugs are unique. The junction table has a composite primary key, cascading foreign keys and a category-first index. The test table stores synthetic restart markers only. The pilot has no votes, traffic or published listing data.

Run `npm run db:migrate` before local development. The command applies versioned migrations to `.wrangler/local`. `npm test` applies migrations to disposable state and verifies duplicate rejection, both foreign keys, cascading deletion and persistence across Wrangler sessions.

## Production migration review

The accepted local files remain intact. `0001_local_pilot.sql` includes the shared catalog and an infrastructure test table. `0002_catalog_preview.sql` includes a preview table, its editorial index and six real category definitions. Both original files stay local to preserve migration history and existing state.

Production `0001_catalog.sql` contains only the shared catalog DDL. Production `0002_category_taxonomy.sql` contains the six category definitions. The three shared tables are `games`, `categories` and `game_categories`. Preserve the primary keys, unique slugs, composite junction key, cascading foreign keys and category-first index in both streams when adding shared schema changes. The fixture file is seed data for the local preview store.

Production and local histories use distinct migration filenames. Use the commands in [Production D1](../README.md#production-d1) to verify and apply reviewed migrations. Check shared columns, keys and indexes against a disposable migrated local store and verify that `games` and `game_categories` are empty after this initialization.

The initialized production schema was verified with `categories`, `d1_migrations`, `game_categories` and `games`. Migration history records `0001_catalog.sql` followed by `0002_category_taxonomy.sql`. The six taxonomy records match the local schema rehearsal. `games` and `game_categories` have zero rows.

## Public interface schema

Both migration streams include identical `0003_public_catalog.sql` files. They add `public_game_details`, `game_languages`, and `editorial_picks` with foreign keys and publication, release, language and editorial indexes. The migration contains schema only.

A listing is public when its metadata has an effective UTC `published_at` timestamp. Until NEXUS-005 and NEXUS-007 implement verification and approval, there is no public publishing workflow. Official destinations and release dates must be verified before an approved operator adds them to the published metadata. The catalog accepts HTTPS links without embedded credentials. Missing metadata stays unavailable in the interface. Release dates are separate from dates added to the directory.

Directory queries bind keyword, category, language, limit and offset. Results use stable order by title or listing date, read up to 26 rows to detect another page and render 25 per page. The preview catalog joins test fixtures only in the isolated local mode.

Production migration `0003_public_catalog.sql` was applied and verified in region EEUR. At that checkpoint, the catalog had seven application tables, six taxonomy categories and zero games, profiles, language associations or editorial picks. Local preview fixture data stayed in the localhost store. NEXUS-005 later added catalogue metadata and three approved listings without adding tables.

## Catalogue lifecycle migration

`0004_catalogue_lifecycle.sql` in both migration streams adds a short description, primary category reference, nullable registration/guest/multiplayer availability flags, planned release date, development stage, listing approval state, official-site verification state and timestamp, and platform ownership disclosure. `games.slug` remains unique. The existing `description` remains the extended description and `verified_release_date` remains reserved for confirmed releases. Existing published rows are backfilled to listing state `published`; rows without a publication timestamp remain drafts. Added indexes cover lifecycle/publication, planned-release ordering and primary-category lookups. Category memberships continue to use the foreign-keyed `game_categories` junction for all primary and additional categories.

Development statuses are `In Development`, `Alpha`, `Beta`, `Early Access`, `Coming Soon`, `Released` and `Discontinued`. Listing states are `draft`, `pending_review`, `published` and `suspended`. Website verification is `unverified`, `verified` or `needs_review`. Nullable play-access flags mean unavailable/unknown; 0 and 1 are explicit values. These states are separate so a published profile can describe a game still under development. The public visibility predicate requires both publication state and an effective `published_at` timestamp. Only `Released` is eligible for released discovery and future organic rankings. The planned-date column never drives an automatic release transition.

The reviewed import `imports/nexus-005-authorized-catalogue.sql` contains exactly three owner-approved records and eight category links. It is idempotent by stable IDs and unique-key conflict handling. It includes no languages because no language inventory was supplied, and no fabricated ratings, reviews, votes, player counts or traffic. Tennis and ProPeloton point to their verified official HTTPS sites. Their SVG illustrations are original local directory artwork. Airlinerra has no published external destination or release date because none was verified; its local radar image is a generic placeholder. All three are disclosed as Next Quest Studio-owned promotions.

Production verification on 2026-12-06 confirmed migrations `0001_catalog.sql` through `0004_catalogue_lifecycle.sql`, six categories and exactly three published games. The new status/planned-date/category indexes and primary-category foreign key are present. The records are `tennis-legacy-rise-to-glory` (Released, no verified date), `propeloton-manager` (Coming Soon, planned 2026-12-10) and `airlinerra` (In Development, no date and no official URL). Production has no game-language rows, editorial picks, votes, reviews, preview fixtures or pilot diagnostic tables. The local preview database contains four isolated fixtures and zero owner-prefixed records; standard local D1 contains zero games.

### Release confirmation workflow

Do not schedule a date-based status update. An authorized administrator checks the official website and records confirmation evidence, then updates `development_status='Released'`, sets `upcoming=0`, records `verified_release_date` only if a date is independently documented, and updates `last_verified_at`. The transaction addresses the existing `games.id` and keeps the slug unchanged. The listing must already have approved publication state. Re-run the released/upcoming query tests before deployment. No such transition API exists yet; NEXUS-007 supplies the approved workflow and audit trail.
