-- Guest intake is a distinct workflow within hosted submissions; never auto-publish.
ALTER TABLE game_submissions ADD COLUMN public_guest INTEGER NOT NULL DEFAULT 0 CHECK(public_guest IN (0,1));
ALTER TABLE game_submissions ADD COLUMN verification_hash TEXT;
ALTER TABLE game_submissions ADD COLUMN verification_expires INTEGER;
ALTER TABLE game_submissions ADD COLUMN verification_sent_at TEXT;
ALTER TABLE game_submissions ADD COLUMN admin_notice_sent_at TEXT;
CREATE UNIQUE INDEX submission_verification_token ON game_submissions(verification_hash) WHERE verification_hash IS NOT NULL;
CREATE TABLE guest_intake_limits (
 scope TEXT NOT NULL, period TEXT NOT NULL, attempts INTEGER NOT NULL CHECK(attempts>0),
 PRIMARY KEY(scope,period)
);
CREATE TRIGGER require_guest_verification BEFORE INSERT ON submission_publications
WHEN EXISTS(SELECT 1 FROM game_submissions s WHERE s.id=NEW.submission_id AND s.public_guest=1 AND (s.email_verified_at IS NULL OR s.status<>'pending_review'))
BEGIN SELECT RAISE(ABORT,'Guest email verification required'); END;
