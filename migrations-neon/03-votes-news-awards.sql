-- 0015_all_time_vote_totals
CREATE TABLE game_vote_totals (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  demo_only BIGINT NOT NULL DEFAULT 0 CHECK(demo_only IN (0,1)),
  total_votes BIGINT NOT NULL DEFAULT 0 CHECK(total_votes >= 0),
  PRIMARY KEY(game_id,demo_only)
);

CREATE INDEX game_vote_totals_order ON game_vote_totals(demo_only,total_votes DESC,game_id);

-- 0016_votes_and_visitors
CREATE TABLE game_vote_events (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL,
  vote_day TEXT NOT NULL CHECK(length(vote_day)=10),
  demo_only BIGINT NOT NULL DEFAULT 0 CHECK(demo_only IN (0,1)),
  PRIMARY KEY(game_id,account_id,vote_day,demo_only)
);

CREATE INDEX game_vote_events_day ON game_vote_events(demo_only,vote_day,game_id);

CREATE TABLE daily_visitors (
  visit_day TEXT NOT NULL CHECK(length(visit_day)=10),
  visitor_key TEXT NOT NULL CHECK(length(visitor_key)=64),
  PRIMARY KEY(visit_day,visitor_key)
);

CREATE FUNCTION bgr_trigger_game_vote_events_add() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
INSERT INTO game_vote_totals(game_id,demo_only,total_votes) VALUES (NEW.game_id,NEW.demo_only,1)
  ON CONFLICT(game_id,demo_only) DO UPDATE SET total_votes=game_vote_totals.total_votes+1;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER game_vote_events_add AFTER INSERT ON game_vote_events FOR EACH ROW EXECUTE FUNCTION bgr_trigger_game_vote_events_add();

-- 0017_admin_game_media
CREATE TABLE admin_game_media (
  id TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK(slot IN ('logo','cover','screenshot_1','screenshot_2','screenshot_3')),
  mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
  data BYTEA NOT NULL CHECK(length(data)>0 AND length(data)<=524288),
  UNIQUE(game_id,slot)
);

-- 0018_community_expansion
CREATE INDEX game_vote_account_day ON game_vote_events(account_id,vote_day,demo_only);

CREATE TABLE news_review (
 id TEXT PRIMARY KEY NOT NULL,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 article_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 5000),
 image_url TEXT NOT NULL DEFAULT '',
 source_url TEXT NOT NULL DEFAULT '',
 article_type TEXT NOT NULL CHECK(article_type IN ('community','official')),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
 created_at TEXT NOT NULL,
 decided_at TEXT,
 reason TEXT NOT NULL DEFAULT '',
 notice_sent BIGINT NOT NULL DEFAULT 0 CHECK(notice_sent IN (0,1))
);

CREATE INDEX news_review_account_date ON news_review(account_id,created_at);

CREATE INDEX news_review_game_date ON news_review(game_id,created_at);

CREATE UNIQUE INDEX news_review_pending_article ON news_review(article_id) WHERE status='pending';

CREATE TABLE news_limits (
 id BIGINT PRIMARY KEY CHECK(id=1),
 game_week BIGINT NOT NULL CHECK(game_week BETWEEN 1 AND 20),
 account_week BIGINT NOT NULL CHECK(account_week BETWEEN 1 AND 50)
);

ALTER TABLE game_news ADD COLUMN image_url TEXT NOT NULL DEFAULT '';

ALTER TABLE game_news ADD COLUMN source_url TEXT NOT NULL DEFAULT '';

ALTER TABLE game_news ADD COLUMN article_type TEXT NOT NULL DEFAULT 'official' CHECK(article_type IN ('community','official'));

CREATE TABLE promotion_offers (
 id TEXT PRIMARY KEY NOT NULL, game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 types TEXT NOT NULL, requested TEXT NOT NULL, terms TEXT NOT NULL, partners TEXT NOT NULL DEFAULT '',
 available TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','active','paused','closed','rejected')),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, reason TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX promotion_one_current ON promotion_offers(game_id) WHERE status IN ('pending','active','paused');

CREATE TABLE promotion_applications (
 id TEXT PRIMARY KEY NOT NULL, offer_id TEXT NOT NULL REFERENCES promotion_offers(id) ON DELETE CASCADE,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 proposal TEXT NOT NULL, types TEXT NOT NULL, reply_email TEXT NOT NULL, created_at TEXT NOT NULL,
 delivery TEXT NOT NULL DEFAULT 'pending' CHECK(delivery IN ('pending','sent','failed')),
 UNIQUE(offer_id,account_id,game_id)
);

CREATE TABLE advertising_requests (
 id TEXT PRIMARY KEY NOT NULL, game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 creative_url TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, billing_email TEXT NOT NULL,
 requested_start TEXT NOT NULL, created_at TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','approved','active','rejected','cancelled')),
 reason TEXT NOT NULL DEFAULT '', starts_at TEXT, ends_at TEXT,
 amount_cents BIGINT NOT NULL DEFAULT 900 CHECK(amount_cents=900)
);

CREATE INDEX advertising_status_dates ON advertising_requests(status,starts_at,ends_at);

CREATE UNIQUE INDEX advertising_one_current ON advertising_requests(game_id) WHERE status IN ('pending','approved');

CREATE TABLE annual_awards (
 year BIGINT NOT NULL CHECK(year>=2026), category TEXT NOT NULL CHECK(category IN ('community','editor','rookie','free')),
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
 title_snapshot TEXT NOT NULL, votes BIGINT, reason TEXT NOT NULL,
 finalized_at TEXT NOT NULL, PRIMARY KEY(year,category,game_id)
);

CREATE TABLE award_finalized (
 year BIGINT NOT NULL,category TEXT NOT NULL CHECK(category IN ('community','editor','rookie','free')),
 finalized_at TEXT NOT NULL, PRIMARY KEY(year,category)
);

CREATE FUNCTION bgr_trigger_portal_daily_vote() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(NEW.account_id || ':' || NEW.vote_day || ':' || NEW.demo_only::text,0));
IF EXISTS(SELECT 1 FROM game_vote_events WHERE account_id=NEW.account_id AND vote_day=NEW.vote_day AND demo_only=NEW.demo_only) THEN
 RETURN NULL;
END IF;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER portal_daily_vote BEFORE INSERT ON game_vote_events FOR EACH ROW EXECUTE FUNCTION bgr_trigger_portal_daily_vote();

CREATE FUNCTION bgr_trigger_news_publish_after_review() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
IF OLD.status='pending' AND NEW.status='approved' THEN
 INSERT INTO game_news(id,game_id,account_id,title,body,published_at,updated_at,image_url,source_url,article_type)
 VALUES(NEW.article_id,NEW.game_id,NEW.account_id,NEW.title,NEW.body,NEW.decided_at,NEW.decided_at,NEW.image_url,NEW.source_url,NEW.article_type)
 ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,updated_at=excluded.updated_at,image_url=excluded.image_url,source_url=excluded.source_url,article_type=excluded.article_type;
 INSERT INTO game_activity(id,game_id,kind,message,created_at,news_id)
 VALUES(NEW.id,NEW.game_id,'news',NEW.title,NEW.decided_at,NEW.article_id);
END IF;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER news_publish_after_review AFTER UPDATE OF status ON news_review FOR EACH ROW EXECUTE FUNCTION bgr_trigger_news_publish_after_review();

CREATE FUNCTION bgr_trigger_awards_immutable_update() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
RAISE EXCEPTION USING MESSAGE = 'Final award is immutable', ERRCODE = '23514';
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER awards_immutable_update BEFORE UPDATE ON annual_awards FOR EACH ROW EXECUTE FUNCTION bgr_trigger_awards_immutable_update();

CREATE FUNCTION bgr_trigger_awards_immutable_delete() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
RAISE EXCEPTION USING MESSAGE = 'Final award is immutable', ERRCODE = '23514';
RETURN OLD;
END;
$bgr$;
CREATE TRIGGER awards_immutable_delete BEFORE DELETE ON annual_awards FOR EACH ROW EXECUTE FUNCTION bgr_trigger_awards_immutable_delete();

CREATE FUNCTION bgr_trigger_awards_closed() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
IF EXISTS(SELECT 1 FROM award_finalized WHERE year=NEW.year AND category=NEW.category) THEN
 RAISE EXCEPTION USING MESSAGE = 'Award category already finalized', ERRCODE = '23514';
END IF;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER awards_closed BEFORE INSERT ON annual_awards FOR EACH ROW EXECUTE FUNCTION bgr_trigger_awards_closed();

-- 0019_tennis_only_catalogue


-- 0020_monitoring_clicks
CREATE TABLE outbound_click_keys (
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 click_day TEXT NOT NULL CHECK(length(click_day)=10),
 browser_key TEXT NOT NULL CHECK(length(browser_key)=64),
 PRIMARY KEY(game_id,click_day,browser_key)
);

CREATE INDEX outbound_keys_day ON outbound_click_keys(click_day);

CREATE TABLE outbound_click_daily (
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 click_day TEXT NOT NULL CHECK(length(click_day)=10),
 clicks BIGINT NOT NULL CHECK(clicks>=0),
 PRIMARY KEY(game_id,click_day)
);

CREATE INDEX outbound_daily_day ON outbound_click_daily(click_day);

CREATE FUNCTION bgr_trigger_outbound_daily_count() RETURNS trigger LANGUAGE plpgsql AS $bgr$
BEGIN
INSERT INTO outbound_click_daily(game_id,click_day,clicks) VALUES(NEW.game_id,NEW.click_day,1)
 ON CONFLICT(game_id,click_day) DO UPDATE SET clicks=outbound_click_daily.clicks+1;
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER outbound_daily_count AFTER INSERT ON outbound_click_keys FOR EACH ROW EXECUTE FUNCTION bgr_trigger_outbound_daily_count();

-- 0021_platform_points
CREATE TABLE platform_point_runs (
 award_day TEXT PRIMARY KEY NOT NULL CHECK(length(award_day)=10 AND bgr_date(award_day) IS NOT NULL AND award_day=bgr_date(award_day)),
 recorded_at TEXT NOT NULL DEFAULT (bgr_utc_now())
);

CREATE TABLE platform_point_daily (
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 award_day TEXT NOT NULL REFERENCES platform_point_runs(award_day),
 points BIGINT NOT NULL CHECK(points BETWEEN 0 AND 4),
 PRIMARY KEY(game_id,award_day)
);

CREATE INDEX platform_point_daily_day ON platform_point_daily(award_day);

CREATE FUNCTION bgr_trigger_platform_point_award() RETURNS trigger LANGUAGE plpgsql AS $bgr$
DECLARE daily_budget integer := 30 + floor(random()*21)::integer;
BEGIN
INSERT INTO platform_point_daily(game_id,award_day,points)
 WITH eligible AS MATERIALIZED (
 SELECT d.game_id FROM public_game_details d
 WHERE d.listing_status='published' AND d.development_status='Released'
 AND bgr_julianday(d.published_at)<bgr_julianday(NEW.award_day)),
 selected AS (SELECT e.game_id FROM eligible e CROSS JOIN generate_series(1,4) s ORDER BY random() LIMIT daily_budget),
 totals AS (SELECT game_id,count(*) AS points FROM selected GROUP BY game_id)
 SELECT e.game_id,NEW.award_day,coalesce(t.points,0) FROM eligible e LEFT JOIN totals t USING(game_id);
RETURN NEW;
END;
$bgr$;
CREATE TRIGGER platform_point_award AFTER INSERT ON platform_point_runs FOR EACH ROW EXECUTE FUNCTION bgr_trigger_platform_point_award();
