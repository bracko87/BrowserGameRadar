-- Shared public catalog metadata. Production publication is opt-in via published_at.
CREATE TABLE public_game_details (
  game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  developer TEXT,
  business_model TEXT,
  artwork TEXT,
  logo TEXT,
  official_url TEXT,
  verified_release_date TEXT,
  upcoming INTEGER NOT NULL DEFAULT 0 CHECK (upcoming IN (0, 1)),
  published_at TEXT
);

CREATE INDEX public_game_details_publication ON public_game_details (published_at, game_id);
CREATE INDEX public_game_details_release ON public_game_details (upcoming, verified_release_date, game_id);

CREATE TABLE game_languages (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (game_id, code)
);
CREATE INDEX game_languages_by_code ON game_languages (code, game_id);

CREATE TABLE editorial_picks (
  selected_on TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE
);
CREATE INDEX editorial_picks_by_game ON editorial_picks (game_id);
