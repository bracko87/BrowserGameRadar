import test from "node:test";
import assert from "node:assert/strict";
import {createGateway} from "../netlify/functions/site.mjs";
const origin="https://www.browsergameradar.com", preview="https://bgr-staging.netlify.app";
const key="a".repeat(64),password="b".repeat(48);
const env={BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:password,BGR_ADMIN_EMAIL:"administrator@example.com",BGR_PREVIEW_ORIGIN:preview};
const req=(path,options={},host=origin)=>new Request(host+path,options);
const post=(path,data,cookie="",host=origin,source=host)=>req(path,{method:"POST",headers:{origin:source,cookie},body:new URLSearchParams(data)},host);
test("owner gateway denies unauthorized, spoofed, malformed and cross-origin access",async()=>{
 let calls=0;const gateway=createGateway(env,async()=>{calls++;return new Response("backend");});
 assert.equal((await gateway(req("/submit"))).status,200);
 assert.equal((await gateway(req("/review-admin",{headers:{"x-bgr-owner":"1","x-bgr-gateway-key":key}}))).status,303);
 assert.equal((await gateway(post("/submit",{title:"guest"}))).status,200);
 assert.equal((await gateway(post("/owner-login",{password},"",origin,"https://other.invalid"))).status,403);
 assert.equal((await gateway(post("/owner-login",{password:"wrong"}))).status,401);
 assert.equal((await gateway(req("/submit",{}, "https://unapproved.netlify.app"))).status,421);
 assert.equal((await createGateway({})(req("/submit"))).status,503);
 assert.equal(calls,2);
});
test("normal owner login, session, forwarded form and logout",async()=>{
 let now=1000000;const calls=[];
 const gateway=createGateway(env,async(url,options)=>{
   calls.push({url,options});
   return new Response("saved",{status:options.method==="POST"?201:200,headers:{"set-cookie":"upstream=not-allowed"}});
 },()=>now);
 const login=await gateway(post("/owner-login",{email:"administrator@example.com",password,next:"/submit"},"",preview));
 assert.equal(login.status,303);assert.equal(login.headers.get("location"),"/submit");
 const setCookie=login.headers.get("set-cookie");
 assert.match(setCookie,/Secure; HttpOnly; SameSite=Strict/);
 const session=setCookie.split(";")[0];
 const response=await gateway(req("/submit",{headers:{cookie:session}},preview));
 assert.equal(response.status,200);assert.equal(response.headers.get("set-cookie"),null);
 assert.equal(calls[0].url,"https://api.browsergameradar.com/submit");
 assert.equal(calls[0].options.headers.get("x-bgr-owner"),"1");
 assert.equal(calls[0].options.headers.get("x-bgr-gateway-key"),key);
 assert.equal(calls[0].options.headers.get("cookie"),null);
 assert.equal((await gateway(post("/submit",{email:"owner@example.com"},session,preview))).status,201);
 assert.equal(calls[1].options.headers.get("origin"),origin);
 assert.match(new TextDecoder().decode(calls[1].options.body),/owner%40example.com/);
 assert.equal((await gateway(post("/review-admin",{action:"publish"},session,preview,"https://other.invalid"))).status,403);
 const invalid=await gateway(req("/review-admin",{headers:{cookie:session+"0"}},preview));assert.equal(invalid.status,303);
 const logout=await gateway(post("/owner-logout",{},session,preview));assert.match(logout.headers.get("set-cookie"),/Max-Age=0/);
 now+=8*60*60+1;
 assert.equal((await gateway(req("/review-admin",{headers:{cookie:session}},preview))).status,303);
 assert.equal((await gateway(req("/games",{},preview))).status,200);
 assert.equal(calls.at(-1).options.headers.get("x-bgr-owner"),"0");
});

test("legacy hosting retains its assets binding while Netlify backend stays asset-free", async()=>{
 const {readFile}=await import("node:fs/promises");
 const config=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 assert.deepEqual(config.env.production.assets,{"directory":"./public","binding":"ASSETS","run_worker_first":true});
 assert.equal(config.env.netlify_backend.assets,undefined);
 assert.deepEqual(config.env.netlify_backend.triggers.crons,["5 0 * * *"]);
 assert.equal(config.triggers,undefined);
 assert.equal(config.env.production.triggers,undefined);
 assert.equal(config.env.production.d1_databases[0].database_id,config.env.netlify_backend.d1_databases[0].database_id);
});

test("canonical-only gateway redirects known aliases without calling backend or forwarding POST",async()=>{
 let calls=0;
 const gateway=createGateway({BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:password},async()=>{calls++;return new Response("backend");});
 for(const host of ["https://browsergameradar.netlify.app","https://browsergameradar.com"]){
  const response=await gateway(req("/games?q=tennis",{},host));
  assert.equal(response.status,301);assert.equal(response.headers.get("location"),origin+"/games?q=tennis");
  assert.equal((await gateway(req("/submit",{method:"HEAD"},host))).status,301);
  assert.equal((await gateway(post("/submit",{title:"guest"},"",host))).status,405);
 }
 assert.equal(calls,0);
 assert.equal((await gateway(req("/games"))).status,200);assert.equal(calls,1);
});

test("browser form pages retain origin without leaking verification token paths",async()=>{
 const gateway=createGateway(env,async()=>new Response("<form method=post></form>",{headers:{"Content-Type":"text/html","Referrer-Policy":"no-referrer"}}));
 for(const path of ["/submit","/verify-submission?token="+"c".repeat(64),"/owner-login"]){
  const response=await gateway(req(path));
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Referrer-Policy"),"strict-origin");
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
 }
 assert.equal((await gateway(post("/submit",{title:"guest"}))).status,200);
 for(const path of ["/submit","/verify-submission","/owner-login","/review-admin","/owner-logout"]){
  assert.equal((await gateway(post(path,{},"",origin,"null"))).status,403);
  assert.equal((await gateway(post(path,{},"",origin,"https://other.invalid"))).status,403);
  assert.equal((await gateway(req(path,{method:"POST",body:new URLSearchParams()}))).status,403);
 }
});

test("configured administrator email is required with password",async()=>{
 const gateway=createGateway({...env,BGR_ADMIN_EMAIL:"administrator@example.com"},async()=>new Response("backend"));
 assert.match(await (await gateway(req("/owner-login"))).text(),/Administrator email/);
 assert.equal((await gateway(post("/owner-login",{password}))).status,401);
 assert.equal((await gateway(post("/owner-login",{email:"other@example.com",password}))).status,401);
 const login=await gateway(post("/owner-login",{email:"administrator@example.com",password}));assert.equal(login.status,303);
 assert.equal((await gateway(req("/admin-media/"+"a".repeat(36)))).status,303);
 assert.equal((await gateway(req("/admin-media/"+"a".repeat(36),{headers:{cookie:login.headers.get("set-cookie").split(";")[0]}}))).status,200);
});

test("user sessions are narrowly forwarded and cannot impersonate owner",async()=>{
 const token="c".repeat(64),session="__Host-bgr-user="+token;
 const calls=[];
 const gateway=createGateway(env,async(url,options)=>{
  calls.push({url,headers:options.headers});
  return new Response(null,{status:303,headers:{Location:"/account","Set-Cookie":session+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800"}});
 });
 const confirm=await gateway(post("/account/confirm",{token}));
 assert.equal(confirm.status,303);
 assert.match(confirm.headers.get("set-cookie"),/^__Host-bgr-user=/);
 const profile=await gateway(req("/games",{headers:{cookie:session+"; unrelated=secret","x-bgr-owner":"1"}}));
 assert.equal(profile.headers.get("set-cookie"),null);
 assert.equal(calls.at(-1).headers.get("cookie"),session);
 assert.equal(calls.at(-1).headers.get("x-bgr-owner"),"0");
 assert.equal((await gateway(req("/review-admin",{headers:{cookie:session}}))).status,303);
 assert.equal((await gateway(post("/internal/admin-email-check",{}))).status,404);
});

test("public clients cannot supply precomputed password digests or access credential preflight",async()=>{
 let calls=0;
 const gateway=createGateway(env,async()=>{calls++;return new Response("unexpected");});
 for(const path of ["/login","/account/confirm"]){
  const res=await gateway(post(path,{password_digest:"a".repeat(64),password_salt:"b".repeat(32)}));
  assert.equal(res.status,400);
 }
 assert.equal((await gateway(post("/internal/credential-preflight",{}))).status,404);
 assert.equal(calls,0);
});


test("production visitor tracking is off; legacy analytics cookie expires",async()=>{
 const calls=[];
 const gateway=createGateway(env,async(url,options)=>{
  calls.push(options.headers);
  return new Response("<html>home</html>",{headers:{"content-type":"text/html; charset=utf-8"}});
 });
 const first=await gateway(req("/",{headers:{accept:"text/html","x-bgr-visitor-key":"a".repeat(64)}}));
 assert.equal(first.status,200);
 assert.equal(first.headers.get("set-cookie"),null);
 assert.equal(calls[0].has("x-bgr-visitor-key"),false);
 const old=await gateway(req("/",{headers:{accept:"text/html",cookie:"__Host-bgr-visitor=old; __Host-bgr-user="+"b".repeat(64)}}));
 assert.match(old.headers.get("set-cookie"),/^__Host-bgr-visitor=;.*Max-Age=0$/);
 assert.equal(calls[1].has("x-bgr-visitor-key"),false);
 assert.equal(calls[1].get("cookie"),"__Host-bgr-user="+"b".repeat(64));
});

test("owner-selected passphrase and session rotation",async()=>{
 const passphrase=["synthetic","orchard","trail","42!"].join(" ");
 const configured={...env,BGR_OWNER_PASSWORD:passphrase};
 const gateway=createGateway(configured,async()=>new Response("backend"));
 assert.equal((await gateway(req("/owner-login"))).status,200);
 assert.equal((await gateway(post("/owner-login",{email:"other@example.com",password:passphrase}))).status,401);
 const login=await gateway(post("/owner-login",{email:"administrator@example.com",password:passphrase}));
 assert.equal(login.status,303);
 const session=login.headers.get("set-cookie").split(";")[0];
 assert.equal((await gateway(req("/review-admin",{headers:{cookie:session}}))).status,200);
 const rotated=createGateway({...configured,BGR_OWNER_PASSWORD:passphrase+" changed"},async()=>new Response("backend"));
 assert.equal((await rotated(req("/review-admin",{headers:{cookie:session}}))).status,303);
 const weak=createGateway({...configured,BGR_OWNER_PASSWORD:"short"},async()=>new Response("backend"));
 assert.equal((await weak(req("/owner-login"))).status,503);
});

test("optional production visitor analytics counts only consenting browsers and permits withdrawal",async()=>{
 const calls=[],gateway=createGateway({...env,BGR_VISITOR_ANALYTICS:"enabled"},async(url,options)=>{
  calls.push(options.headers);
  return new Response('<html><footer class="site-footer"></footer></html>',{headers:{"content-type":"text/html; charset=utf-8"}});
 });
 const accept={accept:"text/html","user-agent":"Mozilla/5.0"};
 const first=await gateway(req("/",{headers:accept}));
 assert.equal(first.headers.get("set-cookie"),null);
 const homeHtml=await first.text();
 assert.doesNotMatch(homeHtml,/Allow statistics/);
 assert.match(homeHtml,/data-bgr-analytics-consent="no"/);
 const privacy=await gateway(req("/privacy",{headers:accept}));
 assert.match(await privacy.text(),/id="visitor-statistics"[\s\S]*Allow statistics/);
 assert.equal(calls.at(-1).has("x-bgr-visitor-key"),false);
 const opt=await gateway(post("/privacy/analytics",{choice:"yes"}));
 assert.equal(opt.status,303);
 assert.equal(opt.headers.get("location"),"/privacy#visitor-statistics");
 const consent=opt.headers.get("set-cookie").split(";")[0];
 assert.equal(consent,"__Host-bgr-analytics=yes");
 const counted=await gateway(req("/",{headers:{...accept,cookie:consent}}));
 assert.match(counted.headers.get("set-cookie"),/^__Host-bgr-visitor=/);
 assert.equal(calls.at(-1).get("x-bgr-analytics-consent"),"yes");
 assert.match(calls.at(-1).get("x-bgr-visitor-key"),/^[a-f0-9]{64}$/);
 const visitor=counted.headers.get("set-cookie").split(";")[0],previous=calls.at(-1).get("x-bgr-visitor-key");
 await gateway(req("/games",{headers:{...accept,cookie:consent+"; "+visitor}}));
 assert.equal(calls.at(-1).get("x-bgr-visitor-key"),previous);
 await gateway(req("/",{headers:{...accept,"user-agent":"ExampleBot",cookie:consent}}));
 assert.equal(calls.at(-1).has("x-bgr-visitor-key"),false);
 const withdrawn=await gateway(post("/privacy/analytics",{choice:"no"},consent));
 assert.equal(withdrawn.status,303);
 assert.match(withdrawn.headers.get("set-cookie"),/__Host-bgr-analytics=no/);
 assert.match(withdrawn.headers.get("set-cookie"),/__Host-bgr-visitor=;.*Max-Age=0/);
 assert.equal((await gateway(post("/privacy/analytics",{choice:"yes"},"",origin,"https://other.invalid"))).status,403);
});


test("outbound clicks require consent, signed daily cookie and ordinary browser request",async()=>{
 const calls=[],gateway=createGateway({...env,BGR_VISITOR_ANALYTICS:"enabled"},async(url,options)=>{
  calls.push({url,headers:options.headers});
  return options.method==="POST"?new Response(null,{status:204}):new Response('<html><footer class="site-footer"></footer></html>',{headers:{"content-type":"text/html"}});
 });
 const accept={accept:"text/html","user-agent":"Mozilla/5.0"};
 const consent="__Host-bgr-analytics=yes";
 const click=(cookie="",agent="Mozilla/5.0",source=origin)=>gateway(req("/game/visit",{method:"POST",headers:{origin:source,cookie,"user-agent":agent,"x-bgr-outbound-key":"f".repeat(64)},body:new URLSearchParams({game:"tennis-legacy-rise-to-glory"})}));
 const page=await gateway(req("/",{headers:{...accept,cookie:consent}}));
 const visitor=page.headers.get("set-cookie").split(";")[0];
 assert.equal((await click(visitor)).status,204);
 assert.equal((await click(consent)).status,204);
 assert.equal((await click(consent+"; "+visitor,"BGR-local-qa")).status,204);
 assert.equal((await click(consent+"; "+visitor,"Mozilla/5.0","https://other.invalid")).status,403);
 assert.equal(calls.length,1);
 assert.equal((await gateway(req("/game/visit"))).status,405);
 assert.equal((await click(consent+"; "+visitor)).status,204);
 const first=calls.at(-1).headers.get("x-bgr-outbound-key");
 assert.match(first,/^[a-f0-9]{64}$/);assert.notEqual(first,"f".repeat(64));
 assert.equal(calls.at(-1).headers.get("x-bgr-analytics-consent"),"yes");
 assert.equal((await click(consent+"; "+visitor)).status,204);
 assert.equal(calls.at(-1).headers.get("x-bgr-outbound-key"),first);
 assert.equal(calls.length,3);
});


test("administrator configuration error is distinct from ordinary member access",async()=>{
 for(const bad of [undefined,"short"," leading-spaces-are-invalid","trailing-newline-is-invalid\n"]){
  const gateway=createGateway({...env,BGR_OWNER_PASSWORD:bad},async()=>new Response("public page"));
  const owner=await gateway(req("/owner-login"));
  assert.equal(owner.status,503);
  assert.match(await owner.text(),/Owner login is not configured/);
  assert.equal((await gateway(req("/"))).status,200);
 }
});
test("inline vote response is forwarded without navigation",async()=>{
 const gateway=createGateway(env,async(url,options)=>{
  assert.equal(new URL(url).pathname,"/game/vote");
  assert.equal(options.headers.get("accept"),"application/json");
  return Response.json({status:"accepted",message:"Thanks! Your vote has been counted."});
 });
 const result=await gateway(req("/game/vote",{method:"POST",headers:{origin,accept:"application/json",cookie:"__Host-bgr-user="+"c".repeat(64)},body:new URLSearchParams({game:"tennis-legacy-rise-to-glory",return:"/"})}));
 assert.equal(result.status,200);assert.equal(result.headers.get("location"),null);assert.equal((await result.json()).status,"accepted");
});

test("Google redirect and cookies are confined to the OAuth routes",async()=>{
 const state="a".repeat(64),session="b".repeat(64);
 const gateway=createGateway(env,async(url,options)=>{
  const path=new URL(url).pathname;
  if(path==="/auth/google/start")return new Response(null,{status:303,headers:{Location:"https://accounts.google.com/o/oauth2/v2/auth?state="+state,"Set-Cookie":"__Host-bgr-google="+state+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600"}});
  if(path==="/auth/google/callback"){assert.match(options.headers.get("cookie"),new RegExp(state));const headers=new Headers({"Content-Type":"text/html"});headers.append("Set-Cookie","__Host-bgr-user="+session+"; Path=/; Secure; HttpOnly; SameSite=Strict");headers.append("Set-Cookie","__Host-bgr-google=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0");return new Response("Continue",{headers});}
  return new Response(null,{status:303,headers:{Location:"https://accounts.google.com/o/oauth2/v2/auth"}});
 });
 const start=await gateway(post("/auth/google/start",{}));assert.equal(start.status,200);assert.equal(start.headers.get("location"),null);assert.match(start.headers.get("set-cookie"),/SameSite=Lax/);assert.match(start.headers.get("content-security-policy"),/form-action 'self'/);const startHtml=await start.text();assert.match(startHtml,/id="google-oauth-start"[^>]+href="https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);assert.match(startHtml,/src="\/google-oauth\.js"/);
 const cb=await gateway(req("/auth/google/callback",{headers:{cookie:"__Host-bgr-google="+state}}));assert.equal(cb.status,200);assert.equal(cb.headers.getSetCookie().length,2);
 assert.equal((await gateway(req("/games"))).status,502);
 assert.equal((await gateway(post("/auth/google/start",{},"",origin,"https://other.invalid"))).status,403);
});

test("aggregate homepage navigation counts repeat visits without tracking cookies",async()=>{
 const calls=[];const gateway=createGateway(env,async(url,options)=>{calls.push(options.headers);return new Response("home",{headers:{"content-type":"text/html"}})});
 const headers={accept:"text/html","user-agent":"Mozilla/5.0","sec-fetch-mode":"navigate"};
 for(let i=0;i<2;i++){const res=await gateway(req("/",{headers}));assert.equal(calls.at(-1).get("x-bgr-home-visit"),"1");assert.equal(res.headers.get("set-cookie"),null);}
 for(const [path,h] of [["/games",headers],["/",{...headers,"user-agent":"Googlebot"}],["/",{...headers,purpose:"prefetch"}],["/",{...headers,"sec-fetch-mode":"cors"}],["/",{accept:"text/html","x-bgr-home-visit":"1"}]]){await gateway(req(path,{headers:h}));assert.equal(calls.at(-1).has("x-bgr-home-visit"),false);}
});

test("homepage outage fallback preserves HTTP failure and private cache policy",async()=>{
 for(const upstream of [async()=>new Response("Backend temporarily unavailable",{status:503}),async()=>{throw Error("synthetic outage");}]){
  const gateway=createGateway(env,upstream);
  const response=await gateway(req("/"));
  assert.equal(response.status,503);
  assert.equal(response.headers.get("retry-after"),"300");
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert.match(await response.text(),/Browser Game Radar[\s\S]*Temporarily unavailable/);
  const other=await gateway(req("/games"));
  assert.equal(other.status,503);
 }
});

test("shared CDN caching is restricted to successful canonical published raster images",async()=>{
 const id="12345678-1234-1234-1234-123456789abc",path="/review-media/"+id;
 const make=(status=200,mime="image/png",extra={})=>createGateway(env,async()=>new Response(new Uint8Array([1,2,3]),{status,headers:{"Content-Type":mime,"Netlify-CDN-Cache-Control":"public, s-maxage=99999","CDN-Cache-Control":"public, s-maxage=99999","Netlify-Cache-Tag":"untrusted","Cache-Tag":"untrusted","Netlify-Cache-ID":"untrusted",...extra}}));
 const response=await make()(req(path));
 assert.equal(response.headers.get("Netlify-CDN-Cache-Control"),"public, durable, s-maxage=86400");
 assert.equal(response.headers.get("Cache-Control"),"private, no-store");
 assert.equal(response.headers.get("CDN-Cache-Control"),null);
 assert.equal(response.headers.get("Netlify-Cache-Tag"),"bgr-public-review-media,bgr-review-media-"+id);
 assert.equal(response.headers.get("Cache-Tag"),null);
 assert.equal(response.headers.get("Netlify-Cache-ID"),null);
 for(const [gateway,request] of [
  [make(),req("/ad-media/"+id)],
  [make(),req("/games")],
  [make(),req("/admin-media/"+id)],
  [make(),req(path+"?x=1")],
  [make(),req(path,{},preview)],
  [make(),req(path,{method:"HEAD"})],
  [make(404),req(path)],
  [make(503),req(path)],
  [make(200,"image/svg+xml"),req(path)],
  [make(200,"image/png",{"Set-Cookie":"private=1"}),req(path)]
 ]){
  const result=await gateway(request);
  assert.equal(result.headers.get("Netlify-CDN-Cache-Control"),null,request.url);
  assert.equal(result.headers.get("CDN-Cache-Control"),null,request.url);
  for(const name of ["Netlify-Cache-Tag","Cache-Tag","Netlify-Cache-ID"])assert.equal(result.headers.get(name),null,request.url);
  assert.equal(result.headers.get("Cache-Control"),"private, no-store");
 }
});

test("owner media purge runs only after successful canonical admin POST and preserves saved response on failure",async()=>{
 let status=303,purges=0,fail=false;
 const gateway=createGateway(env,async()=>new Response(null,{status,headers:{Location:"/review-admin?saved=1","X-Bgr-Removed-Media":"1551f4f1-6587-485b-b099-529f947790fe"}}),()=>1000000,false,async()=>{purges++;if(fail)throw Error("synthetic purge failure");});
 const login=await gateway(post("/owner-login",{email:"administrator@example.com",password}));
 const session=login.headers.get("set-cookie").split(";")[0];
 assert.equal((await gateway(post("/review-admin",{}))).status,401);
 assert.equal((await gateway(post("/review-admin",{},session,origin,"https://other.invalid"))).status,403);
 await gateway(req("/review-admin",{headers:{cookie:session}}));
 status=400;await gateway(post("/review-admin",{},session));
 status=503;await gateway(post("/review-admin",{},session));
 assert.equal(purges,0);
 status=303;assert.equal((await gateway(post("/review-admin",{},session))).status,303);
 assert.equal(purges,1);
 fail=true;const saved=await gateway(post("/review-admin",{},session));
 assert.equal(saved.status,303);assert.equal(saved.headers.get("location"),"/review-admin?saved=1");
 assert.equal(purges,2);
});

test("admin edits purge only removed image tags and never expose internal metadata",async()=>{
 const id="1551f4f1-6587-485b-b099-529f947790fe",calls=[];
 let removed=id;
 const gateway=createGateway(env,async()=>new Response(null,{status:303,headers:{Location:"/review-admin?saved=1",...(removed===null?{}:{"X-Bgr-Removed-Media":removed})}}),()=>1000000,false,async tags=>calls.push(tags));
 const login=await gateway(post("/owner-login",{email:"administrator@example.com",password}));
 const session=login.headers.get("set-cookie").split(";")[0];
 const edit=()=>gateway(post("/review-admin",{},session));
 assert.equal((await edit()).headers.get("X-Bgr-Removed-Media"),null);
 assert.deepEqual(calls, [["bgr-review-media-"+id]]);
 removed="";await edit();assert.equal(calls.length,1);
 removed=id+","+id;await edit();assert.deepEqual(calls[1],["bgr-review-media-"+id]);
 removed="invalid";await edit();assert.deepEqual(calls[2],["bgr-public-review-media"]);
 removed=null;await edit();assert.equal(calls.length,3);
});

test("successful media purge acknowledges exact queue records and failure retains them",async()=>{
 const id="1551f4f1-6587-485b-b099-529f947790fe",record="12345678-1234-4234-8234-123456789abc";
 const calls=[],acks=[];let fail=false,ackFail=false,metadata=record;
 const gateway=createGateway(env,async()=>new Response(null,{status:303,headers:{Location:"/review-admin?saved=1","X-Bgr-Removed-Media":id,"X-Bgr-Purge-Records":metadata}}),()=>1000000,false,async tags=>{calls.push(tags);if(fail)throw Error("synthetic purge failure");},async ids=>{if(ackFail)throw Error("synthetic acknowledgement failure");acks.push(ids);});
 const login=await gateway(post("/owner-login",{email:"administrator@example.com",password}));
 const session=login.headers.get("set-cookie").split(";")[0];
 const edit=()=>gateway(post("/review-admin",{},session));
 const result=await edit();
 assert.equal(result.status,303);
 assert.equal(result.headers.get("X-Bgr-Purge-Records"),null);
 assert.deepEqual(calls,[["bgr-review-media-"+id]]);
 assert.deepEqual(acks,[[record]]);
 fail=true;assert.equal((await edit()).status,303);assert.equal(acks.length,1);
 fail=false;ackFail=true;assert.equal((await edit()).status,303);assert.equal(acks.length,1);
 ackFail=false;metadata="invalid";assert.equal((await edit()).status,303);assert.equal(acks.length,1);
 metadata="";assert.equal((await edit()).status,303);assert.equal(acks.length,1);
});
