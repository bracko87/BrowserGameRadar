import { catalogFilters, findCategory, getGame, homepageGames, listCategories, listGames, listLanguages, profileDetails, rankingPageGames, type Scope } from "./catalog";
import { advertisePage, crossPromotionPage, directory, homepage, info, languagePage, newsPage, partnersPage, profile } from "./pages";
import { categoriesPage, hasPublicInformation, publicInformationPage, rankingsPage } from "./public-pages";
import { receiveSubmission, submissionPilot } from "./submissions";
import { accountPaths, accountRoute } from "./accounts";
import { developerPaths, developerRoute } from "./ownership";
import { localReviewAdmin, reviewMedia } from "./review-admin";

// Cache only public taxonomy reads; never cache account or voting state.
const taxonomyCache = new WeakMap<D1Database, { expires: number; value: ReturnType<typeof listCategories> }>();
function publicCategories(db: D1Database, preview: boolean) {
  if (preview) return listCategories(db);
  const now = Date.now();
  const cached = taxonomyCache.get(db);
  if (cached && cached.expires > now) return cached.value;
  const value = listCategories(db);
  const entry = { expires: now + 60_000, value };
  taxonomyCache.set(db, entry);
  void value.catch(() => { if (taxonomyCache.get(db) === entry) taxonomyCache.delete(db); });
  return value;
}

const languageCache = new WeakMap<D1Database, { expires: number; value: ReturnType<typeof listLanguages> }>();
function publicLanguages(db: D1Database, preview: boolean) {
  if (preview) return listLanguages(db, true);
  const now = Date.now();
  const cached = languageCache.get(db);
  if (cached && cached.expires > now) return cached.value;
  const value = listLanguages(db, false);
  const entry = { expires: now + 60_000, value };
  languageCache.set(db, entry);
  void value.catch(() => { if (languageCache.get(db) === entry) languageCache.delete(db); });
  return value;
}

const catalogRoutes = new Map<string, { title: string; scope: Scope }>([
  ["/games", { title: "Browse Games", scope: "all" }],
  ["/new-games", { title: "Recently Added Games", scope: "recent" }],
  ["/new-games/released", { title: "Newly Released Games", scope: "released" }],
  ["/new-games/upcoming", { title: "Upcoming Games", scope: "upcoming" }],
  ["/coming-soon", { title: "Coming Soon", scope: "coming-soon" }],
]);

export default {
  // The router also receives a constructed Request from the authenticated Netlify
  // backend. It uses standard HTTP properties only, not incoming Cloudflare cf metadata.
  async fetch(request: Request, env: Env & { VOTES_LIVE?: string }): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    const gameRoute = /^\/games\/([a-z0-9-]{1,80})$/.exec(pathname);
    const categoryRoute = /^\/categories\/([a-z0-9-]{1,80})$/.exec(pathname);
    const catalogRoute = catalogRoutes.get(pathname);
    const information = hasPublicInformation(pathname);
    const known = ["/", "/health", "/news", "/language", "/cross-promotion", "/advertise",
      "/rankings", "/categories", "/game-of-the-day", "/coming-soon", "/partners"].includes(pathname)
      || Boolean(gameRoute || categoryRoute || catalogRoute || information);

    const intake = submissionPilot(request, String(env.PUBLIC_PREVIEW), String(env.SUBMISSIONS_PILOT));
    const accounts = submissionPilot(request, String(env.PUBLIC_PREVIEW), String(env.ACCOUNTS_PILOT));
    const reviewKey=String(env.LOCAL_REVIEW_ADMIN_KEY ?? "");
    const review=intake && reviewKey.length>=16 && reviewKey!=="disabled";
    if(pathname==="/review-admin" && review) return localReviewAdmin(request,env.DB,reviewKey);
    const media=/^\/review-media\/([a-f0-9-]{36})$/.exec(pathname);
    if(media && review && request.method==="GET") return reviewMedia(env.DB,media[1]);
    if (accounts && developerPaths.has(pathname)) return developerRoute(request, env.DB, intake);
    if (accounts && accountPaths.has(pathname)) return accountRoute(request, env.DB);
    if (!known) return info("Page not found", "This page could not be found.", 404);
    if (pathname === "/submit" && request.method === "POST" && intake) return receiveSubmission(request, env.DB);
    if (request.method !== "GET") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET" } });
    }
    if (information) return publicInformationPage(pathname, intake);
    if (pathname === "/cross-promotion") return crossPromotionPage(searchParams);
    if (pathname === "/advertise") return advertisePage();
    if (pathname === "/news") return newsPage();
    if (pathname === "/language") return languagePage();
    if (pathname === "/partners") return partnersPage();

    const preview = String(env.PUBLIC_PREVIEW) === "enabled";
    try {
      if (pathname === "/health") {
        await env.DB.prepare(`SELECT g.id FROM games g, categories, public_game_details, game_languages, editorial_picks, game_platforms, platforms, game_submissions, accounts, account_sessions, game_ownership_claims, game_owners, submission_publications, submission_media, game_vote_totals, game_vote_events, daily_visitors, admin_game_media, news_review, news_limits, platform_news, promotion_offers, promotion_applications, advertising_requests, annual_awards, award_finalized, outbound_click_keys, outbound_click_daily, platform_point_runs, platform_point_daily, player_reviews, listing_date_corrections, account_profiles, google_identities, google_login_states
          ${preview ? ", game_preview_details" : ""} LIMIT 0`).run();
        return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
      }
      if (gameRoute) {
        const game = await getGame(env.DB, preview, gameRoute[1]);
        if (!game) return info("Game not found", "This listing is unavailable.", 404);
        return profile(game, await profileDetails(env.DB, preview, game));
      }
      if (catalogRoute || categoryRoute) {
        const category = categoryRoute ? await findCategory(env.DB, categoryRoute[1]) : null;
        if (categoryRoute && !category) return info("Category not found", "This category is unavailable.", 404);
        const scope = catalogRoute?.scope ?? "all";
        const title = category?.name ?? catalogRoute?.title ?? "Browse Games";
        const filters = catalogFilters(searchParams, category?.slug);
        const [games, categories, languages] = await Promise.all([
          listGames(env.DB, preview, filters, scope), publicCategories(env.DB, preview), publicLanguages(env.DB, preview),
        ]);
        return directory(games, categories.results, languages.results, filters, { path: pathname, title, scope, category: category ?? undefined, voteEnabled: !preview && env.VOTES_LIVE==="enabled", voteStatus:searchParams.get("vote")??undefined });
      }
      if (pathname === "/categories") return categoriesPage((await publicCategories(env.DB, preview)).results);
      if (pathname === "/rankings") return rankingsPage((await publicCategories(env.DB, preview)).results, searchParams, await rankingPageGames(env.DB,preview,searchParams));
      if (pathname === "/game-of-the-day") return new Response(null,{status:301,headers:{Location:"/#game-of-the-day"}});
      const query = catalogFilters(searchParams).query;
      const [categories, games] = await Promise.all([
        publicCategories(env.DB, preview), homepageGames(env.DB, preview, query),
      ]);
      return homepage(categories.results, games);
    } catch {
      if (pathname === "/health") {
        return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      return info("Directory unavailable", "The catalog is temporarily unavailable.", 503);
    }
  },
} satisfies ExportedHandler<Env>;
