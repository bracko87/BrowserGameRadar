import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { launchTestBrowser, stopTestWorker } from "./support/browser-lifecycle.mjs";
import { localWorker } from "./support/local-worker.mjs";

const viewports = [[1920, 1080], [1366, 900], [1024, 1024], [768, 1024], [390, 844], [360, 800]];

test("approved Coming Soon catalogue is responsive and links to profiles safely", { timeout: 180000 }, async t => {
  const pilot = await localWorker(t);
  pilot.migrate();
  pilot.importCatalogue();
  const worker = await pilot.startWorker(true,true);
  let session;
  try {
    session = await launchTestBrowser(t);
    const browser = session.browser;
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
    for (const [width, height] of viewports) {
      await t.test(`${width}px shared page content width`, async () => {
        const page = await browser.newPage({ viewport: { width, height } });
        try {
          for (const route of ["/submit", "/games/airlinerra", "/about", "/login", "/register", "/contact", "/games", "/rankings", "/coming-soon", "/game-of-the-day", "/awards", "/advertise", "/cross-promotion", "/news"]) {
            assert.equal((await page.goto(origin + route)).status(), 200, route);
            const geometry = await page.evaluate(() => {
              const header = document.querySelector(".header-inner").getBoundingClientRect();
              const w=document.documentElement.clientWidth;
              const expected=Math.min(1280,w-(w<=680?32:w<=1140?64:96));
              if(Math.abs(header.width-expected)>1)throw new Error("Shared header width "+header.width+" expected "+expected);
              const main = document.querySelector("main > .wrap");
              const rect = main?.getBoundingClientRect();
              const form = document.querySelector("main .submission-preview")?.getBoundingClientRect();
              const editorial = document.querySelector("main .editorial-feature")?.getBoundingClientRect();
              const aligned = box => !box || (Math.abs(box.left - header.left) <= 1 && Math.abs(box.right - header.right) <= 1);
              return { main: !!rect && aligned(rect), form: aligned(form), editorial: aligned(editorial), overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
            });
            assert.deepEqual(geometry, { main: true, form: true, editorial: true, overflow: false }, route);
          }
        } finally { await page.close(); }
      });
    }
    await t.test("browser compresses a large screenshot before submission", async () => {
      const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
      try {
        await page.goto(origin+"/submit");
        await page.locator('[name="title"]').fill("Compression test game");
        await page.locator('[name="developer"]').fill("Synthetic studio");
        await page.locator('[name="short_description"]').fill("Synthetic test");
        await page.locator('[name="platform"][value="Browser"]').check();
        await page.locator('[name="official_url"]').fill("https://example.invalid");
        await page.locator('[name="email"]').fill("compression@example.invalid");
        await page.locator('[name="submission_role"]').selectOption("owner");
        await page.locator('[name="permission"]').check();
        await page.locator('[name="official_url"]').fill("http://example.invalid");
        await page.locator('[name="official_url"]').blur();
        assert.match(await page.locator("#feedback-official_url").textContent(), /HTTPS/);
        await page.locator('[name="official_url"]').fill("https://example.invalid");
        assert.equal(await page.locator("#feedback-official_url").textContent(), "");
        await page.locator('[name="upload_cover"]').setInputFiles({name:"too-big.png",mimeType:"image/png",buffer:Buffer.alloc(5000001)});
        assert.match(await page.locator("#feedback-upload_cover").textContent(), /Maximum 5 MB/);
        assert.equal(await page.locator('[name="upload_cover"]').getAttribute("aria-invalid"), "true");
        await page.locator('[name="upload_cover"]').setInputFiles([]);
        assert.equal(await page.locator('[name="upload_cover"]').getAttribute("aria-invalid"), null);
        const original=await page.evaluate(async()=>{
          const c=document.createElement("canvas");c.width=1200;c.height=1000;
          const ctx=c.getContext("2d"),im=ctx.createImageData(c.width,c.height);
          let seed=123456;
          for(let i=0;i<im.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;im.data[i]=seed&255;im.data[i+1]=(seed>>>8)&255;im.data[i+2]=(seed>>>16)&255;im.data[i+3]=255;}
          ctx.putImageData(im,0,0);
          const blob=await new Promise(r=>c.toBlob(r,"image/png"));
          const input=document.querySelector('[name="upload_cover"]');
          const dt=new DataTransfer();dt.items.add(new File([blob],"large.png",{type:"image/png"}));input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));
          return blob.size;
        });
        assert.ok(original>524288 && original<=5000000);
        await page.waitForFunction(()=>document.querySelector("#feedback-upload_cover")?.textContent.includes("Image accepted"));
        assert.match(await page.locator("#feedback-upload_cover").textContent(), /compressed/);
        const state=await page.evaluate(()=>{
          const form=document.querySelector("#submission-preview");
          const original=form.elements.namedItem("upload_cover").files[0];
          const encoded=new FormData(form).get("upload_cover");
          return {invalid:[...form.elements].filter(el=>el.willValidate&&!el.validity.valid).map(el=>({name:el.name,message:el.validationMessage})), originalSize:original.size, encodedSize:encoded.size, encodedType:encoded.type, disabled:form.querySelector('button[type="submit"]').disabled};
        });
        assert.deepEqual(state.invalid,[],JSON.stringify(state));
        assert.equal(state.disabled,false);
        assert.equal(state.originalSize,original);
        assert.ok(state.encodedSize>0&&state.encodedSize<=524288,JSON.stringify(state));
        assert.ok(["image/png","image/jpeg","image/webp"].includes(state.encodedType));
        const response=page.waitForResponse(r=>r.url()===origin+"/submit"&&r.request().method()==="POST");
        await page.getByRole("button",{name:"Save local test submission"}).click();
        assert.equal((await response).status(),201);
        await page.getByRole("heading",{name:"Test submission received"}).waitFor();
      } finally { await page.close(); }
    });
  } finally {
    try { await session?.close(); }
    finally { await stopTestWorker(t, worker); }
  }
});
