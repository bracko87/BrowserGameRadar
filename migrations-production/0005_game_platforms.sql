-- Platform is separate from genre, distribution store and game mode.
CREATE TABLE platforms (
  slug TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE
);
INSERT INTO platforms (slug,name) VALUES
 ('browser','Browser'),('windows','Windows PC'),('macos','macOS'),('linux','Linux'),
 ('android','Android'),('ios','iOS'),('playstation','PlayStation'),('xbox','Xbox'),('switch','Nintendo Switch');
CREATE TABLE game_platforms (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  platform_slug TEXT NOT NULL REFERENCES platforms(slug),
  PRIMARY KEY (game_id,platform_slug)
);
CREATE INDEX game_platforms_by_platform ON game_platforms(platform_slug,game_id);
-- All listings predating this expansion belonged to the browser-only directory.
INSERT INTO game_platforms(game_id,platform_slug)
SELECT id,'browser' FROM games;
