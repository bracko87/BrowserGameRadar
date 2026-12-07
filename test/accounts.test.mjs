import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("isolated account registration, authentication, sessions and roles", {timeout: 120000}, async t=>{
  const pilot=await localWorker(t);
  assert.match(pilot.migrate(),/0007_account_foundation/);
  const closed=await pilot.startWorker(true,false,false);
  try {
    assert.equal((await closed.fetch("/register",{method:"POST"})).status,405);
    assert.equal((await closed.fetch("/account")).status,404);
  } finally {await closed.stop();}
  const worker=await pilot.startWorker(true,false,true);
  try {
    const origin="http://127.0.0.1:"+worker.port;
    const get=(path,cookie="")=>fetch(origin+path,{headers:{cookie},redirect:"manual"});
    const post=(path,body,cookie="",source=origin)=>fetch(origin+path,{method:"POST",headers:{origin:source,cookie},body:new URLSearchParams(body),redirect:"manual"});
    const player={email:"player@example.invalid",password:"synthetic-player-2027",display_name:"Test <Player>",role:"player"};
    const developer={email:"developer@example.invalid",password:"synthetic-developer-2027",display_name:"Test Developer",role:"developer"};
    assert.equal((await post("/register",player,"","https://other.invalid")).status,403);
    assert.equal((await post("/register",{...player,role:"admin"})).status,400);
    assert.equal((await post("/register",{...player,email:"real@example.com"})).status,400);
    assert.equal((await post("/register",player)).status,303);
    assert.equal((await post("/register",player)).status,409);
    assert.equal((await post("/register",developer)).status,303);
    assert.equal((await post("/login",{...player,password:"incorrect-pass"})).status,401);
    const login=await post("/login",player);
    assert.equal(login.status,303);
    const setCookie=login.headers.get("set-cookie");
    assert.match(setCookie,/HttpOnly; SameSite=Strict; Max-Age=86400/);
    const session=setCookie.split(";")[0];
    assert.match(await (await get("/account",session)).text(),/Test &lt;Player&gt;/);
    assert.equal((await get("/developer",session)).status,403);
    assert.equal((await get("/account","nexus_pilot_session="+"0".repeat(64))).status,303);
    assert.equal((await post("/logout",{},session,"https://other.invalid")).status,403);
    assert.equal((await post("/logout",{},session)).status,303);
    assert.equal((await get("/account",session)).status,303);
    const devLogin=await post("/login",developer);
    assert.equal(devLogin.status,303);
    const devSession=devLogin.headers.get("set-cookie").split(";")[0];
    assert.equal((await get("/developer",devSession)).status,200);
    for(let i=0;i<5;i++) assert.equal((await post("/login",{email:"missing@example.invalid",password:"synthetic-password"})).status,401);
    assert.equal((await post("/login",{email:"missing@example.invalid",password:"synthetic-password"})).status,429);
    assert.equal((await get("/admin",devSession)).status,404);
  } finally {await worker.stop();}
  await pilot.withDatabase(async db=>{
    const rows=(await db.prepare("SELECT * FROM accounts ORDER BY email").all()).results;
    assert.equal(rows.length,2);
    for(const row of rows) {
      assert.equal(row.email_verified_at,null);
      assert.equal(row.password_hash.length,64);
      assert.equal(row.password_salt.length,32);
      assert.equal(row.password_iterations,600000);
      assert.doesNotMatch(JSON.stringify(row),/synthetic-(player|developer)-2027/);
    }
    assert.notEqual(rows[0].password_salt,rows[1].password_salt);
    const sessions=(await db.prepare("SELECT * FROM account_sessions").all()).results;
    assert.equal(sessions.length,1);
    assert.equal(sessions[0].token_hash.length,64);
  });
});
