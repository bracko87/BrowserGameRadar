import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("public catalog interface and publication isolation", { timeout: 90000 }, async (t) => {
  const pilot = await localWorker(t);
  assert.match(pilot.migrate(), /0004_catalogue_lifecycle/);
  pilot.seedPreview();
  await pilot.withDatabase(async db => {
    const ids = Array.from({ length: 28 }, (_, i) => String(i + 1).padStart(2, "0"));
    await db.batch(ids.map(id => db.prepare("INSERT INTO games (id, slug, title) VALUES (?, ?, ?)")
      .bind("test-" + id, "catalog-test-" + id, "Orbit Test " + id)));
    await db.batch(ids.map(id => db.prepare(`INSERT INTO public_game_details
      (game_id, description, developer, business_model, artwork, logo, official_url, verified_release_date, upcoming, published_at, listing_status, development_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`).bind(
        "test-" + id, 'Strategy and exploration <example>', 'Studio & Lab', 'Free to play', "citadel", "citadel",
        id === "03" ? "javascript:alert(1)" : "https://example.invalid/play?q=1&a=2",
        id === "01" ? "2025-01-03" : null, id === "02" ? 1 : 0,
        id === "28" ? null : "2025-01-" + id + "T00:00:00Z", id === "02" ? "Coming Soon" : "Released",
      )));
    await db.batch(["01", "02"].map(id => db.prepare("INSERT INTO game_categories VALUES (?, ?)")
      .bind("test-" + id, "category-strategy")));
    await db.prepare("INSERT INTO game_platforms VALUES (?, ?)").bind("test-01", "windows").run();
    await db.prepare("INSERT INTO game_platforms VALUES (?, ?)").bind("test-02", "browser").run();
    await db.prepare("INSERT INTO game_languages VALUES (?, ?, ?)").bind("test-01", "en", "English").run();
    await db.prepare("INSERT INTO game_languages VALUES (?, ?, ?)").bind("test-02", "de", "German").run();
    await db.prepare("INSERT INTO editorial_picks VALUES (?, ?)").bind("2025-01-05", "test-01").run();
    await db.batch(ids.map(id=>db.prepare("INSERT INTO game_vote_totals(game_id,total_votes) VALUES (?,?)").bind("test-"+id,Number(id))));
    await db.prepare("UPDATE public_game_details SET website_verification_status='verified' WHERE game_id LIKE 'test-%' AND game_id<>'test-03'").run();
    await db.prepare("INSERT INTO game_vote_totals(game_id,demo_only,total_votes) VALUES ('test-01',1,999999)").run();
  });
  const worker = await pilot.startWorker();
  try {
    async function html(route, status = 200) {
      const result = await worker.fetch(route);
      assert.equal(result.status, status, route);
      return result.text();
    }
    const newest = await html("/games?q=Orbit");
    assert.equal((newest.match(/class="card game-card"/g) ?? []).length, 27);
    assert.ok(newest.indexOf("Orbit Test 27") < newest.indexOf("Orbit Test 26"));
    assert.doesNotMatch(newest, /Orbit Test 28|Tennis Legacy/);
    assert.doesNotMatch(newest, /Next page/);
    // Add isolated pagination fixtures without affecting Orbit rankings.
    await pilot.withDatabase(async db => {
      const ids = Array.from({length: 32}, (_, i) => String(i+1).padStart(2,"0"));
      await db.batch(ids.map(id => db.prepare("INSERT INTO games (id,slug,title) VALUES (?,?,?)").bind("pagination-"+id,"pagination-"+id,"Pagination Fixture "+id)));
      await db.batch(ids.map(id => db.prepare("INSERT INTO public_game_details (game_id,description,developer,business_model,artwork,logo,official_url,upcoming,published_at,listing_status,development_status) VALUES (?,?,?,?,?,?,?,0,?,'published','Released')").bind("pagination-"+id,"Pagination fixture","Test studio","Free to play","citadel","citadel","https://example.invalid/", "2025-02-01T00:"+id+":00Z")));
    });
    try {
      const first = await html("/games?q=Pagination+Fixture");
      assert.equal((first.match(/class="card game-card"/g) ?? []).length,30);
      assert.match(first,/Pagination Fixture 32/);
      assert.doesNotMatch(first,/Pagination Fixture 01|Pagination Fixture 02/);
      assert.match(first,/page=2/);
      const pageTwo = await html("/games?q=Pagination+Fixture&page=2");
      assert.equal((pageTwo.match(/class="card game-card"/g) ?? []).length,2);
      assert.match(pageTwo,/Pagination Fixture 02[\s\S]*Pagination Fixture 01/);
      assert.doesNotMatch(pageTwo,/Next page|Pagination Fixture 03/);
      const alphabetical = await html("/games?q=Pagination+Fixture&sort=name&view=list");
      assert.match(alphabetical,/catalog-results list/);
      assert.ok(alphabetical.indexOf("Pagination Fixture 01") < alphabetical.indexOf("Pagination Fixture 02"));
      assert.match(alphabetical,/sort=name&amp;view=list&amp;page=2/);
    } finally {
      await pilot.withDatabase(async db => {
        await db.prepare("DELETE FROM public_game_details WHERE game_id LIKE 'pagination-%'").run();
        await db.prepare("DELETE FROM games WHERE id LIKE 'pagination-%'").run();
      });
    }

    const filter = await html("/games?q=exploration&category=strategy&language=de");
    assert.match(filter, /Orbit Test 02/);
    assert.doesNotMatch(filter, /Orbit Test 01|Citadel Skies/);
    assert.match(await html("/games?language=fr"), /No games match these filters/);
    const pc = await html("/games?platform=windows");
    assert.match(pc, /Orbit Test 01/);
    assert.doesNotMatch(pc, /Orbit Test 02/);
    assert.match(await html("/games/catalog-test-01"), /Windows PC/);
    assert.match(await html("/submit"), /Without registration[\s\S]*With an account[\s\S]*Form preview only/);
    assert.match(await html("/awards"), /Hall of Fame/);
    assert.match(await html("/rankings?period=annual"), /Annual rankings/);
    const firstRank=await html("/rankings?period=all-time");
    const secondRank=await html("/rankings?period=all-time&page=2");
    assert.equal((firstRank.match(/class="home-game-banner"/g)??[]).length,15);
    assert.equal((secondRank.match(/class="home-game-banner"/g)??[]).length,10);
    assert.match(firstRank,/15 games per page/);
    assert.match(firstRank,/Next page/);
    assert.doesNotMatch(secondRank,/Next page/);
    assert.ok(firstRank.indexOf("Orbit Test 27")<firstRank.indexOf("Orbit Test 26"));
    assert.doesNotMatch(firstRank,/Orbit Test 28|Orbit Test 01|999,999 votes/);
    assert.doesNotMatch(secondRank,/Orbit Test 02|Orbit Test 03/);
    const sportRank=await html("/rankings?period=category&category=strategy");
    assert.equal((sportRank.match(/class="home-game-banner"/g)??[]).length,1);
    assert.doesNotMatch(await html("/new-games"),/aria-label="Game discovery"/);
    assert.doesNotMatch(await html("/coming-soon"),/aria-label="Game discovery"/);
    assert.match(await html("/categories"), /href="\/categories\/strategy"/);
    assert.match(await html("/categories/strategy?language=en"), /Orbit Test 01/);
    await html("/categories/unknown", 404);

    const profile = await html("/games/catalog-test-01");
    for (const value of ["Orbit Test 01", "Studio &amp; Lab", "&lt;example&gt;", "English", "Free to play",
      "2025-01-03", "Play Now", "Voting and rankings", "Player reviews", "Orbit Test 02"]) assert.ok(profile.includes(value), value);
    assert.match(profile, /https:\/\/example\.invalid\/play\?q=1&amp;a=2/);
    assert.doesNotMatch(await html("/games/catalog-test-03"), /javascript:|Play Now/);
    await html("/games/catalog-test-28", 404);
    await html("/games/tennis-legacy", 404);
    const released = await html("/new-games/released");
    assert.match(released, /Verified release date[\s\S]*2025-01-03/);
    assert.doesNotMatch(released, /Orbit Test 02/);
    assert.match(await html("/new-games/upcoming"), /Orbit Test 02[\s\S]*To be announced/);
    assert.match(await html("/new-games"), /Ordered by date added to the directory/);
    // Use native HTTP fetch with manual redirects: Wrangler's convenience
    // fetch wrapper may resolve a fragment-bearing relative redirect incorrectly.
    const origin = "http://127.0.0.1:" + worker.port;
    const editorialRedirect = await fetch(origin + "/game-of-the-day", { redirect: "manual" });
    assert.equal(editorialRedirect.status, 301);
    assert.equal(editorialRedirect.headers.get("location"), "/#game-of-the-day");
    const destination = new URL(editorialRedirect.headers.get("location"), origin);
    assert.equal(destination.pathname, "/");
    assert.equal(destination.hash, "#game-of-the-day");
    const landing = await fetch(destination.origin + destination.pathname + destination.search, { redirect: "manual" });
    assert.equal(landing.status, 200);
    assert.match(await landing.text(), /id="game-of-the-day"/);

    for (const path of ["/rankings", "/rankings?period=daily"]) {
      const ranking = await html(path);
      assert.match(ranking, /<h2>Weekly rankings<\/h2>/);
      assert.doesNotMatch(ranking, /Daily rankings|period=daily/);
    }
    for (const [period, heading] of [["weekly", "Weekly rankings"], ["monthly", "Monthly rankings"],
      ["all-time", "All-time rankings"], ["category&category=strategy", "Strategy rankings"], ["winners", "Previous monthly winners"]]) {
      assert.ok((await html("/rankings?period=" + period)).includes(heading));
    }
    assert.match(await html("/cross-promotion?type=newsletter"), /No active offers in newsletter exchange/);
    assert.match(await html("/advertise"), /Ranking page promotion[\s\S]*Category sponsorship[\s\S]*Game profile advertising/);
    for (const path of ["/news", "/submit", "/about", "/contact", "/login", "/register", "/privacy", "/impressum", "/terms"]) {
      await html(path);
    }
    assert.deepEqual(await (await worker.fetch("/health")).json(), { status: "ok" });
  } finally { await worker.stop(); }
});
