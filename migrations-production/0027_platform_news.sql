-- Independent administrator-published platform announcements; no artificial game listing.
CREATE TABLE platform_news (
 id TEXT PRIMARY KEY NOT NULL,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 5000),
 image_url TEXT NOT NULL DEFAULT '',
 source_url TEXT NOT NULL DEFAULT '',
 published_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX platform_news_latest ON platform_news(published_at DESC,id);
