import { escapeHtml, page } from "./pages";
import { receiptDigest, readForm } from "./submissions";
export type GuestEnv={BGR_TURNSTILE_SITE_KEY?:string;BGR_TURNSTILE_SECRET?:string;BGR_RESEND_API_KEY?:string;BGR_MAIL_FROM?:string;BGR_ADMIN_EMAIL?:string;BGR_PUBLIC_INTAKE?:string};
export type GuestConfig={siteKey:string;secret:string;mailKey:string;from:string;admin:string;origin:string;signingKey:string;send:typeof fetch};
const canonical="https://www.browsergameradar.com";
const staging="https://browsergameradar.netlify.app";
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function guestConfig(env:GuestEnv,origin:string,signingKey:string,send:typeof fetch=fetch):GuestConfig|null {
 if(env.BGR_PUBLIC_INTAKE!=="enabled"||![canonical,staging].includes(origin))return null;
 const siteKey=env.BGR_TURNSTILE_SITE_KEY??"",secret=env.BGR_TURNSTILE_SECRET??"",mailKey=env.BGR_RESEND_API_KEY??"",from=env.BGR_MAIL_FROM??"",admin=env.BGR_ADMIN_EMAIL??"";
 if(!/^[a-zA-Z0-9_-]{10,100}$/.test(siteKey)||secret.length<20||!mailKey.startsWith("re_")||!emailPattern.test(from)||!emailPattern.test(admin)||!signingKey)return null;
 return {siteKey,secret,mailKey,from,admin,origin,signingKey,send};
}
export function guestPage(title:string,message:string,status=200,extra=""){
 return page(title,'<div class="wrap interior"><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(message)+'</p>'+extra+'<p><a href="/games">Browse games</a></p></div>',status);
}
// Return a bounded, actionable reason without logging credentials or tokens.
export async function challenge(config:GuestConfig,token:string):Promise<string|null> {
 if(!token||token.length>2048)return "The security check did not produce a valid token. Please complete it again.";
 const fail=(reason:string,message:string)=>{console.warn("BGR Turnstile:",reason);return message;};
 try {
  const r=await config.send("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({secret:config.secret,response:token}).toString(),signal:AbortSignal.timeout(8000)});
  if(!r.ok)return fail("provider-http","The security service is temporarily unavailable. Please try again.");
  const data=await r.json<{success:boolean;hostname?:string;action?:string;"error-codes"?:string[]}>();
  if(data.success!==true){
   const codes=Array.isArray(data["error-codes"])?data["error-codes"]:[];
   if(codes.includes("invalid-input-secret")||codes.includes("missing-input-secret"))return fail("secret-configuration","The website security key is not configured correctly. Please contact the administrator.");
   if(codes.includes("timeout-or-duplicate"))return fail("expired-or-reused","The security check expired or was already used. Please try again to get a new check.");
   if(codes.includes("internal-error"))return fail("provider-internal","The security service is temporarily unavailable. Please try again.");
   return fail("invalid-token","The security service rejected the check. Please try again or use a different browser.");
  }
  if(data.hostname!==new URL(config.origin).hostname)return fail("hostname-mismatch","The security check was issued for a different website. Open the official website and try again.");
  if(data.action!=="game-submit")return fail("action-mismatch","The security check does not match the submission form. Refresh the page and try again.");
  return null;
 }catch{return fail("provider-unavailable","The security service is temporarily unavailable. Please try again.");}
}
export async function quota(db:D1Database,email:string) {
 const day=new Date().toISOString().slice(0,10);
 // A global bound protects free-tier storage and mail quotas, even if addresses rotate.
 const take=async(scope:string,limit:number)=>{
  const row=await db.prepare("INSERT INTO guest_intake_limits(scope,period,attempts) VALUES (?,?,1) ON CONFLICT(scope,period) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts").bind(scope,day,limit).first();
  return !!row;
 };
 if(!await take("email:"+await receiptDigest(email),3))return false;
 return take("global",20);
}
export async function tokenFor(config:GuestConfig,id:string) {
 const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(config.signingKey),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const data=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode("guest-verify-v1:"+id));
 return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join("");
}
async function mail(config:GuestConfig,to:string,subject:string,body:string,key:string) {
 try{
  const r=await config.send("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+config.mailKey,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify({from:config.from,to:[to],subject,text:body}),signal:AbortSignal.timeout(8000)});
  return r.ok;
 }catch{return false;}
}
export async function sendVerification(db:D1Database,config:GuestConfig,id:string,email:string) {
 const row=await db.prepare("SELECT verification_sent_at,verification_expires FROM game_submissions WHERE id=? AND public_guest=1 AND status='pending_email'").bind(id).first<{verification_sent_at:string|null;verification_expires:number|null}>();
 if(!row||!row.verification_expires||row.verification_expires<=Math.floor(Date.now()/1000))return false;
 if(row.verification_sent_at)return true;
 const token=await tokenFor(config,id);
 const link=config.origin+"/verify-submission?token="+token;
 const sent=await mail(config,email,"Verify your BrowserGameRadar submission","Confirm your email to send your game to the review queue. Open this link and select Confirm email:\n\n"+link+"\n\nThe link expires in 24 hours. If you did not submit a game, ignore this message.","guest-verify/"+id);
 if(sent)await db.prepare("UPDATE game_submissions SET verification_sent_at=COALESCE(verification_sent_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=?").bind(id).run();
 return sent;
}
export async function verifyGuest(request:Request,db:D1Database,config:GuestConfig) {
 if(request.method!=="GET"&&request.method!=="POST")return guestPage("Method not allowed","Use the email verification link.",405);
 if(request.method==="POST"&&request.headers.get("origin")!==new URL(request.url).origin)return guestPage("Request blocked","Open the original email link.",403);
 let token="";
 try{token=request.method==="GET"?new URL(request.url).searchParams.get("token")??"":(await readForm(request)).get("token")??"";}catch{return guestPage("Invalid link","Open the original email link.",400);}
 if(!/^[a-f0-9]{64}$/.test(token))return guestPage("Invalid link","Open the original email link.",400);
 const row=await db.prepare("SELECT id,status,verification_expires,admin_notice_sent_at FROM game_submissions WHERE verification_hash=? AND public_guest=1").bind(await receiptDigest(token)).first<{id:string;status:string;verification_expires:number;admin_notice_sent_at:string|null}>();
 if(!row||row.verification_expires<=Math.floor(Date.now()/1000)||!["pending_email","pending_review"].includes(row.status))return guestPage("Link unavailable","This link is invalid, expired or no longer active.",410);
 if(request.method==="GET")return guestPage("Confirm your email","Select Confirm email to send your game to the administrator for review.",200,'<form method="post" action="/verify-submission"><input type="hidden" name="token" value="'+escapeHtml(token)+'"><button class="button primary" type="submit">Confirm email</button></form>');
 await db.prepare("UPDATE game_submissions SET status='pending_review',email_verified_at=COALESCE(email_verified_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=? AND public_guest=1 AND status='pending_email' AND verification_expires>?").bind(row.id,Math.floor(Date.now()/1000)).run();
 const current=await db.prepare("SELECT status,admin_notice_sent_at FROM game_submissions WHERE id=?").bind(row.id).first<{status:string;admin_notice_sent_at:string|null}>();
 if(current?.status!=="pending_review")return guestPage("Link unavailable","This submission is no longer active.",410);
 if(!current.admin_notice_sent_at){
  const sent=await mail(config,config.admin,"BrowserGameRadar: new verified game submission","A verified game submission is waiting for review. Sign in to your administrator queue:\n\n"+config.origin+"/review-admin\n\nReview the game details and confirm ownership and links before publishing.","guest-admin/"+row.id);
  if(sent)await db.prepare("UPDATE game_submissions SET admin_notice_sent_at=COALESCE(admin_notice_sent_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=?").bind(row.id).run();
  if(!sent)return guestPage("Email verified","Your submission is in the review queue. The administrator notification could not be sent yet. You may reopen this link and confirm again to retry notification.");
 }
 return guestPage("Email verified","Your game is now awaiting administrator approval. It will not be published until reviewed.");
}
