import type { Category, Game } from "./catalog";

const navigation = [
  ["Games", "/games"], ["Categories", "/#categories"], ["Rankings", "/#rankings"],
  ["New Games", "/#recent"], ["Game of the Day", "/#game-of-the-day"], ["News", "/news"],
] as const;

export const infoPages = new Map<string, readonly [string, string]>([
  ["/about", ["About", "Browser Game Radar is a directory for discovering games you can play in your browser. Listings link to official game websites."]],
  ["/contact", ["Contact", "Development placeholder. Public contact details are pending."]],
  ["/submit", ["Submit Game", "Development placeholder. Game submissions will open when the developer and review workflows are ready."]],
  ["/login", ["Login", "Development placeholder. Accounts are unavailable in this preview."]],
  ["/register", ["Register", "Development placeholder. Registration is unavailable in this preview."]],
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
      <nav class="desktop-nav" aria-label="Main navigation">${navLinks()}</nav>
      <div class="desktop-account">${accountLinks()}</div>
      <a class="search-link" href="/#search" aria-label="Search games">${icon(searchIcon)}</a>
      <details class="mobile-menu">
        <summary>Menu ${icon('<path d="M4 7h16M4 12h16M4 17h16"/>')}</summary>
        <nav aria-label="Mobile navigation">${navLinks()}${accountLinks()}</nav>
      </details>
    </div>
  </header>
  <main id="main" tabindex="-1">${content}</main>
  <footer class="site-footer">
    <div class="wrap footer-inner">
      ${wordmark()}
      <nav aria-label="Footer"><a href="/about">About</a><a href="/contact">Contact</a><a href="/submit">Submit Game</a><a href="/privacy">Privacy</a><a href="/impressum">Impressum</a><a href="/terms">Terms</a></nav>
      <a class="language" href="/language">Language <strong>${english.label}</strong></a>
    </div>
  </footer>
</body>
</html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

function gameHref(game: Game) {
  return "/games/" + escapeHtml(encodeURIComponent(game.slug));
}

function categoryHref(category: Category) {
  return "/games?" + escapeHtml(new URLSearchParams({ category: category.slug }).toString());
}

function image(game: Game, className = "game-art") {
  return `<img class="${className}" src="${artwork.get(game.artwork) ?? "/brand/hero-radar.svg"}" alt="" width="720" height="320">`;
}

// The pilot exposes only this source-confirmed official destination. Approval data comes later.
function playLink(game: Game) {
  return game.slug === "tennis-legacy" && game.kind === "promotion" && !game.upcoming
    ? '<a class="button primary" href="https://tennislegacygame.com/" rel="external">Play Now <span aria-hidden="true">&#8599;</span></a>'
    : "";
}

function gameLabel(game: Game) {
  if (game.kind === "sample") return "Fictional example";
  return game.upcoming ? "Platform promotion &middot; Upcoming" : "Platform promotion";
}

function gameCard(game: Game) {
  return `<article class="card game-card">
    ${image(game)}
    <div class="card-body">
      <p class="eyebrow">${gameLabel(game)}</p>
      <h3><a href="${gameHref(game)}">${escapeHtml(game.title)}</a></h3>
      <p>${escapeHtml(game.description)}</p>
    </div>
  </article>`;
}

function searchInput(query: string) {
  return `<label class="sr-only" for="search">Search games</label>
    <div class="search-field">${icon(searchIcon)}
      <input id="search" name="q" type="search" maxlength="80" placeholder="Search by game name or keyword" value="${escapeHtml(query)}">
    </div>`;
}

function ranking() {
  return `<div class="card ranking-card">
    <table>
      <caption class="sr-only">Community browser game rankings</caption>
      <thead><tr><th scope="col">Rank</th><th scope="col">Game</th><th scope="col">Votes</th><th scope="col">Action</th></tr></thead>
      <tbody><tr><td colspan="4">
        <div class="rank-empty">
          <div class="rank-icon">${icon('<path d="M8 20h8m-4 0v-4M7 4h10v6a5 5 0 0 1-10 0zM7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4"/>')}</div>
          <strong>No rankings yet</strong>
          <p>Community rankings will appear when voting opens.</p>
        </div>
      </td></tr></tbody>
    </table>
    <div class="rank-footer"><a href="/games">Explore the game directory ${arrow}</a></div>
  </div>`;
}

function news(heading: "h2" | "h3") {
  return `<article class="card news-entry">
  <p class="eyebrow">Development update</p>
  <${heading}>Browser Game Radar preview</${heading}>
  <p>Search the preview catalog, browse categories and explore the first game profiles.</p>
</article>`;
}

export function homepage(categories: Category[], games: { pick: Game | null; featured: Game[]; recent: Game[] }, preview: boolean) {
  const pick = games.pick;
  return page("", `
    <section class="hero">
      <div class="wrap hero-inner">
        <div class="hero-copy">
          <p class="eyebrow"><span class="status-dot"></span> Browser game directory${preview ? " &middot; Local preview" : ""}</p>
          <h1>Discover the best<br class="hero-break"> browser games.</h1>
          <p>Find your next browser game. Browse by category, explore editorial picks and play on the official game websites.</p>
          <form class="hero-search" role="search" aria-label="Game directory" action="/games">
            ${searchInput("")}<button class="button primary" type="submit">Search</button>
          </form>
        </div>
        <img class="hero-radar" src="/brand/hero-radar.svg" alt="" width="560" height="300">
      </div>
    </section>
    <div class="wrap home-content">
      <div class="spotlight">
        <section id="game-of-the-day">
          <div class="section-head"><h2>Game of the Day</h2><span class="tag">Editorial selection</span></div>
          ${pick ? `<article class="card pick-card">
            ${image(pick, "pick-art")}
            <div class="card-body">
              <p class="eyebrow">${gameLabel(pick)}</p>
              <h3>${escapeHtml(pick.title)}</h3>
              <p>${escapeHtml(pick.description)}</p>
              <div class="actions">${playLink(pick)}<a class="button secondary" href="${gameHref(pick)}">View Game ${arrow}</a></div>
            </div>
          </article>` : '<p class="card empty">An editorial pick will appear here once a game is selected.</p>'}
        </section>
        <section id="rankings">
          <div class="section-head"><h2>Top Browser Games</h2></div>
          ${ranking()}
        </section>
      </div>
      <section id="categories">
        <div class="section-head"><h2>Browse by Category</h2><a href="/games">All games ${arrow}</a></div>
        <ul class="category-grid">${categories.map(category => `<li><a href="${categoryHref(category)}">
          <span class="category-icon">${icon(icons.get(category.slug) ?? '<circle cx="12" cy="12" r="7"/>')}</span>
          <span>${escapeHtml(category.name)}</span><span class="category-arrow" aria-hidden="true">&rsaquo;</span>
        </a></li>`).join("")}</ul>
      </section>
      <section id="featured">
        <div class="section-head"><h2>Featured Games</h2><span class="tag">Platform promotions</span></div>
        ${games.featured.length ? `<div class="featured-grid">${games.featured.map(gameCard).join("")}</div>` : '<p class="card empty">No featured games yet.</p>'}
      </section>
      <section id="recent">
        <div class="section-head"><h2>Recently Added Games</h2><a href="/games">Browse games ${arrow}</a></div>
        ${games.recent.length ? `<div class="recent-grid">${games.recent.map(gameCard).join("")}</div>` : '<p class="card empty">New listings will appear here when the catalog opens.</p>'}
      </section>
      <section id="news">
        <div class="section-head"><h2>Latest News</h2><a href="/news">All news ${arrow}</a></div>
        ${news("h3")}
      </section>
    </div>`);
}

export function directory(games: Game[], categories: Category[], query: string, category: string) {
  return page("Games", `<div class="wrap interior">
    <h1>Browse Games</h1>
    <form class="card filter-form" action="/games" role="search" aria-label="Filter games">
      ${searchInput(query)}
      <label class="sr-only" for="category">Category</label>
      <select id="category" name="category"><option value="">All categories</option>
        ${categories.map(item => `<option value="${escapeHtml(item.slug)}"${item.slug === category ? " selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
      </select>
      <button class="button primary" type="submit">Search</button>
    </form>
    ${query || category ? '<p><a href="/games">Clear filters</a></p>' : ""}
    ${games.length ? `<div class="recent-grid results-grid">${games.map(gameCard).join("")}</div>`
      : `<p class="card empty">${query || category ? "No games match these filters." : "No games are available in this catalog yet."}</p>`}
  </div>`);
}

export function profile(game: Game, categories: Category[]) {
  return page(game.title, `<div class="wrap interior profile">
    <p><a href="/games">&larr; Browse games</a></p>
    <article class="card">
      ${image(game, "profile-art")}
      <div class="card-body">
        <p class="eyebrow">${gameLabel(game)}</p>
        <h1>${escapeHtml(game.title)}</h1>
        <p>${escapeHtml(game.description)}</p>
        <ul class="pills">${categories.map(category => `<li><a href="${categoryHref(category)}">${escapeHtml(category.name)}</a></li>`).join("")}</ul>
        ${playLink(game) || '<p class="muted">No play link is available for this listing.</p>'}
      </div>
    </article>
    </div>`);
}

export function info(title: string, description: string, status = 200) {
  return page(title, `<div class="wrap interior"><h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p><a href="/games">Browse games ${arrow}</a></div>`, status);
}

export function newsPage() {
  return page("News", `<div class="wrap interior"><h1>News</h1>${news("h2")}</div>`);
}

export function languagePage() {
  return page("Language", `<div class="wrap interior"><h1>Language</h1><p>English is the available language in this preview.</p>
    <ul>${locales.map(locale => `<li><a href="${locale.href}" lang="${locale.tag}">${locale.label}</a></li>`).join("")}</ul></div>`);
}
