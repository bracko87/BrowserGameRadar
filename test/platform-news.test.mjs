import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const bundle=await build({entryPoints:["src/news-review.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
const {platformNewsMember}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const origin="https://www.browsergameradar.com";
function req(fields,from=origin){return new Request(origin+"/news/submit",fields?{method:"POST",headers:{origin:from},body:new URLSearchParams(fields)}:undefined)}
const fields={game:"__platform__",title:"Partnership announcement",body:"Independent platform news.",image_url:"",source_url:""};
test("only verified administrator may publish news without a game",async()=>{
 const writes=[];
 const db={prepare(sql){const stmt={bind(...args){this.args=args;return this},async all(){return {results:[]}},async run(){writes.push({sql,args:this.args});return {meta:{changes:1}}}};return stmt}};
 assert.equal((await platformNewsMember(req(),db,false)).status,403);
 assert.equal((await platformNewsMember(req(fields),db,false)).status,403);
 assert.equal((await platformNewsMember(req(fields,"https://other.invalid"),db,true)).status,403);
 assert.equal(writes.length,0);
 assert.match(await (await platformNewsMember(req(),db,true)).text(),/No game – Platform news/);
 const result=await platformNewsMember(req(fields),db,true);
 assert.equal(result.status,303);
 assert.match(result.headers.get("location"),/^\/news\?article=[a-f0-9-]{36}$/);
 assert.equal(writes.length,1);
 assert.match(writes[0].sql,/INSERT INTO platform_news/);
 assert.equal(writes[0].args[1],fields.title);
 assert.equal(writes[0].args[2],fields.body);
});
