import type { Category, Game } from "./catalog";
import { radar } from "./radar";

const navigation = [
  ["Games", "/games"], ["Categories", "/#categories"], ["Rankings", "/#rankings"],
  ["New Games", "/#new-games"], ["Game of the Day", "/#game-of-the-day"], ["News", "/news"],
  ["Cross-Promotion", "/cross-promotion"], ["Advertise", "/advertise"],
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

function searchInput(query: string, id: "site-search" | "search" | "preview-search", label: string) {
  return `<label class="sr-only" for="${id}">${label}</label>
    <div class="search-field">${icon(searchIcon)}
      <input id="${id}" name="q" type="search" maxlength="80" placeholder="Search browser games" value="${escapeHtml(query)}">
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
        <p>${escapeHtml(game.description)}</p>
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

export function homepage(categories: Category[], games: { pick: Game | null; featured: Game[]; recent: Game[]; directory: Game[] }, query: string) {
  const rankingPreview = games.recent.filter(game => game.kind === "sample");
  return page("", `
    <section class="hero">
      <div class="wrap hero-inner">
        <div class="hero-copy">
          <h1>Discover the best browser games.</h1>
          <p>Find games by genre, explore editorial picks and play on the official game websites.</p>
          <nav class="hero-links" aria-label="Explore Browser Game Radar">
            <a href="/#directory">${icon(searchIcon)} Discover</a>
            <a href="/#rankings">${icon('<path d="M8 20h8m-4 0v-4M7 4h10v6a5 5 0 0 1-10 0zM7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4"/>')} Vote</a>
            <a href="/#game-of-the-day">${icon('<path d="m8 5 12 7-12 7z"/>')} Play</a>
          </nav>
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
          <div class="section-head"><h2>Top Browser Games</h2></div>
          ${ranking(rankingPreview)}
        </section>
      </div>
      <section id="categories">
        <div class="section-head"><h2>Browse by Category</h2><a href="/games">All games ${arrow}</a></div>
        <ul class="category-grid">${categories.map(category => `<li><a href="${categoryHref(category)}">
          <span class="category-icon">${icon(icons.get(category.slug) ?? '<circle cx="12" cy="12" r="7"/>')}</span>
          <span>${escapeHtml(category.name)}</span><span class="category-arrow" aria-hidden="true">&rsaquo;</span>
        </a></li>`).join("")}</ul>
      </section>
      <div class="discovery-grid">
        <section id="new-games">
          <div class="section-head"><h2>Newly Published Games</h2></div>
          <p class="card empty">Verified game releases will appear here once the release calendar is available.</p>
        </section>
        <section id="recent">
          <div class="section-head"><h2>Recently Added Games</h2></div>
          <p class="section-note">By date added to the directory.</p>
          ${games.recent.length ? listingRows(games.recent) : '<p class="card empty">New listings will appear here when the catalog opens.</p>'}
        </section>
      </div>
      <section id="directory">
        <div class="section-head"><h2>Game Directory</h2><a href="/games">Browse all ${arrow}</a></div>
        <form class="preview-search" role="search" aria-label="Directory preview" action="/#directory">
          ${searchInput(query, "preview-search", "Filter the directory preview")}
          <button class="button secondary" type="submit">Filter games</button>
        </form>
        ${games.directory.length ? listingRows(games.directory) : `<p class="card empty">${query ? "No games match this search." : "The game directory has no listings yet."}</p>`}
      </section>
      <section id="featured">
        <div class="section-head"><h2>Featured Games</h2><span class="tag">Platform promotions</span></div>
        ${games.featured.length ? `<div class="featured-grid">${games.featured.map(gameCard).join("")}</div>` : '<p class="card empty">No featured games yet.</p>'}
      </section>
      <aside class="ad-slots" aria-label="Advertising placement previews">
        <div><p class="eyebrow">Advertising preview</p><h3>Premium homepage banner</h3><p>Reserved for future monthly placements.</p></div>
        <div><p class="eyebrow">Advertising preview</p><h3>Sponsored game placement</h3><p><a href="/advertise">Advertising information ${arrow}</a></p></div>
      </aside>
      <section id="news">
        <div class="section-head"><h2>Latest Game News</h2><a href="/news">All news ${arrow}</a></div>
        ${news("h3")}
      </section>
    </div>`);
}

export function directory(games: Game[], categories: Category[], query: string, category: string) {
  return page("Games", `<div class="wrap interior">
    <h1>Browse Games</h1>
    <form class="card filter-form" action="/games" role="search" aria-label="Filter games">
      ${searchInput(query, "search", "Filter games by keyword")}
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

export function crossPromotionPage() {
  return page("Cross-Promotion", `<div class="wrap interior info-page">
    <h1>Cross-Promotion Marketplace</h1>
    <p>Planned marketplace for browser-game developers to exchange promotion with other developers. Offers and requests are pending NEXUS-009.</p>
    <section class="card info-panel">
      <h2>Planned partnership offers</h2>
      <ul>
        <li><strong>Website banner exchanges:</strong> swap a labeled banner on each partner's website.</li>
        <li><strong>Reciprocal game recommendations:</strong> agree where each game will be recommended to the other's audience.</li>
        <li><strong>Promotional campaign exchanges:</strong> coordinate placements and dates around a launch or event.</li>
      </ul>
    </section>
    <section class="card info-panel">
      <h2>How requests and approval will work</h2>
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
      <h2>Planned homepage placements</h2>
      <ul>
        <li><strong>Premium homepage banner:</strong> a labeled display placement on the homepage.</li>
        <li><strong>Sponsored game placement:</strong> a labeled listing in a dedicated promotional area.</li>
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
