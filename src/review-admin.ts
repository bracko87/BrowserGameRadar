import {displayDate} from "./display-date";
import { escapeHtml, page } from "./pages";
import { adminEditGame, adminPublishedGames } from "./admin-game-edit";
import { newsAdmin } from "./news-review";
import { reviewsAdmin } from "./player-reviews";
import { promotionAdmin,advertisingAdmin } from "./marketplace";
import type { StripeAdConfig } from "./stripe-ads";
import { awardsAdmin,voteKit } from "./annual-awards";
import { adminScreen } from "./admin-layout";
import { adminOverview,adminFocus,focusNotice } from "./admin-overview";
import { monitoringAdmin } from "./monitoring";
import { editPending,validAdminSubmissionId } from "./admin-pending-edit";
import { readForm, receiptDigest, submissionGenres, submissionPlatforms, InvalidSubmission } from "./submissions";
import { platformOptions } from "./catalog";
import { notifyAdministrator, sendDecision, type GuestConfig } from "./guest-intake";

type Row={id:string;title:string;developer:string;details_json:string;status:string;published_game:string|null;published_slug:string|null;public_guest:number;email_verified_at:string|null;contact_email:string;admin_notice_sent_at:string|null;review_ready_at:string|null;decision_subject:string|null;decision_body:string|null;decision_sent_at:string|null;submitted_by_account_id:string|null};
import { isUnreleased, validReleaseDate } from "./automatic-releases";
type Details={autoReleaseEligible?:boolean;autoReleaseDate?:string;shortDescription:string;description:string;platforms:string[];genre:string;additionalGenres:string[];model:string;modes:string[];languages:string;status:string;releasePeriod:string;officialUrl:string;storeUrl:string;videoUrl:string;logoUrl:string;coverUrl:string;screenshots:string[];adminRevision?:string;adminEditedAt?:string;submissionRole?:string;submissionTermsVersion?:string};
function screen(html:string,status=200,hosted=false){if(hosted)return adminScreen("Game submissions","submissions",html,status);const title="Local review administrator";return page(title,'<div class="wrap interior"><h1>'+title+'</h1><p class="card info-panel">'+(hosted?'Review submissions, publish approved games and respond to developers. Guest contact addresses are unverified; confirm permission and official links before publication.':'Isolated local test only. Approval publishes to this local catalogue without verifying real email or website ownership. Nothing is sent to production.')+'</p>'+html+'</div>',status);}
const keyField='<label>Local review key <input type="password" name="key" required autocomplete="off"></label>';
function login(){return screen('<form method="post" action="/review-admin" class="card info-panel submission-preview">'+keyField+'<button class="button primary" name="action" value="list">Open submission queue</button></form>');}
function form(id:string,hosted=false){return '<form method="post" action="/review-admin" class="submission-preview"><input type="hidden" name="id" value="'+escapeHtml(id)+'">'+(hosted?"":keyField)+'<label><input type="checkbox" name="confirm" value="yes" required> '+(hosted?"I reviewed this game, confirmed permission and the official destination, and authorize live publication or replacement of its existing owner listing.":"I reviewed this test listing and authorize local publication.")+'</label><button class="button primary" name="action" value="publish">'+(hosted?"Approve and publish":"Approve and publish locally")+'</button></form>';}
const rowColumns="s.id,s.title,s.developer,s.details_json,s.status,s.public_guest,s.email_verified_at,s.contact_email,s.admin_notice_sent_at,s.review_ready_at,s.decision_subject,s.decision_body,s.decision_sent_at,s.submitted_by_account_id,p.game_id AS published_game,(SELECT slug FROM games WHERE id=p.game_id) AS published_slug";
const communitySubmission=(r:Row)=>(JSON.parse(r.details_json) as Details).submissionRole==="community";
function submitterLabel(r:Row){return communitySubmission(r)?"Player / community member (no ownership rights)"+(r.public_guest?" · Guest (contact unverified)":""):r.submitted_by_account_id?"Registered developer":r.public_guest?"Guest (contact unverified)":"Owner submission";}
function decisionTemplate(r:Row,approved:boolean) {
 return approved
 ? "Hello,\n\nThank you for submitting "+r.title+" to Browser Game Radar. The game listing has been approved and is now published in our catalogue.\n\nThank you for sharing this game with us.\n\nBest regards,\nBrowser Game Radar"
 : "Hello,\n\nThank you for submitting "+r.title+" to Browser Game Radar. Unfortunately, we cannot approve your submission at this time.\n\nReason / changes needed: [please explain]\n\nYou are welcome to contact us if you have questions.\n\nBest regards,\nBrowser Game Radar";
}
function decisionForm(r:Row,approved:boolean) {
 return '<form method="post" action="/review-admin" class="submission-preview"><input type="hidden" name="id" value="'+escapeHtml(r.id)+'"><input type="hidden" name="revision" value="'+escapeHtml((JSON.parse(r.details_json) as Details).adminRevision??"")+'"><label>Email subject<input name="subject" required maxlength="200" value="'+escapeHtml((approved?"Game approved: ":"Game submission not approved: ")+r.title)+'"></label><label>Reply to submitter<textarea name="reply" required rows="8" maxlength="4000">'+escapeHtml(decisionTemplate(r,approved))+'</textarea></label>'+(approved?'<label><input type="checkbox" name="confirm" value="yes" required> I reviewed the submitter relationship, content/media rights and official links and authorize publication.</label>'+(r.submitted_by_account_id&&!communitySubmission(r)?'<label><input type="checkbox" name="grant_existing" value="yes"> If this replaces an existing platform-owned listing, I explicitly approve management rights for this developer.</label>':""):'<label>Reason for rejection / missing information <textarea name="reason" required maxlength="1000" rows="2"></textarea></label>')+'<button class="button '+(approved?'primary':'secondary')+'" name="action" value="'+(approved?'publish':'reject')+'">'+(approved?'Approve, publish and email':'Reject and email')+'</button></form>';
}
function actionForm(id:string,action:string,label:string) {
 return '<form method="post" action="/review-admin"><input type="hidden" name="id" value="'+escapeHtml(id)+'"><button class="button secondary" name="action" value="'+action+'">'+label+'</button></form>';
}
async function queue(db:D1Database,hosted=false,request?:Request) {
 const query=request?new URL(request.url).searchParams:new URLSearchParams();
 const kind=hosted?"owner_beta":"local_test";
 const focus=hosted&&request?adminFocus(request):"";
 const filter=query.get("status")??"all";
 const filters:Record<string,string>={all:"1=1",pending:"p.game_id IS NULL AND s.status IN ('pending_email','pending_review')",published:"p.game_id IS NOT NULL",rejected:"s.status='rejected'"};
 const selected=Object.hasOwn(filters,filter)?filter:"all";
 const pageSize=hosted?20:100;
 const requested=Number(query.get("page")??"1");
 const from=" FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.intake_kind=?";
 const counts=await db.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN p.game_id IS NULL AND s.status IN ('pending_email','pending_review') THEN 1 ELSE 0 END),0) AS pending,COALESCE(SUM(CASE WHEN p.game_id IS NOT NULL THEN 1 ELSE 0 END),0) AS published,COALESCE(SUM(CASE WHEN s.status='rejected' THEN 1 ELSE 0 END),0) AS rejected"+from).bind(kind).first<{total:number;pending:number;published:number;rejected:number}>();
 const count=focus?1:selected==="all"?counts?.total??0:selected==="pending"?counts?.pending??0:selected==="published"?counts?.published??0:counts?.rejected??0;
 const pages=Math.max(1,Math.ceil(count/pageSize));
 const current=Math.min(pages,Math.max(1,Number.isSafeInteger(requested)?requested:1));
 const {results}=await db.prepare("SELECT "+rowColumns+from+" AND "+filters[selected]+(focus?" AND s.id=?":"")+" ORDER BY CASE WHEN p.game_id IS NULL AND s.status IN ('pending_email','pending_review') THEN 0 ELSE 1 END,s.created_at DESC,s.id LIMIT ? OFFSET ?").bind(kind,...(focus?[focus]:[]),pageSize,(current-1)*pageSize).all<Row>();
 // One bounded media metadata query avoids a Worker subrequest per card.
 const media=hosted&&results.length?(await db.prepare("SELECT id,slot,submission_id FROM submission_media WHERE submission_id IN ("+results.map(()=>"?").join(",")+") ORDER BY slot").bind(...results.map(r=>r.id)).all<{id:string;slot:string;submission_id:string}>()).results:[];
 const tab=(status:string,label:string)=>'<a class="admin-filter" href="/review-admin?status='+status+'"'+(selected===status?' aria-current="page"':'')+'>'+label+'</a>';
 const paging=hosted?'<p>'+ (current>1?'<a href="/review-admin?status='+selected+'&amp;page='+(current-1)+'">Previous</a> · ':'')+'Page '+current+' of '+pages+(current<pages?' · <a href="/review-admin?status='+selected+'&amp;page='+(current+1)+'">Next</a>':'')+'</p>':"";
 const summary=hosted?focusNotice(focus)+'<div class="admin-review-summary">'+[["pending","Awaiting review",counts?.pending??0],["published","Published",counts?.published??0],["rejected","Rejected",counts?.rejected??0]].map(([key,label,n])=>'<a class="card admin-stat admin-stat-'+key+'" href="/review-admin?status='+key+'"><span>'+label+'</span><strong>'+n+'</strong><small>View submissions →</small></a>').join("")+'</div><div class="admin-queue-toolbar"><nav aria-label="Filter submissions" class="admin-filters">'+tab("all","All submissions")+tab("pending","Awaiting review")+tab("published","Published")+tab("rejected","Rejected")+'</nav><a class="admin-refresh" href="/review-admin?status='+selected+'">Refresh</a></div>':"";
 const cards=results.map(r=>{
 const open=!r.published_game&&["pending_email","pending_review"].includes(r.status);
 const label=r.published_game?"Published":r.status==="rejected"?"Rejected":open?"Awaiting administrator review":r.status;
 const d=JSON.parse(r.details_json) as Details;
 const images=media.filter(m=>m.submission_id===r.id);
 const preview=images.length?'<div class="admin-review-media">'+images.map(m=>'<a href="/admin-media/'+escapeHtml(m.id)+'" target="_blank" rel="noopener"><img loading="lazy" src="/admin-media/'+escapeHtml(m.id)+'" alt="'+escapeHtml(m.slot)+'"><span>'+escapeHtml(m.slot.replaceAll("_"," "))+'</span></a>').join("")+'</div>':"";
 const details=hosted?'<dl class="admin-review-details">'+Object.entries(d).filter(([k])=>!["permission","adminRevision","adminEditedAt"].includes(k)).map(([k,v])=>'<dt>'+escapeHtml(k.replace(/([A-Z])/g," $1"))+'</dt><dd>'+escapeHtml(Array.isArray(v)?v.join(", "):(["releasePeriod","autoReleaseDate"].includes(k)?displayDate(String(v??"")):String(v??"")))+'</dd>').join("")+'</dl>': '<pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(JSON.stringify(d,null,2))+'</pre>';
 if(hosted){
  const cover=images.find(m=>m.slot==="cover")??images.find(m=>m.slot==="logo");
  const coverSrc=cover?"/admin-media/"+cover.id:/^https:\/\/[^\s]+$/.test(d.coverUrl??"")?d.coverUrl:"";
  const actions=open?'<a class="button primary" href="/review-admin?submission='+encodeURIComponent(r.id)+'">Edit pending request</a>':r.published_slug?'<a class="button primary" href="/review-admin?game='+encodeURIComponent(r.published_slug)+'">Edit game</a> <a class="button secondary" href="/games/'+encodeURIComponent(r.published_slug)+'">View public listing</a>':"";
  return '<article class="card admin-submission-row"><div class="admin-submission-top">'+(coverSrc?'<img class="admin-row-cover" src="'+escapeHtml(coverSrc)+'" loading="lazy" referrerpolicy="no-referrer" alt="">':'<div class="admin-row-cover admin-row-placeholder">GAME</div>')+'<div class="admin-row-title"><h3>'+escapeHtml(r.title)+'</h3><p>'+escapeHtml(r.developer)+' · '+escapeHtml(d.status??"")+'</p><p class="admin-row-contact">'+escapeHtml(r.contact_email)+' · '+escapeHtml(submitterLabel(r))+'</p>'+(d.adminEditedAt?'<small>Edited by administrator '+escapeHtml(displayDate(d.adminEditedAt))+'</small>':'')+'</div><div class="admin-row-actions"><span class="admin-status '+(r.published_game?'status-published':open?'status-pending':r.status==="rejected"?'status-rejected':'')+'">'+escapeHtml(label)+'</span><div>'+actions+'</div></div></div><details class="admin-row-review"><summary>'+(open?'Review and make decision':'Review submitted information')+'</summary><div class="admin-review-content">'+details+preview+(open?'<div class="admin-decision-area"><h3>Publication decision</h3><p>Confirm the official destination, submitter relationship and content/media rights before approval. Saving edits does not publish the game.</p><details><summary>Approve and reply</summary>'+decisionForm(r,true)+'</details><details><summary>Reject and reply</summary>'+decisionForm(r,false)+'</details>'+(!r.admin_notice_sent_at&&(r.public_guest||r.submitted_by_account_id)?actionForm(r.id,"retry-notice","Send administrator notification"):"")+'</div>':"")+(r.decision_body?'<details><summary>Decision email — '+(r.decision_sent_at?'sent to provider':'not sent')+'</summary><p>'+escapeHtml(r.decision_subject??"")+'</p><pre style="white-space:pre-wrap">'+escapeHtml(r.decision_body)+'</pre>'+(!r.decision_sent_at?actionForm(r.id,"retry-decision","Retry decision email"):"")+'</details>':"")+'</div></details></article>';
 }
 return '<section class="card info-panel admin-review-item"><h2>'+escapeHtml(r.title)+'</h2><p><strong class="review-status">'+escapeHtml(label)+'</strong> · '+escapeHtml(r.developer)+(hosted?'<br>Contact: '+escapeHtml(r.contact_email)+' · '+escapeHtml(submitterLabel(r)):'')+'</p>'+(hosted&&r.published_slug?'<p><a class="button primary" href="/review-admin?game='+encodeURIComponent(r.published_slug)+'">Edit game</a> <a class="button secondary" href="/games/'+encodeURIComponent(r.published_slug)+'">View public listing</a></p>':'')+'<details><summary>Review submitted information</summary>'+details+preview+'</details>'+(hosted&&open&&!r.admin_notice_sent_at&&(r.public_guest||r.submitted_by_account_id)?actionForm(r.id,"retry-notice","Send administrator notification"):"")+(open?(hosted?'<details><summary>Approve and reply</summary>'+decisionForm(r,true)+'</details><details><summary>Reject and reply</summary>'+decisionForm(r,false)+'</details>':form(r.id,false)):"")+(hosted&&r.decision_body?'<details><summary>Decision email — '+(r.decision_sent_at?'sent to provider':'not sent')+'</summary><p>'+escapeHtml(r.decision_subject??"")+'</p><pre style="white-space:pre-wrap">'+escapeHtml(r.decision_body)+'</pre>'+(!r.decision_sent_at?actionForm(r.id,"retry-decision","Retry decision email"):"")+'</details>':"")+'</section>';
 });
 return screen((hosted?'<p class="admin-section-description">Review new requests, correct their details and publish approved games. Guest contact addresses are unverified.</p>':"")+summary+'<div class="'+(hosted?"admin-submission-list":"review-grid")+'">'+(cards.join("")||'<div class="card admin-empty-state">No submissions in this view.</div>')+'</div>'+paging,200,hosted);
}
function categorySlug(name:string){return name==="Idle & Incremental"?"other":name.toLowerCase();}
async function publish(db:D1Database,id:string,hosted=false,decision?:{subject:string;body:string},config?:GuestConfig,grantExisting=false,expectedRevision?:string){
 const show=(html:string,status=200)=>screen(html,status,hosted);
 const row=await db.prepare("SELECT "+rowColumns+" FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.id=? AND s.intake_kind=?").bind(id,hosted?"owner_beta":"local_test").first<Row>();
 if(!row||!["pending_email","pending_review"].includes(row.status))return show("<p>Submission unavailable.</p>",404);
 if(row.public_guest&&!row.review_ready_at)return show("<p>Submission is not ready for review.</p>",403);
 if(row.published_game)return show('<p>Already published.</p><a href="/games">View catalogue</a>',409);
 const d=JSON.parse(row.details_json) as Details;
 if(hosted&&expectedRevision!==undefined&&expectedRevision!==(d.adminRevision??""))return show("<p>This submission was edited. Reopen the review before approving.</p>",409);
 const community=d.submissionRole==="community";
 if(hosted&&row.submitted_by_account_id&&!await db.prepare("SELECT 1 FROM accounts WHERE id=? AND "+(community?"role IN ('player','developer')":"role='developer'")+" AND disabled_at IS NULL AND email_verified_at IS NOT NULL").bind(row.submitted_by_account_id).first())return show("<p>The submitting account is no longer eligible for publication.</p>",409);
 if((!submissionGenres.some(x=>x===d.genre)&&d.genre!=="Idle & Incremental")||!d.platforms.every(p=>submissionPlatforms.some(x=>x===p)))return show("<p>Invalid stored submission.</p>",400);
 const slugBase=row.title.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60).replace(/-$/,"")||"game";
 let gameId="review-"+id;
 let slug=slugBase;
 let replaceOwner=false;
 if(hosted||community){
   const existing=await db.prepare("SELECT g.id,g.slug,g.title,d.official_url,d.platform_owned FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE lower(g.title)=lower(?) LIMIT 2").bind(row.title).all<{id:string;slug:string;title:string;official_url:string|null;platform_owned:number}>();
   if(existing.results.length){
      const conflictLinks='<ul>'+existing.results.map(g=>'<li>'+escapeHtml(g.title)+' — '+escapeHtml(g.official_url??"No official URL")+' · <a href="/review-admin?game='+encodeURIComponent(g.slug)+'">Edit existing listing</a> · <a href="/games/'+encodeURIComponent(g.slug)+'">View listing</a></li>').join("")+'</ul><p><a href="/review-admin?submission='+encodeURIComponent(id)+'">Edit pending submission</a> · <a href="/review-admin">Return to submissions</a></p>';
     if(community)return show("<p>This game already has a listing. Community submissions cannot replace it or claim ownership. Review the existing listing separately.</p>"+conflictLinks,409);
     const old=existing.results[0];
     if(existing.results.length!==1||old.title.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g,"")!==row.title.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g,"")||old.platform_owned!==1||!old.id.startsWith("owner-")||(old.official_url!==null&&old.official_url!==(d.officialUrl||d.storeUrl||null)))return show("<p>Conflicting existing listing. Resolve it before approval; nothing has been changed.</p><p>A listing with the same game title already exists. Edit the existing listing or correct the submitted title if it is a genuinely different game. Different games may share a studio website.</p>"+conflictLinks,409);
     gameId=old.id;slug=old.slug;replaceOwner=true;
     if(row.submitted_by_account_id&&(!grantExisting||await db.prepare("SELECT 1 FROM game_owners WHERE game_id=?").bind(gameId).first()))return show("<p>Existing listing ownership needs separate explicit confirmation and must not already belong to another account. Reopen the submission and select the explicit management-rights checkbox only if ownership is verified.</p>"+conflictLinks,409);
   }
 }
 if(!replaceOwner&&await db.prepare("SELECT id FROM games WHERE slug=?").bind(slug).first())slug=slugBase+"-"+id.slice(0,8);
 const {results:media}=await db.prepare("SELECT id,slot FROM submission_media WHERE submission_id=?").bind(id).all<{id:string;slot:string}>();
 const asset=(slot:string)=>{const found=media.find(m=>m.slot===slot);return found?"/review-media/"+found.id:null;};
 const screenshots=[1,2,3].map(n=>asset("screenshot_"+n)??d.screenshots[n-1]??"").filter(Boolean);
 const primary=categorySlug(d.genre),genres=[...new Set([d.genre,...d.additionalGenres].map(name=>name==="Idle & Incremental"?"Other":name))];
 const period=/^\d{4}-\d{2}-\d{2}$/.test(d.releasePeriod)?d.releasePeriod:null;
 const stamp=new Date().toISOString();
 const eligible=!replaceOwner&&d.autoReleaseEligible===true&&isUnreleased(d.status);
 const schedule=eligible&&d.autoReleaseDate&&validReleaseDate(d.autoReleaseDate)&&(d.officialUrl||d.storeUrl)?d.autoReleaseDate:null;
 const statements=[
  ...(hosted?[db.prepare("UPDATE game_submissions SET details_json=CASE WHEN details_json=? AND status IN ('pending_email','pending_review') AND NOT EXISTS(SELECT 1 FROM submission_publications WHERE submission_id=game_submissions.id) THEN details_json ELSE NULL END WHERE id=?").bind(row.details_json,id)]:[]),
  ...(replaceOwner?[db.prepare("UPDATE games SET title=? WHERE id=?").bind(row.title,gameId),db.prepare("DELETE FROM game_categories WHERE game_id=?").bind(gameId),db.prepare("DELETE FROM game_platforms WHERE game_id=?").bind(gameId)]:[db.prepare("INSERT INTO games(id,slug,title) VALUES (?,?,?)").bind(gameId,slug,row.title)]),
  db.prepare("INSERT INTO public_game_details(game_id,description,short_description,developer,business_model,artwork,logo,official_url,upcoming,published_at,primary_category_id,development_status,listing_status,website_verification_status,planned_release_date,release_period,media_links_json,multiplayer_availability) VALUES (?,?,?,?,?,?,?,?,?,?,(SELECT id FROM categories WHERE slug=?),?,'published',?,?,?, ?,?) ON CONFLICT(game_id) DO UPDATE SET description=excluded.description,short_description=excluded.short_description,developer=excluded.developer,business_model=excluded.business_model,artwork=COALESCE(excluded.artwork,public_game_details.artwork),logo=COALESCE(excluded.logo,public_game_details.logo),official_url=excluded.official_url,upcoming=excluded.upcoming,primary_category_id=excluded.primary_category_id,development_status=excluded.development_status,listing_status=excluded.listing_status,website_verification_status=excluded.website_verification_status,planned_release_date=excluded.planned_release_date,release_period=excluded.release_period,media_links_json=excluded.media_links_json,multiplayer_availability=excluded.multiplayer_availability").bind(gameId,d.description||d.shortDescription,d.shortDescription,row.developer,d.model||null,asset("cover")||d.coverUrl||null,asset("logo")||d.logoUrl||null,d.officialUrl||d.storeUrl||null,d.status==="Released"?0:1,stamp,primary,d.status,hosted&& (d.officialUrl||d.storeUrl)?"verified":"unverified",d.status==="Released"?null:period,d.releasePeriod||null,JSON.stringify({screenshots,videoUrl:d.videoUrl,storeUrl:d.storeUrl,logoUrl:d.logoUrl,coverUrl:d.coverUrl,languages:d.languages,modes:d.modes}),d.modes.includes("Multiplayer")?1:0),
  ...(eligible?[db.prepare("UPDATE public_game_details SET auto_release_eligible=1,auto_release_date=? WHERE game_id=?").bind(schedule,gameId)]:[]),
  ...genres.map(name=>db.prepare("INSERT INTO game_categories(game_id,category_id) SELECT ?,id FROM categories WHERE slug=?").bind(gameId,categorySlug(name))),
  ...d.platforms.map(name=>db.prepare("INSERT INTO game_platforms(game_id,platform_slug) VALUES (?,?)").bind(gameId,platformOptions.find(x=>x[1]===name)![0])),
  db.prepare("INSERT INTO submission_publications(submission_id,game_id,review_kind) VALUES (?,?,?)").bind(id,gameId,hosted?"owner_beta":"local_test"),
  ...(decision?[db.prepare("UPDATE game_submissions SET decision_subject=?,decision_body=? WHERE id=?").bind(decision.subject,decision.body,id)]:[]),
  ...(hosted&&row.submitted_by_account_id&&!community?[db.prepare("INSERT INTO game_owners(game_id,account_id,verified_at,verification_note) VALUES (?,?,?,?)").bind(gameId,row.submitted_by_account_id,stamp,"Administrator approved developer submission")]:[])
 ];
 if(replaceOwner){
  const previous=await db.prepare("SELECT artwork,logo,media_links_json FROM public_game_details WHERE game_id=?").bind(gameId).first<{artwork:string|null;logo:string|null;media_links_json:string|null}>();
  if(previous){
   let previousScreens:string[]=[];
   try{const parsed=JSON.parse(previous.media_links_json??"{}");if(Array.isArray(parsed.screenshots))previousScreens=parsed.screenshots;}catch{}
   const retained=new Set([asset("cover")||d.coverUrl||previous.artwork,asset("logo")||d.logoUrl||previous.logo,...screenshots]);
   const removed=[...new Set([previous.artwork,previous.logo,...previousScreens].filter((value):value is string=>typeof value==="string"&&/^\/review-media\/[a-f0-9-]{36}$/.test(value)&&!retained.has(value)))];
   for(const value of removed)statements.push(db.prepare("INSERT INTO public_media_purge_queue(id,cache_tag,created_at,next_attempt_at,attempts) VALUES (?,?,?,?,0)").bind(crypto.randomUUID(),"bgr-review-media-"+value.split("/").pop(),stamp,stamp));
  }
 }
 await db.batch(statements);
 const delivery=decision?(config&&await sendDecision(db,config,id)?"<p>Decision email accepted by the email provider.</p>":"<p>Game published. Decision email pending; retry in the administrator queue.</p>"):"";
 return show('<h2>Game published successfully</h2>'+delivery+'<p><a class="button primary" href="/games/'+escapeHtml(slug)+'">Open game profile</a> <a class="button secondary" href="/review-admin">Review another submission</a></p>'+ (hosted?voteKit(slug):""),201);
}
export async function localReviewAdmin(request:Request,db:D1Database,key:string){
 if(request.method==="GET")return login();
 if(request.method!=="POST")return screen("<p>Method not allowed.</p>",405);
 if(request.headers.get("origin")!==new URL(request.url).origin)return screen("<p>Request blocked.</p>",403);
 try{
 const f=await readForm(request),supplied=f.get("key")??"";
 if(supplied.length>256||await receiptDigest(supplied)!==await receiptDigest(key))return screen("<p>Invalid review key.</p>",403);
 if(f.get("action")==="list")return await queue(db);
 if(f.get("action")==="publish"&&f.get("confirm")==="yes"&&/^[a-f0-9-]{36}$/.test(f.get("id")??""))return await publish(db,f.get("id")!);
 return screen("<p>Invalid action.</p>",400);
 }catch{return screen("<p>Review action failed. Check local database and submission details.</p>",503);}
}
export async function hostedReviewAdmin(request:Request,db:D1Database,config?:GuestConfig,demo=false,analyticsEnabled=false,adPayments?:StripeAdConfig|null){
 try {
  const params=new URL(request.url).searchParams;
  if(request.method!=="GET"&&request.method!=="POST")return screen("<p>Method not allowed.</p>",405,true);
  if(request.method==="POST"&&request.headers.get("origin")!==new URL(request.url).origin)return screen("<p>Request blocked.</p>",403,true);
  if(params.get("section")==="overview")return request.method==="GET"?await adminOverview(db,request,adPayments!==undefined):screen("<p>Use the individual review form to make a decision.</p>",405,true);
  if(params.get("section")==="monitoring")return await monitoringAdmin(db,request,demo,analyticsEnabled);
  if(params.get("section")==="reviews")return await reviewsAdmin(db,request);
  if(params.get("section")==="news")return await newsAdmin(request,db,config);
  if(params.get("section")==="promotion")return await promotionAdmin(db,request);
  if(params.get("section")==="ads")return await advertisingAdmin(db,request,adPayments,config);
  if(params.get("section")==="awards")return await awardsAdmin(db,request,demo);
  if(params.has("submission"))return await editPending(request,db,demo);
  if(params.has("game"))return await adminEditGame(request,db);
  if(params.get("section")==="games"&&request.method==="GET")return await adminPublishedGames(db,request);
  if(request.method==="GET")return await queue(db,true,request);
  if(request.method!=="POST")return screen("<p>Method not allowed.</p>",405,true);
  if(request.headers.get("origin")!==new URL(request.url).origin)return screen("<p>Request blocked.</p>",403,true);
  const f=await readForm(request),id=f.get("id")??"",action=f.get("action")??"";
  if(!validAdminSubmissionId(id,demo))return screen("<p>Invalid submission.</p>",400,true);
  if(action==="retry-notice"||action==="retry-decision"){
   const sent=config&&(action==="retry-notice"?await notifyAdministrator(db,config,id):await sendDecision(db,config,id));
   return screen('<p>'+(sent?"Email accepted by the provider.":"Email not sent. Retry later or check email configuration.")+'</p><a href="/review-admin">Return to queue</a>',sent?200:503,true);
  }
  if(action!=="publish"&&action!=="reject")return screen("<p>Invalid action.</p>",400,true);
  const row=await db.prepare("SELECT "+rowColumns+" FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.id=? AND s.intake_kind='owner_beta'").bind(id).first<Row>();
  if(!row||row.published_game||!["pending_email","pending_review"].includes(row.status))return screen("<p>Submission unavailable.</p>",409,true);
  if(f.has("revision")&&f.get("revision")!==((JSON.parse(row.details_json) as Details).adminRevision??""))return screen('<p>This submission was edited. Reopen the review before making a decision.</p><a href="/review-admin">Return to queue</a>',409,true);
  const subject=(f.get("subject")??"").trim(),reply=(f.get("reply")??"").trim(),reason=(f.get("reason")??"").trim();
  // Older owner-only integration calls may omit email; real public submissions require a prepared reply.
  const requiresReply=!!row.public_guest||!!row.submitted_by_account_id||!!subject||!!reply;
  if(requiresReply&&(!subject||subject.length>200||/[\r\n]/.test(subject)||!reply||reply.length>4000||(action==="reject"&&(!reason||reason.length>1000))))return screen('<p>Complete the email subject, message and rejection reason if applicable.</p><a href="/review-admin">Return to queue</a>',400,true);
  const decision=requiresReply?{subject,body:action==="reject"?(reply.includes("[please explain]")?reply.replace("[please explain]",reason):reply+"\n\nReason: "+reason):reply}:undefined;
  if(action==="publish"&&f.get("confirm")==="yes")return await publish(db,id,true,decision,config,f.get("grant_existing")==="yes",f.get("revision")??undefined);
  if(action==="reject"){
   const changed=await db.prepare("UPDATE game_submissions SET status='rejected',decision_subject=?,decision_body=? WHERE id=? AND intake_kind='owner_beta' AND status IN ('pending_email','pending_review') AND details_json=? AND NOT EXISTS (SELECT 1 FROM submission_publications WHERE submission_id=game_submissions.id)").bind(decision?.subject??null,decision?.body??null,id,row.details_json).run();
   if(!changed.meta.changes)return screen("<p>Submission unavailable.</p>",409,true);
   const sent=decision&&config&&await sendDecision(db,config,id);
   return screen('<p>Submission rejected. '+(sent?"Decision email accepted by the provider.":decision?"Decision email pending; retry from the queue.":"")+'</p><a href="/review-admin">Return to queue</a>',200,true);
  }
  return screen("<p>Confirm review before publishing.</p>",400,true);
 }catch(e){if(e instanceof InvalidSubmission)return screen('<p role="alert">'+escapeHtml(e.message)+'</p>',400,true);return screen("<p>Review action failed. Check the queue before retrying.</p>",503,true);}
}
export async function privateReviewMedia(db:D1Database,id:string){
 const row=await db.prepare("SELECT m.mime,m.data FROM submission_media m JOIN game_submissions s ON s.id=m.submission_id WHERE m.id=? AND s.intake_kind='owner_beta'").bind(id).first<{mime:string;data:number[]|ArrayBuffer}>();
 if(!row)return new Response("Not found",{status:404});
 return new Response(Array.isArray(row.data)?Uint8Array.from(row.data):new Uint8Array(row.data),{headers:{"Content-Type":row.mime,"X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
}
const publishedMediaCache=new WeakMap<D1Database,Map<string,{bytes:Uint8Array<ArrayBuffer>;expires:number}>>();
export async function reviewMedia(db:D1Database,id:string,hosted=false){
 let cache=publishedMediaCache.get(db);if(!cache){cache=new Map();publishedMediaCache.set(db,cache);}
 const key=(hosted?"hosted:":"local:")+id;
 const entry=cache.get(key);const cached=entry&&entry.expires>Date.now()?entry:undefined;
 if(entry&&!cached)cache.delete(key);
 const fields=cached?"length(m.data) AS byte_length":"m.data";
 let row=await db.prepare("SELECT m.mime,"+fields+" FROM submission_media m JOIN submission_publications p ON p.submission_id=m.submission_id JOIN public_game_details d ON d.game_id=p.game_id WHERE m.id=? AND d.listing_status='published' AND p.review_kind=?"+(hosted?" AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND (d.artwork='/review-media/'||m.id OR d.logo='/review-media/'||m.id OR EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(d.media_links_json) THEN d.media_links_json ELSE '{}' END,'$.screenshots') WHERE value='/review-media/'||m.id))":"")).bind(id,hosted?"owner_beta":"local_test").first<{mime:string;data?:number[]|ArrayBuffer;byte_length?:number}>();
 if(!row&&hosted)row=await db.prepare("SELECT m.mime,"+fields+" FROM admin_game_media m JOIN public_game_details d ON d.game_id=m.game_id WHERE m.id=? AND d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND (d.artwork='/review-media/'||m.id OR d.logo='/review-media/'||m.id OR EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(d.media_links_json) THEN d.media_links_json ELSE '{}' END,'$.screenshots') WHERE value='/review-media/'||m.id))").bind(id).first<{mime:string;data?:number[]|ArrayBuffer;byte_length?:number}>();
 if(!row)return new Response("Not found",{status:404});
 if(cached&&Number(row.byte_length)!==cached.bytes.byteLength){cache.delete(key);return reviewMedia(db,id,hosted);}
 const bytes=cached?cached.bytes:Array.isArray(row.data)?Uint8Array.from(row.data):new Uint8Array(row.data!);
 if(!cached&&bytes.byteLength<=1024*1024){while(cache.size>=32)cache.delete(cache.keys().next().value!);cache.set(key,{bytes,expires:Date.now()+60000});}
 return new Response(bytes,{headers:{"Content-Type":row.mime,"X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
}
