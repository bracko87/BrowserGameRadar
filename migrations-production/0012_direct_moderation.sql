-- Explicit administrator review readiness does not assert email ownership.
ALTER TABLE game_submissions ADD COLUMN review_ready_at TEXT;
ALTER TABLE game_submissions ADD COLUMN decision_subject TEXT;
ALTER TABLE game_submissions ADD COLUMN decision_body TEXT;
ALTER TABLE game_submissions ADD COLUMN decision_sent_at TEXT;
UPDATE game_submissions SET review_ready_at=COALESCE(email_verified_at,created_at)
 WHERE public_guest=1 AND status IN ('pending_email','pending_review');
DROP TRIGGER require_guest_verification;
CREATE TRIGGER require_guest_review_ready BEFORE INSERT ON submission_publications
WHEN EXISTS(SELECT 1 FROM game_submissions s WHERE s.id=NEW.submission_id AND s.public_guest=1 AND (s.review_ready_at IS NULL OR s.status NOT IN ('pending_email','pending_review')))
BEGIN SELECT RAISE(ABORT,'Guest submission must be ready for review'); END;
