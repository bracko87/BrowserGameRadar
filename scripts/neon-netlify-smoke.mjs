// Real Node/Netlify gateway -> shared backend -> Neon development.
 // Read-only session; synthetic provider credentials; no real outbound provider calls.
import assert from "node:assert/strict";
import pg from "pg";
import {build} from "esbuild";
import {connectionFromClipboard} from "./neon-import-d1.mjs";
import {createGateway} from "../netlify/functions/site.mjs";
import {createNeonUpstream} from "../server/neon-runtime.mjs";
let client,connected=false,stage="configuration";
try{
 const config=await connectionFromClipboard();
 stage="function bundle";
 await build({entryPoints:["netlify/functions/site.mjs","netlify/functions/daily-points.mjs"],outdir:"dist/neon-smoke-bundle",bundle:true,platform:"node",target:"node24",format:"esm",packages:"external",write:false,logLevel:"silent"});
 console.log("PASS: Netlify website and scheduled function dependency graphs bundle");
 const bundle=await build({entryPoints:["src/netlify-backend.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
 const {backendFetch}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
 client=new pg.Client({...config,statement_timeout:18000});
 await client.connect();connected=true;
 await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
 assert.equal((await client.query("SHOW default_transaction_read_only")).rows[0].default_transaction_read_only,"on");
 const env={BGR_GATEWAY_KEY:"a".repeat(64),BGR_OWNER_PASSWORD:"b".repeat(48),BGR_ADMIN_EMAIL:"administrator@example.com",BGR_PUBLIC_INTAKE:"enabled",BGR_ACCOUNTS_LIVE:"enabled",BGR_RESEND_API_KEY:"re_synthetic",BGR_MAIL_FROM:"sender@example.com",BGR_RELEASE_COMMIT:"c".repeat(40)};
 let providerCalls=0;
 const providerFetch=async()=>{providerCalls++;throw Error("External provider blocked in smoke test");};
 // Serialize each query on the one read-only connection; all test routes are sequential.
 let tail=Promise.resolve();
 const query=(...args)=>{const next=tail.then(()=>client.query(...args));tail=next.catch(()=>{});return next;};
 const pool={query,connect:async()=>({query,release(){}})};
 const gateway=createGateway(env,createNeonUpstream({pool,env,backendFetch,providerFetch}));
 const origin="https://www.browsergameradar.com";
 const get=(path,headers={})=>gateway(new Request(origin+path,{headers}));
 const post=(path,body,source=origin,headers={})=>gateway(new Request(origin+path,{method:"POST",headers:{origin:source,...headers},body:new URLSearchParams(body)}));
 const check=async(path,expected=200,needle="",headers={})=>{
  stage=path;const response=await get(path,headers);
  if(response.status!==expected){await response.body?.cancel();throw Error("HTTP "+response.status+" expected "+expected);}
  const body=await response.text();if(needle)assert.ok(body.includes(needle),"Expected page marker missing");
  if(expected===200){assert.equal(response.headers.get("x-bgr-backend-release"),env.BGR_RELEASE_COMMIT);assert.equal(response.headers.get("x-bgr-gateway-release"),env.BGR_RELEASE_COMMIT);}
  console.log("PASS: "+path+" (HTTP "+expected+")");
 };
 await check("/health",200,'"status":"ok"');
 await check("/games",200,"Tennis Legacy");
 await check("/games?q=tennis&platform=browser",200,"Tennis Legacy");
 await check("/games/tennis-legacy-rise-to-glory",200,"Tennis Legacy");
 await check("/categories");
 for(const period of ["daily","weekly","monthly","annual","all-time","category","winners"])await check("/rankings?period="+period+"&category=sports");
 await check("/news");await check("/cross-promotion");await check("/advertise");await check("/awards");
 await check("/vote/tennis-legacy-rise-to-glory");await check("/login");await check("/register");await check("/submit");
 stage="security";
 assert.equal((await get("/review-admin",{"x-bgr-owner":"1"})).status,303);
 assert.equal((await get("/internal/credential-preflight")).status,404);
 assert.equal((await post("/game/vote",{game:"tennis-legacy-rise-to-glory"},"https://invalid.example")).status,403);
 const unsignedVote=await post("/game/vote",{game:"tennis-legacy-rise-to-glory"},origin,{accept:"application/json"});
 assert.equal(unsignedVote.status,401);
 console.log("PASS: cross-origin, spoofed owner and unauthorized voting protections");
 stage="owner login";
 const login=await post("/owner-login",{email:env.BGR_ADMIN_EMAIL,password:env.BGR_OWNER_PASSWORD});
 assert.equal(login.status,303);
 const cookie=login.headers.getSetCookie().find(c=>c.startsWith("__Host-bgr-owner="))?.split(";")[0];
 assert.ok(cookie);
 for(const path of ["/review-admin","/review-admin?section=games","/review-admin?section=monitoring","/review-admin?section=news","/review-admin?section=reviews","/review-admin?section=promotion","/review-admin?section=ads","/review-admin?section=awards"])await check(path,200,"",{cookie});
 assert.equal(providerCalls,0);
 console.log("NETLIFY NEON SMOKE PASS – direct backend, read-only development; no external provider calls.");
}catch(e){
 console.error("NETLIFY NEON SMOKE FAILED at "+stage+" ("+String(e.code??(/^HTTP \d+ expected \d+$/.test(e.message??"")?e.message:e.name??"error")).replace(/[^a-zA-Z0-9 _-]/g,"").slice(0,100)+")");
 process.exitCode=1;
}finally{if(connected)await client.end();}
