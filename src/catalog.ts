export interface Game {
  slug: string;
  title: string;
  description: string;
  artwork: string;
  kind: "sample" | "promotion";
  upcoming: number;
}

export interface Category {
  slug: string;
  name: string;
}

const previewRows = `SELECT g.slug, g.title, p.description, p.artwork, p.kind, p.upcoming
  FROM games g JOIN game_preview_details p ON p.game_id = g.id`;

export function listCategories(db: D1Database) {
  return db.prepare(`SELECT slug, name FROM categories
    ORDER BY CASE slug
      WHEN 'sports' THEN 1 WHEN 'management' THEN 2 WHEN 'strategy' THEN 3
      WHEN 'simulation' THEN 4 WHEN 'rpg' THEN 5 WHEN 'multiplayer' THEN 6
      ELSE 7 END, name LIMIT 24`).all<Category>();
}

const matchesKeyword = `(?1 = '' OR instr(lower(g.title), lower(?1)) > 0
  OR instr(lower(p.description), lower(?1)) > 0)`;

export async function listGames(db: D1Database, preview: boolean, query: string, category: string) {
  if (!preview) return [];
  const { results } = await db.prepare(`${previewRows}
    WHERE ${matchesKeyword}
    AND (?2 = '' OR EXISTS (
      SELECT 1 FROM game_categories gc JOIN categories c ON c.id = gc.category_id
      WHERE gc.game_id = g.id AND c.slug = ?2
    ))
    ORDER BY g.created_at DESC, g.slug LIMIT 24`).bind(query, category).all<Game>();
  return results;
}

export function previewGame(db: D1Database, slug: string) {
  return db.prepare(`${previewRows} WHERE g.slug = ?`).bind(slug).first<Game>();
}

export function gameCategories(db: D1Database, slug: string) {
  return db.prepare(`SELECT c.slug, c.name FROM categories c
    JOIN game_categories gc ON c.id = gc.category_id JOIN games g ON g.id = gc.game_id
    WHERE g.slug = ? ORDER BY c.name`).bind(slug).all<Category>();
}

export async function homepageGames(db: D1Database, preview: boolean, query: string) {
  if (!preview) return { pick: null, featured: [], recent: [], directory: [] };
  const [picked, featured, recent, directory] = await db.batch<Game>([
    db.prepare(`${previewRows} WHERE p.editorial_pick = 1`),
    db.prepare(`${previewRows} WHERE p.kind = 'promotion' ORDER BY p.editorial_pick DESC, g.slug LIMIT 6`),
    db.prepare(`${previewRows} WHERE p.upcoming = 0 ORDER BY g.created_at DESC, g.slug LIMIT 3`),
    db.prepare(`${previewRows} WHERE ${matchesKeyword} ORDER BY g.title COLLATE NOCASE, g.slug LIMIT 6`).bind(query),
  ]);
  return { pick: picked.results[0] ?? null, featured: featured.results, recent: recent.results, directory: directory.results };
}
