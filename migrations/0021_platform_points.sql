-- Random platform points are independent of ballots, rankings and analytics.
-- No seed awards or historical backfill. Each UTC run commits atomically.
CREATE TABLE platform_point_runs (
 award_day TEXT PRIMARY KEY NOT NULL CHECK(length(award_day)=10 AND date(award_day) IS NOT NULL AND award_day=date(award_day)),
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE platform_point_daily (
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 award_day TEXT NOT NULL REFERENCES platform_point_runs(award_day),
 points INTEGER NOT NULL CHECK(typeof(points)='integer' AND points BETWEEN 0 AND 4),
 PRIMARY KEY(game_id,award_day)
);
CREATE INDEX platform_point_daily_day ON platform_point_daily(award_day);
CREATE TRIGGER platform_point_award AFTER INSERT ON platform_point_runs
BEGIN
 INSERT INTO platform_point_daily(game_id,award_day,points)
 SELECT d.game_id,NEW.award_day,abs(random()%5)
 FROM public_game_details d
 WHERE d.listing_status='published' AND d.development_status='Released'
   AND julianday(d.published_at)<julianday(NEW.award_day);
END;
