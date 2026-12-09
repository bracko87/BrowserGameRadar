CREATE TABLE player_reviews (
 id TEXT PRIMARY KEY NOT NULL, game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 500),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 updated_at TEXT NOT NULL, published_at TEXT, UNIQUE(game_id,account_id)
);
CREATE INDEX player_reviews_public ON player_reviews(game_id,status,published_at DESC,id);
CREATE INDEX player_reviews_queue ON player_reviews(status,updated_at);
CREATE TRIGGER notify_listing_publication AFTER INSERT ON submission_publications
WHEN NEW.review_kind='owner_beta'
BEGIN
 INSERT INTO game_activity(id,game_id,kind,message,created_at)
 VALUES(lower(hex(randomblob(16))),NEW.game_id,'update','Game listing published.',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TRIGGER notify_catalogue_change AFTER UPDATE ON public_game_details
WHEN NEW.listing_status='published' AND OLD.listing_status='published' AND (
 OLD.development_status IS NOT NEW.development_status OR OLD.planned_release_date IS NOT NEW.planned_release_date OR OLD.release_period IS NOT NEW.release_period OR OLD.verified_release_date IS NOT NEW.verified_release_date
 OR OLD.description IS NOT NEW.description OR OLD.short_description IS NOT NEW.short_description OR OLD.developer IS NOT NEW.developer OR OLD.business_model IS NOT NEW.business_model
 OR OLD.official_url IS NOT NEW.official_url OR OLD.artwork IS NOT NEW.artwork OR OLD.logo IS NOT NEW.logo OR OLD.media_links_json IS NOT NEW.media_links_json OR OLD.primary_category_id IS NOT NEW.primary_category_id
 OR OLD.registration_required IS NOT NEW.registration_required OR OLD.guest_access IS NOT NEW.guest_access OR OLD.multiplayer_availability IS NOT NEW.multiplayer_availability)
BEGIN
 INSERT INTO game_activity(id,game_id,kind,message,created_at)
 VALUES(lower(hex(randomblob(16))),NEW.game_id,
 CASE WHEN OLD.development_status IS NOT NEW.development_status OR OLD.planned_release_date IS NOT NEW.planned_release_date OR OLD.release_period IS NOT NEW.release_period OR OLD.verified_release_date IS NOT NEW.verified_release_date THEN 'release' ELSE 'update' END,
 CASE WHEN OLD.development_status IS NOT NEW.development_status OR OLD.planned_release_date IS NOT NEW.planned_release_date OR OLD.release_period IS NOT NEW.release_period OR OLD.verified_release_date IS NOT NEW.verified_release_date THEN 'Release information updated: '||NEW.development_status ELSE 'Game information and media updated.' END,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TRIGGER notify_title_change AFTER UPDATE OF title ON games
WHEN OLD.title IS NOT NEW.title AND EXISTS(SELECT 1 FROM public_game_details d WHERE d.game_id=NEW.id AND d.listing_status='published')
BEGIN
 INSERT INTO game_activity(id,game_id,kind,message,created_at)
 VALUES(lower(hex(randomblob(16))),NEW.id,'update','Game title updated.',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
