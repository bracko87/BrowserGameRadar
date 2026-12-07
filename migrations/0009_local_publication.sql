-- Submission publication and media, initially enabled only in the isolated local review.
CREATE TABLE submission_publications (
 submission_id TEXT PRIMARY KEY NOT NULL REFERENCES game_submissions(id) ON DELETE CASCADE,
 game_id TEXT NOT NULL UNIQUE REFERENCES games(id) ON DELETE CASCADE,
 published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 review_kind TEXT NOT NULL CHECK(review_kind='local_test')
);
CREATE TABLE submission_media (
 id TEXT PRIMARY KEY NOT NULL,
 submission_id TEXT NOT NULL REFERENCES game_submissions(id) ON DELETE CASCADE,
 slot TEXT NOT NULL CHECK(slot IN ('logo','cover','screenshot_1','screenshot_2','screenshot_3')),
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
 data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 524288),
 UNIQUE(submission_id,slot)
);
ALTER TABLE public_game_details ADD COLUMN release_period TEXT;
ALTER TABLE public_game_details ADD COLUMN media_links_json TEXT CHECK(media_links_json IS NULL OR json_valid(media_links_json));
INSERT INTO categories(id,slug,name) VALUES
 ('category-mmo','mmo','MMO'),('category-action','action','Action'),('category-adventure','adventure','Adventure'),
 ('category-racing','racing','Racing'),('category-puzzle','puzzle','Puzzle'),('category-idle-incremental','idle-incremental','Idle & Incremental'),
 ('category-survival','survival','Survival'),('category-casual','casual','Casual'),('category-sandbox','sandbox','Sandbox'),('category-other','other','Other')
ON CONFLICT(slug) DO NOTHING;
