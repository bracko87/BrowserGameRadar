import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { localWorker } from "./support/local-worker.mjs";

const viewports = [[1920, 1080], [1366, 900], [1024, 1024], [768, 1024], [390, 844], [360, 800]];

test("approved Coming Soon catalogue is responsive and links to profiles safely", { timeout: 120000 }, async t => {
  const pilot = await localWorker(t);
  pilot.migrate();
  pilot.importCatalogue();
  const worker = await pilot.startWorker();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  try {
    t.diagnostic("Browser " + browser.version());
    const origin = "http://127.0.0.1:" + worker.port;
    const screenshots = resolve(".wrangler/screenshots");
    await mkdir(screenshots, { recursive: true });
    for (const [width, height] of viewports) {
      await t.test(`${width}px Coming Soon view`, async () => {
        const page = await browser.newPage({ viewport: { width, height } });
        try {
          const response = await page.goto(origin + "/coming-soon");
          assert.equal(response.status(), 200);
          assert.ok(await page.getByRole("heading", { name: "Coming Soon", level: 1 }).isVisible());
          assert.ok(await page.getByRole("link", { name: "Airlinerra" }).isVisible());
          assert.ok(await page.getByText("In Development", { exact: true }).count() >= 1);
          assert.ok(await page.getByText("To be announced", { exact: true }).isVisible());
          assert.ok(await page.getByRole("link", { name: "Official website", exact: true }).count() === 1);
          const geometry = await page.evaluate(() => ({
            width: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth,
            brokenImages: [...document.images].filter(image => !image.complete || !image.naturalWidth).map(image => image.src),
          }));
          assert.ok(geometry.scrollWidth <= geometry.width, JSON.stringify(geometry));
          assert.deepEqual(geometry.brokenImages, []);
          const safeLink = page.locator('.game-card a[rel="external"]');
          assert.equal(await safeLink.count(), 1);
          assert.equal(await safeLink.getAttribute("href"), "https://propelotonmanager.com/");
          if (width === 1920 || width === 390) {
            await page.screenshot({ path: resolve(screenshots, width === 1920 ? "coming-soon-desktop.png" : "coming-soon-mobile.png"), fullPage: true });
            await page.getByRole("link", { name: "Airlinerra" }).click();
            assert.equal(new URL(page.url()).pathname, "/games/airlinerra");
            assert.ok(await page.getByRole("heading", { name: "Airlinerra", level: 1 }).isVisible());
            assert.ok(await page.getByText("To be announced", { exact: true }).isVisible());
            assert.equal(await page.locator('a[href^="https://"]').count(), 0);
            await page.screenshot({ path: resolve(screenshots, width === 1920 ? "airlinerra-profile-desktop.png" : "airlinerra-profile-mobile.png"), fullPage: true });
          }
        } finally { await page.close(); }
      });
    }
  } finally {
    await browser.close();
    await worker.stop();
  }
});
