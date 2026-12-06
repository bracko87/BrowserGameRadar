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
