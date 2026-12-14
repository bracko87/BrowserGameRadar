-- Optional, disabled-by-default integration with Tennis Legacy.
-- Apply on Neon only, after 05-guest-voting.sql. Never backfill votes.
BEGIN;
CREATE TABLE bgr_tennis_vote_outbox (
 token uuid PRIMARY KEY,
 vote_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 delivered_at timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX bgr_tennis_outbox_pending ON bgr_tennis_vote_outbox(next_attempt_at) WHERE delivered_at IS NULL;
REVOKE ALL ON bgr_tennis_vote_outbox FROM PUBLIC;
-- Original ballot functions remain unchanged. The accepted vote and its receipt
-- are committed atomically, in the same transaction, for this exact listing.
CREATE FUNCTION bgr_cast_tennis_guest_vote(p_game text,p_day text,p_browser text,p_network text,p_token uuid)
RETURNS text LANGUAGE plpgsql SET search_path=public,pg_temp AS $vote$
DECLARE result text;
BEGIN
 result:=bgr_cast_guest_vote(p_game,p_day,p_browser,p_network);
 IF result='accepted' AND p_token IS NOT NULL AND EXISTS(SELECT 1 FROM games WHERE id=p_game AND slug='tennis-legacy-rise-to-glory') THEN
  INSERT INTO bgr_tennis_vote_outbox(token) VALUES(p_token) ON CONFLICT(token) DO NOTHING;
 END IF;
 RETURN result;
END
$vote$;
CREATE FUNCTION bgr_cast_tennis_account_vote(p_game text,p_account text,p_day text,p_browser text,p_token uuid)
RETURNS text LANGUAGE plpgsql SET search_path=public,pg_temp AS $vote$
DECLARE result text;
BEGIN
 result:=bgr_cast_account_vote(p_game,p_account,p_day,p_browser);
 IF result='accepted' AND p_token IS NOT NULL AND EXISTS(SELECT 1 FROM games WHERE id=p_game AND slug='tennis-legacy-rise-to-glory') THEN
  INSERT INTO bgr_tennis_vote_outbox(token) VALUES(p_token) ON CONFLICT(token) DO NOTHING;
 END IF;
 RETURN result;
END
$vote$;
REVOKE ALL ON FUNCTION bgr_cast_tennis_guest_vote(text,text,text,text,uuid),bgr_cast_tennis_account_vote(text,text,text,text,uuid) FROM PUBLIC;
COMMIT;
