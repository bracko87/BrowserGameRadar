import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { launchTestBrowser, stopTestWorker } from "./support/browser-lifecycle.mjs";
import { localWorker } from "./support/local-worker.mjs";
import { createGateway } from "../netlify/functions/site.mjs";

test("guest browser submits without CAPTCHA and keeps entered fields on failure",{timeout: 180000},async t=>{
 const pilot=await localWorker(t);pilot.migrate();pilot.importCatalogue();
 const worker=await pilot.startWorker(false,false,false,"disabled","test/support/guest-backend-worker.ts");
 let session;
 try {
  const origin="https://browsergameradar.netlify.app",base="http://127.0.0.1:"+worker.port;
  const gateway=createGateway({BGR_GATEWAY_KEY:"a".repeat(64),BGR_OWNER_PASSWORD:"b".repeat(48),BGR_PREVIEW_ORIGIN:origin},(url,options)=>{const u=new URL(url);return fetch(base+u.pathname+u.search,options);});
  session=await launchTestBrowser(t);
  const browser=session.browser;
  const page=await browser.newPage();
  const script=await readFile(new URL("../public/navigation.js",import.meta.url),"utf8");
  const style=await readFile(new URL("../public/styles.css",import.meta.url),"utf8");
  const externalRequests=[];
  let attempts=0;
  await page.route("https://challenges.cloudflare.com/**",route=>{externalRequests.push(route.request().url());return route.abort();});
  await page.route(origin+"/**",async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==="/navigation.js")return route.fulfill({contentType:"application/javascript",body:script});
   if(u.pathname==="/styles.css")return route.fulfill({contentType:"text/css",body:style});
   if(u.pathname.startsWith("/brand/"))return route.fulfill({status:404,body:""});
   const method=request.method(),headers=await request.allHeaders();
   if(u.pathname==="/submit"&&method==="POST"&&++attempts===1)return route.fulfill({status:503,contentType:"text/html",body:"<main><h1>Submission unavailable</h1><p>Temporary failure. Please retry.</p></main>"});
   const response=await gateway(new Request(request.url(),{method,headers,body:method==="POST"?request.postDataBuffer():undefined}));
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  assert.equal((await page.goto(origin+"/submit")).status(),200);
  const form=page.locator("#submission-preview");
  assert.equal(await page.locator("#guest-security-widget").count(),0);
  await form.locator('[name="title"]').fill("Guest browser test");
  await form.locator('[name="developer"]').fill("Synthetic developer");
  await form.locator('[name="short_description"]').fill("Browser acceptance test");
  await form.locator('[name="platform"][value="Browser"]').check();
  await form.locator('[name="genre"]').selectOption("Sports");
  await form.locator('[name="status"]').selectOption("Released");
  await form.locator('[name="official_url"]').fill("https://example.com/");
  await form.locator('[name="email"]').fill("guest@example.com");
  await form.locator('[name="permission"]').check();
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGMUa3FnIAUwkaR6VMOohiGlAQDjSwEBPi8fHwAAAABJRU5ErkJggg==","base64");
  await form.locator('[name="upload_cover"]').setInputFiles({name:"cover.png",mimeType:"image/png",buffer:png});
  // Confirm the browser really decoded the fixture before testing network failure.
  await page.locator("#feedback-upload_cover").filter({hasText:"Image accepted"}).waitFor();
  await page.waitForFunction(()=>!document.querySelector("#submission-preview button[type=submit]").disabled);
  assert.equal(await form.locator('[name="upload_cover"]').evaluate(el=>el.validity.valid),true);
  assert.equal(attempts,0);
  await form.locator('button[type="submit"]').click();
  await page.getByText("Temporary failure. Please retry.",{exact:false}).waitFor();
  assert.equal(await form.locator('[name="title"]').inputValue(),"Guest browser test");
  assert.equal(await form.locator('[name="upload_cover"]').evaluate(e=>e.files.length),1);
  assert.equal(attempts,1);
  await form.locator('button[type="submit"]').click();
  await page.getByRole("heading",{name:"Thank you for submitting your game!",exact:true}).waitFor();
  const success=page.locator(".submission-success");
  assert.equal(await success.getAttribute("role"),"status");
  assert.equal(await success.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(234, 248, 239)");
  assert.match(await success.innerText(),/No email verification or account is required/);
  assert.match(await success.innerText(),/No further action is required/);
  assert.doesNotMatch(await success.innerText(),/verification link/);
  assert.equal(attempts,2);
  assert.deepEqual(externalRequests,[]);
  assert.equal(await form.count(),0);
 }finally{try{await session?.close();}finally{await stopTestWorker(t,worker);}}
});
