-- Only the retained Tennis Legacy listing is imported by the development launcher.
-- Historical three-game import is preserved for isolated regression fixtures, not startup.
INSERT INTO games (id, slug, title, created_at) VALUES
  ('owner-tennis-legacy', 'tennis-legacy-rise-to-glory', 'Tennis Legacy – Rise to Glory', '2026-12-06T00:00:00Z')
ON CONFLICT(id) DO NOTHING;

INSERT INTO public_game_details (
  game_id, description, short_description, developer, business_model, artwork, logo,
  official_url, verified_release_date, upcoming, published_at, primary_category_id,
  registration_required, guest_access, multiplayer_availability, planned_release_date,
  development_status, listing_status, website_verification_status, last_verified_at, platform_owned
) VALUES
  ('owner-tennis-legacy', 'Create your own professional tennis player, develop your skills, compete in international tournaments and rise through the world rankings.',
   'Build a tennis career, develop your player and compete in international tournaments.', 'Aleksandar Levnajic', 'Free to play', 'tennis', NULL,
   'https://tennislegacygame.com/', NULL, 0, '2026-12-06T00:00:00Z', 'category-sports',
   1, 0, 1, NULL, 'Released', 'published', 'verified', '2026-12-06T00:00:00Z', 1)
ON CONFLICT(game_id) DO NOTHING;

INSERT INTO game_categories(game_id,category_id) VALUES
 ('owner-tennis-legacy','category-sports'),('owner-tennis-legacy','category-management'),('owner-tennis-legacy','category-simulation')
ON CONFLICT(game_id,category_id) DO NOTHING;
INSERT INTO game_platforms(game_id,platform_slug) SELECT id,'browser' FROM games WHERE id='owner-tennis-legacy' ON CONFLICT(game_id,platform_slug) DO NOTHING;
