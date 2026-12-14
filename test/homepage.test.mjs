import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("homepage, navigation and local catalog", async (t) => {
  const pilot = await localWorker(t);
  assert.match(pilot.migrate(), /0004_catalogue_lifecycle/);
  pilot.seedPreview();
  pilot.seedPreview();
  await pilot.withDatabase(async (db) => {
    await db.prepare("INSERT INTO games (id, slug, title) VALUES (?, ?, ?)")
      .bind("escape-test", "escape-test", '<Test & "game">').run();
    await db.prepare("INSERT INTO game_preview_details (game_id, description, artwork, kind) VALUES (?, ?, ?, ?)")
      .bind("escape-test", "<script>fixture</script>", '"><img src=x>', "sample").run();
  });

  const defaultWorker = await pilot.startWorker();
  try {
    const home = await defaultWorker.fetch("/");
    assert.equal(home.status, 200);
    assert.doesNotMatch(await home.text(), /Tennis Legacy/);
    assert.equal((await defaultWorker.fetch("/games/tennis-legacy")).status, 404);
  } finally {
    await defaultWorker.stop();
  }

  const worker = await pilot.startWorker(true);
  try {
    const home = await worker.fetch("/");
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.ok(html.includes('<a href="https://www.reddit.com/r/BrowserGameRadar/" target="_blank" rel="noopener noreferrer">Reddit Community</a>'));
    assert.match(html, /aria-label="Main navigation"[^>]*>[\s\S]*?class="nav-reddit"[^>]*href="https:\/\/www\.reddit\.com\/r\/BrowserGameRadar\//);
    assert.match(html, /aria-label="Mobile navigation"[^>]*>[\s\S]*?href="\/partners"/);
    const partners=await worker.fetch("/partners");assert.equal(partners.status,200);
    const partnerHtml=await partners.text();assert.match(partnerHtml,/class="card partner-card" href="https:\/\/www\.nextqueststudio\.net\//);assert.match(partnerHtml,/src="\/brand\/next-quest-partner\.svg"/);assert.equal((partnerHtml.match(/class="card partner-card"/g)||[]).length,1);assert.match(partnerHtml,/class="partners-subtitle">Meet the partners who support Browser Game Radar and the independent gaming community\./);assert.match(partnerHtml,/class="partner-card-art"/);assert.match(partnerHtml,/class="partner-card-caption"><h2>Next Quest Studio<\/h2>/);
    for (const heading of ["Game of the Day", "Top Games", "Browse by Category",
      "Recently Added Games", "Coming Soon", "Latest Game News"]) assert.ok(html.includes(heading));
    for (const category of ["sports", "management", "strategy", "simulation", "rpg", "multiplayer"]) {
      assert.ok(html.includes("/games?category=" + category));
    }
    assert.match(html, /No rankings yet/);
    assert.match(html, /Editorial selection/);
    assert.ok(html.includes('href="https://tennislegacygame.com/" rel="external">Play Now'));
    assert.match(html, /ProPeloton Manager/);
    assert.match(html, /href="\/coming-soon"/);
    assert.doesNotMatch(html, /hero-activity|Visitors today|Total votes|Votes today/);
    assert.doesNotMatch(html, /id="featured"|Featured Games|data-carousel/);
    assert.match(html, /class="ad-slots"/);
    assert.match(html, /Sponsored game placement/);
    assert.match(html, /Listed games/);
    assert.doesNotMatch(html, /Browse by Platform|id="directory"|Pause radar/);
    assert.doesNotMatch(html, /By date added to the directory|Newly Published Games|All categories →/);
    assert.match(html, /home-category-grid/);
    assert.match(html, /<section id="categories">\s*<div class="wrap">/);
    assert.match(html, /<div class="home-discovery-band">\s*<div class="wrap discovery-grid">[\s\S]*?<section id="recent">[\s\S]*?<section id="coming-soon">/);
    assert.match(html, /<section class="home-promotions-band"[^>]*>\s*<div class="wrap"><aside class="ad-slots"/);
    assert.doesNotMatch(html, /Ranking score = player votes \+ random platform points/);
    assert.doesNotMatch(html, /category=idle-incremental|Idle &amp; Incremental/);
    assert.match(html, /class="banner-title"/);
    assert.match(html, /class="banner-meta"/);
    assert.doesNotMatch(html, /Sample votes &middot; local testing only/);
    const rankings = html.slice(html.indexOf('<section id="rankings">'), html.indexOf('<section id="categories">'));
    assert.match(rankings, /No rankings yet/);
    assert.doesNotMatch(rankings, /rank-thumb|Vote unavailable|Tennis Legacy|ProPeloton Manager|<button/);
    assert.match(html, /id="recent"[\s\S]*home-game-banner/);
    const marketplace = await worker.fetch("/cross-promotion");
    assert.equal(marketplace.status, 200);
    assert.match(await marketplace.text(), /Website banner exchanges[\s\S]*Reciprocal game recommendations[\s\S]*Promotional campaign exchanges[\s\S]*administrator reviews/);
    const advertising = await worker.fetch("/advertise");
    assert.equal(advertising.status, 200);
    assert.match(await advertising.text(), /Premium homepage banner[\s\S]*Sponsored game placement[\s\S]*separate from organic rankings/);

    const internalLinks = new Set([...html.matchAll(/href="(\/(?!\/)[^"]*)"/g)].map(([, href]) => href));
    for (const href of internalLinks) {
      const url = new URL(href.replaceAll("&amp;", "&"), "http://localhost");
      if (url.hash) assert.ok(html.includes('id="' + url.hash.slice(1) + '"'), href);
      assert.equal((await worker.fetch(url.pathname + url.search)).status, 200, href);
    }
    for (const path of ["/login", "/register", "/submit"]) {
      assert.match(await (await worker.fetch(path)).text(), /Development placeholder/);
    }
    const privacy = await worker.fetch("/privacy");
    assert.equal(privacy.status, 200);
    const notice = await privacy.text();
    assert.doesNotMatch(notice,/Horst-Embacher-Allee/);assert.match(notice,/Aleksandar Levnajic/);assert.match(notice,/href="\/impressum"/);
    assert.match(notice, /Optional visitor statistics: with your consent/);
    assert.match(notice, /official-game link selections are also counted once per browser, per game, per UTC day/);
    assert.match(notice, /Refusing does not affect access or voting/);
    assert.match(notice, /withdraw consent/);
    assert.match(notice, /Cloudflare Workers and D1/);
    assert.match(notice, /Resend/);
    assert.match(notice, /Your rights/);
    for(const [path,heading] of [["/about","Community voting and discovery"],["/contact","Report content or an unsafe link"],["/privacy","Controller and contact"],["/impressum","Anbieter"],["/terms","Accounts and fair use"]]){
      const result=await worker.fetch(path);assert.equal(result.status,200);
      const html=await result.text();
      assert.match(html,/class="wrap interior info-page footer-info"/);
      assert.match(html,/class="tabs footer-info-tabs"/);
      assert.ok(html.includes(heading));
      assert.ok(html.includes('href="'+path+'" aria-current="page"'));
      assert.doesNotMatch(html,/Development placeholder/);
    }
    assert.match(await (await worker.fetch("/contact")).text(),/mailto:support@browsergameradar\.com/);
    for(const route of ["/about","/contact","/privacy","/impressum","/terms"])assert.doesNotMatch(await (await worker.fetch(route)).text(),/next\s*quest\s*studio|nextqueststudio\.net/i);

    const searched = await (await worker.fetch("/games?q=TRAIN+YOUR+PLAYER")).text();
    assert.match(searched, /Tennis Legacy/);
    assert.doesNotMatch(searched, /ProPeloton Manager/);
    const filtered = await (await worker.fetch("/games?category=multiplayer&q=CYCLING")).text();
    assert.match(filtered, /ProPeloton Manager/);
    assert.doesNotMatch(filtered, /Tennis Legacy/);
    for (const url of ["/games?category=rpg", "/games?q=%25", "/games?q=%27+OR+1%3D1"]) {
      assert.match(await (await worker.fetch(url)).text(), /No games match these filters/);
    }

    const profile = await worker.fetch("/games/tennis-legacy");
    assert.equal(profile.status, 200);
    assert.match(await profile.text(), /<h1>Tennis Legacy<\/h1>[\s\S]*category=management/);
    const missing = await worker.fetch("/games/not-a-game");
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Game not found/);
    const escaped = await (await worker.fetch("/games/escape-test")).text();
    assert.match(escaped, /&lt;Test &amp; &quot;game&quot;&gt;/);
    assert.match(escaped, /&lt;script&gt;fixture&lt;\/script&gt;/);
    assert.doesNotMatch(escaped, /<script>fixture|<img src=x/);
    assert.equal((await worker.fetch("/login", { method: "POST" })).status, 405);
    assert.deepEqual(await (await worker.fetch("/health")).json(), { status: "ok" });
  } finally {
    await worker.stop();
  }
});
