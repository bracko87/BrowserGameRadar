-- Hosted passwordless accounts and community features. Existing local account schema retained.
CREATE TABLE account_email_links (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
 email TEXT NOT NULL CHECK(length(email) BETWEEN 3 AND 254),
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX account_email_links_expiry ON account_email_links(expires_at);
CREATE TABLE community_limits (
 scope TEXT NOT NULL, period TEXT NOT NULL, attempts INTEGER NOT NULL CHECK(attempts>0),
 PRIMARY KEY(scope,period)
);
CREATE TABLE game_follows (
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL,
 PRIMARY KEY(account_id,game_id)
);
CREATE INDEX game_follows_game ON game_follows(game_id,account_id);
CREATE TABLE game_likes (
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL,
 PRIMARY KEY(account_id,game_id)
);
CREATE INDEX game_likes_game ON game_likes(game_id,account_id);
CREATE TABLE game_news (
 id TEXT PRIMARY KEY NOT NULL,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 5000),
 published_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX game_news_latest ON game_news(published_at DESC,id);
CREATE INDEX game_news_game ON game_news(game_id,published_at DESC);
CREATE TABLE game_activity (
 id TEXT PRIMARY KEY NOT NULL,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('release','update','news')),
 message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 300),
 created_at TEXT NOT NULL,
 news_id TEXT REFERENCES game_news(id) ON DELETE CASCADE
);
CREATE INDEX game_activity_game ON game_activity(game_id,created_at DESC);
CREATE TABLE account_preferences (
 account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 notifications_read_at TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z'
);
CREATE TRIGGER require_hosted_review_state BEFORE INSERT ON submission_publications
WHEN NEW.review_kind='owner_beta' AND NOT EXISTS(SELECT 1 FROM game_submissions s WHERE s.id=NEW.submission_id AND s.intake_kind='owner_beta' AND s.status IN ('pending_email','pending_review'))
BEGIN SELECT RAISE(ABORT,'Submission is not awaiting review'); END;
CREATE TRIGGER require_verified_registered_owner BEFORE INSERT ON game_owners
WHEN NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.account_id AND a.email_verified_at IS NOT NULL AND a.disabled_at IS NULL AND a.role='developer')
BEGIN SELECT RAISE(ABORT,'Verified developer required'); END;
