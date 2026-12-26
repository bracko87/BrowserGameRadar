import { buildRelease } from "../release-stamp.mjs";
import { createHmac, randomBytes, timingSafeEqual, pbkdf2 } from "node:crypto";

import { isIP } from "node:net";
import { promisify } from "node:util";
const derivePassword=promisify(pbkdf2);
const CANONICAL="https://www.browsergameradar.com";
const BACKEND="https://api.browsergameradar.com";
const COOKIE="__Host-bgr-owner";
const lifetime=8*60*60;
const maxBody=3*1024*1024;
const hash=(key,value)=>createHmac("sha256",key).update(value).digest("hex");
function equal(a,b){
 if(typeof a!=="string"||typeof b!=="string")return false;
 const x=Buffer.from(a),y=Buffer.from(b);
 return x.length===y.length&&timingSafeEqual(x,y);
}
function secure(response){
 const headers=new Headers(response.headers);
 headers.delete("X-Bgr-Removed-Media");
 headers.delete("X-Bgr-Purge-Records");
 headers.set("Cache-Control","private, no-store");
 headers.delete("Netlify-CDN-Cache-Control");
 headers.delete("CDN-Cache-Control");
 headers.delete("Netlify-Cache-Tag");
 headers.delete("Cache-Tag");
 headers.delete("Netlify-Cache-ID");
 // Native HTML form POSTs send Origin: null under no-referrer. Use only the
 // HTTPS origin, never the path/query (which may contain verification tokens).
 // Preserve the strict same-origin POST gate; do not allow null origins.
 headers.set("Referrer-Policy","strict-origin");
 headers.set("X-Robots-Tag","noindex, nofollow");
 headers.set("X-Content-Type-Options","nosniff");
 headers.set("X-Frame-Options","DENY");
 headers.delete("www-authenticate");
 return new Response(response.body,{status:response.status,headers});
}
const message=(text,status)=>new Response(text,{status,headers:{"Content-Type":"text/plain; charset=utf-8"}});
const redirect=(path,cookie)=>new Response(null,{status:303,headers:{Location:path,...(cookie?{"Set-Cookie":cookie}:{})}});
const nextPath=value=>value==="/submit"?"/submit":value==="/news/submit"?"/news/submit":value==="/review-admin"?"/review-admin":"/review-admin?section=overview";
const userCookie="__Host-bgr-user";
const userPost=new Set(["/auth/google/start","/register","/login","/forgot-password","/account/confirm","/logout","/developer/submit","/developer/edit","/developer/news","/account/notifications","/account/settings","/game/reaction","/game/review","/game/vote","/game/guest-vote","/game/visit","/privacy/analytics","/news/submit","/cross-promotion/manage","/cross-promotion/apply","/advertise/request"]);
const cookie=(value,age)=>COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
function validSession(request,password,now){
 const found=(request.headers.get("cookie")??"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+"="));
 if(found.length!==1)return false;
 const token=found[0].slice(COOKIE.length+1),parts=token.split(".");
 if(parts.length!==3||!/^\d{1,12}$/.test(parts[0])||!/^[a-f0-9]{32}$/.test(parts[1])||!/^[a-f0-9]{64}$/.test(parts[2]))return false;
 const expires=Number(parts[0]);
 return expires>now&&expires<=now+lifetime&&equal(parts[2],hash(password,"bgr-owner-session-v2:"+parts[0]+"."+parts[1]));
}
function loginPage(next,error="",status=200,emailRequired=false){
 // next is an allowlisted relative route and the error is a fixed message.
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Owner login | BrowserGameRadar</title><link rel="stylesheet" href="/styles.css"></head><body><header class="site-header"><div class="wrap header-inner"><a href="/">Browser Game Radar</a></div></header><main class="wrap interior admin-login"><h1>Administrator login</h1><p>Sign in to review and publish game submissions. Visitors do not need administrator access.</p><form method="post" action="/owner-login" class="card info-panel submission-preview"><input type="hidden" name="next" value="'+next+'">'+(emailRequired?'<label>Administrator email <input type="email" name="email" required maxlength="254" autocomplete="username"></label>':'')+'<label>Password <input type="password" name="password" required maxlength="256" autocomplete="current-password"></label>'+(error?'<p role="alert">'+error+'</p>':'')+'<button class="button primary" type="submit">Sign in</button></form><p><a href="/">Return to homepage</a></p></main></body></html>',{status,headers:{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
async function boundedBody(request,limit){
 const claimed=Number(request.headers.get("content-length")||0);
 if(claimed>limit)throw new Error("too-large");
 if(!request.body)return new Uint8Array();
 const reader=request.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw new Error("too-large");}chunks.push(value);}}
 finally{reader.releaseLock();}
 const body=new Uint8Array(total);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}return body;
}

export function createGateway(env=process.env,upstreamFetch=fetch,clock=()=>Math.floor(Date.now()/1000),localVisitorTesting=false,purgePublicMedia=async(tags)=>{const {purgeCache}=await import("@netlify/cache");await purgeCache({tags});},acknowledgePurges=async()=>{}){
 return async (request,context)=>{
  const url=new URL(request.url),path=url.pathname.replace(/\/+$/,"")||"/";
  // A single explicitly configured Netlify staging origin may access the same
  // protected beta before DNS cutover. No arbitrary deploy-preview origins.
  const allowed=[CANONICAL];
  if(env.BGR_PREVIEW_ORIGIN&&/^https:\/\/[a-z0-9-]+\.netlify\.app$/.test(env.BGR_PREVIEW_ORIGIN))allowed.push(env.BGR_PREVIEW_ORIGIN);
  if(!allowed.includes(url.origin)){
   if(["https://browsergameradar.netlify.app","https://browsergameradar.com"].includes(url.origin)){
    if(!["GET","HEAD"].includes(request.method))return secure(message("Open the official website before submitting.",405));
    const destination=new URL(CANONICAL);
    destination.pathname=url.pathname;destination.search=url.search;
    return secure(new Response(null,{status:301,headers:{Location:destination.href}}));
   }
   return secure(message("Use the configured BrowserGameRadar website.",421));
  }
  if(!["GET","HEAD","POST"].includes(request.method))return secure(message("Method not allowed",405));
  // Stripe is a server-to-server sender, not a browser form. Only this exact
  // canonical route bypasses the browser Origin gate; the backend verifies
  // Stripe's HMAC over the untouched raw request bytes before any DB access.
  if(path==="/stripe-advertising-webhook"){
   if(url.origin!==CANONICAL)return secure(message("Not found",404));
   if(request.method!=="POST")return secure(message("Method not allowed",405));
   if(env.BGR_AD_STRIPE_MODE!=="live"||!/^[a-f0-9]{64}$/.test(env.BGR_GATEWAY_KEY??""))return secure(message("Advertising payments unavailable",503));
   const signature=request.headers.get("stripe-signature");
   if(!signature||signature.length>4096)return secure(message("Invalid signature",400));
   let body;
   try{body=await boundedBody(request,256000);}catch{return secure(message("Webhook too large",413));}
   try{
    const response=await upstreamFetch(BACKEND+path,{method:"POST",headers:new Headers({"x-bgr-gateway-key":env.BGR_GATEWAY_KEY,"stripe-signature":signature,"content-type":"application/json"}),body,redirect:"manual",signal:AbortSignal.timeout(25000)});
    return secure(new Response(response.body,{status:response.status,headers:{"Content-Type":"text/plain; charset=utf-8"}}));
   }catch{return secure(message("Advertising payment reconciliation pending",503));}
  }
  if(request.method==="POST"&&request.headers.get("origin")!==url.origin)return secure(message("Request blocked.",403));
  const gatewayKey=env.BGR_GATEWAY_KEY, password=env.BGR_OWNER_PASSWORD;
  if(!/^[a-f0-9]{64}$/.test(gatewayKey??""))return secure(message("Website backend is not configured. Contact the administrator.",503));
  const privateRoute=["/review-admin","/owner-login","/owner-logout"].includes(path)||path.startsWith("/admin-media/");
  const adminEmail=(env.BGR_ADMIN_EMAIL??"").trim().toLowerCase();
  // Permit long owner-selected passphrases; retain existing hexadecimal credentials.
  const ownerConfigured=typeof password==="string"&&password.length>=16&&password.length<=256&&password===password.trim()&&![...password].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127);
  const ownerSessionKey=ownerConfigured?hash(gatewayKey,"owner-session-v3:"+JSON.stringify([adminEmail,password])):"";
  if(privateRoute&&!ownerConfigured)return secure(message("Owner login is not configured. Contact the administrator.",503));
  const now=clock();
  const owner=ownerConfigured&&validSession(request,ownerSessionKey,now);
  if(path.startsWith("/internal/"))return secure(message("Not found",404));
  if(path==="/owner-login"){
   if(request.method==="GET")return secure(loginPage(nextPath(url.searchParams.get("next")), "",200,true));
   if(request.method!=="POST")return secure(message("Method not allowed",405));
   if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return secure(message("Invalid form",400));
   let data;
   try{data=new URLSearchParams(new TextDecoder().decode(await boundedBody(request,4096)));}catch{return secure(message("Invalid form",400));}
   const supplied=data.get("password")??"",next=nextPath(data.get("next"));
   // Compare fixed-length HMAC digests, not the password itself.
   const email=(data.get("email")??"").trim().toLowerCase();
   if(data.getAll("email").length!==1||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||data.getAll("password").length!==1||!equal(hash(password,"login:"+supplied),hash(password,"login:"+password)))return secure(loginPage(next,"Incorrect login credentials.",401,true));
   if(adminEmail){
    if(!equal(hash(password,"email:"+email),hash(password,"email:"+adminEmail)))return secure(loginPage(next,"Incorrect login credentials.",401,true));
   }else{
    // Use the administrator address already configured on the backend, without exposing it.
    try{
     const check=await upstreamFetch(BACKEND+"/internal/admin-email-check",{method:"POST",headers:new Headers({"x-bgr-gateway-key":gatewayKey,"x-bgr-admin-email":email,"origin":CANONICAL}),redirect:"manual",signal:AbortSignal.timeout(8000)});
     if(check.status!==204)return secure(loginPage(next,check.status===401?"Incorrect login credentials.":"Administrator identity is not available.",check.status===401?401:503,true));
    }catch{return secure(loginPage(next,"Administrator identity is not available.",503,true));}
   }
   const payload=(now+lifetime)+"."+randomBytes(16).toString("hex");
   return secure(redirect(next,cookie(payload+"."+hash(ownerSessionKey,"bgr-owner-session-v2:"+payload),lifetime)));
  }
  if(path==="/owner-logout"){
   if(request.method!=="POST")return secure(message("Method not allowed",405));
   return secure(redirect("/",cookie("",0)));
  }
  if(privateRoute&&!owner)return secure(request.method==="POST"?message("Sign in before submitting.",401):redirect("/owner-login?next="+encodeURIComponent(nextPath(path))));
  if(request.method==="POST"&&!(["/submit","/review-admin","/verify-submission"].includes(path)||userPost.has(path)))return secure(message("Method not allowed",405));
  const analyticsEnabled=env.BGR_VISITOR_ANALYTICS==="enabled";
  const cookieParts=(request.headers.get("cookie")??"").split(";").map(s=>s.trim());
  const consentCookie="__Host-bgr-analytics";
  const consent=cookieParts.includes(consentCookie+"=yes");
  const visitorCookie="__Host-bgr-visitor";
  if(path==="/privacy/analytics"&&request.method==="POST"){
   if(!analyticsEnabled)return secure(message("Optional visitor analytics are disabled.",403));
   if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return secure(message("Invalid preferences.",400));
   let data;try{data=new URLSearchParams(new TextDecoder().decode(await boundedBody(request,1024)));}catch{return secure(message("Invalid preferences.",400));}
   const choice=data.get("choice");
   if(!["yes","no"].includes(choice)||data.getAll("choice").length!==1)return secure(message("Invalid preferences.",400));
   const h=new Headers({Location:"/privacy#visitor-statistics"});
   h.append("Set-Cookie",consentCookie+"="+choice+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=15552000");
   if(choice==="no")h.append("Set-Cookie",visitorCookie+"=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0");
   return secure(new Response(null,{status:303,headers:h}));
  }
  // Daily signed browser identifier; consent required outside isolated tests.
  const day=new Date().toISOString().slice(0,10);
  const browserRequest=!!request.headers.get("user-agent")&&!/bot|crawler|spider|headless|curl|wget|preview|playwright|bgr-local-qa/i.test(request.headers.get("user-agent")??"")&&!/prefetch|prerender/i.test((request.headers.get("purpose")??"")+" "+(request.headers.get("sec-purpose")??""));
  const countHomepageVisit=path==="/"&&request.method==="GET"&&browserRequest&&(request.headers.get("accept")??"").includes("text/html")&&(!request.headers.has("sec-fetch-mode")||request.headers.get("sec-fetch-mode")==="navigate");
  const countVisit=(localVisitorTesting===true||analyticsEnabled&&consent&&browserRequest)&&request.method==="GET"&&(request.headers.get("accept")??"").includes("text/html")&&/^\/(?:$|games(?:\/[a-z0-9-]+)?$|new-games(?:\/(?:released|upcoming))?$|coming-soon$|rankings$|categories(?:\/[a-z0-9-]+)?$|news$|cross-promotion$|advertise$|awards$)/.test(path);
  let newVisitor="",visitorKey="";
  if(countVisit){
   const value=(request.headers.get("cookie")??"").split(";").map(s=>s.trim()).find(s=>s.startsWith(visitorCookie+"="))?.slice(visitorCookie.length+1)??"";
   const parts=value.split(".");
   let id=parts[1]??"";
   if(parts.length!==3||parts[0]!==day||!/^[a-f0-9]{32}$/.test(id)||!equal(parts[2],hash(gatewayKey,"visitor:"+day+":"+id))){
    id=randomBytes(16).toString("hex");
    newVisitor=visitorCookie+"="+day+"."+id+"."+hash(gatewayKey,"visitor:"+day+":"+id)+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400";
   }
   visitorKey=hash(gatewayKey,"daily-count:"+day+":"+id);
  }
  // Trusted platform context only: never accept a caller-supplied forwarding header.
  const guestVoteEnabled=env.BGR_GUEST_VOTING==="enabled";
  let guestBrowser="",guestNetwork="",guestCookie="";
  const guestPath=/^\/vote\/[a-z0-9-]{1,80}$/.test(path),guestPost=path==="/game/guest-vote",accountPost=path==="/game/vote";
  if(guestVoteEnabled&&(guestPath||guestPost||accountPost)){
   const ip=typeof context?.ip==="string"?context.ip:"";
   if(isIP(ip)&&!ip.includes("%")){
    const secret=env.BGR_GUEST_VOTE_KEY||gatewayKey;
    const values=cookieParts.filter(v=>v.startsWith("__Host-bgr-ballot="));
    const parts=values.length===1?values[0].slice("__Host-bgr-ballot=".length).split("."):[];
    let id=parts[1]??"";
    const valid=parts.length===3&&parts[0]===day&&/^[a-f0-9]{32}$/.test(id)&&equal(parts[2],hash(secret,"ballot-cookie:"+day+":"+id));
    if(!valid&&guestPost)return secure(message("Reopen the voting page with cookies enabled and try again.",409));
    if(!valid&&accountPost){id="";}
    else if(!valid){
     id=randomBytes(16).toString("hex");
     guestCookie="__Host-bgr-ballot="+day+"."+id+"."+hash(secret,"ballot-cookie:"+day+":"+id)+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400";
    }
    if(id)guestBrowser=hash(secret,"ballot-browser:"+day+":"+id);
    // Canonicalize IP representation without persisting it. Group IPv6 by /64.
    let network=ip;
    if(isIP(ip)===6){const normalized=new URL("http://["+ip+"]/").hostname.slice(1,-1);const [left,right=""]=normalized.split("::");const a=left?left.split(":"):[],b=right?right.split(":"):[];const full=normalized.includes("::")?[...a,...Array(8-a.length-b.length).fill("0"),...b]:a;const expanded=full.map(v=>v.padStart(4,"0"));network=expanded.slice(0,5).every(v=>v==="0000")&&expanded[5]==="ffff"?[parseInt(expanded[6].slice(0,2),16),parseInt(expanded[6].slice(2),16),parseInt(expanded[7].slice(0,2),16),parseInt(expanded[7].slice(2),16)].join("."):expanded.slice(0,4).join(":")+"/64";}
    guestNetwork=hash(secret,"ballot-network:"+day+":"+network);
   }else if(guestPost)return secure(message("Guest voting is temporarily unavailable. Please try again later.",503));
  }else if(guestPost)return secure(message("Guest voting is not enabled.",503));
  let outboundKey="";
  if(path==="/game/visit"){
   if(request.method!=="POST")return secure(message("Method not allowed",405));
   if(!analyticsEnabled||!consent||!browserRequest)return secure(new Response(null,{status:204}));
   const values=cookieParts.filter(s=>s.startsWith(visitorCookie+"="));
   const parts=values.length===1?values[0].slice(visitorCookie.length+1).split("."):[];
   if(parts.length!==3||parts[0]!==day||!/^[a-f0-9]{32}$/.test(parts[1])||!equal(parts[2],hash(gatewayKey,"visitor:"+day+":"+parts[1])))return secure(new Response(null,{status:204}));
   outboundKey=hash(gatewayKey,"outbound-count:"+day+":"+parts[1]);
  }
  const target=new URL(BACKEND);target.pathname=url.pathname;target.search=url.search;
  const headers=new Headers({"x-bgr-gateway-key":gatewayKey,"x-bgr-owner":owner?"1":"0","x-bgr-public-origin":url.origin});
  headers.set("x-bgr-traffic-class",browserRequest?"browser-like":"other");
  if(guestVoteEnabled&&guestNetwork)headers.set("x-bgr-guest-enabled","1");
  if(guestBrowser&&guestNetwork){headers.set("x-bgr-guest-browser",guestBrowser);headers.set("x-bgr-guest-network",guestNetwork);headers.set("x-bgr-guest-day",day);}
  if(countHomepageVisit)headers.set("x-bgr-home-visit","1");
  if(analyticsEnabled)headers.set("x-bgr-analytics-enabled","1");
  if(outboundKey){headers.set("x-bgr-outbound-key",outboundKey);headers.set("x-bgr-analytics-consent","yes");}
  if(visitorKey){headers.set("x-bgr-visitor-key",visitorKey);if(analyticsEnabled&&consent)headers.set("x-bgr-analytics-consent","yes");}
  const users=(request.headers.get("cookie")??"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(userCookie+"="));
  if(users.length===1&&/^__Host-bgr-user=[a-f0-9]{64}$/.test(users[0]))headers.set("cookie",users[0]);
  if(path==="/auth/google/callback"){const states=cookieParts.filter(v=>v.startsWith("__Host-bgr-google="));if(states.length===1&&/^__Host-bgr-google=[a-f0-9]{64}$/.test(states[0]))headers.set("cookie",[headers.get("cookie"),states[0]].filter(Boolean).join("; "));}
  for(const name of ["accept","content-type"]){const v=request.headers.get(name);if(v)headers.set(name,v);}
  let body;
  if(request.method==="POST"){
   headers.set("origin",CANONICAL);
   try{body=await boundedBody(request,path==="/game/visit"?256:["/game/vote","/game/guest-vote"].includes(path)?2048:maxBody);}catch{return secure(message("Combined upload exceeds 3 MiB. Check the image compression results.",413));}
  }
  try{
   if(request.method==="POST"&&["/login","/account/confirm"].includes(path)){
    if(!headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")||body.length>8192)return secure(message("Invalid account form.",400));
    const form=new URLSearchParams(new TextDecoder().decode(body));
    // Reject caller-supplied derived credentials, even when no plaintext password was submitted.
    if(form.has("password_digest")||form.has("password_salt"))return secure(message("Invalid account form.",400));
    if(form.has("password")){
     const values=form.getAll("password"),pw=values[0]??"",setup=path==="/account/confirm";
     if(values.length!==1||pw.length<(setup?8:1)||pw.length>128||pw.includes("\0"))return secure(message(setup?"Choose a password with 8–128 characters.":"Enter your password.",400));
     const field=setup?"token":"identifier",v=form.getAll(field);
     if(v.length!==1||!v[0].trim()||v[0].length>254)return secure(message("Check your account details.",400));
     const check=await upstreamFetch(BACKEND+"/internal/credential-preflight",{method:"POST",headers:new Headers({"x-bgr-gateway-key":gatewayKey,"x-bgr-public-origin":url.origin,origin:CANONICAL,"content-type":"application/x-www-form-urlencoded"}),body:new URLSearchParams({operation:setup?"setup":"login",[field]:v[0]}).toString(),redirect:"manual",signal:AbortSignal.timeout(8000)});
     if(check.status!==200)return secure(message(check.status===429?"Too many attempts. Try again later.":check.status===410?"Link expired or used. Request a new link.":"Account unavailable. Try again.",[429,410].includes(check.status)?check.status:503));
     const {salt}=await check.json();
     if(typeof salt!=="string"||!/^[a-f0-9]{32}$/.test(salt))return secure(message("Account unavailable.",503));
     const digest=(await derivePassword(pw,Buffer.from(salt,"hex"),600000,32,"sha256")).toString("hex");
     form.delete("password");form.set("password_salt",salt);form.set("password_digest",digest);
     body=new TextEncoder().encode(form.toString());
    }
   }
   const response=await upstreamFetch(target.href,{method:request.method,headers,body,redirect:"manual",signal:AbortSignal.timeout(25000)});
   if(request.method==="GET"&&path==="/"&&response.status===503)return maintenanceHomepage();
   if(owner&&path==="/review-admin"&&request.method==="POST"&&response.status===303){
    const removed=response.headers.get("X-Bgr-Removed-Media");
    const ids=removed===null?null:removed.split(",").filter(Boolean);
    // Missing metadata means no immediate media mutation; queued paths recover separately.
    const tags=ids===null?[]:ids.some(id=>!/^[a-f0-9-]{36}$/.test(id))?["bgr-public-review-media"]:[...new Set(ids)].map(id=>"bgr-review-media-"+id);
    const records=(response.headers.get("X-Bgr-Purge-Records")??"").split(",").filter(Boolean);
    if(tags.length)try{
     await purgePublicMedia(tags);
     if(ids&&ids.length===records.length&&records.length&&ids.every(id=>/^[a-f0-9-]{36}$/.test(id))&&records.every(id=>/^[a-f0-9-]{36}$/.test(id)))await acknowledgePurges(records);
    }catch{console.error("BGR_PUBLIC_MEDIA_PURGE_FAILED");}
   }
   const out=new Headers(response.headers);
   out.delete("X-Bgr-Removed-Media");
   out.delete("X-Bgr-Purge-Records");
   out.delete("x-bgr-gateway-release");
   if(/^[a-f0-9]{40}$/.test(env.BGR_RELEASE_COMMIT??""))out.set("x-bgr-gateway-release",env.BGR_RELEASE_COMMIT);
   // Never forward upstream cookies, transport encoding, or authentication challenges.
   for(const name of ["set-cookie","www-authenticate","content-encoding","content-length","transfer-encoding","connection"])out.delete(name);
   const userSet=response.headers.get("set-cookie")??"";
   if(request.method==="POST"&&["/account/confirm","/login","/logout"].includes(path)&&response.status===303&&/^__Host-bgr-user=([a-f0-9]{64}|); Path=\/; Secure; HttpOnly; SameSite=Strict(?:; Max-Age=(604800|2592000|0))?$/.test(userSet))out.set("set-cookie",userSet);
   const googleStart=path==="/auth/google/start"&&request.method==="POST"&&response.status===303;
   const googleCallback=path==="/auth/google/callback"&&request.method==="GET"&&response.status===200;
   if(googleStart||googleCallback){for(const value of response.headers.getSetCookie()){if(googleStart&&/^__Host-bgr-google=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/.test(value)||googleCallback&&(/^__Host-bgr-google=; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=0$/.test(value)||/^__Host-bgr-user=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict$/.test(value)))out.append("set-cookie",value);}}
   if(!googleCallback&&newVisitor&&response.status===200&&response.headers.get("content-type")?.startsWith("text/html"))out.set("set-cookie",newVisitor);
   // Remove any legacy analytics cookie without touching authentication cookies.
   if(!googleCallback&&!localVisitorTesting&&(!analyticsEnabled||!consent)&&request.method==="GET"&&response.status===200&&response.headers.get("content-type")?.startsWith("text/html")&&(request.headers.get("cookie")??"").split(";").some(s=>s.trim().startsWith(visitorCookie+"=")))out.set("set-cookie",visitorCookie+"=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0");
   if(guestCookie&&response.status===200&&response.headers.get("content-type")?.startsWith("text/html"))out.append("set-cookie",guestCookie);
   if(out.has("location")){
    const dest=new URL(out.get("location"),CANONICAL);
    if(googleStart&&dest.origin==="https://accounts.google.com"&&dest.pathname==="/o/oauth2/v2/auth"&&!dest.username&&!dest.password&&!dest.hash){
     // A form-action self policy can block a cross-origin redirect after POST in Chromium.
     // Finish the POST on our own origin, then navigate using a validated link and local script.
     out.delete("location");
     out.set("Content-Type","text/html; charset=utf-8");
     out.set("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
     const href=dest.href.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
     return secure(new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Continue to Google | Browser Game Radar</title><link rel="stylesheet" href="/styles.css"><script src="/google-oauth.js" defer></script><main class="wrap interior"><section class="card info-panel"><h1>Continue to Google</h1><p>Choose your Google account to continue securely.</p><a id="google-oauth-start" class="button primary" href="'+href+'">Continue to Google</a><p><a href="/login">Back to sign in</a></p></section></main></html>',{status:200,headers:out}));
    }
    else{if(dest.origin!==CANONICAL&&dest.origin!==BACKEND)return secure(message("Invalid backend redirect",502));out.set("location",dest.pathname+dest.search+dest.hash);}
   }
   if(owner&&(privateRoute||path==="/submit")&&response.headers.get("content-type")?.startsWith("text/html")){
    const html=await response.text();
    const adminNav='<a href="/review-admin?section=overview" class="register">Administrator</a><form class="header-logout" method="post" action="/owner-logout"><button type="submit">Sign out</button></form>';
    return secure(new Response(html.replaceAll('<a href="/submit">Submit Game</a><a href="/login">Login</a><a class="register" href="/register">Register</a>',adminNav),{status:response.status,headers:out}));
   }
   if(analyticsEnabled&&request.method==="GET"&&response.status===200&&response.headers.get("content-type")?.startsWith("text/html")&&!privateRoute){
    const html=await response.text();
    const preferences='<section id="visitor-statistics" class="wrap analytics-preferences" data-bgr-analytics-consent="'+(consent?"yes":"no")+'" aria-label="Optional visitor statistics"><p>Optional anonymous browser statistics. We count consenting browsers and official-game link clicks (once per browser, per game, per UTC day). <a href="/privacy">Privacy</a>. Current preference: '+(consent?"Allowed":"Not allowed")+'</p><form method="post" action="/privacy/analytics"><button class="button secondary" name="choice" value="yes">Allow statistics</button> <button class="button secondary" name="choice" value="no">Decline / withdraw</button></form></section>';
    // Keep the consent marker for outbound tracking, without displaying a site-wide panel.
    const footer='<footer class="site-footer" data-bgr-analytics-consent="'+(consent?"yes":"no")+'">';
    const updated=html.replace('<footer class="site-footer">',(path==="/privacy"?preferences:"")+footer);
    return secure(new Response(updated,{status:response.status,headers:out}));
   }
   const result=secure(new Response(response.body,{status:response.status,headers:out}));
   // Only account-independent published raster images may enter the shared CDN.
   if(url.origin===CANONICAL&&request.method==="GET"&&!url.search&&/^\/review-media\/[a-f0-9-]{36}$/.test(url.pathname)&&response.status===200&&!response.headers.has("set-cookie")&&!result.headers.has("set-cookie")&&!result.headers.has("location")&&["image/png","image/jpeg","image/webp"].includes(result.headers.get("content-type"))){
    result.headers.set("Netlify-CDN-Cache-Control","public, durable, s-maxage=86400");
    result.headers.set("Netlify-Cache-Tag","bgr-public-review-media,bgr-review-media-"+url.pathname.split("/").pop());
   }
   return result;
  }catch{
   if(request.method==="GET"&&path==="/")return maintenanceHomepage();
   return secure(message("Website backend temporarily unavailable.",503));
  }
 };
}
function maintenanceHomepage(){
 return secure(new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Temporarily unavailable | Browser Game Radar</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap interior"><section class="card info-panel"><h1>Browser Game Radar</h1><h2>Temporarily unavailable</h2><p>Our game directory is currently experiencing a service interruption. Please try again later.</p><p>Game listings, voting and account services may be unavailable.</p><a class="button primary" href="/">Try again</a></section></main></body></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Retry-After":"300"}}));
}
// Production serves only the canonical hostname, even if an old staging variable remains.
const productionEnv={...process.env,BGR_PREVIEW_ORIGIN:undefined,BGR_AD_RETURN_ORIGIN:undefined,BGR_RELEASE_COMMIT:buildRelease||process.env.BGR_RELEASE_COMMIT};
// No HTTP fallback to the old Cloudflare backend. The old origin is just an
// internal routing identity. Until the explicit cutover, fail closed.
const productionGateway=createGateway(productionEnv,async(input,init)=>{
 if(productionEnv.BGR_NEON_CUTOVER!=="approved")return message("Neon production cutover is not enabled.",503);
 const {productionNeonUpstream}=await import("../../server/netlify-neon.mjs");
 return productionNeonUpstream(productionEnv)(input,init);
},undefined,false,undefined,async ids=>{
 const {productionNeonPool}=await import("../../server/netlify-neon.mjs");
 await productionNeonPool(productionEnv).query("DELETE FROM public_media_purge_queue WHERE id=ANY($1::text[])",[ids]);
});
export default function(request,context){
 if(["/advertise/request","/stripe-advertising-webhook"].includes(new URL(request.url).pathname.replace(/\/+$/,""))&&request.method==="POST"&&productionEnv.BGR_AD_STRIPE_MODE==="live"&&context?.deploy?.published!==true)return secure(message("Advertising payments require the published deployment.",503));
 return productionGateway(request,context);
}
export const config={path:"/*",preferStatic:true};
