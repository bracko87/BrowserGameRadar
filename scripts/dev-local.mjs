// Production-like local development. Never uses the production database or real email.
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, relative, isAbsolute, extname, join } from "node:path";
import { Readable } from "node:stream";
import { createGateway } from "../netlify/functions/site.mjs";
import { homepagePreview } from "./homepage-preview.mjs";
import { demoSeedSql, demoPassword } from "./dev-local-seed.mjs";
import { readLocalAdmin } from "./local-admin.mjs";
import { startLocalMonitor } from "./local-monitor.mjs";
let monitor;

const root=resolve(import.meta.dirname,"..");
process.chdir(root);
const port=8787;
const localOrigin="http://127.0.0.1:"+port;
const syntheticOrigin="https://browsergameradar.netlify.app";
const apiOrigin="https://api.browsergameradar.com";
const reviewMode=process.argv.includes("--review");
const neonMode=process.argv.includes("--neon")||reviewMode;
const key=neonMode?randomBytes(32).toString("hex"):"a".repeat(64);
const savedAdmin=await readLocalAdmin(root);
const {email:ownerEmail,password:ownerPassword}=savedAdmin??{email:"administrator@example.com",password:"b".repeat(48)};
const state=resolve(".wrangler/full-local");
const config=resolve("wrangler.jsonc");
const publicDir=resolve("public");
const allowedHosts=new Set(["127.0.0.1:"+port,"localhost:"+port]);
const contentTypes={".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".ico":"image/x-icon",".txt":"text/plain; charset=utf-8",".woff2":"font/woff2"};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let runtime;
if(neonMode){
 console.log(reviewMode?"Starting isolated Neon REVIEW snapshot (NOT production). No Cloudflare, no real mail, no demo seed.":"Starting writable Neon DEVELOPMENT only. No Cloudflare, no real provider mail, no demo seed.");
 try{
  const {startNeonLocal}=await import("./neon-local-runtime.mjs");
  runtime=await startNeonLocal({key,ownerEmail,ownerPassword,syntheticOrigin,localOrigin,reviewMode});
 }catch(error){
  console.error("Neon local startup failed ("+String(error.code??error.name??"error").replace(/[^a-zA-Z0-9_-]/g,"")+")");
  process.exit(1);
 }
}else{
for(const name of Object.keys(process.env))if(/^(CLOUDFLARE_|CF_|WRANGLER_)/i.test(name))delete process.env[name];
process.env.XDG_CONFIG_HOME=join(state,"config");
process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV="false";
process.env.WRANGLER_SEND_METRICS="false";

await mkdir(state,{recursive:true});
function d1(...args){
  execFileSync(process.execPath,[resolve("node_modules/wrangler/bin/wrangler.js"),"d1",...args,"--config",config,"--local","--persist-to",state],{stdio:["ignore","inherit","inherit"],timeout:120000});
}
console.log("Initializing isolated local D1 database (no production access)...");
d1("migrations","apply","DB");
d1("execute","DB","--file","imports/current-catalogue.sql");
d1("execute","DB","--command",demoSeedSql());

const {unstable_dev}=await import("wrangler");
const worker=await unstable_dev("test/support/community-backend-worker.ts",{
  config,ip:"127.0.0.1",port:0,local:true,persistTo:state,inspect:false,envFiles:[],
  vars:{PUBLIC_PREVIEW:"disabled",SUBMISSIONS_PILOT:"disabled",ACCOUNTS_PILOT:"disabled",LOCAL_REVIEW_ADMIN_KEY:"disabled"},
  experimental:{disableDevRegistry:true,disableExperimentalWarning:true,watch:false},
});
const backend="http://127.0.0.1:"+worker.port;
runtime={env:{BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:ownerPassword,BGR_ADMIN_EMAIL:ownerEmail,BGR_PREVIEW_ORIGIN:syntheticOrigin,BGR_VISITOR_ANALYTICS:"enabled"},upstream:(url,options)=>{
  const u=new URL(url);
  if(u.origin!==apiOrigin)throw new Error("Local gateway refused external upstream");
  return fetch(backend+u.pathname+u.search,options);
},readMail:async()=>{
 const response=await fetch(backend+"/__test-mail",{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error("Local mail inbox unavailable");
 return response.json();
},stop:()=>worker.stop()};

}
const gateway=createGateway(runtime.env,runtime.upstream,undefined,false);

const localCookiePrefix=reviewMode?"bgr-review-":neonMode?"bgr-neon-":"bgr-dev-";
const localCookiePattern=new RegExp("^"+localCookiePrefix+"(user|owner|visitor|analytics|ballot)=");
function localCookies(value){
 return value.split(";").map(s=>s.trim()).filter(s=>localCookiePattern.test(s)).map(s=>"__Host-bgr-"+s.slice(localCookiePrefix.length)).join("; ");
}
function plain(message,status=200){return new Response(message,{status,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow","x-content-type-options":"nosniff","x-frame-options":"DENY"}});}
async function staticFile(path){
  let name;
  try{name=decodeURIComponent(path);}catch{return null;}
  if(name.includes("\\")||name.includes("\0")||name.split("/").some(part=>part===".."||part.startsWith(".")||part.startsWith("_")))return null;
  const type=contentTypes[extname(name).toLowerCase()];
  if(!type)return null;
  const file=resolve(publicDir,"."+name), rel=relative(publicDir,file);
  if(!rel||rel.startsWith("..")||isAbsolute(rel))return null;
  try{if(!(await stat(file)).isFile())return null;return new Response(await readFile(file),{headers:{"content-type":type,"cache-control":"no-store","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow"}});}
  catch(e){if(e.code==="ENOENT"||e.code==="ENOTDIR")return null;throw e;}
}
async function inbox(origin){
  let items;try{items=await runtime.readMail();}catch{return plain("Local mail inbox unavailable",503);}
  const messages=items.slice().reverse().map(m=>{
    const body=String(m.text??"").replaceAll(syntheticOrigin,origin).replaceAll("https://www.browsergameradar.com",origin);
    const token=body.match(/\/account\/confirm\?token=([a-f0-9]{64})/);
    const action=token?'<p><a href="/account/confirm?token='+token[1]+'">Open local verification / recovery link</a></p>':"";
    return "<article><h2>"+escape(m.subject)+"</h2><p>To: "+escape((m.to??[]).join(", "))+"</p><pre>"+escape(body)+"</pre>"+action+"</article>";
  }).join("<hr>");
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>Local test mail</title><link rel="stylesheet" href="/styles.css"><main class="wrap interior"><h1>Local test mail</h1><p>No real emails are sent. Messages disappear when the local backend stops.</p><p><a href="/__dev-mail">Refresh inbox</a> · <a href="/register">Register</a> · <a href="/login">Sign in</a></p>'+(messages||"<p>No messages yet.</p>")+'</main></html>',{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow","x-frame-options":"DENY","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
async function handle(req){
  if(!allowedHosts.has(req.headers.host))return plain("Local host required",421);
  const origin="http://"+req.headers.host;
  if(!req.url?.startsWith("/")||req.url.startsWith("//")||req.url.includes("\\"))return plain("Invalid request",400);
  const url=new URL(req.url,origin);
  if(url.origin!==origin)return plain("Invalid request",400);
  if(!["GET","HEAD","POST"].includes(req.method))return plain("Method not allowed",405);
  if(url.pathname==="/stripe-advertising-webhook"&&req.method==="POST"&&neonMode&&runtime.adWebhook){
    const headers=new Headers();
    for(const name of ["content-type","content-length","stripe-signature"])if(typeof req.headers[name]==="string")headers.set(name,req.headers[name]);
    return runtime.adWebhook(new Request(url,{method:"POST",headers,body:Readable.toWeb(req),duplex:"half"}));
  }
  if(req.method==="POST"&&req.headers.origin!==origin)return plain("Request blocked",403);
  if(url.pathname==="/__dev-mail"&&req.method==="GET")return inbox(origin);
  if(url.pathname==="/__homepage-preview.css"&&["GET","HEAD"].includes(req.method))return new Response(await readFile(new URL("./homepage-preview.css",import.meta.url)),{headers:{"content-type":"text/css; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow","x-content-type-options":"nosniff"}});
  if(url.pathname.startsWith("/__")||url.pathname.startsWith("/internal/"))return plain("Not found",404);
  if(req.method==="GET"||req.method==="HEAD"){
    const asset=await staticFile(url.pathname);
    if(asset)return asset;
  }
  const headers=new Headers();
  for(const name of ["accept","content-type","content-length","user-agent","purpose","sec-purpose"])if(typeof req.headers[name]==="string")headers.set(name,req.headers[name]);
  const cookies=localCookies(req.headers.cookie??"");
  if(cookies)headers.set("cookie",cookies);
  if(req.method==="POST")headers.set("origin",syntheticOrigin);
  const target=new URL(syntheticOrigin);target.pathname=url.pathname;target.search=url.search;
  const request=new Request(target,{method:req.method,headers,...(req.method==="POST"?{body:Readable.toWeb(req),duplex:"half"}:{})});
  const response=await gateway(request,{ip:neonMode?req.socket.remoteAddress:undefined});
  if(req.method==="GET"&&url.pathname==="/"&&url.searchParams.get("homepage-preview")==="1"&&response.status===200&&response.headers.get("content-type")?.startsWith("text/html")){
    const html=homepagePreview(await response.text());
    const h=new Headers(response.headers);h.delete("content-length");h.set("cache-control","no-store");
    return new Response(html,{status:response.status,headers:h});
  }
  if(req.method==="GET"&&url.pathname==="/review-admin"&&url.searchParams.get("section")==="monitoring"&&response.status===200&&response.headers.get("content-type")?.startsWith("text/html")){
    const html=await response.text();
    const h=new Headers(response.headers);h.delete("content-length");
    return new Response(html.replace("<!-- LOCAL_MONITOR_REPORT -->",monitor?.render()??"<p>Local monitor not started yet.</p>"),{status:response.status,headers:h});
  }
  return response;
}
const server=createServer(async(req,res)=>{
  // Local-only: finish reading the fetch body before writing HTTP headers.
  // Browser navigation can close the socket while the upstream fetch is still
  // active. Avoid converting that fetch body into a Node Readable that can
  // emit a late, unhandled timeout after the destination has been destroyed.
  const closed=()=>res.destroyed||res.writableEnded||res.socket?.destroyed;
  res.on("error",e=>{if(!closed())console.error("Local response failed:",e.message);});
  try{
    const response=await handle(req);
    let payload;
    if(req.method==="HEAD"||!response.body){
      if(response.body)await response.body.cancel();
    }else if(closed()){
      await response.body.cancel();
      return;
    }else{
      payload=Buffer.from(await response.arrayBuffer());
    }
    if(closed())return;
    const headers=new Headers(response.headers);
    const localSetCookies=headers.getSetCookie().filter(value=>/^__Host-bgr-(user|owner|visitor|analytics|ballot)=/.test(value)).map(value=>value.replace(/^__Host-bgr-/,localCookiePrefix).replace(/; Secure(?=;|$)/,""));
    headers.delete("set-cookie");
    if(payload)headers.set("content-length",String(payload.length));
    const outgoing=Object.fromEntries(headers);
    if(localSetCookies.length)outgoing["set-cookie"]=localSetCookies;
    res.writeHead(response.status,outgoing);
    res.end(payload);
  }catch(e){
    if(closed())return;
    console.error("Local request failed:",e.message);
    if(!res.headersSent)res.writeHead(e?.name==="TimeoutError"?504:500,{"content-type":"text/plain"});
    if(!closed())res.end("Local application error. Check CMD output.");
  }
});
let stopping=false;
async function stop(){
  if(stopping)return;stopping=true;
  monitor?.stop();
  server.close();server.closeAllConnections();
  const timer=setTimeout(()=>process.exit(1),10000);timer.unref();
  try{await runtime.stop();}finally{clearTimeout(timer);}
}
process.once("SIGINT",()=>{void stop();});
process.once("SIGTERM",()=>{void stop();});
try{
  await new Promise((ok,fail)=>{server.once("error",fail);server.listen(port,"127.0.0.1",ok);});
  for(const [path,needle] of [["/health",'"ok"'],["/","Browser"],["/games","Tennis Legacy"],["/login","Welcome back"],["/register","Create your account"],["/news","Submit News"],["/cross-promotion","Cross-Promotion Marketplace"],["/advertise","€9"],["/awards","Annual Game Awards"],["/vote/tennis-legacy-rise-to-glory","Vote for"]]){
    const response=await fetch(localOrigin+path,{signal:AbortSignal.timeout(15000)});
    if(!response.ok||!(await response.text()).includes(needle))throw new Error("Startup smoke check failed: "+path+" (HTTP "+response.status+")");
  }
  // Exercise the real loopback form and cookie forwarding, not a bypass.
  const login=await fetch(localOrigin+"/owner-login",{method:"POST",headers:{origin:localOrigin},body:new URLSearchParams({email:ownerEmail,password:ownerPassword}),redirect:"manual",signal:AbortSignal.timeout(15000)});
  const session=login.headers.getSetCookie().find(c=>c.startsWith(localCookiePrefix+"owner="))?.split(";")[0];
  if(login.status!==303||!session)throw Error("Local administrator login check failed. Run npm run admin:reset and restart.");
  const access=await fetch(localOrigin+"/review-admin",{headers:{cookie:session},redirect:"manual",signal:AbortSignal.timeout(15000)});
  if(access.status!==200)throw Error("Local administrator signed in but dashboard returned HTTP "+access.status+". Check backend errors; resetting the password will not fix a dashboard error.");
  await access.body?.cancel();
  if(!neonMode)monitor=startLocalMonitor();
  console.log("Local administrator login and dashboard checks passed.");
  console.log("Local full-stack smoke checks passed: health, homepage, games, login, registration, news, partnerships, advertising, awards and vote page.");
  console.log("Website: "+localOrigin);
  console.log(neonMode?"Background local monitor disabled to conserve Neon free-tier compute.":"Monitoring (every five minutes, local only): "+localOrigin+"/review-admin?section=monitoring");
  console.log("Test email inbox: "+localOrigin+"/__dev-mail");
  console.log("Local admin: "+localOrigin+"/owner-login ("+ownerEmail+")");
  console.log(savedAdmin?"Using your saved local password. Reset with npm run admin:reset.":"Default local password: "+"b".repeat(48)+" (change it using npm run admin:reset).");
  if(!neonMode)console.log("Local demo users: demo-developer / demo-partner / demo-player; initial password: "+demoPassword);
  console.log(reviewMode?"NEON REVIEW READY – isolated production snapshot only. Use synthetic test accounts; actual writes affect only the review snapshot. Ctrl+C stops the server.":neonMode?"NEON LOCAL READY – development database only. Use synthetic test accounts; actual writes affect development. Ctrl+C stops the server.":"Use test accounts only. No live database or email provider is connected. Ctrl+C stops the local server.");
}catch(e){console.error(e.message);await stop();process.exitCode=1;}
