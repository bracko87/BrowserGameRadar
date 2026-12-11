-- PostgreSQL equivalents for the existing UTC text timestamp, JSON and date checks.
CREATE FUNCTION bgr_utc_now() RETURNS text LANGUAGE sql STABLE AS $bgr$
 SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$bgr$;
CREATE FUNCTION bgr_json_valid(value text) RETURNS boolean LANGUAGE sql IMMUTABLE STRICT AS $bgr$
 SELECT value IS JSON;
$bgr$;
CREATE FUNCTION bgr_date(value text) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $bgr$
BEGIN
 IF value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN NULL; END IF;
 RETURN to_char(value::date,'YYYY-MM-DD');
EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN NULL;
END;
$bgr$;
CREATE FUNCTION bgr_julianday(value text) RETURNS double precision LANGUAGE plpgsql STABLE STRICT AS $bgr$
BEGIN
 RETURN extract(epoch FROM (value::timestamp AT TIME ZONE 'UTC'))/86400.0+2440587.5;
EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN NULL;
END;
$bgr$;

-- 0001_catalog
CREATE TABLE games (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (bgr_utc_now())
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE game_categories (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, category_id)
);

CREATE INDEX game_categories_by_category ON game_categories (category_id, game_id);

-- 0002_category_taxonomy


-- 0003_public_catalog
CREATE TABLE public_game_details (
  game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  developer TEXT,
  business_model TEXT,
  artwork TEXT,
  logo TEXT,
  official_url TEXT,
  verified_release_date TEXT,
  upcoming BIGINT NOT NULL DEFAULT 0 CHECK (upcoming IN (0, 1)),
  published_at TEXT
);

CREATE INDEX public_game_details_publication ON public_game_details (published_at, game_id);

CREATE INDEX public_game_details_release ON public_game_details (upcoming, verified_release_date, game_id);

CREATE TABLE game_languages (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (game_id, code)
);

CREATE INDEX game_languages_by_code ON game_languages (code, game_id);

CREATE TABLE editorial_picks (
  selected_on TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE
);

CREATE INDEX editorial_picks_by_game ON editorial_picks (game_id);

-- 0004_catalogue_lifecycle
ALTER TABLE public_game_details ADD COLUMN short_description TEXT;

ALTER TABLE public_game_details ADD COLUMN primary_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL;

ALTER TABLE public_game_details ADD COLUMN registration_required BIGINT CHECK (registration_required IN (0, 1));

ALTER TABLE public_game_details ADD COLUMN guest_access BIGINT CHECK (guest_access IN (0, 1));

ALTER TABLE public_game_details ADD COLUMN multiplayer_availability BIGINT CHECK (multiplayer_availability IN (0, 1));

ALTER TABLE public_game_details ADD COLUMN planned_release_date TEXT;

ALTER TABLE public_game_details ADD COLUMN development_status TEXT NOT NULL DEFAULT 'Released'
  CHECK (development_status IN ('In Development', 'Alpha', 'Beta', 'Early Access', 'Coming Soon', 'Released', 'Discontinued'));

ALTER TABLE public_game_details ADD COLUMN listing_status TEXT NOT NULL DEFAULT 'draft'
  CHECK (listing_status IN ('draft', 'pending_review', 'published', 'suspended'));

ALTER TABLE public_game_details ADD COLUMN website_verification_status TEXT NOT NULL DEFAULT 'unverified'
  CHECK (website_verification_status IN ('unverified', 'verified', 'needs_review'));

ALTER TABLE public_game_details ADD COLUMN last_verified_at TEXT;

ALTER TABLE public_game_details ADD COLUMN platform_owned BIGINT NOT NULL DEFAULT 0 CHECK (platform_owned IN (0, 1));

CREATE INDEX public_game_details_status_listing ON public_game_details (development_status, listing_status, published_at, game_id);

CREATE INDEX public_game_details_planned_release ON public_game_details (planned_release_date, development_status, game_id);

CREATE INDEX public_game_details_primary_category ON public_game_details (primary_category_id, game_id);

-- 0005_game_platforms
CREATE TABLE platforms (
  slug TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE game_platforms (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  platform_slug TEXT NOT NULL REFERENCES platforms(slug),
  PRIMARY KEY (game_id,platform_slug)
);

CREATE INDEX game_platforms_by_platform ON game_platforms(platform_slug,game_id);

-- 0006_submission_intake
CREATE TABLE game_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  developer TEXT NOT NULL CHECK(length(developer) BETWEEN 1 AND 120),
  contact_email TEXT NOT NULL CHECK(length(contact_email) BETWEEN 3 AND 254),
  details_json TEXT NOT NULL CHECK(bgr_json_valid(details_json)),
  status TEXT NOT NULL DEFAULT 'pending_email' CHECK(status IN ('pending_email','pending_review','rejected','withdrawn')),
  email_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (bgr_utc_now()),
  CHECK(status <> 'pending_review' OR email_verified_at IS NOT NULL)
);

CREATE INDEX game_submissions_queue ON game_submissions(status,created_at,id);

-- 0007_account_foundation
CREATE TABLE accounts (
 id TEXT PRIMARY KEY NOT NULL,
 email TEXT NOT NULL UNIQUE CHECK(length(email) BETWEEN 3 AND 254),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 80),
 role TEXT NOT NULL CHECK(role IN ('player','developer','admin')),
 password_salt TEXT NOT NULL CHECK(length(password_salt)=32),
 password_hash TEXT NOT NULL CHECK(length(password_hash)=64),
 password_iterations BIGINT NOT NULL CHECK(password_iterations >= 600000),
 email_verified_at TEXT,
 created_at TEXT NOT NULL DEFAULT (bgr_utc_now()),
 disabled_at TEXT
);

CREATE TABLE account_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at BIGINT NOT NULL,
 created_at BIGINT NOT NULL
);

CREATE INDEX account_sessions_account ON account_sessions(account_id);

CREATE INDEX account_sessions_expiry ON account_sessions(expires_at);

CREATE TABLE account_login_limits (
 key_hash TEXT PRIMARY KEY NOT NULL,
 window_start BIGINT NOT NULL,
 attempts BIGINT NOT NULL CHECK(attempts > 0)
);
