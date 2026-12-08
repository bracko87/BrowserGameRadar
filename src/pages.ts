import { pageSize, platformOptions, type CatalogFilters, type Category, type Game, type GameLanguage, type GamePlatform, type Scope } from "./catalog";
import { radar } from "./radar";

const navigation = [
  ["Games", "/games"], ["Categories", "/categories"], ["Rankings", "/rankings"],
  ["New Games", "/new-games"], ["Coming Soon", "/coming-soon"], ["Game of the Day", "/game-of-the-day"], ["News", "/news"],
  ["Cross-Promotion", "/cross-promotion"], ["Advertise", "/advertise"], ["Game Awards", "/awards"],
] as const;

export const infoPages = new Map<string, readonly [string, string]>([
  ["/privacy", ["Privacy", "Development placeholder. The privacy notice is pending legal review."]],
  ["/impressum", ["Impressum", "Development placeholder. The German legal notice and operator details are pending review."]],
  ["/terms", ["Terms", "Development placeholder. Terms are pending legal review."]],
]);

const locales = [{ tag: "en", label: "English", href: "/" }] as const;
const english = locales[0];

const artwork = new Map([
  ["tennis", "/art/tennis.svg"], ["cycling", "/art/cycling.svg"],
  ["citadel", "/art/citadel.svg"], ["valley", "/art/valley.svg"],
]);

const icons = new Map([
  ["sports", '<circle cx="12" cy="12" r="8"/><path d="M5 8c5 1 10 5 11 11M8 5c1 5 5 10 11 11"/>'],
  ["management", '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V4h6v3M4 12h16m-10 0v2h4v-2"/>'],
  ["strategy", '<path d="M7 4h3v3h4V4h3v6l-2 2 2 7H7l2-7-2-2zM5 20h14"/>'],
  ["simulation", '<path d="M12 3 3.5 8v8L12 21l8.5-5V8zM3.5 8l8.5 5 8.5-5M12 13v8"/>'],
  ["rpg", '<path d="m13 13 6-7 1-3-3 1-7 6m-4 3 5 5M8 15l-4 5m8-3 3-3-5-5-3 3"/>'],
  ["multiplayer", '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>'],
]);

const searchIcon = '<circle cx="10.6" cy="10.6" r="5.6"/><path d="m15 15 4.5 4.5"/>';
const arrow = '<span aria-hidden="true">&rarr;</span>';

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}

function icon(paths: string) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function wordmark() {
  return '<a class="wordmark" href="/" aria-label="Browser Game Radar home"><img src="/brand/radar.svg" width="34" height="34" alt=""><span>Browser Game <strong>Radar</strong></span></a>';
}

function navLinks() {
  return navigation.map(([label, href]) => `<a href="${href}">${label}</a>`).join("");
}

function accountLinks() {
  return '<a href="/submit">Submit Game</a><a href="/login">Login</a><a class="register" href="/register">Register</a>';
}

export function page(title: string, content: string, status = 200) {
  const fullTitle = title === "" ? "BrowserGameRadar" : `${title} | BrowserGameRadar`;
  return new Response(`<!doctype html>
<html lang="${english.tag}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${escapeHtml(fullTitle)}</title>
  <link rel="icon" href="/brand/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/styles.css">
  <script src="/navigation.js" defer></script>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      ${wordmark()}
      <details class="mobile-menu">
        <summary>Menu ${icon('<path d="M4 7h16M4 12h16M4 17h16"/>')}</summary>
        <nav aria-label="Mobile navigation">${navLinks()}${accountLinks()}</nav>
      </details>
      <form class="header-search" role="search" aria-label="Site search" action="/games">
        ${searchInput("", "site-search", "Search games")}
        <button class="button primary" type="submit">Search</button>
      </form>
      <div class="desktop-account">${accountLinks()}</div>
    </div>
    <div class="desktop-links"><nav class="wrap desktop-nav" aria-label="Main navigation">${navLinks()}</nav></div>
  </header>
  <main id="main" tabindex="-1">${content}</main>
  <footer class="site-footer">
    <div class="wrap footer-inner">
      ${wordmark()}
      <nav aria-label="Footer"><a href="/about">About</a><a href="/contact">Contact</a><a href="/submit">Submit Game</a><a href="/privacy">Privacy</a><a href="/impressum">Impressum</a><a href="/terms">Terms</a></nav>
      <div class="footer-meta">${visitorCounter(null)}<a class="language" href="/language">Language <strong>${english.label}</strong></a></div>
    </div>
  </footer>
</body>
</html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export function gameHref(game: Game) {
  return "/games/" + escapeHtml(encodeURIComponent(game.slug));
}

function categoryHref(category: Category) {
  return "/games?" + escapeHtml(new URLSearchParams({ category: category.slug }).toString());
}

function image(game: Game, className = "game-art", key = game.artwork) {
  return `<img class="${className}" referrerpolicy="no-referrer" src="${(key && /^\/review-media\/[a-f0-9-]{36}$/.test(key) ? key : key && /^https:\/\/[^\s]+$/.test(key) ? escapeHtml(key) : artwork.get(key ?? "") ?? "/brand/hero-radar.svg")}" alt="" width="720" height="320">`;
}

// The pilot exposes only this source-confirmed official destination. Approval data comes later.
function playLink(game: Game) {
  const official = officialWebsite(game);
  if (!official) return "";
  if (game.development_status === "Released") return `<a class="button primary" href="${escapeHtml(official)}" rel="external">Play Now <span aria-hidden="true">&#8599;</span></a>`;
  if (game.development_status === "Early Access") return `<a class="button primary" href="${escapeHtml(official)}" rel="external">Play Early Access <span aria-hidden="true">&#8599;</span></a>`;
  if (game.development_status === "Coming Soon" && game.registration_required === 1) return `<a class="button secondary" href="${escapeHtml(official)}" rel="external">Register at the official website <span aria-hidden="true">&#8599;</span></a>`;
  return "";
}

function officialWebsite(game: Game) {
  const localOfficial = game.slug === "tennis-legacy" && game.kind === "promotion" ? "https://tennislegacygame.com/" : null;
  try {
    const url = new URL(game.official_url ?? localOfficial ?? "");
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function gameLabel(game: Game) {
  if (game.kind === "sample") return "Fictional example";
  const promotion = game.kind === "promotion" || game.platform_owned === 1;
  const status = game.development_status === "Released" ? "" : escapeHtml(game.development_status);
  if (promotion && status) return `Platform promotion &middot; ${status}`;
  if (promotion) return "Platform-owned promotion";
  return status;
}

export function gameCard(game: Game, showDetails = false) {
  const website = showDetails ? officialWebsite(game) : null;
  const label = gameLabel(game);
  return `<article class="card game-card">
    ${image(game)}
    <div class="card-body">
      ${label ? `<p class="eyebrow">${label}</p>` : ""}
      <h3><a href="${gameHref(game)}">${escapeHtml(game.title)}</a></h3>
      <p>${escapeHtml(game.short_description ?? game.description)}</p>
      ${showDetails ? `<div class="game-meta"><span>${escapeHtml(game.business_model ?? "Business model unavailable")}</span>
        <a href="${gameHref(game)}">View profile</a>${website ? ` <a href="${escapeHtml(website)}" rel="external">Official website</a>` : ""}</div>` : ""}
    </div>
  </article>`;
}

function searchInput(query: string, id: "site-search" | "search" | "preview-search", label: string) {
  return `<label class="sr-only" for="${id}">${label}</label>
    <div class="search-field">${icon(searchIcon)}
      <input id="${id}" name="q" type="search" maxlength="80" placeholder="Search games" value="${escapeHtml(query)}">
    </div>`;
}

function visitorCounter(aggregate: number | null) {
  return `<p class="visitor-counter">Visitors Today <strong>${aggregate === null ? "Unavailable" : new Intl.NumberFormat(english.tag).format(aggregate)}</strong></p>`;
}

function ranking(games: Game[]) {
  return `<div class="card ranking-card">
    <div class="rank-status"><strong>No rankings yet</strong>
      <p>Voting opens in a future release.${games.length ? " The rows below are unranked catalog examples." : ""}</p>
    </div>
    ${games.length ? `<table>
      <caption class="sr-only">Unranked catalog examples</caption>
      <thead><tr><th scope="col">Rank</th><th scope="col">Game</th><th scope="col">Votes</th><th scope="col">Action</th></tr></thead>
      <tbody>${games.map(game => `<tr>
        <td aria-label="Unranked">&mdash;</td>
        <th scope="row"><div class="rank-game">${image(game, "rank-thumb")}<span>${escapeHtml(game.title)}</span></div></th>
        <td aria-label="Unavailable">&mdash;</td>
        <td><div class="rank-actions"><a href="${gameHref(game)}" aria-label="View ${escapeHtml(game.title)}">View Game</a><span>Vote unavailable</span></div></td>
      </tr>`).join("")}</tbody>
    </table>` : ""}
    <div class="rank-footer"><a href="/games">Explore the game directory ${arrow}</a></div>
  </div>`;
}

function editorialCarousel(pick: Game | null, featured: Game[]) {
  if (!pick) return '<p class="card empty">An editorial pick will appear here once a game is selected.</p>';
  const slides = [pick, ...featured.filter(game => game.slug !== pick.slug)];
  return `<div class="card carousel" data-carousel role="region" aria-label="Game of the Day and featured games" aria-roledescription="carousel">
    <div>${slides.map((game, index) => `<article class="pick-card" data-slide${index === 0 ? "" : " hidden"}>
      ${image(game, "pick-art")}
      <div class="card-body">
        <p class="eyebrow">${gameLabel(game)}</p>
        <h3>${escapeHtml(game.title)}</h3>
        <p>${escapeHtml(game.short_description ?? game.description)}</p>
        <div class="actions">${playLink(game)}<a class="button secondary" href="${gameHref(game)}">View Game ${arrow}</a></div>
      </div>
    </article>`).join("")}</div>
    ${slides.length > 1 ? `<div class="carousel-controls" hidden>
      <button class="carousel-arrow" type="button" data-prev aria-label="Previous featured game">&larr;</button>
      <p class="carousel-position" data-position aria-live="polite">1 of ${slides.length}</p>
      <button class="carousel-arrow" type="button" data-next aria-label="Next featured game">&rarr;</button>
    </div>` : ""}
  </div>`;
}

function listingRows(games: Game[]) {
  return `<ul class="card listing-rows">${games.map(game => `<li>
    ${image(game, "listing-thumb")}
    <span><a href="${gameHref(game)}">${escapeHtml(game.title)}</a><small>${gameLabel(game)}</small></span>
  </li>`).join("")}</ul>`;
}

function news(heading: "h2" | "h3") {
  return `<article class="card news-entry">
  <p class="eyebrow">Development update</p>
  <${heading}>The game directory preview has been refreshed</${heading}>
  <p>Browse the updated editorial carousel, use search from the header and explore the partnership and advertising previews.</p>
</article>`;
}

export function homepage(categories: Category[], games: Awaited<ReturnType<typeof import("./catalog").homepageGames>>, communityNews?:string) {
  const rankingPreview = games.released.filter(game => game.kind === "sample");
  return page("", `
    <section class="hero">
      <div class="wrap hero-inner">
        <div class="hero-copy">
          <h1>Your next favorite game is <span class="hero-accent">on the radar.</span></h1>
          <p>Discover browser, PC, mobile and console games. Follow upcoming releases and support independent developers.</p>
          <nav class="hero-links" aria-label="Explore Browser Game Radar">
            <a class="hero-submit" href="/submit">Submit your game</a>
            <a href="/#rankings">${icon('<path d="M8 20h8m-4 0v-4M7 4h10v6a5 5 0 0 1-10 0zM7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4"/>')} Vote</a>
            <a href="/#game-of-the-day">${icon('<path d="m8 5 12 7-12 7z"/>')} Play</a>
          </nav>
          <dl class="hero-stats"><div><dt>Listed games</dt><dd>${games.counts.total}</dd></div><div><dt>Released</dt><dd>${games.counts.released}</dd></div><div><dt>Upcoming</dt><dd>${games.counts.upcoming}</dd></div><div><dt>Members</dt><dd>${games.members === null ? "&mdash;" : games.members}</dd></div></dl>
        </div>
        ${radar}
      </div>
    </section>
    <div class="wrap home-content">
      <div class="spotlight">
        <section id="game-of-the-day">
          <div class="section-head"><h2>Game of the Day</h2><span class="tag">Editorial selection</span></div>
          ${editorialCarousel(games.pick, games.featured)}
        </section>
        <section id="rankings">
          <div class="section-head"><h2>Top Games</h2><a href="/rankings">All rankings ${arrow}</a></div>
          ${ranking(rankingPreview)}
        </section>
      </div>
      <section id="categories">
        <div class="section-head"><h2>Browse by Category</h2><a href="/categories">All categories ${arrow}</a></div>
        <ul class="category-grid">${categories.slice(0,6).map(category => `<li><a href="${categoryHref(category)}">
          <span class="category-icon">${icon(icons.get(category.slug) ?? '<circle cx="12" cy="12" r="7"/>')}</span>
          <span>${escapeHtml(category.name)}</span><span class="category-arrow" aria-hidden="true">&rsaquo;</span>
        </a></li>`).join("")}</ul>
      </section>
      <div class="discovery-grid">
        <section id="new-games">
          <div class="section-head"><h2>Newly Published Games</h2><a href="/new-games/released">Recent releases ${arrow}</a></div>
          ${games.released.length ? listingRows(games.released) : '<p class="card empty">No released games are listed yet.</p>'}
        </section>
        <section id="recent">
          <div class="section-head"><h2>Recently Added Games</h2><a href="/new-games">All recent games ${arrow}</a></div>
          <p class="section-note">By date added to the directory.</p>
          ${games.recent.length ? listingRows(games.recent) : '<p class="card empty">New listings will appear here when the catalog opens.</p>'}
        </section>
      </div>
      <section id="coming-soon">
        <div class="section-head"><h2>Coming Soon</h2><a href="/coming-soon">All games in development ${arrow}</a></div>
        ${games.comingSoon.length ? `<div class="featured-grid">${games.comingSoon.map(game => gameCard(game, true)).join("")}</div>` : '<p class="card empty">No games in development are listed yet.</p>'}
      </section>
      <section id="featured">
        <div class="section-head"><h2>Featured Games</h2><span class="tag">Platform promotions</span></div>
        ${games.featured.length ? `<div class="featured-grid">${games.featured.map(game => gameCard(game)).join("")}</div>` : '<p class="card empty">No featured games yet.</p>'}
      </section>
      <aside class="ad-slots" aria-label="Advertising placement previews">
        <div><p class="eyebrow">Advertisement</p><h3>Premium homepage banner</h3><p>Available advertising position. No active campaign.</p><a href="/advertise">Advertising information ${arrow}</a></div>
        <div><p class="eyebrow">Sponsored placement</p><h3>Sponsored game placement</h3><p><a href="/advertise">Advertising information ${arrow}</a></p></div>
      </aside>
      <section id="news">
        <div class="section-head"><h2>Latest Game News</h2><a href="/news">All news ${arrow}</a></div>
        ${communityNews??news("h3")}
      </section>
    </div>`);
}

const newGameTabs = [
  ["Recently Added", "/new-games"], ["Newly Released", "/new-games/released"], ["Upcoming", "/new-games/upcoming"],
] as const;

export function directory(
  result: { games: Game[]; hasNext: boolean },
  categories: Category[],
  languages: GameLanguage[],
  filters: CatalogFilters,
  options: { path: string; title: string; scope: Scope; category?: Category },
) {
  const { path, title, scope, category } = options;
  const { query, language, platform, sort, view, status, release } = filters;
  const filtered = Boolean(query || (!category && filters.category) || language || platform || status || release);
  const scopeCopy = {
    all: "Discover games for browsers, PC, mobile and consoles.",
    recent: "Ordered by date added to the directory.",
    released: "Browse released games. Release dates are shown only when verified.",
    upcoming: "Upcoming listings may be available before a date is confirmed.",
    "coming-soon": "Games in development, including confirmed planned dates when available.",
  }[scope];
  const defaultSort = scope === "released" ? "Latest releases" : scope === "upcoming" ? "Release date" : "Newest listed";
  function link(nextView = view, nextPage = filters.page) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (!category && filters.category) params.set("category", filters.category);
    if (language) params.set("language", language);
    if (platform) params.set("platform", platform);
    if (status) params.set("status", status);
    if (release) params.set("release", release);
    if (sort === "name") params.set("sort", sort);
    if (nextView === "list") params.set("view", nextView);
    if (nextPage > 1) params.set("page", String(nextPage));
    return escapeHtml(path + (params.size ? "?" + params.toString() : ""));
  }

  return page(title, `<div class="wrap interior">
    <h1>${escapeHtml(title)}</h1>
    <p>${scopeCopy}</p>
    ${scope !== "all" ? `<nav class="tabs" aria-label="Game discovery">${[...newGameTabs, ["Coming Soon", "/coming-soon"] as const].map(([label, href]) =>
      `<a href="${href}"${href === path ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>` : ""}
    <form class="card catalog-filter" action="${escapeHtml(path)}" role="search" aria-label="Filter games">
      ${searchInput(query, "search", "Filter games by keyword")}
      ${category ? "" : `<label class="sr-only" for="category">Category</label>
        <select id="category" name="category"><option value="">All categories</option>
          ${categories.map(item => `<option value="${escapeHtml(item.slug)}"${item.slug === filters.category ? " selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
        </select>`}
      <label class="sr-only" for="platform-filter">Platform</label>
      <select id="platform-filter" name="platform"><option value="">All platforms</option>${platformOptions.map(([slug,name]) => `<option value="${slug}"${slug === platform ? " selected" : ""}>${name}</option>`).join("")}</select>
      <label class="sr-only" for="language-filter">Supported language</label>
      <select id="language-filter" name="language"><option value="">All languages</option>
        ${languages.map(item => `<option value="${escapeHtml(item.code)}"${item.code === language ? " selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
      </select>
      ${scope === "coming-soon" ? `<label class="sr-only" for="development-status">Development status</label>
        <select id="development-status" name="status"><option value="">All development statuses</option>
          ${["In Development", "Alpha", "Beta", "Early Access", "Coming Soon"].map(value => `<option value="${value}"${status === value ? " selected" : ""}>${value}</option>`).join("")}
        </select>
        <label class="sr-only" for="planned-release">Expected release month</label>
        <input id="planned-release" name="release" type="month" value="${escapeHtml(release)}" aria-label="Expected release month">
      ` : ""}
      <label class="sr-only" for="catalog-sort">Sort by</label>
      <select id="catalog-sort" name="sort">
        <option value="newest">${defaultSort}</option>
        <option value="name"${sort === "name" ? " selected" : ""}>Name, A to Z</option>
      </select>
      <input type="hidden" name="view" value="${view}">
      <button class="button primary" type="submit">Apply filters</button>
    </form>
    <nav class="catalog-tools" aria-label="Directory display">
      <div class="tabs"><a href="${link("grid")}"${view === "grid" ? ' aria-current="page"' : ""}>Grid view</a>
      <a href="${link("list")}"${view === "list" ? ' aria-current="page"' : ""}>List view</a></div>
      ${filtered ? `<a href="${escapeHtml(path)}">Clear filters</a>` : ""}
    </nav>
    ${result.games.length ? `<div class="catalog-results ${view}" aria-label="Game results">
      ${result.games.map(game => `<div>${gameCard(game, true)}<p class="listing-date">${dateText(game, scope)}</p></div>`).join("")}
    </div>` : `<p class="card empty">${filtered ? "No games match these filters."
      : filters.page > 1 ? "No games are available on this page."
      : scope === "released" ? "No released games are listed yet."
      : scope === "upcoming" ? "No upcoming games are listed yet."
      : "No games are available in this catalog yet."}</p>`}
    ${result.hasNext || filters.page > 1 ? `<nav class="pagination" aria-label="Game result pages">
      ${filters.page > 1 ? `<a class="button secondary" href="${link(view, filters.page - 1)}">Previous page</a>` : ""}
      <span>Page ${filters.page} &middot; ${pageSize} games per page</span>
      ${result.hasNext ? `<a class="button secondary" href="${link(view, filters.page + 1)}">Next page</a>` : ""}
    </nav>` : ""}
  </div>`);
}

function dateText(game: Game, scope: Scope) {
  if (scope === "released") {
    const date = game.verified_release_date;
    return date ? `Verified release date <time datetime="${escapeHtml(date)}">${escapeHtml(date)}</time>` : "Release date not confirmed";
  }
  if (scope === "upcoming" || scope === "coming-soon") {
    const date = game.planned_release_date;
    if (!date && game.release_period) return `Planned release ${escapeHtml(game.release_period)}`;
    return date ? `Planned release <time datetime="${escapeHtml(date)}">${escapeHtml(date)}</time>` : "To be announced";
  }
  const date = escapeHtml(game.listing_date.slice(0, 10));
  return `Listed <time datetime="${date}">${date}</time>`;
}

export function profile(game: Game, details: { categories: Category[]; languages: GameLanguage[]; related: Game[]; platforms: GamePlatform[] }, community?:{social:string;news:string}) {
  const website = officialWebsite(game);
  const label = gameLabel(game);
  return page(game.title, `<div class="wrap interior profile">
    <p><a href="/games">&larr; Browse games</a></p>
    <article class="card">
      ${image(game, "profile-art")}
      <div class="card-body">
        ${label ? `<p class="eyebrow">${label}</p>` : ""}
        <div class="profile-heading">${game.logo ? image(game, "profile-logo", game.logo) : '<img class="profile-logo" src="/brand/radar.svg" alt="" width="44" height="44">'}
        <h1>${escapeHtml(game.title)}</h1></div>
        <p>${escapeHtml(game.description)}</p>
        <dl class="profile-facts">
          <dt>Developer</dt><dd>${escapeHtml(game.developer ?? "Unavailable")}</dd>
          <dt>Platforms</dt><dd>${escapeHtml(details.platforms.map(platform => platform.name).join(", ") || "Not specified")}</dd>
          <dt>Development status</dt><dd>${escapeHtml(game.development_status)}</dd>
          <dt>${game.development_status==="Released"?"Reported release":"Planned release"}</dt><dd>${game.release_period ? escapeHtml(game.release_period) : game.planned_release_date ? `<time datetime="${escapeHtml(game.planned_release_date)}">${escapeHtml(game.planned_release_date)}</time>` : "To be announced"}</dd>
          <dt>Platform ownership</dt><dd>${game.platform_owned === 1 ? "Owned by Next Quest Studio; promotional listing" : "Independent listing"}</dd>
          <dt>Registration</dt><dd>${game.registration_required === null ? "Unavailable" : game.registration_required ? "Required to play" : "Not required to play"}</dd>
          <dt>Guest access</dt><dd>${game.guest_access === null ? "Unavailable" : game.guest_access ? "Available" : "Not available"}</dd>
          <dt>Multiplayer</dt><dd>${game.multiplayer_availability === null ? "Unavailable" : game.multiplayer_availability ? "Available" : "Not available"}</dd>
          <dt>Business model</dt><dd>${escapeHtml(game.business_model ?? "Unavailable")}</dd>
          <dt>Supported languages</dt><dd>${escapeHtml(details.languages.map(language => language.name).join(", ") || "Unavailable")}</dd>
          <dt>Release date</dt><dd>${game.verified_release_date ? `<time datetime="${escapeHtml(game.verified_release_date)}">${escapeHtml(game.verified_release_date)}</time> (verified)` : "Not verified"}</dd>
          <dt>Website verification</dt><dd>${game.website_verification_status === "verified" ? `Verified${game.last_verified_at ? ` on ${escapeHtml(game.last_verified_at.slice(0, 10))}` : ""}` : "Pending"}</dd>
          <dt>Listing date</dt><dd>${escapeHtml(game.listing_date.slice(0, 10))}</dd>
          <dt>Official website</dt><dd>${website ? `<a href="${escapeHtml(website)}" rel="external">${escapeHtml(new URL(website).hostname)}</a>` : "Unavailable"}</dd>
        </dl>
        <ul class="pills" aria-label="Game categories">${details.categories.map(category => `<li><a href="${categoryHref(category)}">${category.is_primary ? "Primary: " : ""}${escapeHtml(category.name)}</a></li>`).join("")}</ul>
        ${playLink(game) || '<p class="muted">No play link is available for this listing.</p>'}
      </div>
    </article>
    <div class="public-panels">
      <section class="card info-panel"><h2>Voting and rankings</h2><p>Voting is unavailable. Ranking positions will appear when community voting opens.</p><a href="/rankings">Browse rankings</a></section>
      <section class="card info-panel"><h2>Follow this game</h2>${community?.social??'<p>Get release date changes and developer updates after account features open.</p><a href="/register">Account information</a>'}</section>
      <section class="card info-panel"><h2>Game news and updates</h2>${community?.news??'<p>No developer announcements are published yet.</p>'}<a href="/news">All news</a></section>
      <section class="card info-panel"><h2>Player reviews</h2><p>Reviews will be available after the review and moderation workflow is ready.</p></section>
    </div>
    ${mediaGallery(game)}
    <section><div class="section-head"><h2>Related games</h2></div>
      ${details.related.length ? listingRows(details.related) : '<p class="card empty">No related games are listed yet.</p>'}
    </section>
  </div>`);
}

export function info(title: string, description: string, status = 200) {
  return page(title, `<div class="wrap interior"><h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p><a href="/games">Browse games ${arrow}</a></div>`, status);
}

export function newsPage(communityNews?:string) {
  return page("News", `<div class="wrap interior"><h1>News</h1>${communityNews??news("h2")}</div>`);
}

const offerTypes = new Map([
  ["banner", "Website banner exchanges"], ["links", "Reciprocal game recommendations"],
  ["social", "Social media promotion"], ["newsletter", "Newsletter exchange"], ["campaign", "Promotional campaign exchanges"],
]);

export function crossPromotionPage(params: URLSearchParams) {
  const type = offerTypes.get(params.get("type") ?? "");
  return page("Cross-Promotion", `<div class="wrap interior info-page">
    <h1>Cross-Promotion Marketplace</h1>
    <p>Planned marketplace for browser-game developers to exchange promotion with other developers. Offers and requests are pending NEXUS-009.</p>
    <section class="card info-panel">
      <h2>Find partnership offers</h2>
      <form class="inline-filter" action="/cross-promotion">
        <label for="offer-type">Offer type</label>
        <select id="offer-type" name="type"><option value="">All offer types</option>
          ${[...offerTypes].map(([key, label]) => `<option value="${key}"${label === type ? " selected" : ""}>${label}</option>`).join("")}
        </select>
        <button class="button secondary" type="submit">Filter offers</button>
      </form>
      <p>${type ? `No active offers in ${type.toLowerCase()}.` : "There are no active partnership offers yet."}</p>
    </section>
    <section class="card info-panel">
      <h2>Planned partnership offers</h2>
      <ul>
        <li><strong>Website banner exchanges:</strong> swap a labeled banner on each partner's website.</li>
        <li><strong>Reciprocal game recommendations:</strong> agree where each game will be recommended to the other's audience.</li>
        <li><strong>Social media promotion:</strong> agree on the channel and timing for reciprocal posts.</li>
        <li><strong>Newsletter exchange:</strong> feature a partner game in an agreed newsletter issue.</li>
        <li><strong>Promotional campaign exchanges:</strong> coordinate placements and dates around a launch or event.</li>
      </ul>
    </section>
    <section class="card info-panel">
      <h2>Direct partnership requests and approval</h2>
      <ol>
        <li>One developer proposes an exchange, its placements and dates.</li>
        <li>The other developer accepts, declines or requests changes.</li>
        <li>An administrator reviews disclosure and placement details before activation.</li>
        <li>Either partner can request a pause or end the placement.</li>
      </ol>
    </section>
  </div>`);
}

export function advertisePage() {
  return page("Advertise", `<div class="wrap interior info-page">
    <h1>Advertise</h1>
    <p>Browser Game Radar is preparing monthly advertising placements. Reservations, pricing and payment are unavailable.</p>
    <section class="card info-panel">
      <h2>Planned monthly advertising inventory</h2>
      <ul>
        <li><strong>Premium homepage banner:</strong> a labeled display placement on the homepage.</li>
        <li><strong>Sponsored game placement:</strong> a labeled listing in a dedicated promotional area.</li>
        <li><strong>Ranking page promotion:</strong> a labeled placement alongside the page, outside community standings.</li>
        <li><strong>Category sponsorship:</strong> a disclosed placement on a genre page.</li>
        <li><strong>Game profile advertising:</strong> a labeled space adjacent to a listing profile.</li>
      </ul>
    </section>
    <section class="card info-panel">
      <h2>Monthly reservations</h2>
      <p>The proposed workflow reserves a placement for a calendar month after availability, artwork and destination review. Any future paid placement will remain separate from organic rankings and votes.</p>
    </section>
  </div>`);
}

export function languagePage() {
  return page("Language", `<div class="wrap interior"><h1>Language</h1><p>English is the available language in this preview.</p>
    <ul>${locales.map(locale => `<li><a href="${locale.href}" lang="${locale.tag}">${locale.label}</a></li>`).join("")}</ul></div>`);
}

function mediaGallery(game:Game) {
  if(!game.media_links_json) return "";
  try {
    const m=JSON.parse(game.media_links_json) as {screenshots?:string[];videoUrl?:string;storeUrl?:string;logoUrl?:string;coverUrl?:string;languages?:string;modes?:string[]};
    const safe=(v:unknown)=>{if(typeof v!=="string")return "";try {const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}};
    const urls=Array.isArray(m.screenshots)?m.screenshots.slice(0,3):[];
    const screens=urls.map(v=>typeof v==="string"&&/^\/review-media\/[a-f0-9-]{36}$/.test(v)?'<img loading="lazy" src="'+escapeHtml(v)+'" alt="Gameplay screenshot">':safe(v)?'<a href="'+escapeHtml(safe(v))+'" rel="external noopener noreferrer"><img loading="lazy" referrerpolicy="no-referrer" src="'+escapeHtml(safe(v))+'" alt="Gameplay screenshot"></a>':"").join("");
    const links=[["Trailer or video",m.videoUrl],["Store page",m.storeUrl],["Logo link",m.logoUrl],["Cover link",m.coverUrl]].map(([label,v])=>safe(v)?'<p><a href="'+escapeHtml(safe(v))+'" rel="external noopener noreferrer">'+label+'</a></p>':"").join("");
    return '<section class="card info-panel"><h2>Game media and information</h2><div class="review-gallery">'+screens+'</div>'+links+(typeof m.languages==="string"&&m.languages?'<p>Languages: '+escapeHtml(m.languages)+'</p>':"")+(Array.isArray(m.modes)?'<p>Game modes: '+escapeHtml(m.modes.join(", "))+'</p>':"")+'</section>';
  }catch{return "";}
}
