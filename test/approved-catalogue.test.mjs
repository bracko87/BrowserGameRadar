
import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("owner-approved catalogue import, lifecycle and Coming Soon routes", { timeout: 90000 }, async (t) => {
  const pilot = await localWorker(t);
  assert.match(pilot.migrate(), /0004_catalogue_lifecycle/);
  pilot.importCatalogue();
  pilot.importCatalogue();
  await pilot.withDatabase(async db => {
    const records = await db.prepare(`SELECT g.slug, g.title, d.development_status, d.listing_status,
      d.official_url, d.planned_release_date, d.verified_release_date, d.platform_owned,
      (SELECT count(*) FROM game_categories gc WHERE gc.game_id = g.id) AS categories
      FROM games g JOIN public_game_details d ON d.game_id = g.id WHERE g.id LIKE 'owner-%' ORDER BY g.slug`).all();
    assert.equal(records.results.length, 3);
    assert.deepEqual(records.results.map(row => row.slug), ["airlinerra", "propeloton-manager", "tennis-legacy-rise-to-glory"]);
    const airlinerra = records.results.find(row => row.slug === "airlinerra");
    assert.equal(airlinerra.development_status, "In Development");
    assert.equal(airlinerra.planned_release_date, null);
    assert.equal(airlinerra.official_url, null);
    assert.equal(airlinerra.categories, 2);
    const propeloton = records.results.find(row => row.slug === "propeloton-manager");
    assert.equal(propeloton.development_status, "Coming Soon");
    assert.equal(propeloton.planned_release_date, "2026-12-10");
    const tennis = records.results.find(row => row.slug === "tennis-legacy-rise-to-glory");
    assert.equal(tennis.development_status, "Released");
    assert.equal(tennis.verified_release_date, null);
    assert.equal(tennis.platform_owned, 1);
    await assert.rejects(() => db.prepare("INSERT INTO public_game_details (game_id, description, development_status) VALUES (?, ?, ?)")
      .bind("owner-airlinerra", "Duplicate", "Imaginary status").run());
  });

  const worker = await pilot.startWorker();
  try {
    async function html(route, status = 200) {
      const response = await worker.fetch(route);
      assert.equal(response.status, status, route);
      return response.text();
    }
    const home = await html("/");
    assert.match(home, /Coming Soon[\s\S]*Airlinerra/);
    assert.match(home, /Tennis Legacy – Rise to Glory/);
    assert.match(home, /ProPeloton Manager/);
    assert.match(home, /No rankings yet/);
    assert.doesNotMatch(home.match(/<section id="rankings">[\s\S]*?<\/section>/)?.[0] ?? "", /Airlinerra|ProPeloton Manager|Tennis Legacy/);
    const coming = await html("/coming-soon");
    assert.match(coming, /In Development[\s\S]*Airlinerra[\s\S]*To be announced/);
    assert.match(coming, /Coming Soon[\s\S]*ProPeloton Manager[\s\S]*2026-12-10/);
    assert.doesNotMatch(coming, /Tennis Legacy/);
    assert.match(await html("/coming-soon?category=simulation&status=In%20Development"), /Airlinerra/);
    assert.match(await html("/coming-soon?release=2026-12"), /ProPeloton Manager/);
    const released = await html("/new-games/released");
    assert.match(released, /Tennis Legacy – Rise to Glory/);
    assert.doesNotMatch(released, /Airlinerra|ProPeloton Manager/);
    const tennis = await html("/games/tennis-legacy-rise-to-glory");
    assert.match(tennis, /Tennis Legacy – Rise to Glory/);
    assert.match(tennis, /https:\/\/tennislegacygame\.com/);
    assert.match(tennis, /Platform-owned promotion/);
    assert.match(tennis, /Primary: Sports/);
    assert.match(tennis, /Management/);
    assert.match(tennis, /Not verified/);
    const propeloton = await html("/games/propeloton-manager");
    assert.match(propeloton, /Planned release[\s\S]*2026-12-10/);
    assert.match(propeloton, /Official website[\s\S]*propelotonmanager\.com/);
    assert.match(propeloton, /Register at the official website/);
    assert.doesNotMatch(propeloton, /Play Now/);
    const airlinerra = await html("/games/airlinerra");
    assert.match(airlinerra, /Development status[\s\S]*In Development[\s\S]*Official website[\s\S]*Unavailable/);
    assert.match(airlinerra, /Simulation/);
    assert.match(airlinerra, /Management/);

    // Check the game profile rather than unrelated navigation links.
    const profileContent = airlinerra.match(/<article class="card">[\s\S]*?<\/article>/);
    assert.ok(profileContent, "Airlinerra game profile must exist");
    assert.doesNotMatch(profileContent[0], /Play Now|href="https:\/\//);
    assert.match(profileContent[0], /No play link is available for this listing/);

    await html("/games/not-a-game", 404);
  } finally { await worker.stop(); }
});


test("daily released game rotation and separate complimentary ProPeloton and Grepolis slots",{timeout:90000},async t=>{
  const pilot=await localWorker(t);pilot.migrate();pilot.importCatalogue();
  await pilot.withDatabase(async db=>{
    await db.prepare("DELETE FROM editorial_picks").run();
    for(const [id,title,slug] of [["rotation-grepolis","Grepolis","grepolis"],["rotation-other","Rotation other","rotation-other"],["rotation-suspended","Suspended fixture","rotation-suspended"]]){
      await db.prepare("INSERT INTO games(id,title,slug) VALUES(?,?,?)").bind(id,title,slug).run();
      await db.prepare("INSERT INTO public_game_details(game_id,description,official_url,development_status,listing_status,website_verification_status,published_at) VALUES(?,?,?,'Released',?,'verified','2026-01-01T00:00:00Z')").bind(id,"Isolated rotation fixture","https://example.invalid/"+slug,id==="rotation-suspended"?"suspended":"published").run();
    }
    await db.prepare("INSERT INTO editorial_picks(selected_on,game_id) VALUES(date('now','-3 days'),'owner-tennis-legacy')").run();
  });
  const worker=await pilot.startWorker();
  const pick=async()=>{let id;await pilot.withDatabase(async db=>{id=(await db.prepare("SELECT game_id FROM editorial_picks WHERE selected_on=date('now')").first())?.game_id;});return id;};
  const get=async()=>{const r=await worker.fetch("/");assert.equal(r.status,200);return r.text();};
  const age=async n=>pilot.withDatabase(async db=>{await db.prepare("UPDATE editorial_picks SET selected_on=date('now',?) WHERE selected_on=date('now')").bind("-"+n+" days").run();});
  try{
    const homes=await Promise.all([get(),get(),get()]);
    const first=await pick();assert.ok(["rotation-grepolis","rotation-other"].includes(first));
    const section=html=>html.match(/<section id="game-of-the-day">[\s\S]*?<\/section>/)?.[0]??"";
    assert.ok(homes.every(h=>section(h)===section(homes[0])));
    assert.ok(homes[0].includes("Sponsored placement · Complimentary promotion"));
    const ads=homes[0].match(/<aside class="ad-slots"[^>]*>[\s\S]*?<\/aside>/)?.[0]??"";
    assert.match(ads,/data-promotion="propeloton-manager"[\s\S]*href="\/games\/propeloton-manager"[\s\S]*data-promotion="grepolis"[\s\S]*href="\/games\/grepolis"/);
    assert.match(ads,/class="sponsor-background"/);
    assert.equal((ads.match(/data-promotion="grepolis"/g)??[]).length,1);
    await age(2);
    await get();const second=await pick();assert.ok(["rotation-grepolis","rotation-other"].includes(second));assert.notEqual(first,second);
    await age(1);
    await get();assert.equal(await pick(),"owner-tennis-legacy");
    // A selected game that is no longer released/published must disappear immediately.
    await pilot.withDatabase(async db=>{await db.prepare("UPDATE public_game_details SET listing_status='suspended' WHERE game_id IN ('owner-tennis-legacy','rotation-grepolis')").run();});
    const last=await get();assert.equal(await pick(),"rotation-other");assert.doesNotMatch(last,/Sponsored placement · Complimentary promotion/);
    assert.match(last,/Sponsored game placement/);
    assert.doesNotMatch(last,/data-promotion="grepolis"/);
    assert.match(last,/data-promotion="propeloton-manager"/);
    await pilot.withDatabase(async db=>{
      assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM game_vote_events").first()).n,0);
      assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM advertising_requests").first()).n,0);
    });
  }finally{await worker.stop();}
});
