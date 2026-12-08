-- Administrator-uploaded images for published catalogue games.
CREATE TABLE admin_game_media (
  id TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK(slot IN ('logo','cover','screenshot_1','screenshot_2','screenshot_3')),
  mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
  data BLOB NOT NULL CHECK(length(data)>0 AND length(data)<=524288),
  UNIQUE(game_id,slot)
);
