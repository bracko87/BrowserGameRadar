CREATE TABLE game_preview_details (
  game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  artwork TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sample', 'promotion')),
  upcoming INTEGER NOT NULL DEFAULT 0 CHECK (upcoming IN (0, 1)),
  editorial_pick INTEGER NOT NULL DEFAULT 0 CHECK (editorial_pick IN (0, 1))
);

CREATE UNIQUE INDEX game_preview_editorial_pick
  ON game_preview_details (editorial_pick) WHERE editorial_pick = 1;

INSERT INTO categories (id, slug, name)
VALUES ('category-sports', 'sports', 'Sports'),
       ('category-management', 'management', 'Management'),
       ('category-strategy', 'strategy', 'Strategy'),
       ('category-simulation', 'simulation', 'Simulation'),
       ('category-rpg', 'rpg', 'RPG'),
       ('category-multiplayer', 'multiplayer', 'Multiplayer')
ON CONFLICT (slug) DO NOTHING;
