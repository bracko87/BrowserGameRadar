-- Synthetic disposable schema; no production snapshot or connections.
CREATE TABLE games(id text PRIMARY KEY,slug text NOT NULL);
CREATE TABLE accounts(id text PRIMARY KEY,disabled_at text,email_verified_at text,role text);
CREATE TABLE public_game_details(game_id text PRIMARY KEY,listing_status text,development_status text,website_verification_status text,published_at text);
CREATE TABLE game_vote_events(game_id text,account_id text,vote_day text,demo_only bigint,PRIMARY KEY(game_id,account_id,vote_day,demo_only));
CREATE TABLE game_vote_totals(game_id text,demo_only bigint,total_votes bigint);
CREATE FUNCTION bgr_utc_now() RETURNS text LANGUAGE sql AS $$SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS')$$;
INSERT INTO games VALUES('tennis','tennis-legacy-rise-to-glory'),('other','other-game');
INSERT INTO accounts VALUES('player',NULL,'2026-01-01','player');
INSERT INTO public_game_details VALUES('tennis','published','Released','verified','2026-01-01'),('other','published','Released','verified','2026-01-01');
\ir ../migrations-neon/05-guest-voting.sql
\ir ../migrations-neon/09-tennis-vote-receipts.sql
BEGIN;
DO $test$
DECLARE d text:=to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD');
 a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002'; c uuid:='00000000-0000-4000-8000-000000000003';
BEGIN
 IF bgr_cast_tennis_guest_vote('tennis',d,repeat('a',64),repeat('b',64),a)<>'accepted' THEN RAISE EXCEPTION 'real ballot rejected';END IF;
 IF bgr_cast_tennis_guest_vote('tennis',d,repeat('c',64),repeat('b',64),b)<>'already' THEN RAISE EXCEPTION 'network limit changed';END IF;
 IF bgr_cast_tennis_guest_vote('other',d,repeat('d',64),repeat('e',64),b)<>'accepted' THEN RAISE EXCEPTION 'ordinary ballot changed';END IF;
 IF bgr_cast_tennis_account_vote('tennis','player',d,repeat('f',64),c)<>'accepted' THEN RAISE EXCEPTION 'account ballot rejected';END IF;
 IF bgr_cast_tennis_account_vote('tennis','player',d,repeat('1',64),b)<>'already' THEN RAISE EXCEPTION 'duplicate account ballot';END IF;
 IF (SELECT count(*) FROM bgr_tennis_vote_outbox)<>2 OR EXISTS(SELECT 1 FROM bgr_tennis_vote_outbox WHERE token=b) THEN RAISE EXCEPTION 'unaccepted or other-game receipt';END IF;
 IF (SELECT count(*) FROM guest_vote_events)<>2 OR (SELECT count(*) FROM game_vote_events)<>1 THEN RAISE EXCEPTION 'vote totals changed';END IF;
END
$test$;
ROLLBACK;
DO $test$ BEGIN
 IF EXISTS(SELECT 1 FROM bgr_tennis_vote_outbox) OR EXISTS(SELECT 1 FROM guest_vote_events) OR EXISTS(SELECT 1 FROM game_vote_events) THEN RAISE EXCEPTION 'receipt or ballot survived rollback';END IF;
END $test$;
