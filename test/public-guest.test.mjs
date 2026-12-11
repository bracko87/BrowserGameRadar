import assert from "node:assert/strict";
import {test} from "node:test";
import {localWorker} from "./support/local-worker.mjs";
import {createGateway} from "../netlify/functions/site.mjs";
for(const provider of ["resend","mailersend","brevo"])test("anonymous game submission, direct administrator notification and moderated publication ("+provider+")",{timeout:120000},async t=>{
 const pilot=await localWorker(t);assert.match(pilot.migrate(),/0011_public_guest/);
 pilot.importCatalogue();
 const worker=await pilot.startWorker(false,false,false,"disabled",provider==="brevo"?"test/support/brevo-backend-worker.ts":provider==="mailersend"?"test/support/mailersend-backend-worker.ts":"test/support/guest-backend-worker.ts");
 try{
 const backend="http://127.0.0.1:"+worker.port,origin="https://browsergameradar.netlify.app";
 const key="a".repeat(64),password="b".repeat(48);
 const gateway=createGateway({BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:password,BGR_ADMIN_EMAIL:"administrator@example.com",BGR_PREVIEW_ORIGIN:origin},(url,options)=>{const u=new URL(url);return fetch(backend+u.pathname+u.search,options);});
 const get=(path,cookie="")=>gateway(new Request(origin+path,{headers:{cookie}}));
 const post=(path,body,cookie="")=>gateway(new Request(origin+path,{method:"POST",headers:{origin,cookie},body:new URLSearchParams(body)}));
 if(provider!=="resend")assert.deepEqual(await (await fetch(backend+"/__test-provider")).json(),{accepted:false,paused:false,missing:true});
 const form=await get("/submit");assert.equal(form.status,200);const htmlForm=await form.text();assert.match(htmlForm,/data-guest="true"/);assert.doesNotMatch(htmlForm,/turnstile|challenges\.cloudflare\.com/i);
 assert.equal((await get("/review-admin")).status,303);
 const fields={title:"Guest sample game",developer:"Synthetic studio",email:"guest@example.com",short_description:"Guest submission integration test",genre:"Sports",platform:"Browser",status:"Released",official_url:"https://example.com/",permission:"yes"};
 const spam=await post("/submit",{...fields,website_confirm:"spam"});
 assert.equal(spam.status,400);
 assert.match(await spam.text(),/Submission rejected/);
 const receipt=await post("/submit",fields);assert.equal(receipt.status,201);assert.match(await receipt.text(),/No email verification or account is required/);
 assert.doesNotMatch(await (await get("/games")).text(),/Guest sample game/);
 // Duplicate retries never create another row or publish a listing.
 assert.equal((await post("/submit",fields)).status,202);
 assert.equal((await post("/submit",fields)).status,202);
 assert.equal((await post("/submit",fields)).status,202);
 const login=await post("/owner-login",{email:"administrator@example.com",password,next:"/review-admin"});
 const cookie=login.headers.get("set-cookie").split(";")[0];
 const queue=await get("/review-admin",cookie),html=await queue.text();
 assert.match(html,/Awaiting administrator review/);
 assert.match(html,/Guest \(contact unverified\)/);
 const id=html.match(/name="id" value="([a-f0-9-]{36})"/)[1];
 const decision={action:"publish",confirm:"yes",id,subject:"Game approved",reply:"Thank you. Your game is published."};
 assert.equal((await post("/review-admin",decision)).status,401);
 assert.equal((await post("/review-admin",{action:"publish",confirm:"yes",id},cookie)).status,400);
 assert.doesNotMatch(await (await get("/games")).text(),/Guest sample game/);
 const approval=await post("/review-admin",decision,cookie);
 assert.equal(approval.status,201,await approval.text());
 assert.match(await (await get("/review-admin",cookie)).text(),/Decision email — sent to provider/);
 assert.equal((await post("/review-admin",decision,cookie)).status,409);
 const profile=await (await get("/games/guest-sample-game")).text();
 assert.match(profile,/Guest submission integration test/);assert.doesNotMatch(profile,/guest@example.com/);
 const second=await post("/submit",{...fields,title:"Another guest game",email:"guest2@example.com"});
 assert.equal(second.status,201);
 const pending=await (await get("/review-admin?status=pending",cookie)).text();
 const rejectedId=pending.match(/name="id" value="([a-f0-9-]{36})"/)[1];
 assert.match(pending,/Another guest game/);
 assert.equal((await post("/review-admin",{action:"reject",id:rejectedId,subject:"Not approved",reply:"Reason: [please explain]"},cookie)).status,400);
 const rejected=await post("/review-admin",{action:"reject",id:rejectedId,subject:"Not approved",reply:"Reason: [please explain]",reason:"Official link needs correction."},cookie);
 assert.equal(rejected.status,200);
 const rejectedQueue=await (await get("/review-admin?status=rejected",cookie)).text();
 assert.match(rejectedQueue,/Official link needs correction/);
 assert.match(rejectedQueue,/Decision email — sent to provider/);
 assert.doesNotMatch(await (await get("/games")).text(),/Another guest game/);
 // Same contact can submit more than the former three-game daily allowance.
 for(let i=0;i<5;i++)assert.equal((await post("/submit",{...fields,title:"Additional studio game "+i})).status,201);
 }finally{await worker.stop();}
 await pilot.withDatabase(async db=>{
  const row=await db.prepare("SELECT public_guest,status,email_verified_at,verification_sent_at,admin_notice_sent_at,review_ready_at,decision_sent_at FROM game_submissions WHERE public_guest=1 AND title='Guest sample game'").first();
  assert.equal(row.status,"pending_email");assert.equal(row.email_verified_at,null);assert.equal(row.verification_sent_at,null);assert.ok(row.review_ready_at&&row.admin_notice_sent_at&&row.decision_sent_at);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM games").first()).n,4);
 });
});
