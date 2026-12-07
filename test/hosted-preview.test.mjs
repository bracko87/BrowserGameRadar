import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const url = new URL(process.env.BGR_PREVIEW_URL ?? "https://www.browsergameradar.com");
assert.equal(url.origin, "https://www.browsergameradar.com");
const origin = url.origin;

test("HTTPS apex redirects to the canonical host, preserving paths and queries", async () => {
  for (const path of ["/", "/games?q=tennis%20legacy&category=sports", "/styles.css?v=1"]) {
    const apex = await fetch("https://browsergameradar.com" + path, { redirect: "manual", signal: AbortSignal.timeout(15000) });
    assert.equal(apex.status, 308);
    assert.equal(apex.headers.get("location"), origin + path);
    assert.match(apex.headers.get("x-robots-tag") ?? "", /\bnoindex\b/i);
    assert.equal((await fetch(apex.headers.get("location"), { redirect: "error", signal: AbortSignal.timeout(15000) })).status, 200);
  }
});

test("online preview HTTP, assets and isolation", async () => {
  async function get(path, status) {
    const response = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, status, path);
    assert.match(response.headers.get("x-robots-tag") ?? "", /\bnoindex\b/i, path);
    return response;
  }

  const home = await (await get("/", 200)).text();
  assert.match(home, /Technical preview/);
  assert.match(home, /<meta name="robots" content="noindex">/);
  assert.match(home, /No rankings yet/);
  assert.match(home, /Visitors Today <strong>Unavailable<\/strong>/);
  for (const title of ["Tennis Legacy", "ProPeloton Manager", "Airlinerra"]) assert.ok(home.includes(title), title);
  assert.doesNotMatch(home, /Citadel Skies|Copper Valley/);
  for (const slug of ["sports", "management", "strategy", "simulation", "rpg", "multiplayer"]) {
    assert.ok(home.includes("/games?category=" + slug), slug);
  }

  for (const [path, contentType] of [
    ["/styles.css", /text\/css/], ["/navigation.js", /javascript/],
    ["/brand/radar.svg", /image\/svg\+xml/], ["/brand/favicon.svg", /image\/svg\+xml/],
  ]) {
    const asset = await get(path, 200);
    assert.match(asset.headers.get("content-type") ?? "", contentType);
    assert.ok((await asset.arrayBuffer()).byteLength > 0);
  }

  assert.deepEqual(await (await get("/health", 200)).json(), { status: "ok" });
  assert.match(await (await get("/robots.txt", 200)).text(), /^Disallow:\s*$/m);
  const directory = await (await get("/games", 200)).text();
  for (const title of ["Tennis Legacy", "ProPeloton Manager", "Airlinerra"]) assert.ok(directory.includes(title), title);
  assert.equal((directory.match(/class="card game-card"/g) ?? []).length, 3);
  for (const [path, text] of [
    ["/games?view=list&sort=name", "List view"], ["/categories","Game Categories"],
    ["/categories/strategy","Strategy"], ["/new-games","Recently Added Games"],
    ["/new-games/released","Tennis Legacy"], ["/new-games/upcoming","ProPeloton Manager"],
    ["/coming-soon","Airlinerra"],
    ["/game-of-the-day","No previous selections"], ["/rankings?period=winners","Previous monthly winners"],
    ["/rankings?period=category&category=sports","Sports rankings"], ["/cross-promotion?type=banner","No active offers"],
  ]) assert.ok((await (await get(path, 200)).text()).includes(text), path);
  await get("/categories/no-such-category", 404);
  assert.match(await (await get("/games?q=tennis&category=sports", 200)).text(), /Tennis Legacy/);
  assert.match(await (await get("/games/tennis-legacy-rise-to-glory", 200)).text(), /https:\/\/tennislegacygame\.com/);
  const airlinerra = await (await get("/games/airlinerra", 200)).text();
  assert.match(airlinerra, /In Development/);
  assert.match(airlinerra, /To be announced/);
  assert.doesNotMatch(airlinerra, /href="https:\/\//);
  assert.match(await (await get("/cross-promotion", 200)).text(), /Cross-Promotion Marketplace/);
  assert.match(await (await get("/advertise", 200)).text(), /Monthly reservations/);
  assert.match(await (await get("/impressum", 200)).text(), /pending review/);
  assert.match(await (await get("/privacy", 200)).text(), /pending legal review/);
  for (const path of ["/games/no-such-game", "/games/copper-valley", "/__db_test",
    "/.env", "/.dev.vars", "/wrangler.jsonc", "/fixtures/catalog-preview.sql"]) {
    const body = await (await get(path, 404)).text();
    assert.doesNotMatch(body, /browser-game-radar-prod|PUBLIC_PREVIEW|CLOUDFLARE_API_TOKEN/);
  }
});

test("online desktop and mobile browsers", { timeout: 90000 }, async (t) => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  try {
    t.diagnostic("Browser " + browser.version());
    for (const [width, height] of [[1366, 900], [390, 844]]) {
      await t.test(width + "px", async () => {
        const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "no-preference" });
        try {
          const errors = [];
          page.on("pageerror", error => errors.push(error.message));
          assert.equal((await page.goto(origin)).status(), 200);
          assert.ok(await page.getByText(/^Technical preview/).isVisible());
          assert.equal(await page.locator(".category-grid li").count(), 6);
          assert.ok(await page.getByText("No rankings yet").isVisible());
          assert.ok(await page.locator(".hero-radar").isVisible());
          const sweep = page.locator(".radar-sweep");
          await sweep.evaluate(el => el.getAnimations()[0].ready);
          assert.equal(await sweep.evaluate(el => el.getAnimations()[0].effect.getComputedTiming().duration), 7000);
          await page.getByRole("button", { name: "Pause radar" }).click();
          assert.equal(await sweep.evaluate(el => getComputedStyle(el).animationPlayState), "paused");
          await page.emulateMedia({ reducedMotion: "reduce" });
          assert.equal(await sweep.evaluate(el => el.getAnimations().length), 0);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

          if (width === 390) {
            await page.locator(".mobile-menu summary").click();
            assert.ok(await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Advertise" }).isVisible());
            await page.keyboard.press("Escape");
            assert.equal(await page.locator(".mobile-menu").evaluate(el => el.open), false);
          }
          await page.getByRole("searchbox", { name: "Search games" }).fill("tennis");
          await Promise.all([
            page.waitForURL(/\/games\?q=tennis$/),
            page.getByRole("button", { name: "Search", exact: true }).click(),
          ]);
          assert.ok(await page.getByRole("link", { name: /Tennis Legacy/ }).isVisible());
          await page.getByRole("searchbox", { name: "Filter games by keyword" }).fill("Airlinerra");
          await Promise.all([
            page.waitForURL(current => current.pathname === "/games" && current.searchParams.get("q") === "Airlinerra"),
            page.getByRole("button", { name: "Apply filters", exact: true }).click(),
          ]);
          assert.ok(await page.getByRole("link", { name: "Airlinerra" }).isVisible());
          assert.deepEqual(errors, []);
        } finally {
          await page.close();
        }
      });
    }
  } finally {
    await browser.close();
  }
});
