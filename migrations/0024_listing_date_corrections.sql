-- Administrator corrections are append-only and never change the actual publication timestamp.
CREATE TABLE listing_date_corrections (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 previous_date TEXT NOT NULL,
 corrected_date TEXT NOT NULL CHECK(length(corrected_date)=10 AND corrected_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(corrected_date,'+0 days') IS corrected_date AND corrected_date >= '0001-01-01'),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
 changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX listing_date_corrections_game ON listing_date_corrections(game_id,id DESC);
