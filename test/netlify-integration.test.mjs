import assert from "node:assert/strict";
import {test} from "node:test";
import {localWorker} from "./support/local-worker.mjs";
import {createGateway} from "../netlify/functions/site.mjs";

test("Netlify gateway and actual Cloudflare backend preserve submission and approval", {timeout:120000},async t=>{
 const pilot=await localWorker(t);
 assert.match(pilot.migrate(),/0010_owner_beta/);
 pilot.importCatalogue();
 const worker=await pilot.startWorker(false,false,false,"disabled","test/support/netlify-backend-worker.ts");
 try{
 const backend="http://127.0.0.1:"+worker.port;
 const origin="https://bgr-staging.netlify.app";
 const key="a".repeat(64),password="b".repeat(48);
 const gateway=createGateway({BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:password,BGR_ADMIN_EMAIL:"administrator@example.com",BGR_PREVIEW_ORIGIN:origin},(url,options)=>{
  const u=new URL(url);return fetch(backend+u.pathname+u.search,options);
 });
 const get=(path,cookie="")=>gateway(new Request(origin+path,{headers:{cookie}}));
 const post=(path,body,cookie="")=>gateway(new Request(origin+path,{method:"POST",headers:{origin,cookie},body}));
 assert.equal((await fetch(backend+"/games")).status,404);
 assert.equal((await fetch(backend+"/review-admin",{headers:{"x-bgr-gateway-key":key,"x-bgr-owner":"0"}})).status,403);
 assert.equal((await get("/health")).status,200);
 assert.equal((await get("/submit")).status,503);
 const login=await post("/owner-login",new URLSearchParams({email:"administrator@example.com",password}));
 assert.equal(login.status,303);
 const cookie=login.headers.get("set-cookie").split(";")[0];
 const form=await get("/submit",cookie);assert.equal(form.status,200);
 const formHtml=await form.text();
 assert.match(formHtml,/Private hosted beta/);
 assert.match(formHtml,/Sign out/);
 assert.doesNotMatch(formHtml,/Form preview only|<fieldset disabled/);
 const fields=new FormData();
 for(const [k,v] of Object.entries({title:"Tennis Legacy – Rise to Glory",developer:"Next Quest Studio",email:"owner-netlify@example.com",short_description:"Gateway integration test",genre:"Sports",platform:"Browser",status:"Released",official_url:"https://tennislegacygame.com/",permission:"yes"}))fields.append(k,v);
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=","base64");
 fields.append("upload_cover",new Blob([png],{type:"image/png"}),"cover.png");
 const receipt=await post("/submit",fields,cookie);assert.equal(receipt.status,201,await receipt.text());
 const before=await (await get("/games/tennis-legacy-rise-to-glory")).text();assert.doesNotMatch(before,/Gateway integration test/);
 const queue=await get("/review-admin",cookie);assert.equal(queue.status,200);
 const id=(await queue.text()).match(/name="id" value="([a-f0-9-]{36})"/)[1];
 const publication=await post("/review-admin",new URLSearchParams({action:"publish",confirm:"yes",id}),cookie);
 assert.equal(publication.status,201,await publication.text());
 const profile=await (await get("/games/tennis-legacy-rise-to-glory")).text();
 const home=await (await get("/")).text();assert.match(home,/id="game-of-the-day"[\s\S]*Gateway integration test/);
 assert.match(profile,/Gateway integration test/);
 assert.doesNotMatch(profile,/owner-netlify@example.com/);
 const media=profile.match(/src="(\/review-media\/[a-f0-9-]{36})"/)[1];
 assert.equal((await get(media)).headers.get("content-type"),"image/png");
 }finally{await worker.stop();}
 await pilot.withDatabase(async db=>{
  assert.equal((await db.prepare("SELECT count(*) AS n FROM games").first()).n,3);
  assert.equal((await db.prepare("SELECT game_id FROM submission_publications").first()).game_id,"owner-tennis-legacy");
  assert.equal((await db.prepare("SELECT email_verified_at FROM game_submissions").first()).email_verified_at,null);
 });
});
