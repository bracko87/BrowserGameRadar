-- Use the individual developer attribution on operator-owned listings only.
UPDATE public_game_details SET developer='Aleksandar Levnajic'
WHERE platform_owned=1 AND lower(trim(developer))='next quest studio';
