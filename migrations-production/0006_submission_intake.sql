-- Private intake only. A submission never creates a public game.
CREATE TABLE game_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  developer TEXT NOT NULL CHECK(length(developer) BETWEEN 1 AND 120),
  contact_email TEXT NOT NULL CHECK(length(contact_email) BETWEEN 3 AND 254),
  details_json TEXT NOT NULL CHECK(json_valid(details_json)),
  status TEXT NOT NULL DEFAULT 'pending_email' CHECK(status IN ('pending_email','pending_review','rejected','withdrawn')),
  email_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK(status <> 'pending_review' OR email_verified_at IS NOT NULL)
);
CREATE INDEX game_submissions_queue ON game_submissions(status,created_at,id);
