import type { Category, Game } from "./catalog";
import { escapeHtml, gameCard, gameHref, page } from "./pages";

const periods = {
  daily: "Daily rankings",
  weekly: "Weekly rankings",
  monthly: "Monthly rankings",
  annual: "Annual rankings",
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
    <h1>Game Rankings</h1>
    <p>Community rankings will be available when voting opens. <a href="/awards">Annual Game Awards and Hall of Fame</a>.</p>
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
    <h1>Game Categories</h1><p>Browse games by genre.</p>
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
  ["/about", { title: "About", intro: "Browser Game Radar helps players discover browser, PC, mobile and console games by genre and find their official websites or store pages.",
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

export function hasPublicInformation(path: string) { return publicInformation.has(path) || path === "/awards"; }

export function publicInformationPage(path: string) {
  if (path === "/submit") return submissionPage();
  if (path === "/awards") return awardsPage();
  const entry = publicInformation.get(path);
  if (!entry) throw new Error("Missing public information page");
  return page(entry.title, `<div class="wrap interior info-page">
    <h1>${entry.title}</h1><p>${entry.intro}</p>
    <section class="card info-panel"><h2>${entry.heading}</h2><p>${entry.text}</p><a href="${entry.href}">${entry.link}</a></section>
  </div>`);
}

function submissionPage() {
  const genres = ["Management","Sports","Simulation","Strategy","RPG","MMO","Action","Adventure","Racing","Puzzle","Idle & Incremental","Survival","Casual","Sandbox","Other"];
  const platforms = ["Browser","Windows PC","macOS","Linux","Android","iOS","PlayStation","Xbox","Nintendo Switch"];
  const options = (values: string[]) => values.map(value => '<option>' + escapeHtml(value) + '</option>').join("");
  return page("Submit Game", `<div class="wrap interior">
    <h1>Submit your game</h1><p>Free listings for released games and projects in development.</p>
    <div class="public-panels"><section class="card info-panel"><h2>Without registration</h2><p>Submit once with a contact email. Email verification and administrator approval are required before publication.</p><a href="#submission-preview">Preview guest form</a></section>
    <section class="card info-panel"><h2>With a developer account</h2><p>Manage multiple games, news and partnerships after account creation and ownership verification.</p><a href="/register">Registration information</a></section></div>
    <p class="card info-panel" role="status"><strong>Form preview only.</strong> Submissions, uploads and account verification are not yet enabled. Do not enter private information; nothing on this form is sent or saved.</p>
    <section id="submission-preview" class="card info-panel submission-preview">
      <h2>Game details</h2>
      <label>Game title <input maxlength="120" placeholder="Your game name"></label>
      <label>Developer / studio <input maxlength="120"></label>
      <label>Short description <textarea rows="2" maxlength="300"></textarea></label>
      <label>Full description <textarea rows="5" maxlength="5000"></textarea></label>
      <fieldset><legend>Supported platforms</legend><div class="submission-options">${platforms.map(name => '<label><input type="checkbox"> ' + escapeHtml(name) + '</label>').join("")}</div></fieldset>
      <label>Primary genre <select>${options(genres)}</select></label>
      <fieldset><legend>Additional genres</legend><div class="submission-options">${genres.map(name => '<label><input type="checkbox"> ' + escapeHtml(name) + '</label>').join("")}</div></fieldset>
      <label>Business model <select>${options(["Free to play","Free without purchases","One-time purchase","Subscription","Other"])}</select></label>
      <fieldset><legend>Game modes</legend><div class="submission-options">${["Single-player","Multiplayer","Online","Offline"].map(name => '<label><input type="checkbox"> ' + name + '</label>').join("")}</div></fieldset>
      <label>Supported languages <input placeholder="English, German, ..."></label>
      <label>Release status <select>${options(["Released","Early Access","Beta","Alpha","Coming Soon","In Development"])}</select></label>
      <label>Release date or expected period <input placeholder="e.g. March 2027, Q2 2027 or TBA"></label>
      <h2>Links and media</h2>
      <label>Official website <input type="url" placeholder="https://"></label>
      <label>Store page (Steam, mobile store or other) <input type="url" placeholder="https://"></label>
      <label>Trailer or gameplay video URL <input type="url" placeholder="https://"></label>
      <label>Game logo <input type="file" accept="image/png,image/jpeg,image/webp" disabled></label>
      <label>Cover image <input type="file" accept="image/png,image/jpeg,image/webp" disabled></label>
      <label>Gameplay screenshots <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled></label>
      <h2>Developer contact</h2>
      <label>Contact email <input type="email" placeholder="developer@example.invalid" disabled></label>
      <label><input type="checkbox"> I own this game or have permission to submit it.</label>
      <button class="button primary" type="button" disabled>Submit for approval (not open)</button>
    </section>
  </div>`);
}

function awardsPage() {
  return page("Game Awards", `<div class="wrap interior">
    <h1>Annual Game Awards</h1><p>Celebrate the games with the most eligible community votes each calendar year.</p>
    <div class="public-panels">
      <section class="card info-panel"><h2>Game of the Year</h2><p>No annual results yet. The competition opens once the voting system is ready.</p></section>
      <section class="card info-panel"><h2>Platform awards</h2><p>Browser, PC, mobile and console games.</p></section>
      <section class="card info-panel"><h2>Genre awards</h2><p>Management, sports, simulation, strategy and other eligible genres.</p></section>
      <section class="card info-panel"><h2>Hall of Fame</h2><p>Previous annual winners will be archived here. No winners have been declared.</p></section>
    </div><p>Sponsored placements and synthetic tests never count toward awards.</p><a href="/rankings">View rankings</a>
  </div>`);
}
