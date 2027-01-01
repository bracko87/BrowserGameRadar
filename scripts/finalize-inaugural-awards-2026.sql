BEGIN;
LOCK TABLE annual_awards, award_finalized IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE n integer;
BEGIN
 IF EXISTS (SELECT 1 FROM annual_awards WHERE year=2026) OR EXISTS (SELECT 1 FROM award_finalized WHERE year=2026) THEN
 RAISE EXCEPTION '2026 already contains award records; stop and review';
 END IF;
 INSERT INTO annual_awards(year,category,game_id,title_snapshot,votes,reason,finalized_at)
 SELECT 2026,x.category,g.id,g.title,NULL,
 'Special inaugural edition: platform selection, not a community-voted result.' ||
 CASE WHEN d.platform_owned=1 THEN ' Platform-owned game; conflict disclosed.' ELSE '' END,
 to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
 FROM (VALUES ('community','propeloton-manager'),('editor','grepolis'),('rookie','tennis-legacy-rise-to-glory'),('free','briga')) x(category,slug)
 JOIN games g ON g.slug=x.slug JOIN public_game_details d ON d.game_id=g.id
 WHERE d.listing_status='published' AND d.development_status='Released' AND d.website_verification_status='verified'
 AND d.published_at < '2027-01-01' AND (x.category <> 'free' OR d.business_model IN ('Free to play','Free without purchases'));
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>4 THEN RAISE EXCEPTION 'Expected four eligible winners, found %',n; END IF;
 INSERT INTO award_finalized(year,category,finalized_at)
 SELECT year,category,finalized_at FROM annual_awards WHERE year=2026;
END $$;
SELECT year,category,title_snapshot,reason FROM annual_awards WHERE year=2026 ORDER BY category;
COMMIT;
