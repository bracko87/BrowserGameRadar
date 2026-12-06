import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { localWorker } from "./support/local-worker.mjs";

const viewports = [
  [1920, 1080], [1366, 900], [1024, 1024],
  [768, 1024], [390, 844], [360, 800],
];

test("responsive layout, keyboard access and navigation", { timeout: 120_000 }, async (t) => {
  const pilot = await localWorker(t);
  pilot.migrate();
  pilot.seedPreview();
  const worker = await pilot.startWorker(true);
  try {
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
    try {
      t.diagnostic("Browser " + browser.version());
      const origin = "http://127.0.0.1:" + worker.port;
      const screenshots = resolve(".wrangler/screenshots");
      await mkdir(screenshots, { recursive: true });

      for (const [width, height] of viewports) {
        await t.test(width + "px viewport", async () => {
          const page = await browser.newPage({ viewport: { width, height } });
          try {
            const response = await page.goto(origin);
            assert.equal(response.status(), 200);
            assert.equal(await page.locator("h1").count(), 1);
            const issues = await page.evaluate(() => {
              const found = [];
              const visible = (el) => el.checkVisibility() && el.getClientRects().length > 0;
              const screenWidth = document.documentElement.clientWidth;
              if (document.documentElement.scrollWidth > screenWidth) found.push("horizontal overflow");
              for (const el of document.querySelectorAll("h1,h2,h3,a,input,select,button,summary,th")) {
                if (!visible(el) || el.classList.contains("skip")) continue;
                const bounds = el.getBoundingClientRect();
                if (bounds.left < -1 || bounds.right > screenWidth + 1) found.push(el.textContent.trim());
              }
              for (const row of document.querySelectorAll(".header-inner,.hero-search,.actions,.section-head")) {
                const controls = [...row.children].filter(visible).map(el => el.getBoundingClientRect());
                controls.forEach((rect, i) => {
                  for (const other of controls.slice(i + 1)) {
                    if (Math.min(rect.right, other.right) - Math.max(rect.left, other.left) > 1
                      && Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top) > 1) {
                      found.push("overlap in " + row.className);
                    }
                  }
                });
              }
              for (const image of document.images) {
                if (!image.complete || !image.naturalWidth) found.push("missing image " + image.src);
              }
              return found;
            });
            assert.deepEqual(issues, []);
            const contrasts = await page.evaluate(() => {
              function luminance(color) {
                const values = color.match(/\d+/g).slice(0, 3).map(v => Number(v) / 255)
                  .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
                return values[0] * .2126 + values[1] * .7152 + values[2] * .0722;
              }
              return [
                [".hero h1", ".hero"], [".hero-copy > p:not(.eyebrow)", ".hero"],
                [".hero .eyebrow", ".hero"], [".hero-search button", ".hero-search button"],
                [".site-header .wordmark", ".site-header"], [".wordmark strong", ".site-header"],
                [".card-body p:not(.eyebrow)", ".pick-card"], [".rank-empty p", ".ranking-card"],
              ].map(([fg, bg]) => {
                const a = luminance(getComputedStyle(document.querySelector(fg)).color);
                const b = luminance(getComputedStyle(document.querySelector(bg)).backgroundColor);
                return { selector: fg, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
              });
            });
            for (const { selector, ratio } of contrasts) assert.ok(ratio >= 4.5, selector + " contrast " + ratio);
            assert.equal(await page.locator(".ranking-card th").count(), 4);
            assert.ok(await page.getByText("No rankings yet").isVisible());

            if (width === 1920 || width === 390) {
              await page.screenshot({ path: resolve(screenshots, width === 1920 ? "homepage-desktop.png" : "homepage-mobile.png"), fullPage: true });
            }
            await page.keyboard.press("Tab");
            assert.ok(await page.getByRole("link", { name: "Skip to content" }).evaluate(el => el.matches(":focus-visible")));
            await page.keyboard.press("Enter");
            assert.ok(await page.locator("main").evaluate(el => el === document.activeElement));

            if (width <= 1140) {
              const menu = page.locator(".mobile-menu");
              const summary = menu.locator("summary");
              await summary.focus();
              await page.keyboard.press("Enter");
              const mobileNav = page.getByRole("navigation", { name: "Mobile navigation" });
              assert.ok(await mobileNav.getByRole("link", { name: "Games", exact: true }).isVisible());
              await page.keyboard.press("Escape");
              assert.equal(await menu.evaluate(el => el.open), false);
              assert.ok(await summary.evaluate(el => el.matches(":focus-visible")));
              await page.keyboard.press("Enter");
              await mobileNav.getByRole("link", { name: "Categories", exact: true }).click();
              assert.equal(new URL(page.url()).hash, "#categories");
              assert.equal(await menu.evaluate(el => el.open), false);
            } else {
              assert.ok(await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Games", exact: true }).isVisible());
            }

            await page.getByRole("searchbox", { name: "Search games" }).fill("Tennis");
            await Promise.all([
              page.waitForURL(/\/games\?q=Tennis$/),
              page.getByRole("button", { name: "Search", exact: true }).click(),
            ]);
            assert.equal(await page.getByRole("link", { name: "Tennis Legacy", exact: true }).count(), 1);
            await page.getByRole("link", { name: "Tennis Legacy", exact: true }).click();
            assert.ok(await page.getByRole("heading", { name: "Tennis Legacy", level: 1 }).isVisible());
            await page.goto(origin + "/#categories");
            await page.getByRole("link", { name: "Strategy", exact: true }).click();
            assert.equal(new URL(page.url()).searchParams.get("category"), "strategy");
            assert.ok(await page.getByRole("link", { name: "Citadel Skies", exact: true }).isVisible());
          } finally {
            await page.close();
          }
        });
      }
    } finally {
      await browser.close();
    }
  } finally {
    await worker.stop();
  }
});
