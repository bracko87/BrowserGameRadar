-- Ownership requests are separate from accepted ownership.
ALTER TABLE game_submissions ADD COLUMN submitted_by_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE game_submissions ADD COLUMN receipt_hash TEXT;
CREATE UNIQUE INDEX game_submissions_receipt ON game_submissions(receipt_hash) WHERE receipt_hash IS NOT NULL;
CREATE INDEX game_submissions_account ON game_submissions(submitted_by_account_id,created_at);
CREATE TABLE game_ownership_claims (
 id TEXT PRIMARY KEY NOT NULL,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
 submission_id TEXT REFERENCES game_submissions(id) ON DELETE CASCADE,
 evidence TEXT NOT NULL CHECK(length(evidence) BETWEEN 10 AND 2000),
 status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved','rejected','withdrawn')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 CHECK((game_id IS NOT NULL AND submission_id IS NULL) OR (game_id IS NULL AND submission_id IS NOT NULL))
);
CREATE UNIQUE INDEX ownership_claim_game ON game_ownership_claims(account_id,game_id) WHERE game_id IS NOT NULL AND status='pending_review';
CREATE UNIQUE INDEX ownership_claim_submission ON game_ownership_claims(account_id,submission_id) WHERE submission_id IS NOT NULL AND status='pending_review';
CREATE INDEX ownership_claim_queue ON game_ownership_claims(status,created_at);
CREATE TABLE game_owners (
 game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
 verified_at TEXT NOT NULL,
 verification_note TEXT NOT NULL CHECK(length(verification_note)>0)
);
CREATE INDEX game_owners_account ON game_owners(account_id);
