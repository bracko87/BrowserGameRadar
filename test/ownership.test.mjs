import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("developer submissions and pending ownership claims remain private", {timeout:120000}, async t=>{
  const pilot=await localWorker(t);
  assert.match(pilot.migrate(),/0008_developer_ownership/);
  await pilot.withDatabase(async db=>{
    await db.prepare("INSERT INTO games(id,slug,title) VALUES ('claim-fixture','claim-fixture','Synthetic public listing')").run();
    await db.prepare("INSERT INTO public_game_details(game_id,description,listing_status,published_at,development_status) VALUES ('claim-fixture','Synthetic fixture','published','2026-01-01T00:00:00Z','Released')").run();
  });
  const worker=await pilot.startWorker(true,true,true);
  try {
    const origin="http://127.0.0.1:"+worker.port;
    const get=(path,cookie="")=>fetch(origin+path,{headers:{cookie},redirect:"manual"});
    const post=(path,body,cookie="",source=origin)=>fetch(origin+path,{method:"POST",headers:{origin:source,cookie},body:new URLSearchParams(body),redirect:"manual"});
    const login=async(email,role)=>{
      const fields={email,role,display_name:"Synthetic "+role,password:"synthetic-ownership-pass"};
      assert.equal((await post("/register",fields)).status,303);
      const r=await post("/login",fields);
      assert.equal(r.status,303);
      return r.headers.get("set-cookie").split(";")[0];
    };
    const a=await login("a@example.invalid","developer");
    const b=await login("b@example.invalid","developer");
    const player=await login("p@example.invalid","player");
    const fields={title:"Private guest project",developer:"Synthetic studio",email:"a@example.invalid",short_description:"Local test",platform:"Browser",genre:"Management",status:"Coming Soon",permission:"yes"};
    assert.equal((await get("/developer/games")).status,303);
    assert.equal((await get("/developer/games",player)).status,403);
    assert.equal((await post("/developer/submit",fields,player)).status,403);
    const guest=await post("/submit",fields);
    assert.equal(guest.status,201);
    const receipt=(await guest.text()).match(/id="claim-receipt"[^>]*>([a-f0-9]{64})<\/code>/)[1];
    const request={kind:"submission",receipt,evidence:"I am the synthetic developer."};
    assert.equal((await post("/developer/claim",request,b)).status,404);
    assert.equal((await post("/developer/claim",request,a,"https://other.invalid")).status,403);
    assert.equal((await post("/developer/claim",request,a)).status,303);
    assert.equal((await post("/developer/claim",request,a)).status,409);
    assert.equal((await post("/developer/claim",{kind:"game",slug:"claim-fixture",evidence:"Synthetic proof for review."},a)).status,303);
    assert.equal((await post("/developer/submit",{...fields,title:"Private registered project",email:"b@example.invalid"},a)).status,201);
    const own=await (await get("/developer/games",a)).text();
    assert.match(own,/Private guest project/);
    assert.match(own,/Private registered project/);
    assert.match(own,/No verified ownership yet/);
    assert.doesNotMatch(await (await get("/developer/games",b)).text(),/Private guest project|Private registered project/);
    assert.doesNotMatch(await (await get("/games")).text(),/Private guest project|Private registered project/);
    assert.equal((await get("/admin",a)).status,404);
  } finally {await worker.stop();}
  await pilot.withDatabase(async db=>{
    const account=await db.prepare("SELECT id FROM accounts WHERE email='a@example.invalid'").first();
    const row=await db.prepare("SELECT contact_email,submitted_by_account_id,status FROM game_submissions WHERE title='Private registered project'").first();
    assert.equal(row.contact_email,"a@example.invalid");
    assert.equal(row.submitted_by_account_id,account.id);
    assert.equal(row.status,"pending_email");
    const guest=await db.prepare("SELECT submitted_by_account_id,receipt_hash FROM game_submissions WHERE title='Private guest project'").first();
    assert.equal(guest.submitted_by_account_id,null);
    assert.equal(guest.receipt_hash.length,64);
    assert.equal((await db.prepare("SELECT count(*) AS n FROM game_ownership_claims WHERE status='pending_review'").first()).n,2);
    assert.equal((await db.prepare("SELECT count(*) AS n FROM game_owners").first()).n,0);
    assert.equal((await db.prepare("SELECT count(*) AS n FROM games").first()).n,1);
  });
});
