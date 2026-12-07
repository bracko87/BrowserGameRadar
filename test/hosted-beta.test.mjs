import assert from "node:assert/strict";
import {test} from "node:test";
import {localWorker} from "./support/local-worker.mjs";

test("hosted owner beta authorization and real-email publication in an isolated database",{timeout:120000},async t=>{
 const pilot=await localWorker(t);
 assert.match(pilot.migrate(),/0010_owner_beta/);
 pilot.importCatalogue();
 const worker=await pilot.startWorker(false,false,false,"disabled","test/support/hosted-beta-worker.ts","synthetic-owner-beta-test-key-only-123456");
 try {
  const local="http://127.0.0.1:"+worker.port;
  const origin="https://www.browsergameradar.com";
  const auth="Basic "+Buffer.from("owner:synthetic-owner-beta-test-key-only-123456").toString("base64");
  const get=(path,authorized=true)=>fetch(local+path,{headers:authorized?{authorization:auth}:{}});
  const post=(path,body,authorized=true,source=origin)=>fetch(local+path,{method:"POST",headers:{origin:source,...(authorized?{authorization:auth}:{})},body:new URLSearchParams(body)});
  const unauthorized=await get("/submit",false);
  assert.equal(unauthorized.status,401);
  assert.equal(unauthorized.headers.get("x-bgr-beta-state"),"authentication-required");
  assert.match(unauthorized.headers.get("www-authenticate"),/^Basic /);
  assert.equal((await get("/review-admin",false)).status,401);
  assert.equal((await get("/account",false)).status,404);
  const form=await get("/submit");
  assert.equal(form.status,200);
  assert.equal(form.headers.get("x-bgr-beta-state"),"active");
  assert.match(form.headers.get("cache-control"),/no-store/);
  const formHtml=await form.text();
  assert.match(formHtml,/Private hosted beta/);
  assert.doesNotMatch(formHtml,/Form preview only|<fieldset disabled/);
  const fields={title:"Tennis Legacy – Rise to Glory",developer:"Next Quest Studio",email:"owner-beta@example.com",short_description:"Updated owner beta example",genre:"Sports",platform:"Browser",status:"Released",official_url:"https://tennislegacygame.com/",permission:"yes"};
  assert.equal((await post("/submit",fields,false)).status,401);
  assert.equal((await post("/submit",fields,true,"https://other.example.com")).status,403);
  assert.equal((await post("/submit",{...fields,email:"test@example.invalid"})).status,400);
  const received=await post("/submit",fields);
  assert.equal(received.status,201);
  assert.match(await received.text(),/Submission received/);
  assert.doesNotMatch(await (await get("/games",false)).text(),/Updated owner beta example|owner-beta@example.com/);
  const queue=await get("/review-admin");
  assert.equal(queue.status,200);
  const html=await queue.text();
  const id=html.match(/name="id" value="([a-f0-9-]{36})"/)[1];
  assert.equal((await post("/review-admin",{action:"publish",id,confirm:"yes"},false)).status,401);
  assert.equal((await post("/review-admin",{action:"publish",id,confirm:"yes"})).status,201);
  const profile=await (await get("/games/tennis-legacy-rise-to-glory",false)).text();
  assert.match(profile,/Updated owner beta example/);
  assert.doesNotMatch(profile,/owner-beta@example.com/);
  assert.equal((await post("/review-admin",{action:"publish",id,confirm:"yes"})).status,409);
 } finally {await worker.stop();}
 await pilot.withDatabase(async db=>{
  const count=await db.prepare("SELECT count(*) AS n FROM games").first();
  assert.equal(count.n,3);
  const record=await db.prepare("SELECT game_id,review_kind FROM submission_publications").first();
  assert.equal(record.game_id,"owner-tennis-legacy");
  assert.equal(record.review_kind,"owner_beta");
  const s=await db.prepare("SELECT intake_kind,email_verified_at FROM game_submissions").first();
  assert.equal(s.intake_kind,"owner_beta");
  assert.equal(s.email_verified_at,null);
 });
});

test("hosted beta fails closed with explicit configuration diagnostics",{timeout:120000},async t=>{
 const pilot=await localWorker(t);
 for(const [key,state] of [["","secret-missing"],["short-test-key","secret-invalid"]]){
  const worker=await pilot.startWorker(false,false,false,"disabled","test/support/hosted-beta-worker.ts",key);
  try{
   const origin="http://127.0.0.1:"+worker.port;
   for(const path of ["/submit","/review-admin"]){
    const r=await fetch(origin+path);
    assert.equal(r.status,503);
    assert.equal(r.headers.get("x-bgr-beta-state"),state);
    assert.match(r.headers.get("cache-control"),/no-store/);
    const html=await r.text();
    assert.doesNotMatch(html,/Form preview only|short-test-key/);
   }
   const post=await fetch(origin+"/submit",{method:"POST",body:new URLSearchParams({title:"must not be accepted"})});
   assert.equal(post.status,503);
   const slash=await fetch(origin+"/submit/",{redirect:"manual"});
   assert.equal(slash.status,308);
   assert.equal(slash.headers.get("location"),"https://www.browsergameradar.com/submit");
  }finally{await worker.stop();}
 }
});
