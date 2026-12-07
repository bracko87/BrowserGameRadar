-- Add public catalogue metadata without changing existing IDs, relationships or publication dates.
ALTER TABLE public_game_details ADD COLUMN short_description TEXT;
ALTER TABLE public_game_details ADD COLUMN primary_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE public_game_details ADD COLUMN registration_required INTEGER CHECK (registration_required IN (0, 1));
ALTER TABLE public_game_details ADD COLUMN guest_access INTEGER CHECK (guest_access IN (0, 1));
ALTER TABLE public_game_details ADD COLUMN multiplayer_availability INTEGER CHECK (multiplayer_availability IN (0, 1));
ALTER TABLE public_game_details ADD COLUMN planned_release_date TEXT;
ALTER TABLE public_game_details ADD COLUMN development_status TEXT NOT NULL DEFAULT 'Released'
  CHECK (development_status IN ('In Development', 'Alpha', 'Beta', 'Early Access', 'Coming Soon', 'Released', 'Discontinued'));
ALTER TABLE public_game_details ADD COLUMN listing_status TEXT NOT NULL DEFAULT 'draft'
  CHECK (listing_status IN ('draft', 'pending_review', 'published', 'suspended'));
ALTER TABLE public_game_details ADD COLUMN website_verification_status TEXT NOT NULL DEFAULT 'unverified'
  CHECK (website_verification_status IN ('unverified', 'verified', 'needs_review'));
ALTER TABLE public_game_details ADD COLUMN last_verified_at TEXT;
ALTER TABLE public_game_details ADD COLUMN platform_owned INTEGER NOT NULL DEFAULT 0 CHECK (platform_owned IN (0, 1));

CREATE INDEX public_game_details_status_listing ON public_game_details (development_status, listing_status, published_at, game_id);
CREATE INDEX public_game_details_planned_release ON public_game_details (planned_release_date, development_status, game_id);
CREATE INDEX public_game_details_primary_category ON public_game_details (primary_category_id, game_id);

-- Preserve effective visibility for existing approved listings; approval state stays separate from lifecycle state.
UPDATE public_game_details SET listing_status = 'published'
WHERE published_at IS NOT NULL;
