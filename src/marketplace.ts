import {displayDate} from "./display-date";
import { feedbackPanel } from "./action-feedback";
import {adminFocus,focusNotice} from "./admin-overview";
import { homepageHousePromotions } from "./catalog";
import { housePromotionCard } from "./pages";
import {promotionCapacity,promotionPool,choosePromotions,type Promotion} from "./ad-rotation";
import {beginAdvertisingCheckout,reconcileExistingAdvertisingPayment,type StripeAdConfig} from "./stripe-ads";
import { adminScreen } from "./admin-layout";
import { field, go, type HostedAccount } from "./hosted-accounts";
import { readForm, submissionInput, InvalidSubmission } from "./submissions";
import { mail, type GuestConfig } from "./guest-intake";
import { esc, now, day, uuid, visible, screen, fail, input, area, hidden, button, checkbox, startForm, safeHttps, selectGames, selectedGame, cover, validDate } from "./expansion-common";

const types=["Social media","Website links","Website banners or buttons","Newsletter promotion","Referral program","In-game coins or rewards","Premium membership benefits","Other"];
const offered=(name:string,selected:string[]=[])=>'<fieldset><legend>'+ (name==="types"?"Promotion types offered":"Promotion types requested")+'</legend><div class="submission-options">'+types.map(t=>checkbox(name,t,t,selected.includes(t))).join("")+'</div></fieldset>';
function checked(f:URLSearchParams,name:string){const v=f.getAll(name);if(!v.length||v.length>types.length||!v.every(t=>types.includes(t)))throw new InvalidSubmission("Choose valid promotion types.");return [...new Set(v)];}
type Offer={id:string;game_id:string;account_id:string;types:string;requested:string;terms:string;partners:string;available:string;contact_email:string;status:string;reason:string;created_at:string;updated_at:string;title:string;slug:string;artwork:string|null;development_status:string;category:string|null;platforms:string|null};
const offerSelect="SELECT o.*,g.title,g.slug,d.artwork,d.development_status,(SELECT name FROM categories WHERE id=d.primary_category_id) AS category,(SELECT group_concat(p.name,', ') FROM game_platforms gp JOIN platforms p ON p.slug=gp.platform_slug WHERE gp.game_id=g.id) AS platforms FROM promotion_offers o JOIN games g ON g.id=o.game_id JOIN public_game_details d ON d.game_id=g.id";
function tags(s:string){return JSON.parse(s) as string[];}
const rules='<details class="card info-panel"><summary><strong>Rules and how it works</strong></summary><p>Both games must agree on the type of promotion, placement, duration and benefits before starting. Browser Game Radar connects potential partners; it does not guarantee their agreements or results. No spam, fake votes, artificial traffic or misleading offers. Coins, referrals and premium benefits are negotiated independently; no automatic transfer takes place. Contact details remain private until an application is sent with consent.</p></details>';
export async function promotionPublic(db:D1Database,request:Request){
 const query=new URL(request.url).searchParams,q=(query.get("q")??"").trim().slice(0,80),type=query.get("type")??"",page=Math.min(400,Math.max(1,Number(query.get("page"))||1));
 const rows=(await db.prepare(offerSelect+" JOIN accounts a ON a.id=o.account_id WHERE o.status='active' AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL AND "+visible+" AND EXISTS(SELECT 1 FROM game_owners WHERE game_id=o.game_id AND account_id=o.account_id) AND (?='' OR instr(lower(g.title||' '||o.terms),lower(?))>0) AND (?='' OR EXISTS(SELECT 1 FROM json_each(o.types) WHERE value=?)) ORDER BY o.updated_at DESC,o.id LIMIT 21 OFFSET ?").bind(q,q,types.includes(type)?type:"",types.includes(type)?type:"",(Math.floor(page)-1)*20).all<Offer>()).results;
 const href=(n:number)=>"/cross-promotion?page="+n+"&amp;q="+encodeURIComponent(q)+"&amp;type="+encodeURIComponent(type);
 return screen("Cross-Promotion Marketplace",'<p>Find games interested in reciprocal promotion.</p>'+rules+'<p><a class="button primary" href="/cross-promotion/manage">Submit my game / Manage offers</a></p><form method="get" action="/cross-promotion" class="card info-panel submission-preview">'+input("Search games","q",q,80)+'<label>Promotion type<select name="type"><option value="">All types</option>'+types.map(t=>'<option'+(t===type?' selected':'')+'>'+esc(t)+'</option>').join("")+'</select></label>'+button("Filter")+'</form>'+ (rows.slice(0,20).map(o=>'<article class="card market-card">'+cover(o.artwork)+'<div class="market-copy"><h2><a href="/games/'+esc(o.slug)+'">'+esc(o.title)+'</a></h2><p>'+esc([o.category,o.platforms,o.development_status].filter(Boolean).join(" · "))+'</p><p>'+esc(tags(o.types).join(" · "))+'</p><p>'+esc(o.terms.slice(0,180))+'</p><details><summary>View offer details</summary><p>Offered: '+esc(tags(o.types).join(", "))+'</p><p>Requested: '+esc(tags(o.requested).join(", "))+'</p><p class="community-copy">'+esc(o.terms)+'</p><p>Desired partners: '+esc(o.partners||"Open to proposals")+'</p><p>Availability: '+esc(o.available||"By agreement")+'</p><p>Updated: '+esc(displayDate(o.updated_at))+'</p></details><p><a class="button primary" href="/cross-promotion/apply?offer='+o.id+'">Apply for cross-promotion</a></p></div></article>').join("")||'<p class="card empty">No active offers yet.</p>')+'<p>'+(page>1?'<a href="'+href(page-1)+'">Previous</a> · ':'')+'Page '+Math.floor(page)+(rows.length>20?' · <a href="'+href(page+1)+'">Next</a>':'')+'</p>');
}
export async function promotionMember(db:D1Database,a:HostedAccount,request:Request,config:GuestConfig){
 const u=new URL(request.url),apply=u.pathname==="/cross-promotion/apply",id=u.searchParams.get("offer")??"";
 if(apply){
  const o=uuid.test(id)?await db.prepare(offerSelect+" JOIN accounts a ON a.id=o.account_id WHERE o.id=? AND o.status='active' AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL AND "+visible+" AND EXISTS(SELECT 1 FROM game_owners WHERE game_id=o.game_id AND account_id=o.account_id)").bind(id).first<Offer>():null;
  if(!o||o.account_id===a.id)return fail("This partnership offer is unavailable.",404);
  const path="/cross-promotion/apply?offer="+id;
  if(request.method==="GET")return screen("Apply for cross-promotion",'<p>Partner: '+esc(o.title)+'</p>'+startForm(path)+await selectGames(db,a,true)+offered("types")+area("Your proposal","proposal","",3000)+checkbox("consent","yes","Share my verified email ("+a.email+") and proposal with the offer owner.")+button("Send application")+'</form>');
  const f=await readForm(request),g=await selectedGame(db,a,field(f,"game",80),true),t=checked(f,"types"),proposal=field(f,"proposal",3000);
  if(g.id===o.game_id||f.get("consent")!=="yes")return fail("Choose another game and confirm contact sharing.");
  const newId=crypto.randomUUID();
  const r=await db.prepare("INSERT INTO promotion_applications(id,offer_id,game_id,account_id,proposal,types,reply_email,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM promotion_offers WHERE id=? AND status='active') AND (SELECT COUNT(*) FROM promotion_applications WHERE account_id=? AND substr(created_at,1,10)=date('now'))<5 ON CONFLICT(offer_id,account_id,game_id) DO NOTHING").bind(newId,id,g.id,a.id,proposal,JSON.stringify(t),a.email,now(),id,a.id).run();
  if(!r.meta.changes)return fail("Already applied, offer unavailable, or daily application limit reached.",409);
  const sent=await mail(config,o.contact_email,"Cross-promotion proposal for "+o.title,g.title+" proposes: "+t.join(", ")+"\n\n"+proposal+"\n\nReply contact: "+a.email+"\n\nManage applications: "+config.origin+"/cross-promotion/manage","promotion/"+newId,a.email,{kind:"community",url:config.origin+"/cross-promotion/manage",label:"Manage applications"});
  await db.prepare("UPDATE promotion_applications SET delivery=? WHERE id=?").bind(sent?"sent":"failed",newId).run();
  return screen("Application submitted",'<p>'+(sent?"The email provider accepted your proposal.":"Your proposal is saved in the offer owner's dashboard, but email delivery could not be confirmed.")+'</p><a href="/cross-promotion">Browse offers</a>');
 }
 const path="/cross-promotion/manage",editId=u.searchParams.get("edit")??"";
 if(request.method==="GET"){
  const rows=(await db.prepare(offerSelect+" WHERE o.account_id=? ORDER BY o.created_at DESC LIMIT 100").bind(a.id).all<Offer>()).results;
  const edit=editId?rows.find(o=>o.id===editId&&["pending","active","paused"].includes(o.status)):undefined;
  if(editId&&!edit)return fail("Offer not found.",404);
  const apps=(await db.prepare("SELECT p.*,g.title,o2.title AS target FROM promotion_applications p JOIN promotion_offers o ON o.id=p.offer_id JOIN games g ON g.id=p.game_id JOIN games o2 ON o2.id=o.game_id WHERE o.account_id=? ORDER BY p.created_at DESC LIMIT 100").bind(a.id).all<{title:string;target:string;proposal:string;types:string;reply_email:string;delivery:string}>()).results;
  return screen("Manage cross-promotion",'<p>Submit an offer for a game you manage. Your verified account email is used for applications and never displayed publicly.</p>'+startForm(path)+hidden("id",edit?.id??"")+(edit?hidden("game",edit.slug)+"<p>"+esc(edit.title)+"</p>":await selectGames(db,a,true))+offered("types",edit?tags(edit.types):[])+offered("requested",edit?tags(edit.requested):[])+area("Proposed terms","terms",edit?.terms??"",3000)+input("Desired partners","partners",edit?.partners??"",500)+input("Available dates","available",edit?.available??"",100)+input("Cross-promotion email (verified account address)","email",a.email,254,"email",true)+button("Submit for review")+'</form><h2>My offers</h2>'+rows.map(o=>'<section class="card info-panel"><h3>'+esc(o.title)+'</h3><p>'+esc(o.status)+' · '+esc(o.reason)+'</p>'+(['pending','active','paused'].includes(o.status)?'<p><a href="'+path+'?edit='+o.id+'">Edit offer</a></p>'+startForm(path)+hidden("id",o.id)+(o.status==="active"?'<button name="action" value="pause" class="button secondary">Pause</button>':'')+(o.status==="paused"?'<button name="action" value="resume" class="button secondary">Resume (review required)</button>':'')+'<button name="action" value="close" class="button secondary">Close offer</button></form>':'')+'</section>').join("")+'<h2>Received applications</h2>'+ (apps.map(x=>'<section class="card info-panel"><h3>'+esc(x.title)+' → '+esc(x.target)+'</h3><p>'+esc(tags(x.types).join(", "))+'</p><p class="community-copy">'+esc(x.proposal)+'</p><p>Reply: '+esc(x.reply_email)+'</p><p>Email: '+esc(x.delivery)+'</p></section>').join("")||'<p>No applications yet.</p>'));
 }
 const f=await readForm(request),offerId=field(f,"id",36,false),action=f.get("action")??"";
 if(["pause","close","resume"].includes(action)){
  const from=action==="pause"?"active":action==="resume"?"paused":"pending,active,paused";
  const allowed=from.split(",");
  await db.prepare("UPDATE promotion_offers SET status=?,updated_at=? WHERE id=? AND account_id=? AND status IN ("+allowed.map(()=>"?").join(",")+")").bind(action==="pause"?"paused":action==="resume"?"pending":"closed",now(),offerId,a.id,...allowed).run();
  return go(path);
 }
 const g=await selectedGame(db,a,field(f,"game",80),true),t=checked(f,"types"),requested=checked(f,"requested"),terms=field(f,"terms",3000),partners=field(f,"partners",500,false),available=field(f,"available",100,false);
 if(field(f,"email",254).toLowerCase()!==a.email.toLowerCase())return fail("Use your verified account email.");
 if(offerId){
  const r=await db.prepare("UPDATE promotion_offers SET types=?,requested=?,terms=?,partners=?,available=?,contact_email=?,status='pending',updated_at=?,reason='' WHERE id=? AND game_id=? AND account_id=? AND status IN ('pending','active','paused')").bind(JSON.stringify(t),JSON.stringify(requested),terms,partners,available,a.email,now(),offerId,g.id,a.id).run();
  if(!r.meta.changes)return fail("Offer unavailable.",404);
 }else{
  const r=await db.prepare("INSERT INTO promotion_offers(id,game_id,account_id,types,requested,terms,partners,available,contact_email,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,'pending',?,? WHERE NOT EXISTS(SELECT 1 FROM promotion_offers WHERE game_id=? AND status IN ('pending','active','paused')) AND (SELECT COUNT(*) FROM promotion_offers WHERE account_id=? AND substr(created_at,1,10)=date('now'))<5").bind(crypto.randomUUID(),g.id,a.id,JSON.stringify(t),JSON.stringify(requested),terms,partners,available,a.email,now(),now(),g.id,a.id).run();
  if(!r.meta.changes)return fail("One current offer per game, maximum five new offers per day.",409);
 }
 return go(path);
}
export async function promotionAdmin(db:D1Database,request:Request){
 const path="/review-admin?section=promotion";
 if(request.method==="POST"){
  const f=await readForm(request),id=field(f,"id",36),action=field(f,"action",20),reason=field(f,"reason",1000,action==="reject");
  if(!["approve","reject","close"].includes(action))return fail("Invalid review.");
  const r=await db.prepare("UPDATE promotion_offers SET status=?,reason=?,updated_at=? WHERE id=? AND status IN ('pending','active','paused') AND (?<>'approve' OR (status='pending' AND EXISTS(SELECT 1 FROM game_owners WHERE game_id=promotion_offers.game_id AND account_id=promotion_offers.account_id)))").bind(action==="approve"?"active":action==="reject"?"rejected":"closed",reason,now(),id,action).run();
  if(!r.meta.changes)return fail("Offer unavailable.",409);
  return go(path);
 }
 const focus=adminFocus(request);
 const rows=(await db.prepare(offerSelect+(focus?" WHERE o.id=?":"")+" ORDER BY CASE WHEN o.status='pending' THEN 0 ELSE 1 END,o.updated_at DESC LIMIT 100").bind(...(focus?[focus]:[])).all<Offer>()).results;
 return adminScreen("Cross-promotion moderation","promotion",focusNotice(focus)+rows.map(o=>'<section class="card info-panel"><h2>'+esc(o.title)+' · '+esc(o.status)+'</h2><p>'+esc(o.contact_email)+'</p><p>Offered: '+esc(tags(o.types).join(", "))+'</p><p>Requested: '+esc(tags(o.requested).join(", "))+'</p><p class="community-copy">'+esc(o.terms)+'</p><p>'+esc(o.partners)+' · '+esc(o.available)+'</p>'+ (['pending','active','paused'].includes(o.status)?startForm(path)+hidden("id",o.id)+input("Decision note","reason","",1000)+(o.status==="pending"?'<button name="action" value="approve" class="button primary">Approve offer</button><button name="action" value="reject" class="button secondary">Reject</button>':'')+'<button name="action" value="close" class="button secondary">Close offer</button></form>':'')+'</section>').join(""));
}

type Ad={id:string;game_id:string;account_id:string;creative_url:string;message:string;billing_email:string;requested_start:string;status:string;reason:string;starts_at:string|null;ends_at:string|null;title:string;slug:string;artwork:string|null;payment_state?:string|null;payment_intent?:string|null;refunded_cents?:number;live_mode?:boolean};
const adSelect="SELECT r.*,g.title,g.slug,d.artwork FROM advertising_requests r JOIN games g ON g.id=r.game_id JOIN public_game_details d ON d.game_id=g.id";
const adPaymentSelect="SELECT r.*,g.title,g.slug,d.artwork,p.state AS payment_state,p.payment_intent,p.refunded_cents,p.live_mode FROM advertising_requests r JOIN games g ON g.id=r.game_id JOIN public_game_details d ON d.game_id=g.id LEFT JOIN advertising_payments p ON p.request_id=r.id";
const tomorrow=()=>new Date(Date.now()+86400000).toISOString().slice(0,10);
const campaignDays=30;
const advertisingFinalSaleNotice='<p class="ad-payment-policy"><strong>Final sale — no voluntary refunds.</strong> Once payment is confirmed, the approved campaign is locked for its reserved 30 days. No cancellation, changes to dates or banner, or refund for a change of mind, unused days or disappointing results. Mandatory statutory rights remain unaffected.</p>';
const latestStart="9999-12-01";
function campaignDate(s:string,offset:number){return new Date(Date.parse(s+"T00:00:00Z")+offset*86400000).toISOString().slice(0,10);}
function campaignRange(start:string,endExclusive?:string|null){return validDate(start)&&start<=latestStart?esc(displayDate(start))+" – "+esc(displayDate(endExclusive&&validDate(endExclusive)?campaignDate(endExclusive,-1):campaignDate(start,campaignDays-1))):"To be confirmed";}
function campaignReason(r:Ad){
 if(r.status==="rejected"||r.status==="cancelled")return feedbackPanel(r.reason.trim()||"No explanation was recorded for this older campaign. Contact support@browsergameradar.com for clarification.",409,{heading:r.status==="rejected"?"Reason for rejection":"Reason for cancellation",next:"You can submit a new request after resolving the issue."});
 if(r.status==="pending")return '<p class="muted">Your request is awaiting administrator review. No payment is due yet.</p>';
 return r.reason?'<p class="ad-decision-note"><strong>Administrator note:</strong> '+esc(r.reason)+'</p>':"";
}
function adStatus(r:Ad){return r.status==="active"?(r.ends_at&&r.ends_at<=day()?"Expired":r.starts_at&&r.starts_at>day()?"Scheduled":"Active"):r.status==="approved"?"Approved · awaiting payment":r.status==="pending"?"Awaiting review":r.status==="cancelled"?"Cancelled":"Rejected";}
function campaignNextStep(r:Ad,managed:boolean,paymentsEnabled:boolean,administrator=false){
 if(!managed)return "";
 if(r.payment_state==="review")return '<p class="muted"><strong>Next step:</strong> '+(administrator?"Reconcile the payment with Stripe before making any change.":"Contact support. Your payment requires administrator review.")+'</p>';
 if(r.status!=="approved")return "";
 const note=administrator?(paymentsEnabled?"The advertiser must complete the €9 Stripe payment. Do not activate or mark this campaign as paid manually.":"Stripe checkout is disabled. Configure live Stripe credentials before asking the advertiser to pay. Do not mark the campaign as paid manually."):paymentsEnabled?"Complete the €9 Stripe checkout before the reserved start date. Once payment is verified, your banner is scheduled automatically.":"Your dates have been approved, but online payment is currently unavailable. No payment is due until checkout is available. If the reservation expires, request new dates.";
 return '<p class="muted"><strong>Next step:</strong> '+esc(note)+'</p>';
}
function paymentStatus(r:Ad){return r.payment_state?(({creating:"Checkout being prepared",open:"Awaiting Stripe payment",paid:"Paid",expired:"Checkout expired",refunded:"Refunded",review:"Payment needs administrator review"} as Record<string,string>)[r.payment_state]??r.payment_state):"Not paid";}
function daysRemaining(r:Ad){return r.ends_at?Math.max(0,Math.ceil((Date.parse(r.ends_at)-Date.parse(day()))/86400000)):0;}
export async function advertisePublic(db:D1Database,request?:Request){
 const returned=request?new URL(request.url).searchParams.get("payment"):null;
 const notice=returned==="checked"?'<p class="card info-panel" role="status">Stripe payment status checked. See the latest campaign status below.</p>':returned==="returned"?'<p class="card info-panel" role="status">Returned from Stripe. Payment is confirmed separately. <a href="/advertise/request">Check my campaign status</a></p>':returned==="cancelled"?'<p class="card info-panel" role="status">Checkout closed. <a href="/advertise/request">Return to my campaigns</a></p>':"";
 const pool=await activePromotionPool(db);
 const n=await db.prepare("SELECT COUNT(*) AS n FROM advertising_requests WHERE status IN ('approved','active') AND starts_at<=date('now') AND ends_at>date('now')").first<{n:number}>();
 const house=await homepageHousePromotions(db,false);
 const complimentaryVisible=new Set(pool.filter(p=>!p.paid).map(p=>p.slug));
 const examples=[house.propeloton&&complimentaryVisible.has(house.propeloton.slug)?housePromotionCard(house.propeloton,"premium",true):"",house.grepolis&&complimentaryVisible.has(house.grepolis.slug)?housePromotionCard(house.grepolis,"sponsored",true):""].filter(Boolean).join("");
 const available=Math.max(0,promotionCapacity-Math.max(pool.length,n?.n??0));
 const paidAvailable=Math.max(0,promotionCapacity-(n?.n??0));
 const slots=Array.from({length:available},(_,i)=>'<article class="card ad-availability"><span class="eyebrow">Campaign space '+(i+1)+'</span><h3>'+(i<available?"Available":"Currently booked")+'</h3><p>'+(i<available?"30 days of rotating sponsored visibility.":"Request a future campaign date.")+'</p><a class="button secondary" href="/advertise/request">'+(i<available?"Request this placement":"Request future dates")+'</a></article>').join("");
 return screen("Advertise",notice+'<div class="advertise-layout"><section class="ad-hero card"><div><p class="eyebrow">Premium game promotion</p><h2>Put your game on the radar.</h2><p>Reach visitors browsing Browser Game Radar with clearly labeled sponsored banners on the homepage, game directory, rankings, news and discovery pages.</p><div class="ad-benefits"><span>30 days of promotion</span><span>Rotating placements</span><span>Independent of rankings</span></div></div><div class="ad-price"><span class="eyebrow">Campaign price</span><strong>€9</strong><span>per 30 days · one campaign</span><a class="button primary" href="/advertise/request">Submit advertising request</a><small>Review required before payment</small></div></section><section class="ad-showcase"><div class="ad-section-heading"><h2>Current complimentary promotions</h2><p>Examples of our full-color homepage banner placements.</p></div><div class="ad-slots">'+(examples||'<p>No complimentary promotions currently displayed.</p>')+'</div></section><section><div class="ad-section-heading"><h2>Advertising availability</h2><p>'+pool.length+' of 5 rotating game spots currently displayed. '+paidAvailable+' paid campaign spaces available today, including replaceable complimentary placements. Future dates subject to approval.</p></div><div class="ad-availability-grid">'+(slots||'<p class="card info-panel">All display spots are occupied. Complimentary placements may be replaced by approved paid campaigns.</p>')+'</div></section><section class="card ad-how"><h2>How it works</h2><div class="ad-steps"><div><strong>01 · Submit</strong><p>Choose your published game, banner and preferred date.</p></div><div><strong>02 · Review</strong><p>We check the creative and campaign availability.</p></div><div><strong>03 · Payment</strong><p>Pay securely with Stripe after approval, once online payments are enabled.</p></div><div><strong>04 · Promotion</strong><p>Your approved campaign runs for 30 days.</p></div></div><p class="muted">Paid visibility never changes organic rankings, votes or awards. No guaranteed visits or clicks. No automatic renewal. The total checkout price is €9.00; tax treatment is confirmed before payments are enabled.</p>'+advertisingFinalSaleNotice+'</section></div>');
}
function memberCampaignCard(r:Ad,managed:boolean,payments:StripeAdConfig|null|undefined,path:string){
 const status=adStatus(r),tone=r.payment_state==="review"?"warning":status==="Active"||status==="Scheduled"?"success":status==="Awaiting review"||r.status==="approved"?"warning":r.status==="rejected"?"danger":"neutral";
 const payment=managed?paymentStatus(r):"";
 const dates=(r.starts_at&&r.ends_at)?"Confirmed campaign":"Requested campaign";
 const activeNote=r.status==="active"?(status==="Scheduled"?"30 days from scheduled start":status==="Expired"?"Campaign has ended.":daysRemaining(r)+" days remaining"):"";
 const note=campaignReason(r)+campaignNextStep(r,managed,!!payments)+(r.payment_state==="paid"?'<p class="ad-payment-policy"><strong>Paid campaign locked.</strong> No voluntary cancellations or refunds. Mandatory statutory rights remain unaffected.</p>':"")+(activeNote?'<p class="muted">'+esc(activeNote)+'</p>':"");
 const checkout=payments&&r.status==="approved"&&(!r.payment_state||["creating","open"].includes(r.payment_state))?startForm(path)+hidden("id",r.id)+hidden("action","checkout")+advertisingFinalSaleNotice+checkbox("terms","yes","I confirm the 30-day campaign, the reserved dates and €9 total price. I accept the advertising terms and understand this is a final sale with no voluntary refunds; mandatory statutory rights remain unaffected.")+'<p><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>'+button(r.payment_state==="open"?"Resume Stripe Checkout":"Pay €9 securely with Stripe")+'</form>':"";
 const verify=payments&&r.status==="approved"&&["open","creating","review"].includes(r.payment_state??"")?startForm(path)+hidden("id",r.id)+hidden("action","verify-payment")+'<p class="muted">Already paid? Check the existing payment without charging again.</p><button class="button secondary" type="submit">Check payment status</button></form>':"";
 return '<article class="card info-panel ad-campaign member-campaign"><header class="member-campaign-header"><div><span class="member-campaign-eyebrow">Advertising campaign</span><h3>'+esc(r.title)+'</h3></div><span class="member-campaign-status member-campaign-status-'+tone+'">'+esc(status)+'</span></header><div class="member-campaign-body"><figure class="member-campaign-creative">'+cover(r.creative_url||r.artwork)+'<figcaption>'+(r.creative_url?"Custom advertising banner":"Game cover · default banner")+'</figcaption></figure><div class="member-campaign-info"><dl class="member-campaign-facts"><div class="member-campaign-period"><dt>'+dates+' (UTC)</dt><dd>'+campaignRange(r.starts_at??r.requested_start,r.ends_at)+'</dd></div><div><dt>Duration</dt><dd>30 days</dd></div><div><dt>Campaign price</dt><dd>€9.00</dd></div>'+(managed?'<div class="member-campaign-payment"><dt>Payment status</dt><dd>'+esc(payment)+(r.refunded_cents?' · Refunded €'+(r.refunded_cents/100).toFixed(2):"")+'</dd></div>':"")+'</dl>'+ (note?'<div class="member-campaign-note">'+note+'</div>':"")+'</div></div>'+(checkout||verify?'<div class="member-campaign-checkout">'+checkout+verify+'</div>':"")+'</article>';
}
export async function advertisingMember(db:D1Database,a:HostedAccount,request:Request,payments?:StripeAdConfig|null,config?:GuestConfig){
 const path="/advertise/request",managed=payments!==undefined;
 const messageLimit=300;
 const minimum=managed?tomorrow():day();
 async function render(draft?:URLSearchParams,error?:string,status=200){
  const value=(key:string)=>draft?.get(key)??"";
  const promotionMessage=value("message").replace(/\r\n?/g,"\n");
  const chosen=validDate(value("requested_start"))&&value("requested_start")>=minimum&&value("requested_start")<=latestStart?value("requested_start"):minimum;
  const rows=(await db.prepare((managed?adPaymentSelect:adSelect)+" WHERE r.account_id=? ORDER BY r.created_at DESC LIMIT 100").bind(a.id).all<Ad>()).results;
  const returned=new URL(request.url).searchParams.get("payment");
  const notice=returned==="returned"?'<p class="card info-panel" role="status">Returned from Stripe. Only a verified payment confirmation activates your campaign. Refresh this page to see the current status.</p>':returned==="cancelled"?'<p class="card info-panel" role="status">Checkout was closed. An open checkout may be resumed from your request.</p>':"";
  const submitted=new URL(request.url).searchParams.get("submitted");
  const saved=rows.find(r=>r.id===submitted);
  const feedback=error?feedbackPanel(error,status,{heading:"Check your advertising request",next:"Your text entries are retained. If you selected an image file, please select it again before submitting."}):saved?feedbackPanel("Your advertising request for "+saved.title+" was received. No payment has been taken at submission.",201,{heading:"Advertising request submitted",next:"You can review its current status under My campaigns below."}):"";
  return screen("Advertising request",feedback+notice+'<section class="card info-panel ad-request-details"><div class="ad-request-summary"><div><span>Campaign price</span><strong>€9 total</strong></div><div><span>Campaign duration</span><strong>30 calendar days</strong></div><div><span>Earliest requested start (UTC)</span><strong>'+esc(displayDate(minimum))+'</strong></div></div><p>Choose your published game, banner and preferred start date. We review your request and reserve the dates if space is available. You pay only after approval. Your campaign runs for 30 consecutive days, starting on the approved date. No automatic renewal.</p>'+advertisingFinalSaleNotice+'<p class="muted">Dates are UTC. Requests may be made for '+(managed?'tomorrow or any later date':'today or any later date')+'; approval and payment must be completed before a paid campaign begins. The displayed dates are a request, not a confirmed reservation.'+(managed&&!payments?' Online payment is currently unavailable. You can still submit a request for review.':"")+'</p></section>'+'<form id="advertising-request-form" method="post" enctype="multipart/form-data" class="card info-panel submission-preview" action="/advertise/request">'+await selectGames(db,a,true,value("game"))+input("Creative / banner URL (optional)","creative_url",value("creative_url"),1000,"url")+'<label>Upload banner image (optional)<small>PNG, JPEG or WebP · Max. 2 MiB · Recommended: 1600 × 700 px. Choose a URL or upload an image; leave both empty to use your game cover.</small><input type="file" name="upload_banner" accept="image/png,image/jpeg,image/webp"></label><div class="advertising-upload-preview" hidden><img alt="Selected banner preview"><p class="muted">Preview of your custom advertising banner</p></div><p id="advertising-upload-feedback" role="status" hidden></p>'+'<label for="ad-promotion-message">Promotion message <small>Maximum '+messageLimit+' characters</small><textarea id="ad-promotion-message" name="message" maxlength="'+messageLimit+'" rows="5" required aria-describedby="ad-message-count">'+esc(promotionMessage)+'</textarea><small id="ad-message-count">'+promotionMessage.length+' / '+messageLimit+' characters</small></label>'+input("Requested start date","requested_start",chosen,10,"date",true).replace('type="date"','type="date" min="'+minimum+'" max="'+latestStart+'"')+'<div class="ad-request-period"><strong>Proposed campaign period</strong><output id="ad-campaign-period" for="requested_start">'+campaignRange(chosen)+'</output><span>30 days · €9 total · inclusive dates (UTC)</span></div><p class="muted ad-date-help">Earliest start: '+esc(displayDate(minimum))+' (UTC). The start date is confirmed during review.</p><div class="ad-account-contact"><strong>Campaign contact</strong><span>'+esc(a.email)+'</span><small>Automatically taken from your verified account. No additional email verification is required. <a href="/account/settings">Account settings</a></small></div>'+button("Submit advertising request")+'</form><div class="member-campaign-list-heading"><h2>My campaigns</h2><span>'+rows.length+' '+(rows.length===1?'campaign':'campaigns')+'</span></div>'+(rows.map(r=>memberCampaignCard(r,managed,payments,path)).join("")||'<p class="card empty">No advertising campaigns yet.</p>'),status);
 }
 if(request.method==="GET")return render();
 const {form:f,media}=await submissionInput(request,true);
 if(f.get("action")==="verify-payment"){
  if(media.length)return fail("Image uploads are only accepted when creating a campaign.");
  if(!payments)return fail("Online advertising payments are not enabled.",503);
  try{
   if(!await reconcileExistingAdvertisingPayment(db,payments,field(f,"id",36),a.id))return go(path);
   return go(path+"?payment=checked");
  }catch{return screen("Payment status temporarily unavailable",'<p>We could not confirm the existing payment. Do not pay again. Please try checking its status later or contact support.</p><a href="'+path+'">My campaigns</a>',503);}
 }
 if(f.get("action")==="checkout"){
  if(media.length)return fail("Image uploads are only accepted when creating a campaign.");
  if(!payments)return fail("Online advertising payments are not enabled.",503);
  if(f.get("terms")!=="yes")return fail("Confirm the campaign terms, final-sale policy and price.");
  let url:string|null;try{url=await beginAdvertisingCheckout(db,payments,field(f,"id",36),a.id);}catch(error){if(!payments.live){const code=(error as {code?:unknown})?.code;console.error("Stripe sandbox checkout failed: "+(typeof code==="string"&&/^STRIPE_[A-Z0-9_]+$/.test(code)?code:"STRIPE_CHECKOUT_UNCLASSIFIED"));}return screen("Checkout temporarily unavailable",'<p>We could not prepare your payment. No new charge is requested from this page. Please retry from My campaigns or contact support if the problem persists.</p><a href="/advertise/request">My campaigns</a>',503);}
  return url?screen("Secure Stripe Checkout",'<section class="card info-panel"><h2>€9.00 · 30-day advertising campaign</h2><p>Your reservation is ready. Continue to Stripe to confirm payment. You will not be charged until you complete checkout.</p>'+advertisingFinalSaleNotice+'<p><a id="stripe-ad-checkout-continue" class="button primary" href="'+esc(url)+'">Continue to Stripe →</a></p><p><a href="/advertise/request">Back to my campaigns</a></p></section>'):screen("Checkout unavailable",'<p>The reservation is no longer available for a new checkout, or payment has already been confirmed. Check your campaign status or contact support.</p><a href="'+path+'">My campaigns</a>',409);
 }
 let date:string,creative:string,message:string,g:Awaited<ReturnType<typeof selectedGame>>;
 try{
  date=field(f,"requested_start",10,false);
  if(!validDate(date)||date<minimum||date>latestStart)return render(f,"The requested start date is too early or invalid. Choose "+displayDate(minimum)+" or a later date (UTC). A campaign runs for 30 consecutive days.",400);
  g=await selectedGame(db,a,field(f,"game",80),true);
  creative=safeHttps(field(f,"creative_url",1000,false));
  const messages=f.getAll("message");
  if(messages.length===1){
   const normalized=messages[0].replace(/\r\n?/g,"\n");
   f.set("message",normalized);
   if(normalized.length>messageLimit)return render(f,"Promotion message must be "+messageLimit+" characters or fewer. Shorten it before submitting.",400);
  }
  try{message=field(f,"message",messageLimit);}catch(e){if(e instanceof InvalidSubmission)return render(f,"Enter a valid promotion message of 1–"+messageLimit+" characters.",400);throw e;}
 }catch(e){if(e instanceof InvalidSubmission)return render(f,e.message,400);throw e;}
 // Billing identity is taken exclusively from the verified signed-in account.
 // Never validate or trust an email supplied by the browser (including older forms).
 const id=crypto.randomUUID(),upload=media[0];
 if(upload&&creative)return render(f,"Choose either a banner URL or an uploaded image, not both.",400);
 const creativePath=upload?"/ad-media/"+id:creative;
 const insert=db.prepare("INSERT INTO advertising_requests(id,game_id,account_id,creative_url,message,billing_email,requested_start,created_at,status) SELECT ?,?,?,?,?,?,?,?,'pending' WHERE NOT EXISTS(SELECT 1 FROM advertising_requests WHERE game_id=? AND (status IN ('pending','approved') OR (status='active' AND ends_at>date('now')))) AND (SELECT COUNT(*) FROM advertising_requests WHERE account_id=? AND substr(created_at,1,10)=date('now'))<3").bind(id,g.id,a.id,creativePath,message,a.email,date,now(),g.id,a.id);
 const r=upload?(await db.batch([insert,db.prepare("INSERT INTO advertising_creative_media(request_id,mime,data) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM advertising_requests WHERE id=? AND account_id=?)").bind(id,upload.mime,upload.data,id,a.id)]))[0]:await insert.run();
 if(!r.meta.changes){
  const current=await db.prepare("SELECT status FROM advertising_requests WHERE game_id=? AND (status IN ('pending','approved') OR (status='active' AND ends_at>date('now'))) ORDER BY created_at DESC LIMIT 1").bind(g.id).first<{status:string}>();
  if(current)return render(f,"This game already has "+(current.status==="pending"?"a request awaiting review":current.status==="approved"?"an approved reservation awaiting payment":"an active or scheduled campaign")+". Only one current advertising request per game is allowed. Check My campaigns below.",409);
  const quota=await db.prepare("SELECT COUNT(*) AS n FROM advertising_requests WHERE account_id=? AND substr(created_at,1,10)=date('now')").bind(a.id).first<{n:number}>();
  if(Number(quota?.n??0)>=3)return render(f,"You have reached the limit of three advertising requests per UTC day. You can submit another request on "+displayDate(tomorrow())+" (UTC).",429);
  return render(f,"The request could not be saved because its availability changed. Refresh and try again. No payment was taken.",409);
 }
 if(managed&&config)await mail(config,config.admin,"New advertising request: "+g.title,"Review this advertising request in the administrator dashboard.", "ad-request/"+id,a.email,{kind:"community",url:config.origin+"/review-admin?section=ads",label:"Review advertising requests"}).catch(()=>false);
 return go(path+"?submitted="+encodeURIComponent(id));
}
export async function advertisingAdmin(db:D1Database,request:Request,payments?:StripeAdConfig|null,config?:GuestConfig){
 const path="/review-admin?section=ads",managed=payments!==undefined;
 if(request.method==="POST"){
  const f=await readForm(request),id=field(f,"id",36),action=field(f,"action",20),reason=field(f,"reason",1000,false);
  if(action==="reject"&&!reason)return fail("Enter a clear rejection reason explaining what the advertiser needs to correct before rejecting this request.");
  if(managed){
   if(action==="approve"){
    const date=field(f,"start",10);
    if(!validDate(date)||date<tomorrow()||date>latestStart)return fail("Reserve a valid start date of "+displayDate(tomorrow())+" or later (UTC).");
    const r=await db.prepare("SELECT bgr_ad_approve(?,?,?) AS ok").bind(id,date,reason).first<{ok:boolean}>();
    if(!r?.ok)return fail("Campaign could not be approved. Check ownership, published status and available capacity for the entire 30-day period.",409);
    if(config){
     const ad=await db.prepare(adPaymentSelect+" WHERE r.id=?").bind(id).first<Ad>();
     if(ad)await mail(config,ad.billing_email,"Advertising campaign approved: "+ad.title,"Your campaign dates are reserved: "+(ad.starts_at?displayDate(ad.starts_at)+" to "+displayDate(ad.ends_at&&validDate(ad.ends_at)?campaignDate(ad.ends_at,-1):campaignDate(ad.starts_at,29)):"To be confirmed")+" (30 consecutive days, UTC). Sign in to Browser Game Radar to review the €9 price and make payment when checkout is available. Payment must be verified before the campaign can run.","ad-approved/"+id,undefined,{kind:"community",url:config.origin+"/advertise/request",label:"View your campaign"}).catch(()=>false);
    }
   }else if(action==="cancel"){
    const r=await db.prepare("SELECT bgr_ad_cancel(?,?) AS ok").bind(id,reason).first<{ok:boolean}>();
    if(!r?.ok)return fail("This campaign is locked while payment is open or confirmed. Paid campaigns cannot be cancelled through this interface. Contact support for legally required or exceptional payment corrections.",409);
   }else if(action==="reject"){
    const r=await db.prepare("UPDATE advertising_requests SET status='rejected',reason=? WHERE id=? AND status='pending'").bind(reason,id).run();
    if(!r.meta.changes)return fail("Request unavailable.",409);
   }else return fail("Only verified Stripe payment can activate a campaign.",409);
  }else if(action==="activate"){
   const date=field(f,"start",10);
   if(!validDate(date)||date<day()||f.get("paid")!=="yes")return fail("Confirm payment and valid start date.");
   const r=await db.prepare("UPDATE advertising_requests SET status='active',starts_at=?,ends_at=date(?,'+30 days'),reason=? WHERE id=? AND status='approved' AND (SELECT COUNT(*) FROM advertising_requests x WHERE x.status='active' AND x.starts_at<date(?,'+30 days') AND x.ends_at>?)<5 AND NOT EXISTS(SELECT 1 FROM advertising_requests x WHERE x.game_id=advertising_requests.game_id AND x.status='active' AND x.starts_at<date(?,'+30 days') AND x.ends_at>?)").bind(date,date,reason,id,date,date,date,date).run();
   if(!r.meta.changes)return fail("No advertising space for that period, or request not approved.",409);
  }else{
   if(!["approve","reject","cancel"].includes(action))return fail("Invalid advertising decision.");
   const r=await db.prepare("UPDATE advertising_requests SET status=?,reason=? WHERE id=? AND (status='pending' OR (?='cancel' AND status IN ('approved','active')))").bind(action==="approve"?"approved":action==="reject"?"rejected":"cancelled",reason,id,action).run();
   if(!r.meta.changes)return fail("Request unavailable.",409);
  }
  if(action==="reject"&&config){
   const ad=await db.prepare(adSelect+" WHERE r.id=? AND r.status='rejected'").bind(id).first<Ad>();
   if(ad)await mail(config,ad.billing_email,"Advertising request declined: "+ad.title,"Your advertising request was declined.\n\nReason: "+reason+"\n\nYou can review your campaign status and submit a corrected request in My campaigns. No payment was taken for this pending request.","ad-rejected/"+id,undefined,{kind:"community",url:config.origin+"/advertise/request",label:"View your campaigns"}).catch(()=>false);
  }
  return go(path+"&focus="+encodeURIComponent(id)+"&decision="+encodeURIComponent(action));
 }
 const focus=adminFocus(request);
 const rows=(await db.prepare((managed?adPaymentSelect:adSelect)+(focus?" WHERE r.id=?":"")+" ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100").bind(...(focus?[focus]:[])).all<Ad>()).results;
 const decided=rows.find(r=>r.id===focus);
 const decision=new URL(request.url).searchParams.get("decision");
 const decisionFeedback=decided&&decision==="approve"&&decided.status==="approved"?feedbackPanel("The request has been approved. "+(managed?"The advertiser must complete the €9 payment before the banner is activated.":"Use the existing local test workflow to confirm payment."),200,{kind:"success",heading:"Advertising request approved",actions:[{label:"Back to pending requests",href:"/review-admin?section=overview"}]}):decided&&decision==="reject"&&decided.status==="rejected"?feedbackPanel("The request was rejected and the reason is visible to the advertiser.",200,{kind:"success",heading:"Decision saved",actions:[{label:"Back to pending requests",href:"/review-admin?section=overview"}]}):"";
 const stats=managed?'<div class="ad-availability-grid">'+[["Pending review",rows.filter(r=>r.status==="pending").length],["Awaiting payment",rows.filter(r=>r.status==="approved").length],["Active today",rows.filter(r=>r.status==="active"&&r.starts_at&&r.starts_at<=day()&&r.ends_at&&r.ends_at>day()).length]].map(([label,n])=>'<section class="card info-panel"><strong>'+n+'</strong><p>'+label+'</p></section>').join("")+'</div><p>Stripe checkout: '+(payments?(payments.live?"Live":"Test mode"):"Disabled")+'. Payments are confirmed by Stripe, not by an administrator checkbox. Paid campaigns are locked; voluntary refunds are not offered. Exceptional payment reversals are reconciled from Stripe.</p>':"";
 return adminScreen("Advertising requests","ads",focusNotice(focus)+decisionFeedback+(focus?"":stats)+(rows.map(r=>'<section class="card info-panel ad-campaign"><h2>'+esc(r.title)+' · '+esc(adStatus(r))+'</h2>'+cover(r.creative_url||r.artwork)+'<p>'+esc(r.message)+'</p>'+campaignNextStep(r,managed,!!payments,true)+(managed&&r.payment_state==="paid"?'<p class="ad-payment-policy"><strong>Paid campaign locked.</strong> No voluntary cancellations or refunds. Mandatory statutory rights remain unaffected.</p>':"")+(r.reason?'<p><strong>Decision note:</strong> '+esc(r.reason)+'</p>':'')+'<p>Billing: '+esc(r.billing_email)+' · €9 · requested '+esc(displayDate(r.requested_start))+'</p><p>'+campaignRange(r.starts_at??r.requested_start,r.ends_at)+' · 30 days (UTC)</p>'+(managed?'<p>Payment: '+esc(paymentStatus(r))+(r.refunded_cents?' · Refunded €'+(r.refunded_cents/100).toFixed(2):"")+(r.status==="active"&&r.starts_at&&r.starts_at<=day()?' · '+daysRemaining(r)+' days remaining':"")+'</p>'+(r.payment_intent&&/^pi_[a-zA-Z0-9_]+$/.test(r.payment_intent)?'<p><a href="https://dashboard.stripe.com/'+(r.live_mode?'':'test/')+'payments/'+esc(r.payment_intent)+'" target="_blank" rel="noopener noreferrer">View payment in Stripe ↗</a></p>':""):"")+((managed?(r.status==="pending"||r.status==="approved"&&(!r.payment_state||r.payment_state==="expired")):['pending','approved','active'].includes(r.status))?startForm(path)+hidden("id",r.id)+'<label>Decision note (required when rejecting)<textarea name="reason" maxlength="1000" rows="3" placeholder="Explain the reason and what the advertiser can correct."></textarea></label>'+(r.status==="pending"?(managed?input("Reserve start date","start",r.requested_start<tomorrow()?tomorrow():r.requested_start,10,"date",true):"")+'<button name="action" value="approve" class="button primary">Approve request</button><button name="action" value="reject" class="button secondary">Reject</button>':!managed&&r.status==="approved"?input("Start date","start",r.requested_start<day()?day():r.requested_start,10,"date")+checkbox("paid","yes","Payment confirmed; activate 30 days")+'<button name="action" value="activate" class="button primary">Activate paid promotion</button>':'')+(!managed||r.status!=="active"&&(!r.payment_state||r.payment_state==="expired")?'<button name="action" value="cancel" class="button secondary">Cancel request</button>':"")+'</form>':'')+'</section>').join("")||'<p>No advertising requests yet.</p>'));
}
const sponsoredPoolCache=new WeakMap<D1Database,{expires:number;value:Promise<Promotion[]>}>();
function cachedSponsoredPool(db:D1Database){
 const now=Date.now(),existing=sponsoredPoolCache.get(db);
 if(existing&&existing.expires>now)return existing.value;
 const value=activePromotionPool(db);const entry={expires:now+15000,value};
 sponsoredPoolCache.set(db,entry);void value.catch(()=>{if(sponsoredPoolCache.get(db)===entry)sponsoredPoolCache.delete(db);});return value;
}
async function activePromotionPool(db:D1Database){
 const ads=(await db.prepare(adSelect+" WHERE r.status='active' AND r.starts_at<=date('now') AND r.ends_at>date('now') AND "+visible+" ORDER BY r.id LIMIT 5").all<Ad>()).results;
 const house=await homepageHousePromotions(db,false);
 const paid:Promotion[]=ads.map(r=>({slug:r.slug,title:r.title,artwork:r.creative_url||r.artwork,message:r.message,paid:true}));
 const complimentary:Promotion[]=[house.propeloton,house.grepolis].flatMap(g=>g?[{slug:g.slug,title:g.title,artwork:g.artwork||g.logo,message:g.short_description||g.description.slice(0,200),paid:false}]:[]);
 return promotionPool(paid,complimentary);
}
const promotionHref=(p:Promotion)=>"/games/"+encodeURIComponent(p.slug);
const promotionLabel=(p:Promotion)=>p.paid?"Paid promotion · Sponsored":"Complimentary promotion · Sponsored";
const promotionImage=(p:Promotion)=>cover(p.artwork).replace('class="market-cover"','class="paid-ad-image"');
function promotionBanner(p:Promotion,layout:"home"|"slim"|"side"){
 const href=promotionHref(p);
 return '<aside class="sponsored-area paid-ad paid-ad-'+layout+(layout==="home"?" wrap":"")+'" aria-label="Sponsored game"><article class="card paid-ad-card" data-sponsored-game="'+esc(p.slug)+'">'+promotionImage(p)+'<div class="paid-ad-copy"><p class="eyebrow">'+promotionLabel(p)+'</p><h2><a href="'+href+'">'+esc(p.title)+'</a></h2><p class="paid-ad-description">'+esc(p.message)+'</p><a class="button primary" href="'+href+'">Discover game →</a></div></article></aside>';
}
function promotionPopup(p:Promotion){
 const href=promotionHref(p);
 return '<dialog class="paid-ad-dialog" data-sponsored-dialog data-sponsored-game="'+esc(p.slug)+'" aria-labelledby="sponsored-dialog-heading"><div class="paid-ad-dialog-heading"><div><p class="eyebrow">'+promotionLabel(p)+'</p><strong>Discover a featured game</strong></div><button type="button" class="button secondary" data-sponsored-close aria-label="Hide sponsored popup for today">Close ×</button></div>'+promotionImage(p)+'<div class="paid-ad-dialog-copy"><h2 id="sponsored-dialog-heading">'+esc(p.title)+'</h2><p>'+esc(p.message)+'</p><div class="actions"><a class="button primary" href="'+href+'" data-sponsored-discover>Discover game →</a><button type="button" class="button secondary" data-sponsored-close>Hide for 24 hours</button></div><p class="muted">Closing saves only your hide preference on this browser for 24 hours. <a href="/privacy">Privacy</a></p></div></dialog>';
}
export async function sponsored(response:Response,db:D1Database,path:string){
 if(response.status!==200||!response.headers.get("content-type")?.startsWith("text/html")||!/^\/(?:$|games(?:\/[a-z0-9-]+)?$|rankings$|new-games(?:\/(?:released|upcoming))?$|coming-soon$|news$|cross-promotion$|categories(?:\/[a-z0-9-]+)?$)/.test(path))return response;
 const {banner,popup}=choosePromotions(await cachedSponsoredPool(db));
 if(!banner)return response;
 const html=await response.text();
 let updated=html;
 if(path==="/"){
  const content=promotionBanner(banner,"home");
  updated=html.replace(/<!-- BGR_HOME_SPONSOR_START -->[\s\S]*?<!-- BGR_HOME_SPONSOR_END -->/,()=>content);
  if(popup)updated=updated.replace('</main>',()=>promotionPopup(popup)+'</main>');
 }else if(path==="/news"||path==="/cross-promotion"){
  // Wrap only the content after the page title; keep the outer page width unchanged.
  updated=html.replace(/(<main id="main" tabindex="-1">\s*<div class="wrap interior">\s*<h1>[^<]*<\/h1>)([\s\S]*?)(<\/div>\s*<\/main>)/,(_,heading,content,end)=>heading+'<div class="ad-sidebar-layout"><div class="ad-sidebar-content">'+content+'</div>'+promotionBanner(banner,"side")+'</div>'+end);
 }else{
  const content=promotionBanner(banner,"slim");
  updated=path.startsWith('/games/')?html.replace(/(<div class="wrap interior profile">\s*<p>[\s\S]*?<\/p>)/,(_,heading)=>heading+content):html.replace(/(<h1[^>]*>[^<]*<\/h1>)/,(_,heading)=>heading+content);
 }
 const headers=new Headers(response.headers);headers.delete("content-length");headers.set("cache-control","no-store");
 return new Response(updated,{status:response.status,headers});
}
