// Synthetic end-to-end user journey. No production access, no IP rotation,
// no real game visits. Every invocation uses a fresh temporary local D1.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {randomBytes,pbkdf2Sync} from "node:crypto";
import {chromium} from "playwright";
import {localWorker} from "./support/local-worker.mjs";
import {stopTestWorker} from "./support/browser-lifecycle.mjs";
import {createGateway} from "../netlify/functions/site.mjs";

const gatewayOrigin="https://browsergameradar.netlify.app";
const apiOrigin="https://api.browsergameradar.com";
const gameURL="https://journey-game.invalid/";
const slug="journey-fixture";
const title="Synthetic Journey Game";
const staticFiles=new Map([
 ["/styles.css","text/css"],["/navigation.js","text/javascript"],
 ["/brand/radar.svg","image/svg+xml"],["/brand/favicon.svg","image/svg+xml"],
 ["/brand/hero-radar.svg","image/svg+xml"],["/brand/vote-for-us.svg","image/svg+xml"],
 ["/art/tennis.svg","image/svg+xml"]
]);
const readPaths=new Set(["/","/health","/games","/rankings","/login","/account","/games/"+slug,"/vote/"+slug]);
const postPaths=new Set(["/login","/game/vote"]);
function allowed(path,method){
 return method==="GET"||method==="HEAD"?readPaths.has(path)||staticFiles.has(path):method==="POST"&&postPaths.has(path);
}
function localCookie(value){
 return value.split(";").map(s=>s.trim()).filter(s=>/^bgr-journey-user=[a-f0-9]{64}$/.test(s)).map(s=>s.replace("bgr-journey-user=","__Host-bgr-user=")).join("; ");
}
async function startPortal(worker){
 assert.ok(Number.isInteger(worker.port)&&worker.port>0&&worker.port<65536);
 const backend="http://127.0.0.1:"+worker.port;
 const gateway=createGateway({BGR_GATEWAY_KEY:"a".repeat(64),BGR_PREVIEW_ORIGIN:gatewayOrigin},(url,options)=>{
  const u=new URL(url);
  if(u.origin!==apiOrigin)throw Error("Non-local upstream refused");
  return fetch(backend+u.pathname+u.search,{...options,redirect:"manual"});
 });
 let origin;
 const server=createServer(async(req,res)=>{
  try{
   if(!origin||req.headers.host!==new URL(origin).host){res.writeHead(400);res.end();return;}
   const u=new URL(req.url,origin),method=req.method??"GET";
   if(u.origin!==origin||!allowed(u.pathname,method)){res.writeHead(403);res.end();return;}
   if(staticFiles.has(u.pathname)){
    const bytes=await readFile(new URL("../public"+u.pathname,import.meta.url));
    res.writeHead(200,{"content-type":staticFiles.get(u.pathname),"cache-control":"no-store"});
    res.end(method==="HEAD"?undefined:bytes);return;
   }
   const headers=new Headers();
   for(const name of ["accept","content-type","user-agent"]){
    if(typeof req.headers[name]==="string")headers.set(name,req.headers[name]);
   }
   if(req.headers.origin===origin)headers.set("origin",gatewayOrigin);
   const cookie=localCookie(req.headers.cookie??"");
   if(cookie)headers.set("cookie",cookie);
   let body;
   if(method==="POST"){
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>8192)throw Error("Oversized test form");chunks.push(chunk);}
    body=Buffer.concat(chunks);
   }
   const response=await gateway(new Request(gatewayOrigin+u.pathname+u.search,{method,headers,body}));
   const out=new Headers(response.headers),cookies=out.getSetCookie();
   out.delete("set-cookie");out.delete("content-length");out.delete("content-encoding");
   const location=out.get("location");
   if(location){
    const target=new URL(location,gatewayOrigin);
    if(target.origin!==gatewayOrigin||!readPaths.has(target.pathname))throw Error("Unexpected redirect blocked");
    out.set("location",target.pathname+target.search);
   }
   const h=Object.fromEntries(out);
   const mapped=cookies.filter(c=>/^__Host-bgr-user=/.test(c)).map(c=>c.replace(/^__Host-bgr-user=/,"bgr-journey-user=").replace(/; Secure(?=;|$)/,""));
   if(mapped.length)h["set-cookie"]=mapped;
   const data=await response.arrayBuffer();
   res.writeHead(response.status,h);res.end(method==="HEAD"?undefined:Buffer.from(data));
  }catch{if(!res.headersSent)res.writeHead(500);res.end("Isolated test request failed");}
 });
 await new Promise((ok,no)=>{server.once("error",no);server.listen(0,"127.0.0.1",ok);});
 origin="http://127.0.0.1:"+server.address().port;
 return {origin,async close(){await new Promise((ok,no)=>{server.close(e=>e?no(e):ok());server.closeAllConnections();});}};
}

test("isolated browser user: discover, sign in, vote once, open mock game and close",{timeout:180000},async t=>{
 const pilot=await localWorker(t);
 pilot.migrate();pilot.importCatalogue();
 const password=randomBytes(16).toString("hex"),salt=randomBytes(16);
 const digest=pbkdf2Sync(password,salt,600000,32,"sha256").toString("hex");
 await pilot.withDatabase(async db=>{
  // The original catalogue is merely a schema fixture; the browser can see only a fictional game.
  await db.batch([
   db.prepare("UPDATE public_game_details SET listing_status='suspended' WHERE game_id<>'owner-tennis-legacy'"),
   db.prepare("UPDATE games SET slug=?,title=? WHERE id='owner-tennis-legacy'").bind(slug,title),
   db.prepare("UPDATE public_game_details SET developer='Synthetic Test Studio',description='Fictional browser journey fixture.',short_description='Fictional game for isolated QA.',official_url=?,artwork='tennis',logo=NULL,listing_status='published',development_status='Released',website_verification_status='verified',published_at=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day') WHERE game_id='owner-tennis-legacy'").bind(gameURL),
   db.prepare("INSERT INTO accounts(id,email,display_name,role,username,password_salt,password_hash,password_iterations,email_verified_at) VALUES (?,?,?,?,?,?,?,?,?)").bind("journey-test-account","journey@example.com","Synthetic Journey Player","player","journey-player",salt.toString("hex"),digest,600000,new Date().toISOString())
  ]);
 });
 const worker=await pilot.startWorker(false,false,false,"disabled","test/support/community-backend-worker.ts");
 let portal,browser,ctx;
 let opened=0;
 try{
  portal=await startPortal(worker);
  const {origin}=portal;
  // No DNS resolution of external hosts, even if an unexpected request misses interception.
  const opts={headless:true,timeout:15000,args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]};
  try{browser=await chromium.launch({...opts,channel:"msedge"});}catch{browser=await chromium.launch(opts);}
  ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1366,height:900},userAgent:"BGR-isolated-journey-QA"});
  await ctx.route("**/*",route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin===origin&&allowed(url.pathname,request.method()))return route.continue();
   if(request.url()===gameURL&&request.method()==="GET"&&request.isNavigationRequest()){
    opened++;
    return route.fulfill({status:200,contentType:"text/html",body:"<!doctype html><html><title>Synthetic game destination</title><h1>Local mock game opened</h1><p>No external website was contacted.</p></html>"});
   }
   return route.abort();
  });
  await ctx.routeWebSocket("**/*",ws=>ws.close());
  const page=await ctx.newPage();page.setDefaultTimeout(10000);
  assert.equal((await page.goto(origin+"/"))?.status(),200);
  assert.ok(await page.locator('#recent .banner-vote').first().isVisible());
  assert.equal((await page.goto(origin+"/games"))?.status(),200);
  await page.locator('a[href="/games/'+slug+'"]').first().click();
  await page.waitForURL(origin+"/games/"+slug);
  assert.equal(await page.getByRole("heading",{name:title,exact:true}).count(),1);
  t.diagnostic("PASS 1 — guest discovers a fictional game and opens its profile.");
  const profileURL=origin+"/games/"+slug;
  assert.equal(await page.locator(".profile-actions form[data-inline-vote]").count(),0);
  const vote=page.getByRole("button",{name:"Vote for "+title,exact:true});
  await vote.click();
  await page.getByRole("link",{name:"Sign in to vote",exact:true}).waitFor();
  assert.equal(page.url(),profileURL);
  await page.getByRole("link",{name:"Sign in to vote",exact:true}).click();
  await page.waitForURL(u=>u.pathname==="/login"&&u.origin===origin);
  await page.locator('input[name="identifier"]').fill("journey-player");
  await page.locator('input[name="password"]').fill(password);
  await page.locator('form[action="/login"] button[type="submit"]').click();
  await page.waitForURL(profileURL);
  t.diagnostic("PASS 2 — verified synthetic account signs in and returns to the game profile.");
  await page.goto(origin+"/");
  const homeVote=page.locator("#recent").getByRole("button",{name:"Vote for "+title,exact:true});
  await homeVote.click();
  await page.getByText("Thanks! Your vote has been counted.",{exact:true}).waitFor();
  assert.equal(page.url(),origin+"/");
  assert.equal(await homeVote.isDisabled(),true);
  await page.locator("#rankings .banner-title").filter({hasText:title}).waitFor();
  assert.match(await page.locator("#rankings").innerText(),/1 vote\b/);
  assert.equal(await page.locator("#rankings form[data-inline-vote]").count(),0);
  assert.equal(await page.locator(".hero-activity").count(),0);
  assert.match(await page.locator(".hero-stats").innerText(),/Listed games/i);
  await page.goto(profileURL);
  await vote.click();
  await page.getByText("You have already used your one vote today. Voting resets at midnight UTC.",{exact:true}).waitFor();
  assert.equal(page.url(),profileURL);
  assert.equal(await vote.isDisabled(),true);
  t.diagnostic("PASS 3 — one test ballot accepted without navigation; duplicate rejected on the same page.");
  const play=page.getByRole("link",{name:/^Play Now/}).first();
  assert.equal(await play.getAttribute("href"),gameURL);
  await play.click();
  await page.waitForURL(gameURL);
  assert.equal(await page.getByRole("heading",{name:"Local mock game opened"}).count(),1);
  assert.equal(opened,1);
  await page.waitForTimeout(2000);
  await page.close();
  assert.ok(page.isClosed());
  await ctx.close();ctx=null;
  t.diagnostic("PASS 4 — mock official link opened, held for two seconds, then browser session closed.");
  await pilot.withDatabase(async db=>{
   const votes=await db.prepare("SELECT COUNT(*) AS n FROM game_vote_events WHERE demo_only=1 AND account_id='journey-test-account'").first();
   const real=await db.prepare("SELECT COUNT(*) AS n FROM game_vote_events WHERE demo_only=0").first();
   const visits=await db.prepare("SELECT COUNT(*) AS n FROM daily_visitors").first();
   const clicks=await db.prepare("SELECT COUNT(*) AS n FROM outbound_click_keys").first();
   assert.equal(votes.n,1);assert.equal(real.n,0);assert.equal(visits.n,0);assert.equal(clicks.n,0);
  });
  t.diagnostic("PASS 5 — exactly one isolated ballot; zero genuine ballots, visitor or click records.");
 }finally{
  try{await ctx?.close();}finally{try{await browser?.close();}finally{try{await portal?.close();}finally{await stopTestWorker(t,worker);}}}
 }
});
