-- Consent-based, deduplicated outbound click statistics. Not game visits or votes.
CREATE TABLE outbound_click_keys (
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 click_day TEXT NOT NULL CHECK(length(click_day)=10),
 browser_key TEXT NOT NULL CHECK(length(browser_key)=64),
 PRIMARY KEY(game_id,click_day,browser_key)
);
CREATE INDEX outbound_keys_day ON outbound_click_keys(click_day);
CREATE TABLE outbound_click_daily (
 game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
 click_day TEXT NOT NULL CHECK(length(click_day)=10),
 clicks INTEGER NOT NULL CHECK(clicks>=0),
 PRIMARY KEY(game_id,click_day)
);
CREATE INDEX outbound_daily_day ON outbound_click_daily(click_day);
CREATE TRIGGER outbound_daily_count AFTER INSERT ON outbound_click_keys
BEGIN
 INSERT INTO outbound_click_daily(game_id,click_day,clicks) VALUES(NEW.game_id,NEW.click_day,1)
 ON CONFLICT(game_id,click_day) DO UPDATE SET clicks=clicks+1;
END;
