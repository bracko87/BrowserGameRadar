import { escapeHtml, page } from "./pages";
import { receiptDigest } from "./submissions";
import { emailHtml, type MailDesign } from "./email-design";
export type GuestEnv={BGR_RESEND_API_KEY?:string;BGR_MAIL_FROM?:string;BGR_ADMIN_EMAIL?:string;BGR_SUPPORT_EMAIL?:string;BGR_PUBLIC_INTAKE?:string};
export type GuestConfig={mailKey:string;from:string;admin:string;support?:string;origin:string;signingKey:string;send:typeof fetch};
const canonical="https://www.browsergameradar.com";
const staging="https://browsergameradar.netlify.app";
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function guestConfig(env:GuestEnv,origin:string,signingKey:string,send:typeof fetch=(input,init)=>fetch(input,init)):GuestConfig|null {
 if(env.BGR_PUBLIC_INTAKE!=="enabled"||![canonical,staging].includes(origin))return null;
 const mailKey=env.BGR_RESEND_API_KEY??"",from=env.BGR_MAIL_FROM??"",admin=env.BGR_ADMIN_EMAIL??"";
 if(!mailKey.startsWith("re_")||!emailPattern.test(from)||!emailPattern.test(admin)||!signingKey)return null;
 const support=(env.BGR_SUPPORT_EMAIL??"").trim();
 return {mailKey,from,admin,support:emailPattern.test(support)?support:undefined,origin,signingKey,send:(input,init)=>send(input,init)};
}
export function guestPage(title:string,message:string,status=200,extra=""){
 return page(title,'<div class="wrap interior"><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(message)+'</p>'+extra+'<p><a href="/games">Browse games</a></p></div>',status);
}
export async function quota(db:D1Database,email:string) {
 const day=new Date().toISOString().slice(0,10);
 // A global bound protects free-tier storage and mail quotas, even if addresses rotate.
 const take=async(scope:string,limit:number)=>{
  const row=await db.prepare("INSERT INTO guest_intake_limits(scope,period,attempts) VALUES (?,?,1) ON CONFLICT(scope,period) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts").bind(scope,day,limit).first();
  return !!row;
 };
 // Check the global budget first to bound even new email quota records.
 if(!await take("global",20))return false;
 return take("email:"+await receiptDigest(email),3);
}
export async function tokenFor(config:GuestConfig,id:string) {
 const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(config.signingKey),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const data=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode("guest-verify-v1:"+id));
 return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function mail(config:GuestConfig,to:string,subject:string,body:string,key:string,replyTo?:string,design?:MailDesign) {
 try{
  const r=await config.send("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+config.mailKey,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify({from:"Browser Game Radar <"+config.from+">",to:[to],subject,text:body,...(design?{html:emailHtml(body,design)}:{}),...(replyTo?{reply_to:replyTo}:{})}),signal:AbortSignal.timeout(8000)});
  if(!r.ok)console.warn("BGR mail provider HTTP status:",r.status);
  return r.ok;
 }catch{console.warn("BGR mail provider request failed");return false;}
}
// The submitter's address is unverified. Only the configured administrator receives intake mail.
export async function notifyAdministrator(db:D1Database,config:GuestConfig,id:string) {
 try {
 const row=await db.prepare("SELECT title,admin_notice_sent_at FROM game_submissions WHERE id=? AND intake_kind='owner_beta' AND review_ready_at IS NOT NULL").bind(id).first<{title:string;admin_notice_sent_at:string|null}>();
 if(!row)return false;
 if(row.admin_notice_sent_at)return true;
 const sent=await mail(config,config.admin,"BrowserGameRadar: new game submission","A game submission is waiting for your review. Contact information and game details are available in the private administrator panel:\n\n"+config.origin+"/review-admin\n\nThe submitted contact address has not necessarily been verified. Review ownership and official links before publishing.","guest-admin/"+id,undefined,{kind:"admin",game:row.title,url:config.origin+"/review-admin",label:"Review submission"});
 if(sent)await db.prepare("UPDATE game_submissions SET admin_notice_sent_at=COALESCE(admin_notice_sent_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=?").bind(id).run();
 return sent;
 }catch{console.warn("BGR notifyAdministrator failed");return false;}
}
export async function sendDecision(db:D1Database,config:GuestConfig,id:string) {
 try {
 const row=await db.prepare("SELECT contact_email,title,status,decision_subject,decision_body,decision_sent_at,(SELECT g.slug FROM submission_publications p JOIN games g ON g.id=p.game_id WHERE p.submission_id=game_submissions.id) AS slug FROM game_submissions WHERE id=? AND intake_kind='owner_beta' AND decision_body IS NOT NULL AND (status='rejected' OR EXISTS(SELECT 1 FROM submission_publications WHERE submission_id=game_submissions.id))").bind(id).first<{contact_email:string;title:string;status:string;slug:string|null;decision_subject:string;decision_body:string;decision_sent_at:string|null}>();
 if(!row)return false;
 if(row.decision_sent_at)return true;
 const sent=await mail(config,row.contact_email,row.decision_subject,row.decision_body,"review-decision/"+id,config.support??config.admin,row.slug?{kind:"approved",game:row.title,url:config.origin+"/games/"+encodeURIComponent(row.slug),label:"View your game"}:{kind:"rejected",game:row.title,url:config.origin+"/submit",label:"Submission information"});
 if(sent)await db.prepare("UPDATE game_submissions SET decision_sent_at=COALESCE(decision_sent_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=?").bind(id).run();
 return sent;
 }catch{console.warn("BGR sendDecision failed");return false;}
}
// Older email links are obsolete; they must never mutate or verify guest identities.
export async function verifyGuest(_request:Request,_db:D1Database,_config:GuestConfig) {
 return guestPage("No email verification required","Thank you for submitting your game. Our administrator will review it and contact you by email if needed.");
}
