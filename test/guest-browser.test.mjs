import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { localWorker } from "./support/local-worker.mjs";
import { createGateway } from "../netlify/functions/site.mjs";

test("guest browser gets a fresh token at submit and keeps entered fields on failure",{timeout:120000},async t=>{
 const pilot=await localWorker(t);pilot.migrate();pilot.importCatalogue();
 const worker=await pilot.startWorker(false,false,false,"disabled","test/support/guest-backend-worker.ts");
 let browser;
 try {
  const origin="https://browsergameradar.netlify.app",base="http://127.0.0.1:"+worker.port;
  const gateway=createGateway({BGR_GATEWAY_KEY:"a".repeat(64),BGR_OWNER_PASSWORD:"b".repeat(48),BGR_PREVIEW_ORIGIN:origin},(url,options)=>{const u=new URL(url);return fetch(base+u.pathname+u.search,options);});
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
  const page=await browser.newPage();
  const script=await readFile(new URL("../public/navigation.js",import.meta.url),"utf8");
  const style=await readFile(new URL("../public/styles.css",import.meta.url),"utf8");
  // No real Cloudflare or Resend requests. Stub only the browser widget; backend
  // still exercises the simulated Siteverify provider, D1 and gateway.
  await page.route("https://challenges.cloudflare.com/**",route=>route.fulfill({contentType:"application/javascript",body:'let opts;window.checks=0;window.turnstile={render:(el,o)=>{opts=o;return "widget";},reset:()=>{},execute:()=>{window.checks++;setTimeout(()=>opts.callback(window.checks===1?"expired-challenge":"synthetic-challenge"),0);},remove:()=>{}};'}));
  await page.route(origin+"/**",async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==="/navigation.js")return route.fulfill({contentType:"application/javascript",body:script});
   if(u.pathname==="/styles.css")return route.fulfill({contentType:"text/css",body:style});
   if(u.pathname.startsWith("/brand/"))return route.fulfill({status:404,body:""});
   const method=request.method(),headers=await request.allHeaders();
   const response=await gateway(new Request(request.url(),{method,headers,body:method==="POST"?request.postDataBuffer():undefined}));
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  assert.equal((await page.goto(origin+"/submit")).status(),200);
  const form=page.locator("#submission-preview");
  await page.waitForFunction(()=>!!window.turnstile);
  await form.locator('[name="title"]').fill("Guest browser test");
  await form.locator('[name="developer"]').fill("Synthetic developer");
  await form.locator('[name="short_description"]').fill("Browser acceptance test");
  await form.locator('[name="platform"][value="Browser"]').check();
  await form.locator('[name="genre"]').selectOption("Sports");
  await form.locator('[name="status"]').selectOption("Released");
  await form.locator('[name="official_url"]').fill("https://example.com/");
  await form.locator('[name="email"]').fill("guest@example.com");
  await form.locator('[name="permission"]').check();
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=","base64");
  await form.locator('[name="upload_cover"]').setInputFiles({name:"cover.png",mimeType:"image/png",buffer:png});
  await page.waitForFunction(()=>!document.querySelector("#submission-preview button[type=submit]").disabled);
  assert.equal(await page.evaluate(()=>window.checks),0);
  await form.locator('button[type="submit"]').click();
  await page.getByText("The security check expired or was already used.",{exact:false}).waitFor();
  assert.equal(await form.locator('[name="title"]').inputValue(),"Guest browser test");
  assert.equal(await form.locator('[name="upload_cover"]').evaluate(e=>e.files.length),1);
  assert.equal(await page.evaluate(()=>window.checks),1);
  await form.locator('button[type="submit"]').click();
  await page.getByRole("heading",{name:"Submission received",exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.checks),2);
  assert.equal(await form.count(),0);
 }finally{await browser?.close();await worker.stop();}
});
