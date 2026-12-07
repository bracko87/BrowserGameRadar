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
    assert.doesNotMatch(airlinerra, /Play Now|href="https:\/\//);
    await html("/games/not-a-game", 404);
  } finally { await worker.stop(); }
});
