-- 0008_developer_ownership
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
 created_at TEXT NOT NULL DEFAULT (bgr_utc_now()),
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

-- 0009_local_publication
CREATE TABLE submission_media (
 id TEXT PRIMARY KEY NOT NULL,
 submission_id TEXT NOT NULL REFERENCES game_submissions(id) ON DELETE CASCADE,
 slot TEXT NOT NULL CHECK(slot IN ('logo','cover','screenshot_1','screenshot_2','screenshot_3')),
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
 data BYTEA NOT NULL CHECK(length(data) BETWEEN 1 AND 524288),
 UNIQUE(submission_id,slot)
);

ALTER TABLE public_game_details ADD COLUMN release_period TEXT;

ALTER TABLE public_game_details ADD COLUMN media_links_json TEXT CHECK(media_links_json IS NULL OR bgr_json_valid(media_links_json));

-- 0010_owner_beta
ALTER TABLE game_submissions ADD COLUMN intake_kind TEXT NOT NULL DEFAULT 'local_test'
 CHECK(intake_kind IN ('local_test','owner_beta'));

CREATE INDEX game_submissions_kind ON game_submissions(intake_kind,created_at);

CREATE TABLE submission_publications (
 submission_id TEXT PRIMARY KEY NOT NULL REFERENCES game_submissions(id) ON DELETE CASCADE,
 game_id TEXT NOT NULL UNIQUE REFERENCES games(id) ON DELETE CASCADE,
 published_at TEXT NOT NULL DEFAULT (bgr_utc_now()),
 review_kind TEXT NOT NULL CHECK(review_kind IN ('local_test','owner_beta'))
);

-- 0011_public_guest
ALTER TABLE game_submissions ADD COLUMN public_guest BIGINT NOT NULL DEFAULT 0 CHECK(public_guest IN (0,1));

ALTER TABLE game_submissions ADD COLUMN verification_hash TEXT;

ALTER TABLE game_submissions ADD COLUMN verification_expires BIGINT;

ALTER TABLE game_submissions ADD COLUMN verification_sent_at TEXT;

ALTER TABLE game_submissions ADD COLUMN admin_notice_sent_at TEXT;

CREATE UNIQUE INDEX submission_verification_token ON game_submissions(verification_hash) WHERE verification_hash IS NOT NULL;

CREATE TABLE guest_intake_limits (
 scope TEXT NOT NULL, period TEXT NOT NULL, attempts BIGINT NOT NULL CHECK(attempts>0),
 PRIMARY KEY(scope,period)
);

-- 0012_direct_moderation
ALTER TABLE game_submissions ADD COLUMN review_ready_at TEXT;

ALTER TABLE game_submissions ADD COLUMN decision_subject TEXT;

ALTER TABLE game_submissions ADD COLUMN decision_body TEXT;

ALTER TABLE game_submissions ADD COLUMN decision_sent_at TEXT;

CREATE FUNCTION bgr_trigger_require_guest_review_ready() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
IF EXISTS(SELECT 1 FROM game_submissions s WHERE s.id=NEW.submission_id AND s.public_guest=1 AND (s.review_ready_at IS NULL OR s.status NOT IN ('pending_email','pending_review'))) THEN
 RAISE EXCEPTION USING MESSAGE = 'Guest submission must be ready for review', ERRCODE = '23514';
END IF;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER require_guest_review_ready BEFORE INSERT ON submission_publications FOR EACH ROW EXECUTE FUNCTION bgr_trigger_require_guest_review_ready();

-- 0013_hosted_community
CREATE TABLE account_email_links (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
 email TEXT NOT NULL CHECK(length(email) BETWEEN 3 AND 254),
 expires_at BIGINT NOT NULL,
 created_at BIGINT NOT NULL
);

CREATE INDEX account_email_links_expiry ON account_email_links(expires_at);

CREATE TABLE community_limits (
 scope TEXT NOT NULL, period TEXT NOT NULL, attempts BIGINT NOT NULL CHECK(attempts>0),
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

CREATE FUNCTION bgr_trigger_require_hosted_review_state() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
IF NEW.review_kind='owner_beta' AND NOT EXISTS(SELECT 1 FROM game_submissions s WHERE s.id=NEW.submission_id AND s.intake_kind='owner_beta' AND s.status IN ('pending_email','pending_review')) THEN
 RAISE EXCEPTION USING MESSAGE = 'Submission is not awaiting review', ERRCODE = '23514';
END IF;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER require_hosted_review_state BEFORE INSERT ON submission_publications FOR EACH ROW EXECUTE FUNCTION bgr_trigger_require_hosted_review_state();

CREATE FUNCTION bgr_trigger_require_verified_registered_owner() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
IF NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.account_id AND a.email_verified_at IS NOT NULL AND a.disabled_at IS NULL AND a.role='developer') THEN
 RAISE EXCEPTION USING MESSAGE = 'Verified developer required', ERRCODE = '23514';
END IF;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER require_verified_registered_owner BEFORE INSERT ON game_owners FOR EACH ROW EXECUTE FUNCTION bgr_trigger_require_verified_registered_owner();

-- 0014_password_accounts
ALTER TABLE accounts ADD COLUMN username TEXT CHECK(username IS NULL OR length(username) BETWEEN 3 AND 24);

CREATE UNIQUE INDEX accounts_username_unique ON accounts(lower(username)) WHERE username IS NOT NULL;
