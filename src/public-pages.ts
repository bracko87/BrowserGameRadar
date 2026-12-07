import type { Category, Game } from "./catalog";
import { escapeHtml, gameCard, gameHref, page } from "./pages";

const periods = {
  weekly: "Weekly rankings",
  monthly: "Monthly rankings",
  "all-time": "All-time rankings",
  category: "Category rankings",
  winners: "Previous monthly winners",
} as const;

export function rankingsPage(categories: Category[], params: URLSearchParams) {
  const request = params.get("period") ?? "weekly";
  const period = Object.hasOwn(periods, request) ? request as keyof typeof periods : "weekly";
  const category = categories.find(item => item.slug === params.get("category"));
  const heading = period === "category" && category ? `${category.name} rankings` : periods[period];

  return page("Rankings", `<div class="wrap interior">
    <h1>Browser Game Rankings</h1>
    <p>Community rankings will be available when voting opens.</p>
    <nav class="tabs" aria-label="Ranking periods">${Object.entries(periods).map(([key, title]) =>
      `<a href="/rankings?period=${key}"${key === period ? ' aria-current="page"' : ""}>${title}</a>`).join("")}</nav>
    ${period === "category" ? `<form class="inline-filter" action="/rankings">
      <input type="hidden" name="period" value="category">
      <label for="ranking-category">Category</label>
      <select id="ranking-category" name="category"><option value="">All categories</option>
        ${categories.map(item => `<option value="${escapeHtml(item.slug)}"${item.slug === category?.slug ? " selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
      </select>
      <button class="button secondary" type="submit">Show rankings</button>
    </form>` : ""}
    <section class="card info-panel">
      <h2>${escapeHtml(heading)}</h2>
      <table class="standings">
        <caption class="sr-only">${escapeHtml(heading)}</caption>
        <thead><tr><th scope="col">${period === "winners" ? "Month" : "Position"}</th><th scope="col">Game</th><th scope="col">Votes</th></tr></thead>
        <tbody><tr><td colspan="3">${period === "winners" ? "Previous monthly winners will appear after the first voting cycle." : "No rankings yet. Community voting is being prepared."}</td></tr></tbody>
      </table>
      <a href="/games">Browse games</a>
    </section>
  </div>`);
}

export function categoriesPage(categories: Category[]) {
  return page("Categories", `<div class="wrap interior">
    <h1>Game Categories</h1><p>Browse browser games by genre.</p>
    ${categories.length ? `<ul class="category-grid">${categories.map(category => `<li><a href="/categories/${escapeHtml(encodeURIComponent(category.slug))}">${escapeHtml(category.name)} <span class="category-arrow" aria-hidden="true">&rsaquo;</span></a></li>`).join("")}</ul>`
      : '<p class="card empty">No categories are available yet.</p>'}
  </div>`);
}

export function editorialPage(current: Game | null, previous: Game[]) {
  return page("Game of the Day", `<div class="wrap interior">
    <h1>Game of the Day</h1><p>Editorial selections from Browser Game Radar.</p>
    ${current ? `<div class="editorial-feature">${gameCard(current, true)}</div>`
      : '<p class="card empty">There is no editorial selection today.</p>'}
    <section class="section-space"><div class="section-head"><h2>Previous editorial selections</h2></div>
      ${previous.length ? `<ul class="card listing-rows">${previous.map(game =>
        `<li><span><a href="${gameHref(game)}">${escapeHtml(game.title)}</a>
          <small>${escapeHtml(game.selected_on ?? "")}</small></span></li>`).join("")}</ul>`
        : '<p class="card empty">No previous selections are available yet.</p>'}
    </section>
  </div>`);
}

const publicInformation = new Map([
  ["/about", { title: "About", intro: "Browser Game Radar helps players discover browser games by genre and find their official websites.",
    heading: "How the directory works", text: "Game profiles link to developer websites. Editorial picks and sponsored placements are disclosed separately from community rankings.", href: "/games", link: "Browse games" }],
  ["/contact", { title: "Contact", intro: "Development placeholder. Public contact details are pending.",
    heading: "Contact topics", text: "The public contact channel will handle listing corrections, developer questions and general feedback.", href: "/about", link: "About Browser Game Radar" }],
  ["/submit", { title: "Submit Game", intro: "Development placeholder. Submissions open after developer registration and administrator approval are implemented.",
    heading: "Released and upcoming games", text: "Prepare the game title, official URL, developer details, supported languages, business model, registration and guest access, multiplayer availability, planned release date, development stage, screenshots and proof of artwork rights. Every submission requires administrator approval before publication.", href: "/register", link: "Developer registration information" }],
  ["/login", { title: "Login", intro: "Development placeholder. Accounts are unavailable in this preview.",
    heading: "Developer accounts", text: "Login will open when developer registration and account recovery are ready.", href: "/register", link: "Registration information" }],
  ["/register", { title: "Register", intro: "Development placeholder. Registration is unavailable in this preview.",
    heading: "Developer registration", text: "Developer accounts will let owners manage submitted game profiles after verification.", href: "/submit", link: "Submission information" }],
]);

export function hasPublicInformation(path: string) { return publicInformation.has(path); }

export function publicInformationPage(path: string) {
  const entry = publicInformation.get(path);
  if (!entry) throw new Error("Missing public information page");
  return page(entry.title, `<div class="wrap interior info-page">
    <h1>${entry.title}</h1><p>${entry.intro}</p>
    <section class="card info-panel"><h2>${entry.heading}</h2><p>${entry.text}</p><a href="${entry.href}">${entry.link}</a></section>
  </div>`);
}
