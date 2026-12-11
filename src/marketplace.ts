import { homepageHousePromotions } from "./catalog";
import { housePromotionCard } from "./pages";
import { adminScreen } from "./admin-layout";
import { field, go, type HostedAccount } from "./hosted-accounts";
import { readForm, InvalidSubmission } from "./submissions";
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
 return screen("Cross-Promotion Marketplace",'<p>Find games interested in reciprocal promotion.</p>'+rules+'<p><a class="button primary" href="/cross-promotion/manage">Submit my game / Manage offers</a></p><form method="get" action="/cross-promotion" class="card info-panel submission-preview">'+input("Search games","q",q,80)+'<label>Promotion type<select name="type"><option value="">All types</option>'+types.map(t=>'<option'+(t===type?' selected':'')+'>'+esc(t)+'</option>').join("")+'</select></label>'+button("Filter")+'</form>'+ (rows.slice(0,20).map(o=>'<article class="card market-card">'+cover(o.artwork)+'<div class="market-copy"><h2><a href="/games/'+esc(o.slug)+'">'+esc(o.title)+'</a></h2><p>'+esc([o.category,o.platforms,o.development_status].filter(Boolean).join(" · "))+'</p><p>'+esc(tags(o.types).join(" · "))+'</p><p>'+esc(o.terms.slice(0,180))+'</p><details><summary>View offer details</summary><p>Offered: '+esc(tags(o.types).join(", "))+'</p><p>Requested: '+esc(tags(o.requested).join(", "))+'</p><p class="community-copy">'+esc(o.terms)+'</p><p>Desired partners: '+esc(o.partners||"Open to proposals")+'</p><p>Availability: '+esc(o.available||"By agreement")+'</p><p>Updated: '+esc(o.updated_at.slice(0,10))+'</p></details><p><a class="button primary" href="/cross-promotion/apply?offer='+o.id+'">Apply for cross-promotion</a></p></div></article>').join("")||'<p class="card empty">No active offers yet.</p>')+'<p>'+(page>1?'<a href="'+href(page-1)+'">Previous</a> · ':'')+'Page '+Math.floor(page)+(rows.length>20?' · <a href="'+href(page+1)+'">Next</a>':'')+'</p>');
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
 const rows=(await db.prepare(offerSelect+" ORDER BY CASE WHEN o.status='pending' THEN 0 ELSE 1 END,o.updated_at DESC LIMIT 100").all<Offer>()).results;
 return adminScreen("Cross-promotion moderation","promotion",rows.map(o=>'<section class="card info-panel"><h2>'+esc(o.title)+' · '+esc(o.status)+'</h2><p>'+esc(o.contact_email)+'</p><p>Offered: '+esc(tags(o.types).join(", "))+'</p><p>Requested: '+esc(tags(o.requested).join(", "))+'</p><p class="community-copy">'+esc(o.terms)+'</p><p>'+esc(o.partners)+' · '+esc(o.available)+'</p>'+ (['pending','active','paused'].includes(o.status)?startForm(path)+hidden("id",o.id)+input("Decision note","reason","",1000)+(o.status==="pending"?'<button name="action" value="approve" class="button primary">Approve offer</button><button name="action" value="reject" class="button secondary">Reject</button>':'')+'<button name="action" value="close" class="button secondary">Close offer</button></form>':'')+'</section>').join(""));
}

type Ad={id:string;game_id:string;account_id:string;creative_url:string;message:string;billing_email:string;requested_start:string;status:string;reason:string;starts_at:string|null;ends_at:string|null;title:string;slug:string;artwork:string|null};
const adSelect="SELECT r.*,g.title,g.slug,d.artwork FROM advertising_requests r JOIN games g ON g.id=r.game_id JOIN public_game_details d ON d.game_id=g.id";
export async function advertisePublic(db:D1Database){
 const n=await db.prepare("SELECT COUNT(*) AS n FROM advertising_requests WHERE status='active' AND starts_at<=date('now') AND ends_at>date('now')").first<{n:number}>();
 const house=await homepageHousePromotions(db,false);
 const examples=[house.propeloton?housePromotionCard(house.propeloton,"premium",true):"",house.grepolis?housePromotionCard(house.grepolis,"sponsored",true):""].filter(Boolean).join("");
 const available=Math.max(0,3-(n?.n??0));
 const slots=Array.from({length:3},(_,i)=>'<article class="card ad-availability"><span class="eyebrow">Campaign space '+(i+1)+'</span><h3>'+(i<available?"Available":"Currently booked")+'</h3><p>'+(i<available?"30 days of rotating sponsored visibility.":"Request a future campaign date.")+'</p><a class="button secondary" href="/advertise/request">'+(i<available?"Request this placement":"Request future dates")+'</a></article>').join("");
 return screen("Advertise",'<div class="advertise-layout"><section class="ad-hero card"><div><p class="eyebrow">Premium game promotion</p><h2>Put your game on the radar.</h2><p>Reach visitors browsing Browser Game Radar with clearly labeled sponsored banners on the homepage, game directory, rankings, news and discovery pages.</p><div class="ad-benefits"><span>30 days of promotion</span><span>Rotating placements</span><span>Independent of rankings</span></div></div><div class="ad-price"><span class="eyebrow">Campaign price</span><strong>€9</strong><span>per 30 days · one campaign</span><a class="button primary" href="/advertise/request">Submit advertising request</a><small>Review required before payment</small></div></section><section class="ad-showcase"><div class="ad-section-heading"><h2>Current complimentary promotions</h2><p>Examples of our full-color homepage banner placements.</p></div><div class="ad-slots">'+(examples||'<p>No complimentary promotions currently displayed.</p>')+'</div></section><section><div class="ad-section-heading"><h2>Advertising availability</h2><p>'+available+' of 3 paid campaign spaces currently available. Future dates subject to approval.</p></div><div class="ad-availability-grid">'+slots+'</div></section><section class="card ad-how"><h2>How it works</h2><div class="ad-steps"><div><strong>01 · Submit</strong><p>Choose your published game, banner and preferred date.</p></div><div><strong>02 · Review</strong><p>We check the creative and campaign availability.</p></div><div><strong>03 · Payment</strong><p>Confirm the price and payment after approval.</p></div><div><strong>04 · Promotion</strong><p>Your approved campaign runs for 30 days.</p></div></div><p class="muted">Paid visibility never changes organic rankings, votes or awards. No guaranteed visits or clicks. No automatic renewal. Final tax and price details are confirmed before payment.</p></section></div>');
}
export async function advertisingMember(db:D1Database,a:HostedAccount,request:Request){
 const path="/advertise/request";
 if(request.method==="GET"){
  const rows=(await db.prepare(adSelect+" WHERE r.account_id=? ORDER BY r.created_at DESC LIMIT 100").bind(a.id).all<Ad>()).results;
  return screen("Advertising request",'<p>€9 proposed price for 30 days. No payment is taken here.</p>'+startForm(path)+await selectGames(db,a,true)+input("Creative / banner URL (optional; game cover is default)","creative_url","",1000,"url")+area("Promotion message","message","",300)+input("Requested start date","requested_start",day(),10,"date",true)+input("Billing contact (verified email)","email",a.email,254,"email",true)+button("Submit advertising request")+'</form><h2>My requests</h2>'+rows.map(r=>'<section class="card info-panel"><h3>'+esc(r.title)+'</h3><p>'+esc(r.status==="active"&&r.ends_at&&r.ends_at<=day()?"expired":r.status)+' · '+esc(r.reason)+'</p><p>'+esc(r.starts_at??r.requested_start)+' – '+esc(r.ends_at??"To be confirmed")+'</p></section>').join(""));
 }
 const f=await readForm(request),g=await selectedGame(db,a,field(f,"game",80),true),date=field(f,"requested_start",10),creative=safeHttps(field(f,"creative_url",1000,false)),message=field(f,"message",300);
 if(!validDate(date)||date<day()||field(f,"email",254).toLowerCase()!==a.email.toLowerCase())return fail("Choose a valid future start date and your verified email.");
 const r=await db.prepare("INSERT INTO advertising_requests(id,game_id,account_id,creative_url,message,billing_email,requested_start,created_at,status) SELECT ?,?,?,?,?,?,?,?,'pending' WHERE NOT EXISTS(SELECT 1 FROM advertising_requests WHERE game_id=? AND (status IN ('pending','approved') OR (status='active' AND ends_at>date('now')))) AND (SELECT COUNT(*) FROM advertising_requests WHERE account_id=? AND substr(created_at,1,10)=date('now'))<3").bind(crypto.randomUUID(),g.id,a.id,creative,message,a.email,date,now(),g.id,a.id).run();
 if(!r.meta.changes)return fail("A current request exists or the daily request limit was reached.",409);
 return go(path);
}
export async function advertisingAdmin(db:D1Database,request:Request){
 const path="/review-admin?section=ads";
 if(request.method==="POST"){
  const f=await readForm(request),id=field(f,"id",36),action=field(f,"action",20),reason=field(f,"reason",1000,action==="reject");
  if(action==="activate"){
   const date=field(f,"start",10);
   if(!validDate(date)||date<day()||f.get("paid")!=="yes")return fail("Confirm payment and valid start date.");
   // Conservative capacity check over the entire requested period; atomic, includes future reservations.
   const r=await db.prepare("UPDATE advertising_requests SET status='active',starts_at=?,ends_at=date(?,'+30 days'),reason=? WHERE id=? AND status='approved' AND (SELECT COUNT(*) FROM advertising_requests x WHERE x.status='active' AND x.starts_at<date(?,'+30 days') AND x.ends_at>?)<3 AND NOT EXISTS(SELECT 1 FROM advertising_requests x WHERE x.game_id=advertising_requests.game_id AND x.status='active' AND x.starts_at<date(?,'+30 days') AND x.ends_at>?)").bind(date,date,reason,id,date,date,date,date).run();
   if(!r.meta.changes)return fail("No advertising space for that period, or request not approved.",409);
  }else{
   if(!["approve","reject","cancel"].includes(action))return fail("Invalid advertising decision.");
   const r=await db.prepare("UPDATE advertising_requests SET status=?,reason=? WHERE id=? AND (status='pending' OR (?='cancel' AND status IN ('approved','active')))").bind(action==="approve"?"approved":action==="reject"?"rejected":"cancelled",reason,id,action).run();
   if(!r.meta.changes)return fail("Request unavailable.",409);
  }
  return go(path);
 }
 const rows=(await db.prepare(adSelect+" ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100").all<Ad>()).results;
 return adminScreen("Advertising requests","ads",rows.map(r=>'<section class="card info-panel"><h2>'+esc(r.title)+' · '+esc(r.status)+'</h2>'+cover(r.creative_url||r.artwork)+'<p>'+esc(r.message)+'</p><p>Billing: '+esc(r.billing_email)+' · €9 · requested '+esc(r.requested_start)+'</p><p>'+esc(r.starts_at??"")+' – '+esc(r.ends_at??"")+'</p>'+(['pending','approved','active'].includes(r.status)?startForm(path)+hidden("id",r.id)+input("Decision note","reason","",1000)+(r.status==="pending"?'<button name="action" value="approve" class="button primary">Approve request</button><button name="action" value="reject" class="button secondary">Reject</button>':r.status==="approved"?input("Start date","start",r.requested_start<day()?day():r.requested_start,10,"date")+checkbox("paid","yes","Payment confirmed; activate 30 days")+'<button name="action" value="activate" class="button primary">Activate paid promotion</button>':'')+'<button name="action" value="cancel" class="button secondary">Cancel</button></form>':'')+'</section>').join(""));
}
export async function sponsored(response:Response,db:D1Database,path:string){
 if(response.status!==200||!response.headers.get("content-type")?.startsWith("text/html")||!/^\/(?:$|games(?:\/[a-z0-9-]+)?$|rankings$|new-games(?:\/(?:released|upcoming))?$|coming-soon$|news$|cross-promotion$)/.test(path))return response;
 const ads=(await db.prepare(adSelect+" WHERE r.status='active' AND r.starts_at<=date('now') AND r.ends_at>date('now') AND "+visible+" ORDER BY r.id LIMIT 3").all<Ad>()).results;
 if(!ads.length)return response;
 // Rotate by minute, independent of visitors, votes and organic ranking order.
 const r=ads[Math.floor(Date.now()/60000)%ads.length];
 const html=await response.text();
 const banner='<aside class="wrap sponsored-area"><div class="card market-card sponsored-card sponsor-art-box">'+cover(r.creative_url||r.artwork).replace('class="market-cover"','class="sponsor-background"')+'<div class="market-copy sponsor-main"><p class="eyebrow">Sponsored</p><h2><a href="/games/'+esc(r.slug)+'">'+esc(r.title)+'</a></h2><p>'+esc(r.message)+'</p><a class="button secondary" href="/games/'+esc(r.slug)+'">Discover game</a></div></div></aside>';
 return new Response(html.replace('</main>',banner+'</main>'),{status:response.status,headers:response.headers});
}
