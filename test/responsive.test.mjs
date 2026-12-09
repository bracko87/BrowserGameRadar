import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { launchTestBrowser, stopTestWorker } from "./support/browser-lifecycle.mjs";
import { localWorker } from "./support/local-worker.mjs";

const viewports = [
  [1920, 1080], [1366, 900], [1024, 1024],
  [768, 1024], [390, 844], [360, 800],
];

test("responsive layout, keyboard access and navigation", { timeout: 180000 }, async (t) => {
  const pilot = await localWorker(t);
  pilot.migrate();
  pilot.seedPreview();
  const worker = await pilot.startWorker(true);
  try {
    const session = await launchTestBrowser(t);
    const browser = session.browser;
    try {
      t.diagnostic("Browser " + browser.version());
      const origin = "http://127.0.0.1:" + worker.port;
      const screenshots = resolve(".wrangler/screenshots");
      await mkdir(screenshots, { recursive: true });

      await t.test("radar scans clockwise, pulses and respects reduced motion", async () => {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
        try {
          const externalRequests = [];
          page.on("request", request => {
            if (new URL(request.url()).origin !== origin) externalRequests.push(request.url());
          });
          await page.goto(origin);
          const beam = page.locator(".radar-sweep");
          await beam.evaluate(el => el.getAnimations()[0].ready);
          const behavior = await beam.evaluate(el => {
            const animation = el.getAnimations()[0];
            const timing = animation.effect.getComputedTiming();
            animation.currentTime = 1750;
            const quarter = new DOMMatrix(getComputedStyle(el).transform);
            animation.currentTime = 6990;
            const full = new DOMMatrix(getComputedStyle(el).transform);
            return { duration: timing.duration, infinite: timing.iterations === Infinity,
              clockwiseQuarter: quarter.b > .99 && Math.abs(quarter.a) < .02,
              completeTurn: full.a > .99 && full.b < 0 && full.b > -.03 };
          });
          assert.deepEqual(behavior, { duration: 7000, infinite: true, clockwiseQuarter: true, completeTurn: true });
          assert.equal(await page.locator(".radar-pulse").count(), 3);
          const pulse = await page.locator(".radar-pulse").first().evaluate(el => {
            const animation = el.getAnimations()[0];
            animation.currentTime = 900;
            const lit = Number(getComputedStyle(el).opacity);
            animation.currentTime = 5000;
            return { lit, faded: Number(getComputedStyle(el).opacity) };
          });
          assert.ok(pulse.lit > .3 && pulse.faded < .01);
          assert.equal(await page.getByRole("button", { name: "Pause radar" }).count(),0);
          await page.emulateMedia({ reducedMotion: "reduce" });
          assert.equal(await beam.evaluate(el => el.getAnimations().length), 0);
          assert.equal(await page.locator(".radar-pulse").first().evaluate(el => el.getAnimations().length), 0);
          assert.equal(await page.getByRole("button", { name: "Pause radar" }).count(),0);
          assert.ok(await page.locator(".hero-radar").isVisible());
          assert.deepEqual(externalRequests, []);
        } finally {
          await page.close();
        }
      });

      for (const [width, height] of viewports) {
        await t.test(width + "px viewport", async () => {
          const page = await browser.newPage({ viewport: { width, height } });
          try {
            const response = await page.goto(origin);
            assert.equal(response.status(), 200);
            assert.equal(await page.locator("h1").count(), 1);
            // Shared centered content uses a restrained desktop width and responsive gutters.
            const sharedWidth=await page.evaluate(()=>{
              const w=document.documentElement.clientWidth;
              const expected=Math.min(1280,w-(w<=680?32:w<=1140?64:96));
              const selectors=[".header-inner",".hero-inner",".home-spotlight","#categories>.wrap",".home-discovery-band>.wrap",".home-lower",".footer-inner"];
              return selectors.map(selector=>({selector,expected,actual:document.querySelector(selector).getBoundingClientRect().width}));
            });
            for(const {selector,expected,actual} of sharedWidth)assert.ok(Math.abs(expected-actual)<=1,selector+" width "+actual+" expected "+expected);
            const footerLinks=page.locator('.site-footer nav[aria-label="Footer"] a');
            assert.equal(await footerLinks.count(),6);
            assert.deepEqual(await footerLinks.evaluateAll(links=>links.map(a=>getComputedStyle(a).textDecorationLine)),Array(6).fill("none"));
            await footerLinks.first().hover();
            assert.equal(await footerLinks.first().evaluate(a=>getComputedStyle(a).textDecorationLine),"none");
            const language=page.locator(".site-footer .language");
            assert.equal(await language.evaluate(a=>getComputedStyle(a).textDecorationLine),"none");
            await language.hover();
            assert.equal(await language.evaluate(a=>getComputedStyle(a).textDecorationLine),"none");
            const bands=await page.evaluate(()=>{
              const categories=document.querySelector("#categories"),discovery=document.querySelector(".home-discovery-band");
              const hero=document.querySelector(".hero"),lower=document.querySelector(".home-lower");
              const footer=document.querySelector(".footer-inner");
              const fullWidth=el=>{const r=el.getBoundingClientRect();return Math.abs(r.left)<=1&&Math.abs(r.right-document.documentElement.clientWidth)<=1;};
              const aligned=el=>{const r=el.getBoundingClientRect(),f=footer.getBoundingClientRect();return Math.abs(r.left-f.left)<=1&&Math.abs(r.right-f.right)<=1;};
              return {categoryFull:fullWidth(categories),discoveryFull:fullWidth(discovery),
                darkMatch:getComputedStyle(categories).backgroundImage===getComputedStyle(hero).backgroundImage,
                headingWhite:getComputedStyle(categories.querySelector("h2")).color==="rgb(255, 255, 255)",
                discoverySoft:getComputedStyle(discovery).backgroundColor==="rgb(237, 242, 246)",
                aligned:aligned(categories.querySelector(".wrap"))&&aligned(discovery.querySelector(".wrap"))&&aligned(lower),
                adsOutside:!discovery.contains(document.querySelector(".ad-slots"))&&lower.contains(document.querySelector(".ad-slots"))};
            });
            assert.deepEqual(bands,{categoryFull:true,discoveryFull:true,darkMatch:true,headingWhite:true,discoverySoft:true,aligned:true,adsOutside:true});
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
              for (const row of document.querySelectorAll(".header-inner,.header-search,.preview-search,.desktop-nav,.actions,.section-head,.hero-links")) {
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
                [".hero-submit", ".hero-submit"], [".header-search button", ".header-search button"],
                [".site-header .wordmark", ".site-header"], [".wordmark strong", ".site-header"],
                [".card-body p:not(.eyebrow)", ".editorial-pick"], [".rank-status p", ".rank-status"],
              ].map(([fg, bg]) => {
                const a = luminance(getComputedStyle(document.querySelector(fg)).color);
                const b = luminance(getComputedStyle(document.querySelector(bg)).backgroundColor);
                return { selector: fg, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
              });
            });
            for (const { selector, ratio } of contrasts) assert.ok(ratio >= 4.5, selector + " contrast " + ratio);
            assert.equal(await page.locator(".ranking-card thead th").count(), 0);
            assert.ok(await page.locator(".home-category-grid a").count() > 6);
            assert.ok(await page.locator("#recent .home-game-banner").count() > 0);
            assert.equal(await page.locator("#coming-soon").count(), 1);
            assert.ok(await page.getByText("No rankings yet").isVisible());

            if (width >= 1366) {
              const hero = await page.locator(".hero").boundingBox();
              assert.ok(hero.height >= 340 && hero.height <= 430);
              assert.ok(await page.locator(".hero h1").isVisible());
              assert.ok(await page.locator(".hero-stats").isVisible());
            }
            assert.ok(await page.locator(".hero-radar").isVisible());
            assert.ok(await page.locator("#recent .banner-art").first().isVisible());
            assert.equal(await page.locator(".home-category-grid a").filter({hasText:"Idle & Incremental"}).count(),0);
            const banners = await page.locator("#recent .home-game-banner").evaluateAll(items=>items.map(a=>({
              height:a.getBoundingClientRect().height,
              title:getComputedStyle(a.querySelector(".banner-title")).whiteSpace,
              overflow:getComputedStyle(a.querySelector(".banner-title")).textOverflow,
              rows:a.querySelector(".banner-copy").children.length
            })));
            assert.ok(banners.every(b=>b.height===75&&b.title==="nowrap"&&b.overflow==="ellipsis"&&b.rows===2));

            if (width === 1920 || width === 390) {
              await page.locator(".radar-sweep").evaluate(el => {
                const animation = el.getAnimations()[0];
                animation.pause();
                animation.currentTime = 1080;
              });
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
              for (const name of ["Games", "Coming Soon", "Cross-Promotion", "Advertise"]) {
                assert.ok(await mobileNav.getByRole("link", { name, exact: true }).isVisible());
              }
              await page.keyboard.press("Escape");
              assert.equal(await menu.evaluate(el => el.open), false);
              assert.ok(await summary.evaluate(el => el.matches(":focus-visible")));
              await page.keyboard.press("Enter");
              assert.equal(await mobileNav.getByRole("link", { name: "Categories", exact: true }).count(),0);
              await mobileNav.getByRole("link", { name: "Games", exact: true }).click();
              assert.equal(new URL(page.url()).pathname, "/games");
              assert.ok(await page.getByRole("heading", { name: "Browse Games" }).isVisible());
              await page.goto(origin);
              assert.equal(await menu.evaluate(el => el.open), false);
            } else {
              assert.ok(await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Games", exact: true }).isVisible());
            }

            const editorial = page.getByRole("region", { name: "Game of the Day", exact: true });
            assert.ok(await editorial.getByRole("heading", { name: "Tennis Legacy" }).isVisible());
            assert.ok(await editorial.getByRole("link", { name: "View Game" }).isVisible());
            assert.equal(await page.locator("#featured, [data-carousel]").count(),0);
            assert.ok(await page.locator(".ad-slots").isVisible());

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
            await page.getByRole("link", { name: "List view", exact: true }).click();
            assert.ok(await page.locator(".catalog-results.list").isVisible());
            await page.getByRole("link", { name: "Grid view", exact: true }).click();
            await page.goto(origin + "/games");
            assert.ok(await page.getByLabel("Supported language", { exact: true }).isVisible());
            assert.ok(await page.getByLabel("Sort by", { exact: true }).isVisible());
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
            if (width === 1920 || width === 390) {
              await page.screenshot({ path: resolve(screenshots, width === 1920 ? "directory-desktop.png" : "directory-mobile.png"), fullPage: true });
            }
            await page.getByRole("link", { name: "Citadel Skies", exact: true }).click();
            assert.ok(await page.getByRole("heading", { name: "Citadel Skies", level: 1 }).isVisible());
            assert.ok(await page.getByRole("heading", { name: "Voting and rankings" }).isVisible());
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
            if (width === 1920 || width === 390) {
              await page.screenshot({ path: resolve(screenshots, width === 1920 ? "profile-desktop.png" : "profile-mobile.png"), fullPage: true });
            }
          } finally {
            await page.close();
          }
        });
      }
    } finally {
      await session.close();
    }
  } finally {
    await stopTestWorker(t, worker);
  }
});
