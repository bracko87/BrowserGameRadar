import assert from "node:assert/strict";
import {test} from "node:test";
import {localWorker} from "./support/local-worker.mjs";
test("empty local catalogue, submission, review and publication",{timeout:90000},async t=>{
 const pilot=await localWorker(t);assert.match(pilot.migrate(),/0009_local_publication/);
 const worker=await pilot.startWorker(true,true,false,"synthetic-review-key-123");
 try{
 const origin="http://127.0.0.1:"+worker.port;
 const get=path=>fetch(origin+path);
 const post=(path,body)=>fetch(origin+path,{method:"POST",headers:{origin},body});
 assert.match(await (await get("/games")).text(),/No games are available/);
 assert.match(await (await get("/")).text(),/Listed games<\/dt><dd>0/);
 const fields=new FormData();
 for(const [k,v] of Object.entries({title:"My first manual game",developer:"Test studio",email:"test@example.invalid",short_description:"Test only",genre:"Management",platform:"Browser",status:"Released",official_url:"https://example.invalid",permission:"yes"}))fields.append(k,v);
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=","base64");
 fields.append("upload_cover",new Blob([png],{type:"image/png"}),"cover.png");
 assert.equal((await post("/submit",fields)).status,201);
 assert.doesNotMatch(await (await get("/games")).text(),/My first manual game/);
 assert.equal((await post("/review-admin",new URLSearchParams({action:"list",key:"wrong"}))).status,403);
 const queue=await post("/review-admin",new URLSearchParams({action:"list",key:"synthetic-review-key-123"}));
 assert.equal(queue.status,200);const body=await queue.text();
 const id=body.match(/name="id" value="([a-f0-9-]{36})"/)[1];
 assert.equal((await post("/review-admin",new URLSearchParams({action:"publish",key:"synthetic-review-key-123",confirm:"yes",id}))).status,201);
 assert.match(await (await get("/games?category=management&platform=browser")).text(),/My first manual game/);
 const profile=await (await get("/games/my-first-manual-game")).text();
 const media=profile.match(/src="(\/review-media\/[a-f0-9-]{36})"/)[1];
 assert.equal((await get(media)).headers.get("content-type"),"image/png");
 assert.match(await (await get("/")).text(),/Listed games<\/dt><dd>1/);
 assert.equal((await post("/review-admin",new URLSearchParams({action:"publish",key:"synthetic-review-key-123",confirm:"yes",id}))).status,409);
 }finally{await worker.stop();}
});
