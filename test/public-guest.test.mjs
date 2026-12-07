import assert from "node:assert/strict";
import {test} from "node:test";
import {createHmac} from "node:crypto";
import {localWorker} from "./support/local-worker.mjs";
import {createGateway} from "../netlify/functions/site.mjs";
test("anonymous game submission, verified email and administrator-only publication",{timeout:120000},async t=>{
 const pilot=await localWorker(t);assert.match(pilot.migrate(),/0011_public_guest/);
 pilot.importCatalogue();
 const worker=await pilot.startWorker(false,false,false,"disabled","test/support/guest-backend-worker.ts");
 try{
 const backend="http://127.0.0.1:"+worker.port,origin="https://browsergameradar.netlify.app";
 const key="a".repeat(64),password="b".repeat(48);
 const gateway=createGateway({BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:password,BGR_PREVIEW_ORIGIN:origin},(url,options)=>{const u=new URL(url);return fetch(backend+u.pathname+u.search,options);});
 const get=(path,cookie="")=>gateway(new Request(origin+path,{headers:{cookie}}));
 const post=(path,body,cookie="")=>gateway(new Request(origin+path,{method:"POST",headers:{origin,cookie},body:new URLSearchParams(body)}));
 const form=await get("/submit");assert.equal(form.status,200);assert.match(await form.text(),/cf-turnstile/);
 assert.equal((await get("/review-admin")).status,303);
 const fields={title:"Guest sample game",developer:"Synthetic studio",email:"guest@example.com",short_description:"Guest submission integration test",genre:"Sports",platform:"Browser",status:"Released",official_url:"https://example.com/",permission:"yes"};
 assert.equal((await post("/submit",fields)).status,400);
 for(const [token,message] of [["expired-challenge",/expired or was already used/],["bad-secret",/security key is not configured/],["wrong-host",/different website/],["wrong-action",/does not match the submission form/]]){
  fields["cf-turnstile-response"]=token;
  const rejected=await post("/submit",fields);
  assert.equal(rejected.status,400);assert.match(await rejected.text(),message);
 }
 fields["cf-turnstile-response"]="synthetic-challenge";
 const receipt=await post("/submit",fields);assert.equal(receipt.status,201);assert.match(await receipt.text(),/Check your email for the verification link/);
 assert.doesNotMatch(await (await get("/games")).text(),/Guest sample game/);
 const login=await post("/owner-login",{password,next:"/review-admin"});
 const cookie=login.headers.get("set-cookie").split(";")[0];
 const queue=await get("/review-admin",cookie),html=await queue.text();
 assert.match(html,/Awaiting email verification/);
 const id=html.match(/name="id" value="([a-f0-9-]{36})"/)[1];
 assert.equal((await post("/review-admin",{action:"publish",confirm:"yes",id},cookie)).status,403);
 assert.equal((await post("/review-admin",{action:"publish",confirm:"yes",id})).status,401);
 const token=createHmac("sha256",key).update("guest-verify-v1:"+id).digest("hex");
 assert.equal((await get("/verify-submission?token="+token)).status,200);
 assert.equal((await post("/review-admin",{action:"publish",confirm:"yes",id},cookie)).status,403);
 const verified=await post("/verify-submission",{token});assert.equal(verified.status,200);assert.match(await verified.text(),/awaiting administrator approval/);
 assert.equal((await post("/verify-submission",{token})).status,200);
 assert.doesNotMatch(await (await get("/games")).text(),/Guest sample game/);
 const approval=await post("/review-admin",{action:"publish",confirm:"yes",id},cookie);
 assert.equal(approval.status,201,await approval.text());
 const profile=await (await get("/games/guest-sample-game")).text();
 assert.match(profile,/Guest submission integration test/);assert.doesNotMatch(profile,/guest@example.com/);
 }finally{await worker.stop();}
 await pilot.withDatabase(async db=>{
  const row=await db.prepare("SELECT public_guest,status,email_verified_at,verification_sent_at,admin_notice_sent_at FROM game_submissions WHERE public_guest=1").first();
  assert.equal(row.status,"pending_review");assert.ok(row.email_verified_at&&row.verification_sent_at&&row.admin_notice_sent_at);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM games").first()).n,4);
 });
});
