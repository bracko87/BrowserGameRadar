// Authorization code flow. Secrets, tokens and PKCE verifier remain on the backend.
import { hostedMessage, communityLimit, voteNext, field, userSession, type HostedAccount } from "./hosted-accounts";
import { receiptDigest, readForm } from "./submissions";
import { page, escapeHtml } from "./pages";
export type GoogleEnv={BGR_GOOGLE_CLIENT_ID?:string;BGR_GOOGLE_CLIENT_SECRET?:string};
const origin="https://www.browsergameradar.com",callback=origin+"/auth/google/callback";
const stateCookie="__Host-bgr-google";
const random=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,"0")).join("");
const now=()=>Math.floor(Date.now()/1000);
const hex64=/^[a-f0-9]{64}$/;
export function googleConfigured(env:GoogleEnv,publicOrigin:string){
 return publicOrigin===origin&&!!env.BGR_GOOGLE_CLIENT_ID&&/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(env.BGR_GOOGLE_CLIENT_ID)&&!!env.BGR_GOOGLE_CLIENT_SECRET?.trim();
}
function failure(message="Please try again, or use your existing email sign-in.",status=400){return hostedMessage("Google sign-in unavailable",message,status);}
function stateValue(request:Request){
 const matches=(request.headers.get("cookie")??"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(stateCookie+"="));
 const value=matches.length===1?matches[0].slice(stateCookie.length+1):"";
 return hex64.test(value)?value:"";
}
const stateHeader=(value:string,age:number)=>stateCookie+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+age;
type Identity={id:string;email:string;role:string;disabled_at:string|null;email_verified_at:string|null};
const valid=(a:Identity|null,email:string)=>!!a&&a.email===email&&!!a.email_verified_at&&!a.disabled_at&&["player","developer"].includes(a.role);
export async function googleRoute(request:Request,db:D1Database,env:GoogleEnv,account:HostedAccount|null,providerFetch:typeof fetch){
 const u=new URL(request.url);
 try{
  if(u.pathname==="/auth/google/start"){
   if(request.method!=="POST"||request.headers.get("origin")!==origin)return failure("Open the official sign-in page.",403);
   const form=await readForm(request),link=form.get("link")==="yes";
   if(link&&!account)return failure("Sign in to your existing account before connecting Google.",401);
   const slot=Math.floor(now()/600);
   if(!await communityLimit(db,"google-start",String(slot),200))return failure("Too many sign-in requests. Try again later.",429);
   const state=random(32),verifier=random(32),challenge=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
   const challenge64=btoa(String.fromCharCode(...challenge)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
   const next=link?"/account/settings":voteNext(field(form,"next",200,false))||"/account";
   await db.batch([db.prepare("DELETE FROM google_login_states WHERE expires_at<=?").bind(now()),db.prepare("DELETE FROM community_limits WHERE scope='google-start' AND CAST(period AS INTEGER)<?").bind(slot-144),db.prepare("INSERT INTO google_login_states(state_hash,verifier,next_path,link_account_id,expires_at) VALUES (?,?,?,?,?)").bind(await receiptDigest(state),verifier,next,link?account!.id:null,now()+600)]);
   const dest=new URL("https://accounts.google.com/o/oauth2/v2/auth");
   dest.search=new URLSearchParams({client_id:env.BGR_GOOGLE_CLIENT_ID!,redirect_uri:callback,response_type:"code",scope:"openid email profile",state,code_challenge:challenge64,code_challenge_method:"S256",prompt:"select_account"}).toString();
   return new Response(null,{status:303,headers:{Location:dest.href,"Set-Cookie":stateHeader(state,600)}});
  }
  if(u.pathname!=="/auth/google/callback"||request.method!=="GET")return failure("Open the official sign-in page.",405);
  const state=u.searchParams.get("state")??"",code=u.searchParams.get("code")??"";
  if(!hex64.test(state)||state!==stateValue(request)||u.searchParams.getAll("state").length!==1||u.searchParams.getAll("code").length!==1||!code||code.length>2048||u.searchParams.has("error"))return failure("The sign-in request expired or was cancelled. Start again.");
  const flow=await db.prepare("DELETE FROM google_login_states WHERE state_hash=? AND expires_at>? RETURNING verifier,next_path,link_account_id").bind(await receiptDigest(state),now()).first<{verifier:string;next_path:string;link_account_id:string|null}>();
  if(!flow)return failure("The sign-in request expired or was already used. Start again.");
  const exchanged=await providerFetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:env.BGR_GOOGLE_CLIENT_ID!,client_secret:env.BGR_GOOGLE_CLIENT_SECRET!,redirect_uri:callback,grant_type:"authorization_code",code_verifier:flow.verifier}),redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!exchanged.ok)return failure();
  const tokens=await exchanged.json<{access_token?:string}>();
  if(typeof tokens.access_token!=="string"||!tokens.access_token||tokens.access_token.length>4096)return failure();
  // Identity comes from Google's HTTPS UserInfo endpoint using the access token
  // obtained directly from the authenticated code exchange, never from browser claims.
  const profile=await providerFetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:"Bearer "+tokens.access_token},redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!profile.ok)return failure();
  const g=await profile.json<{sub?:string;email?:string;email_verified?:boolean;name?:string;hd?:string}>();
  const email=typeof g.email==="string"?g.email.trim().toLowerCase():"",sub=g.sub??"";
  if(g.email_verified!==true||typeof sub!=="string"||!sub||sub.length>255||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return failure("Google must provide a verified email address.");
  const linked=()=>db.prepare("SELECT a.id,a.email,a.role,a.disabled_at,a.email_verified_at FROM google_identities i JOIN accounts a ON a.id=i.account_id WHERE i.subject=?").bind(sub).first<Identity>();
  let a=await linked();
  if(a){
   if(!valid(a,email)||(flow.link_account_id&&flow.link_account_id!==a.id))return failure("This Google identity cannot be used with this account. Contact support.",403);
  }else if(flow.link_account_id){
   const existing=await db.prepare("SELECT id,email,role,disabled_at,email_verified_at FROM accounts WHERE id=?").bind(flow.link_account_id).first<Identity>();
   if(!valid(existing,email))return failure("Use a Google account with the same verified email as your Radar account.",403);
   await db.prepare("INSERT INTO google_identities(subject,account_id) VALUES (?,?) ON CONFLICT DO NOTHING").bind(sub,existing!.id).run();
   a=await linked();if(!a||a.id!==existing!.id)return failure("This account already has another Google identity.",409);
  }else{
   const gmail=email.endsWith("@gmail.com"),workspace=typeof g.hd==="string"&&g.hd.toLowerCase()===email.split("@").at(-1);
   if(!gmail&&!workspace)return failure("First verify your email with Radar, then connect Google in Account settings.",403);
   const existing=await db.prepare("SELECT id,email,role,disabled_at,email_verified_at FROM accounts WHERE email=?").bind(email).first<Identity>();
   if(existing&&(!gmail||!valid(existing,email)))return failure("Sign in to your existing Radar account and connect Google in Settings.",403);
   const id=existing?.id??crypto.randomUUID(),name=(typeof g.name==="string"?g.name.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,80):"")||email.split("@")[0].slice(0,80);
   await db.batch([
    db.prepare("INSERT INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations,email_verified_at) VALUES (?,?,?,'developer',?,?,600000,?) ON CONFLICT(email) DO NOTHING").bind(id,email,name,random(16),random(32),new Date().toISOString()),
    db.prepare("INSERT INTO google_identities(subject,account_id) SELECT ?,id FROM accounts WHERE email=? AND (id=? OR ?=1) AND email_verified_at IS NOT NULL AND disabled_at IS NULL AND role IN ('player','developer') ON CONFLICT DO NOTHING").bind(sub,email,id,gmail?1:0)
   ]);
   a=await linked();
  }
  if(!a||!valid(a,email))return failure("This Google identity could not be connected. Use your existing sign-in.",403);
  const session=random(32),t=now();
  const previous=userSession(request),steps=[db.prepare("DELETE FROM account_sessions WHERE expires_at<=?").bind(t)];
  if(previous)steps.push(db.prepare("DELETE FROM account_sessions WHERE token_hash=?").bind(await receiptDigest(previous)));
  steps.push(db.prepare("INSERT INTO account_sessions(token_hash,account_id,expires_at,created_at) SELECT ?,id,?,? FROM accounts WHERE id=? AND email=? AND email_verified_at IS NOT NULL AND disabled_at IS NULL AND role IN ('player','developer')").bind(await receiptDigest(session),t+86400,t,a.id,email));
  const result=await db.batch(steps);
  if(!result.at(-1)?.meta.changes)return failure();
  // Same-origin document makes the Strict session cookie available on next navigation.
  const next=flow.next_path==="/account/settings"?flow.next_path:voteNext(flow.next_path)||"/account";
  const response=page("Signed in",'<div class="wrap interior"><h1>Signed in successfully</h1><p><a id="google-auth-continue" class="button primary" href="'+escapeHtml(next)+'">Continue to My Game Radar</a></p></div>');
  response.headers.append("Set-Cookie","__Host-bgr-user="+session+"; Path=/; Secure; HttpOnly; SameSite=Strict");
  response.headers.append("Set-Cookie",stateHeader("",0));
  return response;
 }catch{return failure("Google sign-in could not be completed. Try again later.",503);}
}
