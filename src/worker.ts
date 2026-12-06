import { gameCategories, homepageGames, listCategories, listGames, previewGame } from "./catalog";
import { advertisePage, crossPromotionPage, directory, homepage, info, infoPages, languagePage, newsPage, profile } from "./pages";

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    const gameRoute = /^\/games\/([a-z0-9-]{1,80})$/.exec(pathname);
    const placeholder = infoPages.get(pathname);
    const known = pathname === "/" || pathname === "/health" || pathname === "/games"
      || pathname === "/news" || pathname === "/language" || pathname === "/cross-promotion"
      || pathname === "/advertise" || Boolean(gameRoute || placeholder);

    if (!known) return info("Page not found", "This page could not be found.", 404);
    if (request.method !== "GET") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET" } });
    }
    if (placeholder) return info(...placeholder);
    if (pathname === "/cross-promotion") return crossPromotionPage();
    if (pathname === "/advertise") return advertisePage();
    if (pathname === "/news") return newsPage();
    if (pathname === "/language") return languagePage();

    const preview = String(env.PUBLIC_PREVIEW) === "enabled";
    const query = (searchParams.get("q") ?? "").trim().slice(0, 80);
    try {
      if (pathname === "/health") {
        const schemaProbe = preview
          ? "SELECT g.id FROM games g, categories, game_preview_details LIMIT 0"
          : "SELECT g.id FROM games g, categories LIMIT 0";
        await env.DB.prepare(schemaProbe).run();
        return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
      }
      if (gameRoute) {
        const game = preview ? await previewGame(env.DB, gameRoute[1]) : null;
        if (!game) return info("Game not found", "This listing is unavailable.", 404);
        const { results } = await gameCategories(env.DB, game.slug);
        return profile(game, results);
      }
      if (pathname === "/games") {
        const category = (searchParams.get("category") ?? "").slice(0, 80);
        const [games, categories] = await Promise.all([
          listGames(env.DB, preview, query, category), listCategories(env.DB),
        ]);
        return directory(games, categories.results, query, category);
      }
      const [categories, games] = await Promise.all([
        listCategories(env.DB), homepageGames(env.DB, preview, query),
      ]);
      return homepage(categories.results, games, query);
    } catch {
      if (pathname === "/health") {
        return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      return info("Directory unavailable", "The catalog is temporarily unavailable.", 503);
    }
  },
} satisfies ExportedHandler<Env>;
