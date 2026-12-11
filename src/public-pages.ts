import { rankingPageNumber, type Category, type Game, type RankedGame } from "./catalog";
import { escapeHtml, gameCard, gameHref, page, homeGameBanners, voteFeedback } from "./pages";
import { hasSiteInformation, siteInformationPage } from "./site-information";
import { submissionGenres, submissionPlatforms, submissionStatuses, submissionModels, submissionModes } from "./submissions";

const periods = {
  daily: "Daily rankings",
  weekly: "Weekly rankings",
  monthly: "Monthly rankings",
  annual: "Annual rankings",
  "all-time": "All-time rankings",
  category: "Category rankings",
  winners: "Previous monthly winners",
} as const;

export function rankingsPage(categories: Category[], params: URLSearchParams, allTime: RankedGame[] = [], demoVotes = false,voteEnabled=false) {
  const request = params.get("period") ?? "all-time";
  const period = Object.hasOwn(periods, request) ? request as keyof typeof periods : "all-time";
  const category = categories.find(item => item.slug === params.get("category"));
  const heading = period === "category" && category ? `${category.name} rankings` : periods[period];
  const pageNumber=rankingPageNumber(params), hasNext=allTime.length>15&&pageNumber<1000;
  const pageLink=(n:number)=>{const p=new URLSearchParams({period,page:String(n)});if(period==="category"&&category)p.set("category",category.slug);return "/rankings?"+escapeHtml(p.toString());};

  return page("Rankings", `<div class="wrap interior">
    <h1>Game Rankings</h1>
    ${voteFeedback(params.get("vote")??undefined)}
    <p>${demoVotes ? "Local test rankings." : "Combined ranking scores."} One accepted player vote (including guest votes where enabled) equals one point; each eligible game also receives 0–4 random platform points daily. Scores include both sources within the selected period. Annual Game Awards remain based on verified-account votes. <a href="/awards">Annual Game Awards and Hall of Fame</a>.</p>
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
      ${allTime.length ? homeGameBanners(allTime.slice(0,15),categories,true,voteEnabled,pageLink(pageNumber).replaceAll("&amp;","&")) : `<p class="empty">${period==="winners"?"Previous monthly winners will appear after the first completed month with ranking points.":"No rankings yet."}</p>`}
      <nav class="pagination" aria-label="Ranking pages">${pageNumber>1?`<a class="button secondary" href="${pageLink(pageNumber-1)}">Previous page</a>`:""}<span>Page ${pageNumber} &middot; 15 games per page</span>${hasNext?`<a class="button secondary" href="${pageLink(pageNumber+1)}">Next page</a>`:""}</nav>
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
  ["/submit", { title: "Submit Game", intro: "Development placeholder. Submissions open after developer registration and administrator approval are implemented.",
    heading: "Released and upcoming games", text: "Prepare the game title, official URL, developer details, supported languages, business model, registration and guest access, multiplayer availability, planned release date, development stage, screenshots and proof of artwork rights. Every submission requires administrator approval before publication.", href: "/register", link: "Developer registration information" }],
  ["/login", { title: "Login", intro: "Development placeholder. Accounts are unavailable in this preview.",
    heading: "Developer accounts", text: "Login will open when developer registration and account recovery are ready.", href: "/register", link: "Registration information" }],
  ["/register", { title: "Register", intro: "Development placeholder. Registration is unavailable in this preview.",
    heading: "Developer registration", text: "Developer accounts will let owners manage submitted game profiles after verification.", href: "/submit", link: "Submission information" }],
]);

export function hasPublicInformation(path: string) { return hasSiteInformation(path) || publicInformation.has(path) || path === "/awards"; }

export function publicInformationPage(path: string, intake = false) {
  if (hasSiteInformation(path)) return siteInformationPage(path);
  if (path === "/submit") return submissionPage(intake);
  if (path === "/awards") return awardsPage();
  const entry = publicInformation.get(path);
  if (!entry) throw new Error("Missing public information page");
  return page(entry.title, `<div class="wrap interior info-page">
    <h1>${entry.title}</h1><p>${entry.intro}</p>
    <section class="card info-panel"><h2>${entry.heading}</h2><p>${entry.text}</p><a href="${entry.href}">${entry.link}</a></section>
  </div>`);
}

export function submissionPage(intake: boolean, registered = false, hosted = false, guest = false, accountsLive = false, communityOnly=false) {
  const genres = submissionGenres;
  const platforms = submissionPlatforms;
  const options = (values: readonly string[]) => values.map(value => '<option>' + escapeHtml(value) + '</option>').join("");
  return page("Submit Game", `<div class="wrap interior">
    <h1>Submit your game</h1><p>Free listings for released games and projects in development.</p>
    ${hosted && registered ? '<p><a href="/developer/games">My games and submissions</a> · <a href="/submit">Guest submission form</a></p>' : `<div class="public-panels"><section class="card info-panel"><h2>Without registration</h2><p>${guest ? "Submit a game without an account. Our administrator reviews it and contacts you by email." : hosted ? "Submit your game using your real contact email. Owner review is required before publication." : "Submit once with a contact email. Email verification and administrator approval are required before publication."}</p><a href="#submission-preview">${hosted ? "Submit without registration" : "Preview guest form"}</a></section>
    <section class="card info-panel"><h2>With an account</h2><p>Recommend games as a player or submit your own games as a developer. Verified ownership is required to manage a listing.</p><a href="${registered ? "/developer/games" : "/register"}">${registered ? "My games and submissions" : accountsLive ? "Create an account" : "Registration information"}</a>${accountsLive ? ' · <a href="/login">Already registered? Log in</a>' : ""}</section></div>`}
    <p class="card info-panel" role="status">${guest && registered ? "<strong>Registered game submission.</strong> Your verified account supplies your contact email. Every new game requires administrator approval. Only verified owners or authorized representatives may receive management rights; community submissions do not grant them." : guest ? "<strong>Guest submissions.</strong> Enter real game details and a contact email. An administrator will review your submission and reply by email. No email verification is required. Your email stays private."+(accountsLive?"":" Developer registration is not yet available.") : hosted ? "<strong>Private hosted beta.</strong> Enter real game details and your real contact email. Your submission is stored privately and requires owner approval. Automatic email verification and public registration are not open yet." : intake ? "<strong>Local test submission.</strong> Use synthetic data and an email ending in .invalid. No email is sent and no game is published." : "<strong>Development placeholder — Form preview only.</strong> Submissions, uploads and account verification are not yet enabled. Do not enter private information; nothing on this form is sent or saved."}</p>
    <form id="submission-preview" data-hosted="${hosted ? "true" : "false"}" data-guest="${guest ? "true" : "false"}" data-registered="${registered ? "true" : "false"}" method="post" enctype="multipart/form-data" action="${registered ? "/developer/submit" : "/submit"}" class="card info-panel submission-preview">
      <fieldset ${intake ? "" : "disabled"} class="submission-fields">
      <h2>Game details</h2><p class="muted">Fields marked * are required. Limits are shown next to each field.</p>
      <label>Game title * <small>Maximum 120 characters</small><input name="title" required maxlength="120" placeholder="Your game name"></label>
      <label>Developer / studio * <small>Maximum 120 characters</small><input name="developer" required maxlength="120"></label>
      <label>Short description * <textarea name="short_description" required rows="2" maxlength="300" aria-describedby="short-count"></textarea><small id="short-count" data-count="short_description">Maximum 300 characters</small></label>
      <label>Full description <textarea name="description" rows="5" maxlength="5000" aria-describedby="full-count"></textarea><small id="full-count" data-count="description">Maximum 5,000 characters</small></label>
      <fieldset><legend>Supported platforms *</legend><p class="muted">Select at least one platform.</p><div class="submission-options">${platforms.map(name => '<label><input type="checkbox" name="platform" value="' + escapeHtml(name) + '"> ' + escapeHtml(name) + '</label>').join("")}</div><small id="platform-feedback" class="field-feedback" aria-live="polite"></small></fieldset>
      <label>Primary genre * <select name="genre">${options(genres)}</select></label>
      <fieldset><legend>Additional genres</legend><div class="submission-options">${genres.map(name => '<label><input type="checkbox" name="additional_genre" value="' + escapeHtml(name) + '"> ' + escapeHtml(name) + '</label>').join("")}</div></fieldset>
      <label>Business model <select name="model">${options(submissionModels)}</select></label>
      <fieldset><legend>Game modes</legend><div class="submission-options">${submissionModes.map(name => '<label><input type="checkbox" name="mode" value="' + name + '"> ' + name + '</label>').join("")}</div></fieldset>
      <label>Supported languages <small>Maximum 250 characters</small><input name="languages" maxlength="250" placeholder="English, German, ..."></label>
      <label>Release status * <select name="status">${options(submissionStatuses)}</select></label>
      <label>Release date or expected period <small>Maximum 100 characters; e.g. Q2 2027 or TBA</small><input name="release_period" maxlength="100" placeholder="e.g. March 2027, Q2 2027 or TBA"></label>
      <h2>Links and media</h2><p class="muted">Use HTTPS links, maximum 1,000 characters each. Released games require an official website or store page.</p>
      <label>Official website <input name="official_url" maxlength="1000" type="url" placeholder="https://"></label>
      <label>Store page (Steam, mobile store or other) <input name="store_url" maxlength="1000" type="url" placeholder="https://"></label>
      <small id="release-link-feedback" class="field-feedback" aria-live="polite"></small><label>Trailer or gameplay video URL <input name="video_url" maxlength="1000" type="url" placeholder="https://"></label>
      <label>Game logo <small>PNG, JPEG or WebP · Max. 5 MB</small><input name="upload_logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <label>Cover image <small>PNG, JPEG or WebP · Max. 5 MB · Recommended: 1600 × 700 px (16:7). Keep important text and artwork centered for homepage cropping.</small><input name="upload_cover" type="file" accept="image/png,image/jpeg,image/webp"></label>
      ${[1,2,3].map(n=>`<label>Gameplay screenshot ${n} <small>PNG, JPEG or WebP · Max. 5 MB</small><input name="upload_screenshot_${n}" type="file" accept="image/png,image/jpeg,image/webp"></label>`).join("")}
      <p>PNG, JPEG or WebP. Images up to 5 MB each (5,000,000 bytes) are automatically compressed in your browser when needed, to a maximum stored size of 512 KiB each. Without JavaScript, choose images under 512 KiB. You can also provide authorized HTTPS links.</p>
      <label>Logo URL <input name="logo_url" type="url" maxlength="1000"></label>
      <label>Cover URL <small>Recommended: 1600 × 700 px (16:7).</small><input name="cover_url" type="url" maxlength="1000"></label>
      ${[1,2,3].map(n => `<label>Screenshot ${n} URL <input name="screenshot_${n}" type="url" maxlength="1000"></label>`).join("")}
      <h2>Submitter information</h2>
      ${registered ? "<p>Contact email is taken from your signed-in "+(hosted?"verified":"local")+" account.</p>" : hosted ? '<label>Contact email * <small>Maximum 254 characters. Your address will not appear publicly.</small><input name="email" type="email" maxlength="254" required placeholder="you@example.com"></label>' : '<label>Contact email * <small>Maximum 254 characters. Local test: use an email ending in .invalid.</small><input name="email" type="email" maxlength="254" required placeholder="developer@example.invalid"></label>'}
      <fieldset class="submission-consent">
        <legend>Your relationship to the game *</legend>
        <label>Submitting as <select name="submission_role" required><option value="">Choose your relationship</option>${communityOnly?"":'<option value="owner">Game owner / authorized representative</option>'}<option value="community">Player / community member (not the owner)</option></select></label>
        <p class="muted">Anyone may recommend a game for the directory. All submissions require administrator approval.</p>
        <div class="submission-rules">
          <h3>Game submission terms</h3>
          <ul><li>Provide accurate information and official website or store links.</li><li>If you select owner / representative, confirm you have authority to submit and, if requested, manage the game.</li><li>If you select player / community member, do not claim to represent the developer. Publication does not grant ownership, editing rights or official developer privileges.</li><li>Use your own descriptions or authorized text. Only upload or link images and other media you have permission or another lawful basis to use; leave optional media blank if unsure.</li><li>Allow the directory administrator to review, correct, reject or remove the listing. Existing games cannot be replaced by a community recommendation.</li></ul>
          <p>Read the full <a href="/terms" target="_blank" rel="noopener">Terms of use</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a>.</p>
        </div>
        <label class="submission-consent-check"><input name="permission" value="yes" type="checkbox" required><span>I confirm my selected relationship, accept the Terms of use and confirm that the submitted information and media may lawfully be used as described. *</span></label>
        <small id="feedback-permission" class="field-feedback" aria-live="polite"></small>
      </fieldset>
      <div hidden><label>Leave blank <input name="website_confirm" tabindex="-1" autocomplete="off"></label></div>
      ${guest ? '<p class="muted">'+(registered?"Track approval in My Game Radar. You may submit multiple distinct games; each requires administrator approval.":"After submitting, you are finished. Our administrator will review your game and reply by email. You may submit multiple distinct games; each requires administrator approval.")+'</p>' : ""}
      <p id="submission-upload-status" class="upload-status" role="status" aria-live="polite" hidden></p>
      <button class="button primary" type="submit" ${intake ? "" : "disabled"}>${hosted ? "Submit game for approval" : intake ? "Save local test submission" : "Submit for approval (not open)"}</button>
      </fieldset>
    </form>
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
