-- All-time eligible vote totals. No votes or synthetic rows are inserted by this migration.
-- Voting intake is a separate feature; only trusted future voting code may update genuine totals.
CREATE TABLE game_vote_totals (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  demo_only INTEGER NOT NULL DEFAULT 0 CHECK(demo_only IN (0,1)),
  total_votes INTEGER NOT NULL DEFAULT 0 CHECK(total_votes >= 0),
  PRIMARY KEY(game_id,demo_only)
);
CREATE INDEX game_vote_totals_order ON game_vote_totals(demo_only,total_votes DESC,game_id);
