INSERT INTO categories (id, slug, name)
VALUES ('category-sports', 'sports', 'Sports'),
       ('category-management', 'management', 'Management'),
       ('category-strategy', 'strategy', 'Strategy'),
       ('category-simulation', 'simulation', 'Simulation'),
       ('category-rpg', 'rpg', 'RPG'),
       ('category-multiplayer', 'multiplayer', 'Multiplayer')
ON CONFLICT (slug) DO NOTHING;
