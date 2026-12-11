import test from "node:test";
import assert from "node:assert/strict";
import {neonConnectionConfig,createNeonUpstream} from "../server/neon-runtime.mjs";
import {createGateway} from "../netlify/functions/site.mjs";
const dev="ep-flat-cake-bh4l03wk.c-10.eu-central-1.aws.neon.tech";
const prod="ep-square-hall-bhib0clw.c-10.eu-central-1.aws.neon.tech";
const key="a".repeat(64),password="b".repeat(48),commit="c".repeat(40);
const env={BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:password,BGR_ADMIN_EMAIL:"administrator@example.com",BGR_RELEASE_COMMIT:commit};
const origin="https://www.browsergameradar.com";
const uri=host=>"postgresql://test:synthetic@"+host+"/neondb?sslmode=disable";
const pool={query:async()=>({command:"SELECT",rowCount:1,rows:[{n:"1"}],fields:[{name:"n",dataTypeID:20}]}),connect:async()=>{throw Error("unexpected connection")}};
test("Neon connection is pinned to the correct environment and strict TLS",()=>{
 const c=neonConnectionConfig(uri(dev),"development");assert.equal(c.host,dev);assert.equal(c.ssl.rejectUnauthorized,true);
 assert.equal(neonConnectionConfig(uri(prod),"production").host,prod);
 assert.throws(()=>neonConnectionConfig(uri(prod),"development"),/selected environment/);
 assert.throws(()=>neonConnectionConfig(uri(dev),"production"),/selected environment/);
 for(const raw of [uri("example.com"),uri(dev+".evil.invalid"),uri(dev).replace("/neondb","/other"),uri(dev).replace(":synthetic@",":****@"),"bad"])assert.throws(()=>neonConnectionConfig(raw,"development"));
});
test("shared bridge calls backend directly, passes converted DB and release stamp",async()=>{
 let called=0;
 const provider=async()=>{throw Error("external provider disabled");};
 const upstream=createNeonUpstream({pool,env,providerFetch:provider,backendFetch:async(request,config,send,demo)=>{
  called++;assert.equal(new URL(request.url).pathname,"/games");assert.equal(config.BGR_GATEWAY_KEY,key);assert.equal(config.BGR_OWNER_PASSWORD,undefined);assert.equal(config.BGR_NEON_DATABASE_URL,undefined);assert.equal(send,provider);assert.equal(demo,false);
  assert.equal(await config.DB.prepare("SELECT date('now') AS n").first("n"),1);
  return new Response("direct");
 }});
 const gateway=createGateway(env,upstream);
 const result=await gateway(new Request(origin+"/games"));assert.equal(await result.text(),"direct");assert.equal(result.headers.get("x-bgr-backend-release"),commit);assert.equal(result.headers.get("x-bgr-gateway-release"),commit);assert.equal(called,1);
 await assert.rejects(upstream("https://example.com/games"),/Unexpected backend target/);
});
test("gateway security and POST body forwarding survive in-process transport",async()=>{
 let called=0;
 const upstream=createNeonUpstream({pool,env,backendFetch:async(request)=>{
  called++;assert.equal(request.headers.get("x-bgr-owner"),"0");assert.equal(request.headers.get("x-bgr-gateway-key"),key);
  assert.equal((await request.formData()).get("game"),"test-game");return new Response("ok");
 }});
 const gateway=createGateway(env,upstream);
 const post=(path,source)=>new Request(origin+path,{method:"POST",headers:{origin:source,"x-bgr-owner":"1"},body:new URLSearchParams({game:"test-game"})});
 assert.equal((await gateway(post("/game/vote","https://evil.invalid"))).status,403);
 assert.equal((await gateway(new Request(origin+"/review-admin",{headers:{"x-bgr-owner":"1"}}))).status,303);
 assert.equal((await gateway(new Request(origin+"/internal/credential-preflight"))).status,404);
 assert.equal(called,0);
 assert.equal((await gateway(post("/game/vote",origin))).status,200);assert.equal(called,1);
});
