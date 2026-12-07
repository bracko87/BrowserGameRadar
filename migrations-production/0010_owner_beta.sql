-- Distinguish genuine owner beta records from synthetic local tests.
ALTER TABLE game_submissions ADD COLUMN intake_kind TEXT NOT NULL DEFAULT 'local_test'
 CHECK(intake_kind IN ('local_test','owner_beta'));
CREATE INDEX game_submissions_kind ON game_submissions(intake_kind,created_at);
CREATE TABLE submission_publications_v2 (
 submission_id TEXT PRIMARY KEY NOT NULL REFERENCES game_submissions(id) ON DELETE CASCADE,
 game_id TEXT NOT NULL UNIQUE REFERENCES games(id) ON DELETE CASCADE,
 published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 review_kind TEXT NOT NULL CHECK(review_kind IN ('local_test','owner_beta'))
);
INSERT INTO submission_publications_v2 SELECT submission_id,game_id,published_at,review_kind FROM submission_publications;
DROP TABLE submission_publications;
ALTER TABLE submission_publications_v2 RENAME TO submission_publications;
