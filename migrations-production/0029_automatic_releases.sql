-- Opt-in automatic releases; legacy listings and pending submissions remain ineligible.
ALTER TABLE public_game_details ADD COLUMN auto_release_eligible INTEGER NOT NULL DEFAULT 0 CHECK(auto_release_eligible IN (0,1));
ALTER TABLE public_game_details ADD COLUMN auto_release_date TEXT;
ALTER TABLE public_game_details ADD COLUMN auto_released_on TEXT;
CREATE INDEX public_game_details_auto_release ON public_game_details(auto_release_date) WHERE auto_release_eligible=1 AND auto_release_date IS NOT NULL;
