import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {readLocalAdmin,saveLocalAdmin} from "../scripts/local-admin.mjs";
import {createGateway} from "../netlify/functions/site.mjs";
test("persistent local administrator reset uses the selected login and invalidates old password and session",async()=>{
 const root=await mkdtemp(join(tmpdir(),"bgr-admin-"));
 try{
  assert.equal(await readLocalAdmin(root),null);
  const email="local-owner@example.com",first="Local synthetic phrase 42!",second="Local synthetic phrase 73!";
  await saveLocalAdmin(root,email,first);
  await assert.rejects(saveLocalAdmin(root,email,"short"));
  assert.deepEqual(await readLocalAdmin(root),{email,password:first});
  const origin="https://browsergameradar.netlify.app";
  const make=async()=>{const v=await readLocalAdmin(root);return createGateway({BGR_GATEWAY_KEY:"a".repeat(64),BGR_OWNER_PASSWORD:v.password,BGR_ADMIN_EMAIL:v.email,BGR_PREVIEW_ORIGIN:origin},async()=>new Response("dashboard"));};
  const login=(g,password)=>g(new Request(origin+"/owner-login",{method:"POST",headers:{origin},body:new URLSearchParams({email,password})}));
  const g=await make(),res=await login(g,first);
  assert.equal(res.status,303);
  const session=res.headers.get("set-cookie").split(";")[0];
  assert.equal((await g(new Request(origin+"/review-admin",{headers:{cookie:session}}))).status,200);
  await saveLocalAdmin(root,email,second);
  const changed=await make();
  assert.equal((await login(changed,first)).status,401);
  assert.equal((await login(changed,second)).status,303);
  assert.equal((await changed(new Request(origin+"/review-admin",{headers:{cookie:session}}))).status,303);
 }finally{await rm(root,{recursive:true,force:true});}
});
