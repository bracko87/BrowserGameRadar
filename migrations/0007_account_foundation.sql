-- Local account foundation; no administrator can be self-registered.
CREATE TABLE accounts (
 id TEXT PRIMARY KEY NOT NULL,
 email TEXT NOT NULL UNIQUE CHECK(length(email) BETWEEN 3 AND 254),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 80),
 role TEXT NOT NULL CHECK(role IN ('player','developer','admin')),
 password_salt TEXT NOT NULL CHECK(length(password_salt)=32),
 password_hash TEXT NOT NULL CHECK(length(password_hash)=64),
 password_iterations INTEGER NOT NULL CHECK(password_iterations >= 600000),
 email_verified_at TEXT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 disabled_at TEXT
);
CREATE TABLE account_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX account_sessions_account ON account_sessions(account_id);
CREATE INDEX account_sessions_expiry ON account_sessions(expires_at);
CREATE TABLE account_login_limits (
 key_hash TEXT PRIMARY KEY NOT NULL,
 window_start INTEGER NOT NULL,
 attempts INTEGER NOT NULL CHECK(attempts > 0)
);
