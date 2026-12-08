-- One vote per verified account/game/UTC day; isolated demonstration partition.
CREATE TABLE game_vote_events (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL,
  vote_day TEXT NOT NULL CHECK(length(vote_day)=10),
  demo_only INTEGER NOT NULL DEFAULT 0 CHECK(demo_only IN (0,1)),
  PRIMARY KEY(game_id,account_id,vote_day,demo_only)
);
CREATE INDEX game_vote_events_day ON game_vote_events(demo_only,vote_day,game_id);
CREATE TRIGGER game_vote_events_add AFTER INSERT ON game_vote_events BEGIN
  INSERT INTO game_vote_totals(game_id,demo_only,total_votes) VALUES (NEW.game_id,NEW.demo_only,1)
  ON CONFLICT(game_id,demo_only) DO UPDATE SET total_votes=total_votes+1;
END;
CREATE TABLE daily_visitors (
  visit_day TEXT NOT NULL CHECK(length(visit_day)=10),
  visitor_key TEXT NOT NULL CHECK(length(visitor_key)=64),
  PRIMARY KEY(visit_day,visitor_key)
);
