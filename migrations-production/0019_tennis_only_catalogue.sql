-- Owner-requested one-time catalogue reset. Preserve history, accounts and votes.
-- A future manual approval is not affected by this migration after it has run.
UPDATE public_game_details SET listing_status='suspended'
WHERE game_id<>'owner-tennis-legacy' AND listing_status='published';
