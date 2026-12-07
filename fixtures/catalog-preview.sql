-- Local preview only. Apply outside migrations to the separate preview store.
INSERT OR IGNORE INTO games (id, slug, title, created_at) VALUES
  ('preview-tennis', 'tennis-legacy', 'Tennis Legacy', '2026-12-03T00:00:00Z'),
  ('preview-cycling', 'propeloton-manager', 'ProPeloton Manager', '2026-12-04T00:00:00Z'),
  ('preview-citadel', 'citadel-skies', 'Citadel Skies', '2026-12-05T00:00:00Z'),
  ('preview-valley', 'copper-valley', 'Copper Valley', '2026-12-06T00:00:00Z');

INSERT OR IGNORE INTO game_preview_details (game_id, description, artwork, kind, upcoming, editorial_pick) VALUES
  ('preview-tennis', 'Build a tennis career from the first serve. Train your player, plan your season and work your way up the professional rankings.', 'tennis', 'promotion', 0, 1),
  ('preview-cycling', 'Build a cycling team, develop your riders and make tactical decisions across a season of races.', 'cycling', 'promotion', 1, 0),
  ('preview-citadel', 'Plan a skyborne settlement and defend its trade routes in this fictional strategy listing.', 'citadel', 'sample', 0, 0),
  ('preview-valley', 'Build a small rail network through a mountain valley in this fictional simulation listing.', 'valley', 'sample', 0, 0);

WITH linked(game_id, slug) AS (
  VALUES ('preview-tennis', 'sports'),
         ('preview-tennis', 'management'),
         ('preview-cycling', 'sports'),
         ('preview-cycling', 'management'),
         ('preview-cycling', 'multiplayer'),
         ('preview-citadel', 'strategy'),
         ('preview-valley', 'simulation')
)
INSERT OR IGNORE INTO game_categories (game_id, category_id)
SELECT linked.game_id, categories.id
FROM linked JOIN categories ON categories.slug = linked.slug;

INSERT INTO game_platforms(game_id,platform_slug) SELECT game_id,'browser' FROM game_preview_details WHERE 1 ON CONFLICT(game_id,platform_slug) DO NOTHING;
