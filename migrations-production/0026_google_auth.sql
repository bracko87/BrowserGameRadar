CREATE TABLE google_identities (
 subject TEXT PRIMARY KEY CHECK(length(subject) BETWEEN 1 AND 255),
 account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
 linked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE google_login_states (
 state_hash TEXT PRIMARY KEY CHECK(length(state_hash)=64),
 verifier TEXT NOT NULL CHECK(length(verifier)=64),
 next_path TEXT NOT NULL,
 link_account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX google_login_states_expiry ON google_login_states(expires_at);
