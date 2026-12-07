-- Owner-authorized production catalogue import. No fixtures, votes, reviews or traffic are included.
-- Uses stable IDs and INSERT conflict handling so rerunning the import adds no duplicates.
INSERT INTO games (id, slug, title, created_at) VALUES
  ('owner-tennis-legacy', 'tennis-legacy-rise-to-glory', 'Tennis Legacy – Rise to Glory', '2026-12-06T00:00:00Z'),
  ('owner-propeloton-manager', 'propeloton-manager', 'ProPeloton Manager', '2026-12-06T00:00:00Z'),
  ('owner-airlinerra', 'airlinerra', 'Airlinerra', '2026-12-06T00:00:00Z')
ON CONFLICT(id) DO NOTHING;

INSERT INTO public_game_details (
  game_id, description, short_description, developer, business_model, artwork, logo,
  official_url, verified_release_date, upcoming, published_at, primary_category_id,
  registration_required, guest_access, multiplayer_availability, planned_release_date,
  development_status, listing_status, website_verification_status, last_verified_at, platform_owned
) VALUES
  ('owner-tennis-legacy', 'Create your own professional tennis player, develop your skills, compete in international tournaments and rise through the world rankings.',
   'Build a tennis career, develop your player and compete in international tournaments.', 'Next Quest Studio', 'Free to play', 'tennis', NULL,
   'https://tennislegacygame.com/', NULL, 0, '2026-12-06T00:00:00Z', 'category-sports',
   1, 0, 1, NULL, 'Released', 'published', 'verified', '2026-12-06T00:00:00Z', 1),
  ('owner-propeloton-manager', 'Create and manage your own professional cycling team, recruit riders, develop team infrastructure and compete in international cycling races.',
   'Build a cycling team, develop riders and compete across international races.', 'Next Quest Studio', NULL, 'cycling', NULL,
   'https://propelotonmanager.com/', NULL, 1, '2026-12-06T00:00:00Z', 'category-sports',
   1, 0, 1, '2026-12-10', 'Coming Soon', 'published', 'verified', '2026-12-06T00:00:00Z', 1),
  ('owner-airlinerra', 'Establish your own airline, acquire aircraft, build an international route network and manage your aviation business in a real-time world.',
   'Build an airline, develop routes and manage an aviation business in a real-time world.', 'Next Quest Studio', NULL, NULL, NULL,
   NULL, NULL, 1, '2026-12-06T00:00:00Z', 'category-simulation',
   NULL, NULL, NULL, NULL, 'In Development', 'published', 'unverified', NULL, 1)
ON CONFLICT(game_id) DO NOTHING;

INSERT INTO game_categories (game_id, category_id) VALUES
  ('owner-tennis-legacy', 'category-sports'), ('owner-tennis-legacy', 'category-management'), ('owner-tennis-legacy', 'category-simulation'),
  ('owner-propeloton-manager', 'category-sports'), ('owner-propeloton-manager', 'category-management'), ('owner-propeloton-manager', 'category-simulation'),
  ('owner-airlinerra', 'category-simulation'), ('owner-airlinerra', 'category-management')
ON CONFLICT(game_id, category_id) DO NOTHING;

-- Platform assignments for the three owner-approved browser titles.
INSERT INTO game_platforms(game_id,platform_slug)
SELECT id,'browser' FROM games WHERE id IN ('owner-tennis-legacy','owner-propeloton-manager','owner-airlinerra')
ON CONFLICT(game_id,platform_slug) DO NOTHING;
