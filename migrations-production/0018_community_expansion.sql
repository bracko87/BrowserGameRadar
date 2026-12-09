-- Preserve existing ballots, enforce portal-wide daily cap on future inserts.
CREATE INDEX game_vote_account_day ON game_vote_events(account_id,vote_day,demo_only);
CREATE TRIGGER portal_daily_vote BEFORE INSERT ON game_vote_events
WHEN EXISTS(SELECT 1 FROM game_vote_events WHERE account_id=NEW.account_id AND vote_day=NEW.vote_day AND demo_only=NEW.demo_only)
BEGIN SELECT RAISE(IGNORE); END;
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
 notice_sent INTEGER NOT NULL DEFAULT 0 CHECK(notice_sent IN (0,1))
);
CREATE INDEX news_review_account_date ON news_review(account_id,created_at);
CREATE INDEX news_review_game_date ON news_review(game_id,created_at);
CREATE UNIQUE INDEX news_review_pending_article ON news_review(article_id) WHERE status='pending';
CREATE TABLE news_limits (
 id INTEGER PRIMARY KEY CHECK(id=1),
 game_week INTEGER NOT NULL CHECK(game_week BETWEEN 1 AND 20),
 account_week INTEGER NOT NULL CHECK(account_week BETWEEN 1 AND 50)
);
INSERT INTO news_limits VALUES(1,2,5);
ALTER TABLE game_news ADD COLUMN image_url TEXT NOT NULL DEFAULT '';
ALTER TABLE game_news ADD COLUMN source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE game_news ADD COLUMN article_type TEXT NOT NULL DEFAULT 'official' CHECK(article_type IN ('community','official'));
CREATE TRIGGER news_publish_after_review AFTER UPDATE OF status ON news_review
WHEN OLD.status='pending' AND NEW.status='approved'
BEGIN
 INSERT INTO game_news(id,game_id,account_id,title,body,published_at,updated_at,image_url,source_url,article_type)
 VALUES(NEW.article_id,NEW.game_id,NEW.account_id,NEW.title,NEW.body,NEW.decided_at,NEW.decided_at,NEW.image_url,NEW.source_url,NEW.article_type)
 ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,updated_at=excluded.updated_at,image_url=excluded.image_url,source_url=excluded.source_url,article_type=excluded.article_type;
 INSERT INTO game_activity(id,game_id,kind,message,created_at,news_id)
 VALUES(NEW.id,NEW.game_id,'news',NEW.title,NEW.decided_at,NEW.article_id);
END;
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
 amount_cents INTEGER NOT NULL DEFAULT 900 CHECK(amount_cents=900)
);
CREATE INDEX advertising_status_dates ON advertising_requests(status,starts_at,ends_at);
CREATE UNIQUE INDEX advertising_one_current ON advertising_requests(game_id) WHERE status IN ('pending','approved');
CREATE TABLE annual_awards (
 year INTEGER NOT NULL CHECK(year>=2026), category TEXT NOT NULL CHECK(category IN ('community','editor','rookie','free')),
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
 title_snapshot TEXT NOT NULL, votes INTEGER, reason TEXT NOT NULL,
 finalized_at TEXT NOT NULL, PRIMARY KEY(year,category,game_id)
);
CREATE TABLE award_finalized (
 year INTEGER NOT NULL,category TEXT NOT NULL CHECK(category IN ('community','editor','rookie','free')),
 finalized_at TEXT NOT NULL, PRIMARY KEY(year,category)
);
CREATE TRIGGER awards_immutable_update BEFORE UPDATE ON annual_awards BEGIN SELECT RAISE(ABORT,'Final award is immutable'); END;
CREATE TRIGGER awards_immutable_delete BEFORE DELETE ON annual_awards BEGIN SELECT RAISE(ABORT,'Final award is immutable'); END;
CREATE TRIGGER awards_closed BEFORE INSERT ON annual_awards WHEN EXISTS(SELECT 1 FROM award_finalized WHERE year=NEW.year AND category=NEW.category) BEGIN SELECT RAISE(ABORT,'Award category already finalized'); END;
