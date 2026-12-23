export interface Game {
  id: string;
  slug: string;
  title: string;
  description: string;
  short_description: string | null;
  artwork: string | null;
  logo: string | null;
  kind: "sample" | "promotion" | null;
  upcoming: number;
  development_status: string;
  planned_release_date: string | null;
  auto_release_eligible?: number | null;
  auto_release_date?: string | null;
  auto_released_on?: string | null;
  listing_status: string | null;
  website_verification_status: string | null;
  last_verified_at: string | null;
  registration_required: number | null;
  guest_access: number | null;
  multiplayer_availability: number | null;
  platform_owned: number;
  primary_category: string | null;
  developer: string | null;
  business_model: string | null;
  official_url: string | null;
  verified_release_date: string | null;
  listing_date: string;
  corrected_listing_date?: string | null;
  selected_on?: string;
  release_period: string | null;
  media_links_json: string | null;
}

export interface Category { slug: string; name: string; is_primary?: number }
export interface GameLanguage { code: string; name: string }
export interface GamePlatform { slug: string; name: string }
export const platformOptions = [["browser","Browser"],["windows","Windows PC"],["macos","macOS"],["linux","Linux"],["android","Android"],["ios","iOS"],["playstation","PlayStation"],["xbox","Xbox"],["switch","Nintendo Switch"]] as const;
export type Scope = "all" | "recent" | "released" | "upcoming" | "coming-soon";

export const pageSize = 30;
const maxPage = 400;
const slugPattern = /^[a-z0-9-]{1,80}$/;

export function catalogFilters(params: URLSearchParams, category?: string) {
  const validKey = (key: string) => {
    const value = params.get(key) ?? "";
    return slugPattern.test(value) ? value : "";
  };
  const page = params.get("page") ?? "";
  return {
    query: (params.get("q") ?? "").trim().slice(0, 80),
    category: (category ?? validKey("category")) === "idle-incremental" ? "" : category ?? validKey("category"),
    language: validKey("language"),
    platform: platformOptions.some(([slug]) => slug === params.get("platform")) ? params.get("platform")! : "",
    status: ["In Development", "Alpha", "Beta", "Early Access", "Coming Soon"].includes(params.get("status") ?? "") ? params.get("status")! : "",
    release: /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get("release") ?? "") ? params.get("release")! : "",
    sort: params.get("sort") === "name" ? "name" as const : "newest" as const,
    view: params.get("view") === "list" ? "list" as const : "grid" as const,
    page: /^[1-9]\d{0,2}$/.test(page) ? Math.min(Number(page), maxPage) : 1,
  };
}

export type CatalogFilters = ReturnType<typeof catalogFilters>;

const published = "d.listing_status = 'published' AND d.published_at IS NOT NULL AND d.published_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const visible = (preview: boolean) => preview ? `(${published} OR p.game_id IS NOT NULL)` : `(${published})`;

function gameRows(preview: boolean, includeMedia = true) {
  return `SELECT g.id, g.slug, g.title, ${preview ? "COALESCE(d.description, p.description)" : includeMedia ? "d.description" : "COALESCE(NULLIF(d.short_description, ''), d.description)"} AS description,
    d.short_description, d.release_period, ${includeMedia ? "d.media_links_json" : "NULL"} AS media_links_json,
    ${preview ? "COALESCE(d.artwork, p.artwork)" : "d.artwork"} AS artwork,
    d.logo, ${preview ? "p.kind" : "NULL"} AS kind,
    ${preview ? "COALESCE(d.upcoming, p.upcoming)" : "d.upcoming"} AS upcoming,
    ${preview ? "COALESCE(d.development_status, CASE WHEN p.upcoming = 1 THEN 'Coming Soon' ELSE 'Released' END)" : "d.development_status"} AS development_status,
    d.planned_release_date, d.auto_release_eligible, d.auto_release_date, d.auto_released_on, d.listing_status, d.website_verification_status, d.last_verified_at,
    d.registration_required, d.guest_access, d.multiplayer_availability, d.platform_owned,
    d.developer, d.business_model, d.official_url, d.verified_release_date,
    (SELECT c.slug FROM categories c JOIN game_categories gc ON gc.category_id = c.id
      WHERE gc.game_id = g.id AND c.slug <> 'idle-incremental' ORDER BY CASE WHEN c.id = d.primary_category_id THEN 0 ELSE 1 END, c.name, c.slug LIMIT 1) AS primary_category,
    COALESCE(d.published_at, g.created_at) AS listing_date,
    (SELECT lc.corrected_date FROM listing_date_corrections lc WHERE lc.game_id=g.id ORDER BY lc.id DESC LIMIT 1) AS corrected_listing_date
    FROM games g LEFT JOIN public_game_details d ON g.id = d.game_id
    ${preview ? "LEFT JOIN game_preview_details p ON g.id = p.game_id" : ""}`;
}

export function listCategories(db: D1Database) {
  return db.prepare(`SELECT slug, name FROM categories
    WHERE slug <> 'idle-incremental'
    ORDER BY CASE slug
      WHEN 'sports' THEN 1 WHEN 'management' THEN 2 WHEN 'strategy' THEN 3
      WHEN 'simulation' THEN 4 WHEN 'rpg' THEN 5 WHEN 'multiplayer' THEN 6
      ELSE 7 END, name LIMIT 100`).all<Category>();
}

export function findCategory(db: D1Database, slug: string) {
  return db.prepare("SELECT slug, name FROM categories WHERE slug = ? AND slug <> 'idle-incremental'").bind(slug).first<Category>();
}

const matchesKeyword = (description: string) => `(?1 = '' OR instr(lower(g.title), lower(?1)) > 0
  OR instr(lower(${description}), lower(?1)) > 0)`;

// Cache only common public catalogue queries, not arbitrary searches or preview data.
const publicCatalogueCache=new WeakMap<D1Database,Map<string,{expires:number;value:Promise<{games:Game[];hasNext:boolean}>}>>();
export function listGames(db:D1Database,preview:boolean,filters:CatalogFilters,scope:Scope){
 if(preview||filters.query||filters.category||filters.language||filters.platform||filters.status||filters.release||filters.page!==1)return loadGames(db,preview,filters,scope);
 let cache=publicCatalogueCache.get(db);
 if(!cache){cache=new Map();publicCatalogueCache.set(db,cache);}
 const key=scope+":"+filters.sort;
 const now=Date.now(),existing=cache.get(key);
 if(existing&&existing.expires>now)return existing.value;
 const value=loadGames(db,preview,filters,scope),entry={expires:now+60_000,value};
 cache.set(key,entry);
 void value.catch(()=>{if(cache.get(key)===entry)cache.delete(key);});
 return value;
}
async function loadGames(db: D1Database, preview: boolean, filters: CatalogFilters, scope: Scope) {
  const description = preview ? "COALESCE(d.description, p.description)" : "d.description";
  const lifecycle = preview ? "COALESCE(d.development_status, CASE WHEN p.upcoming = 1 THEN 'Coming Soon' ELSE 'Released' END)" : "d.development_status";
  const scopeFilter = {
    all: "TRUE",
    recent: "TRUE",
    released: `${lifecycle} = 'Released'`,
    upcoming: `${lifecycle} IN ('Coming Soon', 'In Development', 'Alpha', 'Beta', 'Early Access')`,
    "coming-soon": `${lifecycle} IN ('Coming Soon', 'In Development', 'Alpha', 'Beta', 'Early Access')`,
  }[scope];
  const order = filters.sort === "name" ? "lower(g.title), g.slug"
    : scope === "released" ? "COALESCE(d.verified_release_date,d.auto_released_on) IS NULL, COALESCE(d.verified_release_date,d.auto_released_on) DESC, g.slug"
    : scope === "upcoming" || scope === "coming-soon" ? "d.planned_release_date IS NULL, d.planned_release_date, g.slug"
    : "listing_date DESC, g.slug";
  const { results } = await db.prepare(`${gameRows(preview, false)}
    WHERE ${visible(preview)} AND ${scopeFilter}
    AND ${matchesKeyword(description)}
    AND (?2 = '' OR EXISTS (
      SELECT 1 FROM game_categories gc JOIN categories c ON c.id = gc.category_id
      WHERE gc.game_id = g.id AND c.slug = ?2
    ))
    AND (?3 = '' OR EXISTS (
      SELECT 1 FROM game_languages gl WHERE gl.game_id = g.id AND gl.code = ?3
    ))
    AND (?4 = '' OR d.development_status = ?4)
    AND (?5 = '' OR substr(d.planned_release_date, 1, 7) = ?5)
    AND (?8 = '' OR EXISTS (SELECT 1 FROM game_platforms gp WHERE gp.game_id = g.id AND gp.platform_slug = ?8))
    ORDER BY ${order} LIMIT ?6 OFFSET ?7`)
    .bind(filters.query, filters.category, filters.language, filters.status, filters.release, pageSize + 1, (filters.page - 1) * pageSize, filters.platform).all<Game>();
  return { games: results.slice(0, pageSize), hasNext: filters.page < maxPage && results.length > pageSize };
}

export function listLanguages(db: D1Database, preview: boolean) {
  return db.prepare(`SELECT gl.code, MIN(gl.name) AS name FROM game_languages gl
    JOIN games g ON g.id = gl.game_id LEFT JOIN public_game_details d ON d.game_id = g.id
    ${preview ? "LEFT JOIN game_preview_details p ON p.game_id = g.id" : ""}
    WHERE ${visible(preview)} GROUP BY gl.code ORDER BY name LIMIT 100`).all<GameLanguage>();
}

export function getGame(db: D1Database, preview: boolean, slug: string) {
  return db.prepare(`${gameRows(preview)} WHERE g.slug = ? AND ${visible(preview)}`).bind(slug).first<Game>();
}

type ProfileDetails={categories:Category[];languages:GameLanguage[];related:Game[];platforms:GamePlatform[]};
const profileMetadataCache=new WeakMap<D1Database,Map<string,{expires:number;value:Promise<ProfileDetails>}>>();
export async function profileDetails(db:D1Database,preview:boolean,game:Game):Promise<ProfileDetails>{
 if(preview)return loadProfileDetails(db,preview,game);
 let cache=profileMetadataCache.get(db);
 if(!cache){cache=new Map();profileMetadataCache.set(db,cache);}
 const now=Date.now(),existing=cache.get(game.id);
 if(existing&&existing.expires>now)return existing.value;
 cache.delete(game.id);
 while(cache.size>=100){const oldest=cache.keys().next().value;if(oldest===undefined)break;cache.delete(oldest);}
 const value=loadProfileDetails(db,preview,game),entry={expires:now+60_000,value};
 cache.set(game.id,entry);
 void value.catch(()=>{if(cache.get(game.id)===entry)cache.delete(game.id);});
 return value;
}
async function loadProfileDetails(db: D1Database, preview: boolean, game: Game) {
  const [categories, languages, related, platforms] = await db.batch<Category | GameLanguage | Game | GamePlatform>([
    db.prepare(`SELECT c.slug, c.name, CASE WHEN c.id = d.primary_category_id THEN 1 ELSE 0 END AS is_primary
      FROM categories c JOIN game_categories gc ON c.id = gc.category_id
      LEFT JOIN public_game_details d ON d.game_id = gc.game_id
      WHERE gc.game_id = ? AND c.slug <> 'idle-incremental' ORDER BY CASE WHEN c.id = d.primary_category_id THEN 1 ELSE 0 END DESC, c.name`).bind(game.id),
    db.prepare("SELECT code, name FROM game_languages WHERE game_id = ? ORDER BY name").bind(game.id),
    db.prepare(`${gameRows(preview, false)} WHERE ${visible(preview)} AND g.id <> ?1 AND EXISTS (
      SELECT 1 FROM game_categories gc JOIN game_categories target ON target.category_id = gc.category_id JOIN categories c ON c.id=gc.category_id
      WHERE gc.game_id = g.id AND target.game_id = ?1 AND c.slug NOT IN ('other','idle-incremental')
    ) ORDER BY
      CASE WHEN d.primary_category_id=(SELECT primary_category_id FROM public_game_details WHERE game_id=?1) THEN 1 ELSE 0 END DESC,
      (SELECT COUNT(*) FROM game_categories gc JOIN game_categories target ON target.category_id=gc.category_id JOIN categories c ON c.id=gc.category_id WHERE gc.game_id=g.id AND target.game_id=?1 AND c.slug NOT IN ('other','idle-incremental')) DESC,
      (SELECT COUNT(*) FROM game_platforms gp JOIN game_platforms target ON target.platform_slug=gp.platform_slug WHERE gp.game_id=g.id AND target.game_id=?1) DESC,
      CASE WHEN d.development_status='Released' THEN 1 ELSE 0 END DESC, lower(g.title), g.slug LIMIT 4`).bind(game.id),
    db.prepare("SELECT p.slug, p.name FROM platforms p JOIN game_platforms gp ON gp.platform_slug = p.slug WHERE gp.game_id = ? ORDER BY p.name").bind(game.id),
  ]);
  return { categories: categories.results as Category[], languages: languages.results as GameLanguage[], related: related.results as Game[], platforms: platforms.results as GamePlatform[] };
}

// One persistent selection per UTC day. Unseen released games are chosen randomly;
 // once every eligible game has appeared, the least recently selected is next.
 // The conditional insert/upsert is atomic, including concurrent first visits.
export async function editorialGames(db: D1Database, preview: boolean, currentOnly = false) {
  const rows = gameRows(preview, false).replace("SELECT g.id", "SELECT e.selected_on, g.id");
  const history = () => db.prepare(`${rows} JOIN editorial_picks e ON e.game_id = g.id
    WHERE ${visible(preview)} ${preview?"":"AND d.development_status='Released'"} AND e.selected_on <= date('now') ORDER BY e.selected_on DESC LIMIT ${currentOnly ? 1 : 12}`).all<Game>();
  let { results } = await history();
  const day = new Date().toISOString().slice(0,10);
  let current = results.find(game => game.selected_on === day);
  if (!preview && !current) {
    await db.prepare(`INSERT INTO editorial_picks(selected_on,game_id)
      SELECT date('now'), g.id FROM games g JOIN public_game_details d ON d.game_id=g.id
      WHERE ${published} AND d.development_status='Released'
        AND NOT EXISTS (
          SELECT 1 FROM editorial_picks today JOIN public_game_details td ON td.game_id=today.game_id
          WHERE today.selected_on=date('now') AND td.listing_status='published'
            AND td.published_at IS NOT NULL AND td.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')
            AND td.development_status='Released'
        )
      ORDER BY (SELECT MAX(e.selected_on) FROM editorial_picks e WHERE e.game_id=g.id AND e.selected_on<date('now')) ASC NULLS FIRST, random()
      LIMIT 1
      ON CONFLICT(selected_on) DO UPDATE SET game_id=excluded.game_id
      WHERE NOT EXISTS (SELECT 1 FROM public_game_details td WHERE td.game_id=editorial_picks.game_id AND td.listing_status='published' AND td.published_at IS NOT NULL AND td.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND td.development_status='Released')`).run();
    ({results}=await history());
    current=results.find(game=>game.selected_on===new Date().toISOString().slice(0,10));
  }
  const fallback = !current && preview ? await db.prepare(`${gameRows(true)} WHERE p.editorial_pick=1`).first<Game>() : null;
  return {current:current??fallback,previous:results.filter(game=>game!==current)};
}

// A complimentary, clearly disclosed house promotion, not a paid campaign.
// Do not create a listing or display an unapproved game simply to fill a slot.
export async function homepageHousePromotions(db:D1Database,preview:boolean){
  if(preview)return {grepolis:null,propeloton:null};
  const {results}=await db.prepare(`${gameRows(false, false)} WHERE ${visible(false)}
    AND d.website_verification_status='verified' AND d.official_url IS NOT NULL
    AND ((lower(trim(g.title))='grepolis' AND d.development_status='Released')
      OR g.slug='propeloton-manager') ORDER BY g.slug LIMIT 10`).all<Game>();
  return {grepolis:results.find(g=>g.title.trim().toLowerCase()==="grepolis")??null,
    propeloton:results.find(g=>g.slug==="propeloton-manager")??null};
}

export type RankedGame = Game & { total_votes: number; platform_points: number; ranking_score: number; ranking_month?: string };

// One public score definition for the homepage, rankings, game profiles and vote pages.
const allTimeVotesSql="SELECT game_id,total_votes FROM game_vote_totals WHERE demo_only=?1";
const platformScoreSql=(dateFilter:string)=>"SELECT game_id,sum(points) AS platform_points FROM platform_point_daily WHERE "+dateFilter+" GROUP BY game_id";
const combinedScoreCtes=(votes:string,points:string)=>`WITH votes AS (${votes}), points AS (${points}),
       parts AS (SELECT game_id,total_votes,0 AS platform_points FROM votes UNION ALL SELECT game_id,0,platform_points FROM points),
       scores AS (SELECT game_id,sum(total_votes) AS total_votes,sum(platform_points) AS platform_points,
       sum(total_votes+platform_points) AS ranking_score FROM parts GROUP BY game_id)`;
export type GameRankingScore={total_votes:number;platform_points:number;ranking_score:number};
export async function gameRankingScore(db:D1Database,gameId:string,demoVotes=false):Promise<GameRankingScore>{
 const source=combinedScoreCtes(allTimeVotesSql,platformScoreSql("award_day<=date('now')"));
 return await db.prepare(source+" SELECT total_votes,platform_points,ranking_score FROM scores WHERE game_id=?2").bind(demoVotes?1:0,gameId).first<GameRankingScore>()??{total_votes:0,platform_points:0,ranking_score:0};
}

// Demo totals are never selected by production callers. Only the local test entry opts in.
export async function rankedGames(db: D1Database, preview: boolean, demoVotes = false, limit = 5, offset = 0, period = "all-time", category = "") {
  const rows = gameRows(preview, false).replace("SELECT g.id", "SELECT v.total_votes, v.platform_points, v.ranking_score, g.id");
  const dates:Record<string,string> = {
    daily:"vote_day=date('now')",
    weekly:"vote_day>=date('now','-6 days') AND vote_day<=date('now')",
    monthly:"vote_day>=date('now','start of month') AND vote_day<=date('now')",
    annual:"vote_day>=date('now','start of year') AND vote_day<=date('now')",
  };
  const timeFilter=Object.hasOwn(dates,period)?dates[period]:"vote_day<=date('now')";
  const counted = Object.hasOwn(dates,period)
    ? "SELECT game_id,count(*) AS total_votes FROM game_vote_events WHERE demo_only=?1 AND "+timeFilter+" GROUP BY game_id"
    : allTimeVotesSql;
  // Keep the two ledgers independent. Only the displayed score combines them.
  const points=platformScoreSql(timeFilter.replaceAll("vote_day","award_day"));
  const eligibleRanking=preview||demoVotes?"":" AND d.development_status='Released' AND d.website_verification_status='verified'";
  const categoryFilter=" AND (?2='' OR EXISTS(SELECT 1 FROM game_categories gc JOIN categories c ON c.id=gc.category_id WHERE gc.game_id=g.id AND c.slug=?2))";
  const source = period==="winners"
    ? `WITH monthly_parts AS (
       SELECT game_id,substr(vote_day,1,7) AS vote_month,count(*) AS total_votes,0 AS platform_points
       FROM game_vote_events WHERE demo_only=?1 AND vote_day<date('now','start of month') GROUP BY game_id,vote_month
       UNION ALL
       SELECT game_id,substr(award_day,1,7),0,sum(points) FROM platform_point_daily
       WHERE award_day<date('now','start of month') GROUP BY game_id,substr(award_day,1,7)),
       monthly AS (SELECT game_id,vote_month,sum(total_votes) AS total_votes,sum(platform_points) AS platform_points,
       sum(total_votes+platform_points) AS ranking_score FROM monthly_parts GROUP BY game_id,vote_month),
       winners AS (SELECT m.*,row_number() OVER(PARTITION BY vote_month ORDER BY ranking_score DESC,total_votes DESC,lower(g.title),g.slug) AS place
       FROM monthly m JOIN games g ON g.id=m.game_id JOIN public_game_details d ON d.game_id=g.id WHERE ${published}${eligibleRanking} AND ranking_score>0)
       ${rows.replace("SELECT v.total_votes","SELECT v.vote_month AS ranking_month,v.total_votes")} JOIN winners v ON v.game_id=g.id
       WHERE ${visible(preview)}${eligibleRanking} AND v.place=1${categoryFilter}
       ORDER BY v.vote_month DESC LIMIT ?3 OFFSET ?4`
    : `${combinedScoreCtes(counted,points)}
       ${rows} JOIN scores v ON v.game_id=g.id
       WHERE ${visible(preview)}${eligibleRanking} AND v.ranking_score>0${categoryFilter}
       ORDER BY v.ranking_score DESC,v.total_votes DESC,lower(g.title),g.slug LIMIT ?3 OFFSET ?4`;
  return (await db.prepare(source).bind(demoVotes?1:0,period==="category"?category:"",Math.min(100,Math.max(1,limit)),Math.max(0,offset)).all<RankedGame>()).results;
}

export function rankingPageNumber(params:URLSearchParams) {
  const raw=params.get("page")??"";
  return /^[1-9]\d{0,3}$/.test(raw)?Math.min(Number(raw),1000):1;
}
export function publicRankingPeriod(params:URLSearchParams) {
  const requested=params.get("period")??"weekly";
  return ["weekly","monthly","annual","all-time","category","winners"].includes(requested)?requested:"weekly";
}

export async function rankingPageGames(db:D1Database,preview:boolean,params:URLSearchParams,demoVotes=false) {
  const period=publicRankingPeriod(params);
  const category=params.get("category")??"";
  return rankedGames(db,preview,demoVotes,16,(rankingPageNumber(params)-1)*15,period,category==="idle-incremental"?"":category);
}

type CatalogueCounts={total:number;released:number;upcoming:number};
const homepageCountCache=new WeakMap<D1Database,{expires:number;value:Promise<CatalogueCounts|null>}>();
function homepageCounts(db:D1Database,preview:boolean,load:()=>Promise<CatalogueCounts|null>){
 if(preview)return load();
 const now=Date.now(),cached=homepageCountCache.get(db);
 if(cached&&cached.expires>now)return cached.value;
 const value=load(),entry={expires:now+60_000,value};
 homepageCountCache.set(db,entry);
 void value.catch(()=>{if(homepageCountCache.get(db)===entry)homepageCountCache.delete(db);});
 return value;
}
const homepageSelectionCache=new WeakMap<D1Database,Map<string,{expires:number;value:Promise<D1Result<Game>>}>>();
function homepageSelection(db:D1Database,preview:boolean,key:string,load:()=>Promise<D1Result<Game>>){
 if(preview)return load();
 let cache=homepageSelectionCache.get(db);
 if(!cache){cache=new Map();homepageSelectionCache.set(db,cache);}
 const now=Date.now(),existing=cache.get(key);
 if(existing&&existing.expires>now)return existing.value;
 const value=load(),entry={expires:now+60_000,value};
 cache.set(key,entry);
 void value.catch(()=>{if(cache.get(key)===entry)cache.delete(key);});
 return value;
}
export async function homepageGames(db: D1Database, preview: boolean, _query: string, demoVotes = false) {
  const rows = gameRows(preview, false);
  const lifecycle = preview ? "COALESCE(d.development_status, CASE WHEN p.upcoming = 1 THEN 'Coming Soon' ELSE 'Released' END)" : "d.development_status";
  const [editorial, released, comingSoon, recent, counts, members, ranked, housePromotions] = await Promise.all([
    editorialGames(db, preview, true),
    homepageSelection(db,preview,"released",()=>db.prepare(`${rows} WHERE ${visible(preview)} AND ${lifecycle} = 'Released' ORDER BY COALESCE(d.auto_released_on,substr(COALESCE(d.published_at,g.created_at),1,10)) DESC, listing_date DESC, g.slug LIMIT 3`).all<Game>()),
    homepageSelection(db,preview,"upcoming",()=>db.prepare(`${rows} WHERE ${visible(preview)} AND ${lifecycle} IN ('Coming Soon', 'In Development', 'Alpha', 'Beta', 'Early Access') ORDER BY d.planned_release_date IS NULL, d.planned_release_date, g.slug LIMIT 10`).all<Game>()),
    homepageSelection(db,preview,"recent",()=>db.prepare(`${rows} WHERE ${visible(preview)} ORDER BY listing_date DESC, g.slug LIMIT 10`).all<Game>()),
    homepageCounts(db,preview,()=>db.prepare(`SELECT count(*) AS total, count(CASE WHEN ${lifecycle}='Released' THEN 1 END) AS released, count(CASE WHEN ${lifecycle} IN ('Coming Soon','In Development','Alpha','Beta','Early Access') THEN 1 END) AS upcoming FROM games g LEFT JOIN public_game_details d ON g.id=d.game_id ${preview ? "LEFT JOIN game_preview_details p ON g.id=p.game_id" : ""} WHERE ${visible(preview)}`).first<{total:number;released:number;upcoming:number}>()),
    preview ? db.prepare("SELECT count(*) AS n FROM accounts WHERE disabled_at IS NULL AND role IN ('player','developer')").first<{n:number}>() : null,
    rankedGames(db, preview, demoVotes, 5),
    homepageHousePromotions(db,preview),
  ]);
  return { ranked, demoVotes, pick: editorial.current, housePromotion:housePromotions.grepolis, premiumPromotion:housePromotions.propeloton, recent: recent.results, released: released.results, comingSoon: comingSoon.results, counts: counts ?? {total:0,released:0,upcoming:0}, members: members?.n ?? null };
}
