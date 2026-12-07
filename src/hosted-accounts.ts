// Production authentication is email-link based; the localhost password pilot remains isolated.
import { escapeHtml, page } from "./pages";
import { receiptDigest, readForm, InvalidSubmission } from "./submissions";
import { mail, type GuestConfig } from "./guest-intake";
export const userCookie="__Host-bgr-user";
const ttl=7*86400;
const now=()=>Math.floor(Date.now()/1000);
const randomHex=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,"0")).join("");
const cookie=(token:string,age:number)=>userCookie+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
export type HostedAccount={id:string;email:string;display_name:string;role:string};
export function userSession(request:Request) {
 const found=(request.headers.get("cookie")??"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(userCookie+"="));
 const value=found.length===1?found[0].slice(userCookie.length+1):"";
 return /^[a-f0-9]{64}$/.test(value)?value:null;
}
export async function hostedAccount(request:Request,db:D1Database) {
 const token=userSession(request);
 if(!token)return null;
 return db.prepare("SELECT a.id,a.email,a.display_name,a.role FROM accounts a JOIN account_sessions s ON s.account_id=a.id WHERE s.token_hash=? AND s.expires_at>? AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL AND a.role IN ('player','developer')").bind(await receiptDigest(token),now()).first<HostedAccount>();
}
export function hostedView(title:string,html:string,status=200) {
 return page(title,'<div class="wrap interior"><h1>'+escapeHtml(title)+'</h1>'+html+'</div>',status);
}
export function hostedMessage(title:string,message:string,status=200) {
 return hostedView(title,'<p>'+escapeHtml(message)+'</p><p><a href="/account">My Game Radar</a> · <a href="/games">Browse games</a></p>',status);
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
 const row=await db.prepare("INSERT INTO community_limits(scope,period,attempts) VALUES (?,?,1) ON CONFLICT(scope,period) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts").bind(scope,period,limit).first();
 return !!row;
}
function loginPage(register:boolean) {
 return hostedView(register?"Create your account":"Log in",
 '<p>One free account for submitting games, following releases and managing your games. We will email you a secure, single-use sign-in link. No password is required.</p><form method="post" action="'+(register?"/register":"/login")+'" class="card info-panel submission-preview"><label>Email address <input type="email" name="email" required maxlength="254" autocomplete="email"></label><div hidden><label>Leave blank <input name="website_confirm" tabindex="-1" autocomplete="off"></label></div><button class="button primary" type="submit">'+(register?"Create account":"Send sign-in link")+'</button></form><p><a href="'+(register?"/login":"/register")+'">'+(register?"Already registered? Log in":"Create a free account")+'</a></p><p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>');
}
export const hostedAuthPaths=new Set(["/register","/login","/account/confirm","/logout"]);
export async function hostedAuth(request:Request,db:D1Database,config:GuestConfig) {
 const url=new URL(request.url),path=url.pathname;
 try {
  if(request.method==="GET"){
   if(path==="/register"||path==="/login")return loginPage(path==="/register");
   if(path==="/account/confirm"){
    const token=url.searchParams.get("token")??"";
    if(!/^[a-f0-9]{64}$/.test(token)||!await db.prepare("SELECT 1 FROM account_email_links WHERE token_hash=? AND expires_at>?").bind(await receiptDigest(token),now()).first())return hostedMessage("Link expired or invalid","Request a new sign-in link.",410);
    // GET is non-mutating so mail scanners cannot consume the credential.
    return hostedView("Confirm your sign-in",'<p>Continue to your account. For a new account you can enter your display name.</p><form class="card info-panel submission-preview" method="post" action="/account/confirm"><input type="hidden" name="token" value="'+escapeHtml(token)+'"><label>Display name (optional for existing members)<input name="display_name" maxlength="80" autocomplete="nickname"></label><button class="button primary" type="submit">Continue to My Game Radar</button></form>');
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
  if(path==="/register"||path==="/login"){
   const email=field(form,"email",254).toLowerCase();
   if(field(form,"website_confirm",100,false)||! /^[^\s@\r\n]+@[^\s@\r\n]+\.[^\s@\r\n]+$/.test(email)||email.endsWith(".invalid"))throw new InvalidSubmission("Enter a valid email address.");
   const day=new Date().toISOString().slice(0,10),window=String(Math.floor(now()/600));
   if(!await communityLimit(db,"auth-global",day,40)||!await communityLimit(db,"auth-email:"+await receiptDigest(email),window,3))return hostedMessage("Sign-in limit reached","Try again later.",429);
   const token=randomHex(32),digest=await receiptDigest(token),t=now();
   await db.batch([db.prepare("DELETE FROM account_email_links WHERE expires_at<=?").bind(t),db.prepare("DELETE FROM community_limits WHERE (scope LIKE 'auth-email:%' AND length(period)<10 AND CAST(period AS INTEGER)<?) OR (scope='auth-global' AND period<?)").bind(Math.floor(t/600)-144,day),db.prepare("INSERT INTO account_email_links(token_hash,email,expires_at,created_at) VALUES (?,?,?,?)").bind(digest,email,t+900,t)]);
   // Fixed message and destination. The untrusted submitted address is never used as sender.
   const sent=await mail(config,email,"Your Browser Game Radar sign-in link","Open this link to create or access your account:\n\n"+config.origin+"/account/confirm?token="+token+"\n\nThe link expires in 15 minutes. If you did not request it, ignore this email.","account-signin/"+digest,undefined,{kind:"signin",url:config.origin+"/account/confirm?token="+token,label:"Secure sign-in"});
   if(!sent){await db.prepare("DELETE FROM account_email_links WHERE token_hash=?").bind(digest).run();return hostedMessage("Email unavailable","The sign-in email could not be sent. Please try again later.",503);}
   return hostedMessage("Check your email","We sent a secure sign-in link. Open it within 15 minutes to continue. Check your spam folder if needed.");
  }
  if(path==="/account/confirm"){
   const token=field(form,"token",64),name=field(form,"display_name",80,false)||"Radar member";
   if(/[\r\n\t]/.test(name))throw new InvalidSubmission("Enter a single-line display name.");
   if(!/^[a-f0-9]{64}$/.test(token))return hostedMessage("Invalid link","Request a new sign-in link.",400);
   const link=await db.prepare("DELETE FROM account_email_links WHERE token_hash=? AND expires_at>? RETURNING email").bind(await receiptDigest(token),now()).first<{email:string}>();
   if(!link)return hostedMessage("Link expired or used","Request a new sign-in link.",410);
   const stamp=new Date().toISOString();
   // A passwordless account has a random unusable password hash; never authenticate via the local pilot.
   await db.prepare("INSERT INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations,email_verified_at) VALUES (?,?,?,'developer',?,?,600000,?) ON CONFLICT(email) DO NOTHING").bind(crypto.randomUUID(),link.email,name,randomHex(16),randomHex(32),stamp).run();
   const account=await db.prepare("SELECT id,role,disabled_at FROM accounts WHERE email=?").bind(link.email).first<{id:string;role:string;disabled_at:string|null}>();
   if(!account||account.disabled_at||!["player","developer"].includes(account.role))return hostedMessage("Account unavailable","Contact the administrator.",403);
   const session=randomHex(32),previous=userSession(request),t=now();
   const steps=[db.prepare("UPDATE accounts SET email_verified_at=COALESCE(email_verified_at,?) WHERE id=?").bind(stamp,account.id),db.prepare("DELETE FROM account_sessions WHERE expires_at<=?").bind(t),db.prepare("DELETE FROM account_email_links WHERE email=?").bind(link.email),db.prepare("INSERT INTO account_sessions(token_hash,account_id,expires_at,created_at) VALUES (?,?,?,?)").bind(await receiptDigest(session),account.id,t+ttl,t)];
   if(previous)steps.push(db.prepare("DELETE FROM account_sessions WHERE token_hash=?").bind(await receiptDigest(previous)));
   await db.batch(steps);
   return go("/account",cookie(session,ttl));
  }
  return hostedMessage("Method not allowed","Open the account page.",405);
 }catch(e){if(e instanceof InvalidSubmission)return hostedMessage("Check your details",e.message,400);return hostedMessage("Account unavailable","Please try again later.",503);}
}
