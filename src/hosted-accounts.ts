// Hosted verified password accounts; email links are only for setup and recovery.
import { escapeHtml, page } from "./pages";
import { feedbackPage } from "./action-feedback";
import { receiptDigest, readForm, InvalidSubmission } from "./submissions";
import { mail, type GuestConfig } from "./guest-intake";
export const userCookie="__Host-bgr-user";
const ttl=30*86400;
const shortTtl=86400;
const iterations=600000;
const now=()=>Math.floor(Date.now()/1000);
const randomHex=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,"0")).join("");
const cookie=(token:string,age:number|null)=>userCookie+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict"+(age===null?"":"; Max-Age="+age);
export type HostedAccount={id:string;email:string;display_name:string;role:string;username:string|null};
export function userSession(request:Request) {
 const found=(request.headers.get("cookie")??"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(userCookie+"="));
 const value=found.length===1?found[0].slice(userCookie.length+1):"";
 return /^[a-f0-9]{64}$/.test(value)?value:null;
}
export async function hostedAccount(request:Request,db:D1Database) {
 const token=userSession(request);
 if(!token)return null;
 return db.prepare("SELECT a.id,a.email,a.display_name,a.role,a.username FROM accounts a JOIN account_sessions s ON s.account_id=a.id WHERE s.token_hash=? AND s.expires_at>? AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL AND a.role IN ('player','developer')").bind(await receiptDigest(token),now()).first<HostedAccount>();
}
export function hostedView(title:string,html:string,status=200) {
 return page(title,'<div class="wrap interior"><h1>'+escapeHtml(title)+'</h1>'+html+'</div>',status);
}
export function hostedMessage(title:string,message:string,status=200) {
 const login=title==="Sign-in unsuccessful"||title==="Login required";
 const recovery=title==="Check your email"||/link expired|invalid link/i.test(title);
 const actions=login?[{label:"Try signing in again",href:"/login"},{label:"Forgot password?",href:"/forgot-password"}]:recovery?[{label:"Sign in",href:"/login"},{label:"Request a new link",href:"/forgot-password"}]:[{label:"My Game Radar",href:"/account"},{label:"Browse games",href:"/games"}];
 return feedbackPage(title,message,status,{actions});
}
export function go(location:string,setCookie?:string) {
 return new Response(null,{status:303,headers:{Location:location,...(setCookie?{"Set-Cookie":setCookie}:{})}});
}
export function field(form:URLSearchParams,name:string,max:number,required=true) {
 const all=form.getAll(name),value=(all[0]??"").trim();
 if(all.length>1||value.length>max||(required&&!value)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw new InvalidSubmission("Check "+name.replaceAll("_"," ")+".");
 return value;
}
// Global cap first; digest per-email keys, expire old counters. No unbounded address-specific writes.
export async function communityLimit(db:D1Database,scope:string,period:string,limit:number) {
 const row=await db.prepare("INSERT INTO community_limits(scope,period,attempts) VALUES (?,?,1) ON CONFLICT(scope,period) DO UPDATE SET attempts=community_limits.attempts+1 WHERE community_limits.attempts<? RETURNING attempts").bind(scope,period,limit).first();
 return !!row;
}

function authView(title:string,description:string,form:string,footer:string,status=200){
 return page(title,'<div class="wrap auth-layout"><section class="auth-intro"><p class="eyebrow">MY GAME RADAR</p><h1>Your games. Your community.</h1><p>Discover games, follow your favorites and manage your own listings from one free account.</p><div class="auth-benefits"><span>✓ Follow games and release news</span><span>✓ Submit and manage your games</span><span>✓ Stay signed in on your device</span></div></section><section class="card auth-card"><h2>'+escapeHtml(title)+'</h2><p class="auth-description">'+description+'</p>'+form+'<div class="auth-footer">'+footer+'</div></section></div>',status);
}
const trap='<div hidden><label>Leave blank <input name="website_confirm" tabindex="-1" autocomplete="off"></label></div>';
const remember='<label class="remember-control"><input type="checkbox" name="remember" value="yes" checked> Keep me signed in on this device</label>';
export const voteNext=(value:string|null|undefined)=>/^\/(?:$|games(?:\/[a-z0-9-]{1,80})?$|vote\/[a-z0-9-]{1,80}$|rankings$|new-games(?:\/(?:released|upcoming))?$|coming-soon$|categories\/[a-z0-9-]{1,80}$)/.test(value??"")?value!:"";
const nextField=(value:string)=>'<input type="hidden" name="next" value="'+escapeHtml(voteNext(value))+'">';
export function googleButton(next="",link=false,register=false,disabled=false){return '<form class="google-auth-form" method="post" action="/auth/google/start">'+nextField(next)+(link?'<input type="hidden" name="link" value="yes">':"")+'<button class="button google-auth-button" type="submit"'+(disabled?" disabled":"")+'><svg class="google-auth-logo" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.23 5.47-4.73 7.15l7.73 6C44.45 38 46.98 31.85 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.41 14.41 0 0 1 0-9.18l-7.98-6.19a24.05 24.05 0 0 0 0 21.56l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.94-5.83l-7.73-6C30.06 37.62 27.29 38.5 24 38.5c-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg><span>'+(link?"Connect Google account":register?"Sign up with Google":"Sign in with Google")+'</span></button></form>';}
function loginPage(register:boolean,recovery=false,next="",googleEnabled=false){
 const title=recovery?"Reset your password":register?"Create your account":"Welcome back";
 const desc=recovery?"Enter your account email. We will send a secure link if an account exists.":register?"Verify your email once, then choose a username and password.":"Sign in with your username or email and password.";
 const form='<form method="post" class="auth-form" action="'+(recovery?"/forgot-password":register?"/register":"/login")+'">'+nextField(next)+(register||recovery?'<label>Email address<input name="email" type="email" maxlength="254" autocomplete="email" required></label>':'<label>Username or email<input name="identifier" maxlength="254" autocomplete="username" required></label><label>Password<input name="password" type="password" maxlength="128" autocomplete="current-password" required></label>'+remember+'<a href="/forgot-password?next='+encodeURIComponent(voteNext(next))+'">Forgot password or need to set one?</a>')+trap+'<button class="button primary" type="submit">'+(recovery?"Send recovery link":register?"Verify email":"Sign in")+'</button></form>';
 return authView(title,desc,form+(!recovery?(googleEnabled?'<p class="auth-divider">or</p>'+googleButton(next,false,register):'<p class="auth-divider">or</p>'+googleButton(next,false,register,true)+'<p class="muted google-auth-status">Google sign-in is not available in this environment. Use email registration or password sign-in.</p>'):""),(register||recovery?'<a href="/login?next='+encodeURIComponent(voteNext(next))+'">Back to sign in</a>':'New here? <a href="/register?next='+encodeURIComponent(voteNext(next))+'">Create a free account</a>')+'<p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>');
}
type Credential={id:string;email:string;username:string|null;role:string;disabled_at:string|null;email_verified_at:string|null;password_salt:string;password_hash:string;password_iterations:number};
const validUser=(v:string)=>/^[a-z0-9][a-z0-9_.-]{2,23}$/.test(v);
function digestField(form:URLSearchParams,name:string,length:number){
 const value=field(form,name,length);
 if(value.length!==length||!/^[a-f0-9]+$/.test(value))throw new InvalidSubmission("Check account credentials.");
 return value;
}
function equalHash(a:string,b:string){let n=a.length^b.length;for(let i=0;i<64;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
async function credentialLimit(db:D1Database,identifier:string){
 const slot=Math.floor(now()/600),window=String(slot);
 if(!await communityLimit(db,"password-global",window,200))return false;
 await db.prepare("DELETE FROM community_limits WHERE (scope='password-global' OR scope LIKE 'password-id:%') AND CAST(period AS INTEGER)<?").bind(slot-144).run();
 return communityLimit(db,"password-id:"+await receiptDigest(identifier),window,5);
}
// Called only over the authenticated server-to-server gateway. No hashes are returned.
export async function credentialPreflight(request:Request,db:D1Database){
 try{
  const form=await readForm(request),operation=field(form,"operation",10);
  if(operation==="login"){
   const identifier=field(form,"identifier",254).toLowerCase();
   if(!await credentialLimit(db,identifier))return new Response("Try again later.",{status:429});
   const account=await db.prepare("SELECT password_salt FROM accounts WHERE "+(identifier.includes("@")?"email=?":"lower(username)=lower(?)")+" AND username IS NOT NULL AND email_verified_at IS NOT NULL AND disabled_at IS NULL AND role IN ('player','developer')").bind(identifier).first<{password_salt:string}>();
   // Use a random dummy salt for unknown accounts. Public failure is identical.
   return Response.json({salt:account?.password_salt??randomHex(16)});
  }
  if(operation==="setup"){
   const token=digestField(form,"token",64);
   const link=await db.prepare("SELECT email FROM account_email_links WHERE token_hash=? AND expires_at>?").bind(await receiptDigest(token),now()).first<{email:string}>();
   if(!link)return new Response("Link expired or used. Request a new link.",{status:410});
   if(!await credentialLimit(db,link.email))return new Response("Try again later.",{status:429});
   return Response.json({salt:randomHex(16)});
  }
  return new Response("Invalid request.",{status:400});
 }catch{return new Response("Account unavailable.",{status:503});}
}
export const hostedAuthPaths=new Set(["/register","/login","/forgot-password","/account/confirm","/logout"]);
export async function hostedAuth(request:Request,db:D1Database,config:GuestConfig,googleEnabled=false) {
 const url=new URL(request.url),path=url.pathname;
 try {
  if(request.method==="GET"){
   if(path==="/register"||path==="/login"||path==="/forgot-password")return loginPage(path==="/register",path==="/forgot-password",voteNext(url.searchParams.get("next")),googleEnabled);
   if(path==="/account/confirm"){
    const token=url.searchParams.get("token")??"";
    const link=/^[a-f0-9]{64}$/.test(token)?await db.prepare("SELECT email FROM account_email_links WHERE token_hash=? AND expires_at>?").bind(await receiptDigest(token),now()).first<{email:string}>():null;
    if(!link)return hostedMessage("Link expired or invalid","Request a new link from the registration or password recovery page.",410);
    const existing=await db.prepare("SELECT username FROM accounts WHERE email=?").bind(link.email).first<{username:string|null}>();
    return authView(existing?.username?"Choose a new password":"Finish setting up your account","Your email is verified when you complete this form.",'<form class="auth-form" method="post" action="/account/confirm"><input type="hidden" name="token" value="'+escapeHtml(token)+'">'+nextField(voteNext(url.searchParams.get("next")))+(existing?.username?'<p>Username: <strong>'+escapeHtml(existing.username)+'</strong></p>':'<label>Username<input name="username" minlength="3" maxlength="24" autocomplete="username" required></label><label>Display name (optional)<input name="display_name" maxlength="80" autocomplete="nickname"></label>')+'<label>New password<input type="password" name="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><p class="auth-hint">Use at least 8 characters. A longer, unique passphrase is recommended.</p>'+remember+'<button class="button primary" type="submit">Save password and sign in</button></form>','<a href="/login">Back to sign in</a>');
   }
   return hostedMessage("Method not allowed","Use the sign-out button.",405);
  }
  if(request.method!=="POST"||request.headers.get("origin")!==url.origin)return hostedMessage("Request blocked","Use the official website.",403);
  if(path==="/logout"){
   const previous=userSession(request);
   if(previous)await db.prepare("DELETE FROM account_sessions WHERE token_hash=?").bind(await receiptDigest(previous)).run();
   return go("/",cookie("",0));
  }
  const form=await readForm(request);
  if(path==="/login"){
   const identifier=field(form,"identifier",254).toLowerCase(),actual=digestField(form,"password_digest",64),salt=digestField(form,"password_salt",32);
   if(field(form,"website_confirm",100,false))throw new InvalidSubmission("Check your details.");
   const account=await db.prepare("SELECT * FROM accounts WHERE "+(identifier.includes("@")?"email=?":"lower(username)=lower(?)")).bind(identifier).first<Credential>();
   const allowed=!!account&&!!account.username&&!!account.email_verified_at&&!account.disabled_at&&["player","developer"].includes(account.role);
   if(!allowed||!account||salt!==account.password_salt||!equalHash(actual,account.password_hash))return hostedMessage("Sign-in unsuccessful","Incorrect username, email or password. Use password recovery if you have not set a password yet.",401);
   const keep=form.get("remember")==="yes",session=randomHex(32),t=now(),previous=userSession(request);
   const steps=[db.prepare("DELETE FROM account_sessions WHERE expires_at<=?").bind(t)];
   if(previous)steps.push(db.prepare("DELETE FROM account_sessions WHERE token_hash=?").bind(await receiptDigest(previous)));
   // Re-check the credential hash in the write to avoid issuing a session after a concurrent password reset.
   steps.push(db.prepare("INSERT INTO account_sessions(token_hash,account_id,expires_at,created_at) SELECT ?,id,?,? FROM accounts WHERE id=? AND password_hash=? AND disabled_at IS NULL AND email_verified_at IS NOT NULL AND role IN ('player','developer')").bind(await receiptDigest(session),t+(keep?ttl:shortTtl),t,account.id,account.password_hash));
   const results=await db.batch(steps);
   if(!results.at(-1)?.meta.changes)return hostedMessage("Sign-in unsuccessful","Please sign in again.",401);
   return go(voteNext(form.get("next"))||"/account",cookie(session,keep?ttl:null));
  }
  if(path==="/register"||path==="/forgot-password"){
   const email=field(form,"email",254).toLowerCase();
   if(field(form,"website_confirm",100,false)||! /^[^\s@\r\n]+@[^\s@\r\n]+\.[^\s@\r\n]+$/.test(email)||email.endsWith(".invalid"))throw new InvalidSubmission("Enter a valid email address.");
   const day=new Date().toISOString().slice(0,10),window=String(Math.floor(now()/600));
   if(!await communityLimit(db,"auth-global",day,40)||!await communityLimit(db,"auth-email:"+await receiptDigest(email),window,3))return hostedMessage("Email request limit reached","Try again later.",429);
   const account=await db.prepare("SELECT username,disabled_at,role FROM accounts WHERE email=?").bind(email).first<{username:string|null;disabled_at:string|null;role:string}>();
   const msg=hostedMessage("Check your email","If your request is eligible, we will send an account setup or password recovery link. Open it within 15 minutes. Check your spam folder if needed.");
   if(account&&(account.disabled_at||!["player","developer"].includes(account.role))||path==="/forgot-password"&&!account||path==="/register"&&account?.username)return msg;
   const token=randomHex(32),digest=await receiptDigest(token),t=now();
   await db.batch([db.prepare("DELETE FROM account_email_links WHERE expires_at<=?").bind(t),db.prepare("DELETE FROM community_limits WHERE (scope LIKE 'auth-email:%' AND length(period)<10 AND CAST(period AS INTEGER)<?) OR (scope='auth-global' AND period<?)").bind(Math.floor(t/600)-144,day),db.prepare("INSERT INTO account_email_links(token_hash,email,expires_at,created_at) VALUES (?,?,?,?)").bind(digest,email,t+900,t)]);
   const destination=config.origin+"/account/confirm?token="+token+(voteNext(form.get("next"))?"&next="+encodeURIComponent(voteNext(form.get("next"))):"");
   const sent=await mail(config,email,"Your Browser Game Radar account setup link","Open this link to set or reset your password:\n\n"+destination+"\n\nThe link expires in 15 minutes. If you did not request it, ignore this email.","account-setup/"+digest,undefined,{kind:"setup",url:destination,label:"Set password"});
   if(!sent){await db.prepare("DELETE FROM account_email_links WHERE token_hash=?").bind(digest).run();return hostedMessage("Email unavailable","The email could not be sent. Please try again later.",503);}
   return msg;
  }
  if(path==="/account/confirm"){
   const token=field(form,"token",64);
   if(!/^[a-f0-9]{64}$/.test(token))return hostedMessage("Invalid link","Request a new link.",400);
   const digest=await receiptDigest(token),t=now();
   const link=await db.prepare("SELECT email FROM account_email_links WHERE token_hash=? AND expires_at>?").bind(digest,t).first<{email:string}>();
   if(!link)return hostedMessage("Link expired or used","Request a new link.",410);
   const existing=await db.prepare("SELECT * FROM accounts WHERE email=?").bind(link.email).first<Credential>();
   if(existing&&(existing.disabled_at||!["player","developer"].includes(existing.role)))return hostedMessage("Account unavailable","Contact the administrator.",403);
   const username=existing?.username??field(form,"username",24).toLowerCase();
   const name=field(form,"display_name",80,false)||username,salt=digestField(form,"password_salt",32),hash=digestField(form,"password_digest",64);
   if(!validUser(username)||/[\r\n\t]/.test(name))throw new InvalidSubmission("Choose a username of 3–24 letters, numbers, dots, underscores or hyphens.");
   if(await db.prepare("SELECT 1 FROM accounts WHERE lower(username)=lower(?) AND email<>?").bind(username,link.email).first())return hostedMessage("Username unavailable","Go back and choose a different username.",409);
   const stamp=new Date().toISOString(),at=now(),keep=form.get("remember")==="yes",session=randomHex(32);
   // All credential changes, session revocation and token consumption are atomic.
   const proof="EXISTS(SELECT 1 FROM account_email_links WHERE token_hash=? AND email=? AND expires_at>?)";
   const allowed="email=? AND password_hash=? AND disabled_at IS NULL AND role IN ('player','developer')";
   const results=await db.batch([
    db.prepare("INSERT INTO accounts(id,email,display_name,role,username,password_salt,password_hash,password_iterations,email_verified_at) SELECT ?,?,?,'developer',?,?,?,?,? WHERE "+proof+" ON CONFLICT(email) DO UPDATE SET username=COALESCE(accounts.username,excluded.username),password_salt=excluded.password_salt,password_hash=excluded.password_hash,password_iterations=excluded.password_iterations,email_verified_at=COALESCE(accounts.email_verified_at,excluded.email_verified_at) WHERE accounts.disabled_at IS NULL AND accounts.role IN ('player','developer')").bind(crypto.randomUUID(),link.email,name,username,salt,hash,iterations,stamp,digest,link.email,at),
    db.prepare("DELETE FROM account_sessions WHERE account_id IN (SELECT id FROM accounts WHERE "+allowed+") AND "+proof).bind(link.email,hash,digest,link.email,at),
    db.prepare("INSERT INTO account_sessions(token_hash,account_id,expires_at,created_at) SELECT ?,id,?,? FROM accounts WHERE "+allowed+" AND "+proof).bind(await receiptDigest(session),at+(keep?ttl:shortTtl),at,link.email,hash,digest,link.email,at),
    db.prepare("DELETE FROM account_email_links WHERE email=? AND "+proof+" AND EXISTS(SELECT 1 FROM accounts WHERE "+allowed+")").bind(link.email,digest,link.email,at,link.email,hash)
   ]);
   if(!results[0]?.meta.changes||!results[2]?.meta.changes)return hostedMessage("Link expired or used","Request a new link.",410);
   return go(voteNext(form.get("next"))||"/account",cookie(session,keep?ttl:null));
  }
  return hostedMessage("Method not allowed","Open the account page.",405);
 }catch(e){if(e instanceof InvalidSubmission)return hostedMessage("Check your details",e.message,400);return hostedMessage("Account unavailable","Please try again later.",503);}
}
