import { escapeHtml, page } from "./pages";
import { readForm, receiptDigest, submissionGenres, submissionPlatforms } from "./submissions";
import { platformOptions } from "./catalog";

type Row={id:string;title:string;developer:string;details_json:string;status:string;published_game:string|null;public_guest:number;email_verified_at:string|null;contact_email:string;admin_notice_sent_at:string|null};
type Details={shortDescription:string;description:string;platforms:string[];genre:string;additionalGenres:string[];model:string;modes:string[];languages:string;status:string;releasePeriod:string;officialUrl:string;storeUrl:string;videoUrl:string;logoUrl:string;coverUrl:string;screenshots:string[]};
function screen(html:string,status=200,hosted=false){const title=hosted?"Administrator — hosted beta":"Local review administrator";return page(title,'<div class="wrap interior"><h1>'+title+'</h1><p class="card info-panel">'+(hosted?'Private owner beta. Approval publishes to the live catalogue. Confirm the official destination and permission manually. Guest submissions require verified email; older owner-only submissions require manual review.':'Isolated local test only. Approval publishes to this local catalogue without verifying real email or website ownership. Nothing is sent to production.')+'</p>'+html+'</div>',status);}
const keyField='<label>Local review key <input type="password" name="key" required autocomplete="off"></label>';
function login(){return screen('<form method="post" action="/review-admin" class="card info-panel submission-preview">'+keyField+'<button class="button primary" name="action" value="list">Open submission queue</button></form>');}
function form(id:string,hosted=false){return '<form method="post" action="/review-admin" class="submission-preview"><input type="hidden" name="id" value="'+escapeHtml(id)+'">'+(hosted?"":keyField)+'<label><input type="checkbox" name="confirm" value="yes" required> '+(hosted?"I reviewed this game, confirmed permission and the official destination, and authorize live publication or replacement of its existing owner listing.":"I reviewed this test listing and authorize local publication.")+'</label><button class="button primary" name="action" value="publish">'+(hosted?"Approve and publish":"Approve and publish locally")+'</button></form>';}
async function queue(db:D1Database,hosted=false){
 const {results}=await db.prepare("SELECT s.id,s.title,s.developer,s.details_json,s.status,s.public_guest,s.email_verified_at,s.contact_email,s.admin_notice_sent_at,p.game_id AS published_game FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.intake_kind=? ORDER BY s.created_at DESC LIMIT 100").bind(hosted?"owner_beta":"local_test").all<Row>();
 return screen('<p><a href="/review-admin">Refresh queue</a> · <a href="/games">View catalogue</a></p>'+(results.length?results.map(r=>'<section class="card info-panel"><h2>'+escapeHtml(r.title)+'</h2><p>'+escapeHtml(r.developer)+(hosted?'<br>Contact: '+escapeHtml(r.contact_email)+(r.public_guest?' · '+(r.email_verified_at?'Email verified':'Awaiting email verification')+(r.email_verified_at&&!r.admin_notice_sent_at?' · Administrator notification pending':''):''):"")+' · '+(r.published_game?(hosted?'Published':'Published locally'):escapeHtml(r.status))+'</p><details><summary>Review submitted information</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(JSON.stringify(JSON.parse(r.details_json),null,2))+'</pre></details>'+(!r.published_game&&["pending_email","pending_review"].includes(r.status)?((!r.public_guest||r.email_verified_at)?form(r.id,hosted):'<p>Email verification required before approval.</p>')+(hosted?'<form method="post" action="/review-admin"><input type="hidden" name="id" value="'+escapeHtml(r.id)+'"><button class="button secondary" name="action" value="reject">Reject submission</button></form>':""):"")+'</section>').join(""):'<p>No submissions yet.</p>'),200,hosted);
}
function categorySlug(name:string){return name==="Idle & Incremental"?"idle-incremental":name.toLowerCase();}
async function publish(db:D1Database,id:string,hosted=false){
 const show=(html:string,status=200)=>screen(html,status,hosted);
 const row=await db.prepare("SELECT s.id,s.title,s.developer,s.details_json,s.status,s.public_guest,s.email_verified_at,s.contact_email,s.admin_notice_sent_at,p.game_id AS published_game FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.id=? AND s.intake_kind=?").bind(id,hosted?"owner_beta":"local_test").first<Row>();
 if(!row||!["pending_email","pending_review"].includes(row.status))return show("<p>Submission unavailable.</p>",404);
 if(row.public_guest&&(row.status!=="pending_review"||!row.email_verified_at))return show("<p>Guest email must be verified before approval.</p>",403);
 if(row.published_game)return show('<p>Already published.</p><a href="/games">View catalogue</a>',409);
 const d=JSON.parse(row.details_json) as Details;
 if(!submissionGenres.some(x=>x===d.genre)||!d.platforms.every(p=>submissionPlatforms.some(x=>x===p)))return show("<p>Invalid stored submission.</p>",400);
 const slugBase=row.title.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60).replace(/-$/,"")||"game";
 let gameId="review-"+id;
 let slug=slugBase;
 let replaceOwner=false;
 if(hosted){
   const existing=await db.prepare("SELECT g.id,g.slug,g.title,d.official_url,d.platform_owned FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE lower(g.title)=lower(?) OR (d.official_url IS NOT NULL AND d.official_url=?) LIMIT 2").bind(row.title,d.officialUrl||d.storeUrl||"").all<{id:string;slug:string;title:string;official_url:string|null;platform_owned:number}>();
   if(existing.results.length){
     const old=existing.results[0];
     if(existing.results.length!==1||old.title.toLowerCase()!==row.title.toLowerCase()||old.platform_owned!==1||!old.id.startsWith("owner-")||(old.official_url!==null&&old.official_url!==(d.officialUrl||d.storeUrl||null)))return show("<p>Conflicting existing listing. Resolve it before approval; nothing has been changed.</p>",409);
     gameId=old.id;slug=old.slug;replaceOwner=true;
   }
 }
 if(!replaceOwner&&await db.prepare("SELECT id FROM games WHERE slug=?").bind(slug).first())slug=slugBase+"-"+id.slice(0,8);
 const {results:media}=await db.prepare("SELECT id,slot FROM submission_media WHERE submission_id=?").bind(id).all<{id:string;slot:string}>();
 const asset=(slot:string)=>{const found=media.find(m=>m.slot===slot);return found?"/review-media/"+found.id:null;};
 const screenshots=[1,2,3].map(n=>asset("screenshot_"+n)??d.screenshots[n-1]??"").filter(Boolean);
 const primary=categorySlug(d.genre),genres=[...new Set([d.genre,...d.additionalGenres])];
 const period=/^\d{4}-\d{2}-\d{2}$/.test(d.releasePeriod)?d.releasePeriod:null;
 const stamp=new Date().toISOString();
 const statements=[
  ...(replaceOwner?[db.prepare("UPDATE games SET title=? WHERE id=?").bind(row.title,gameId),db.prepare("DELETE FROM game_categories WHERE game_id=?").bind(gameId),db.prepare("DELETE FROM game_platforms WHERE game_id=?").bind(gameId)]:[db.prepare("INSERT INTO games(id,slug,title) VALUES (?,?,?)").bind(gameId,slug,row.title)]),
  db.prepare("INSERT INTO public_game_details(game_id,description,short_description,developer,business_model,artwork,logo,official_url,upcoming,published_at,primary_category_id,development_status,listing_status,website_verification_status,planned_release_date,release_period,media_links_json,multiplayer_availability) VALUES (?,?,?,?,?,?,?,?,?,?,(SELECT id FROM categories WHERE slug=?),?,'published',?,?,?, ?,?) ON CONFLICT(game_id) DO UPDATE SET description=excluded.description,short_description=excluded.short_description,developer=excluded.developer,business_model=excluded.business_model,artwork=COALESCE(excluded.artwork,public_game_details.artwork),logo=COALESCE(excluded.logo,public_game_details.logo),official_url=excluded.official_url,upcoming=excluded.upcoming,primary_category_id=excluded.primary_category_id,development_status=excluded.development_status,listing_status=excluded.listing_status,website_verification_status=excluded.website_verification_status,planned_release_date=excluded.planned_release_date,release_period=excluded.release_period,media_links_json=excluded.media_links_json,multiplayer_availability=excluded.multiplayer_availability").bind(gameId,d.description||d.shortDescription,d.shortDescription,row.developer,d.model||null,asset("cover"),asset("logo"),d.officialUrl||d.storeUrl||null,d.status==="Released"?0:1,stamp,primary,d.status,hosted&& (d.officialUrl||d.storeUrl)?"verified":"unverified",d.status==="Released"?null:period,d.releasePeriod||null,JSON.stringify({screenshots,videoUrl:d.videoUrl,storeUrl:d.storeUrl,logoUrl:d.logoUrl,coverUrl:d.coverUrl,languages:d.languages,modes:d.modes}),d.modes.includes("Multiplayer")?1:0),
  ...genres.map(name=>db.prepare("INSERT INTO game_categories(game_id,category_id) SELECT ?,id FROM categories WHERE slug=?").bind(gameId,categorySlug(name))),
  ...d.platforms.map(name=>db.prepare("INSERT INTO game_platforms(game_id,platform_slug) VALUES (?,?)").bind(gameId,platformOptions.find(x=>x[1]===name)![0])),
  db.prepare("INSERT INTO submission_publications(submission_id,game_id,review_kind) VALUES (?,?,?)").bind(id,gameId,hosted?"owner_beta":"local_test")
 ];
 await db.batch(statements);
 return show('<h2>Game published successfully</h2><p><a class="button primary" href="/games/'+escapeHtml(slug)+'">Open game profile</a> <a class="button secondary" href="/review-admin">Review another submission</a></p>',201);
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
export async function hostedReviewAdmin(request:Request,db:D1Database){
 try {
  if(request.method==="GET")return await queue(db,true);
  if(request.method!=="POST")return screen("<p>Method not allowed.</p>",405,true);
  if(request.headers.get("origin")!==new URL(request.url).origin)return screen("<p>Request blocked.</p>",403,true);
  const f=await readForm(request);
  if(f.get("action")==="publish"&&f.get("confirm")==="yes"&&/^[a-f0-9-]{36}$/.test(f.get("id")??""))return await publish(db,f.get("id")!,true);
  if(f.get("action")==="reject"&&/^[a-f0-9-]{36}$/.test(f.get("id")??"")){
   const changed=await db.prepare("UPDATE game_submissions SET status='rejected' WHERE id=? AND intake_kind='owner_beta' AND status IN ('pending_email','pending_review') AND NOT EXISTS (SELECT 1 FROM submission_publications WHERE submission_id=game_submissions.id)").bind(f.get("id")!).run();
   return screen(changed.meta.changes?"<p>Submission rejected.</p><a href=\"/review-admin\">Return to queue</a>":"<p>Submission unavailable.</p>",changed.meta.changes?200:409,true);
  }
  return screen("<p>Invalid action.</p>",400,true);
 }catch{return screen("<p>Review action failed. No publication was confirmed.</p>",503,true);}
}
export async function reviewMedia(db:D1Database,id:string,hosted=false){
 const row=await db.prepare("SELECT m.mime,m.data FROM submission_media m JOIN submission_publications p ON p.submission_id=m.submission_id JOIN public_game_details d ON d.game_id=p.game_id WHERE m.id=? AND d.listing_status='published' AND p.review_kind=?").bind(id,hosted?"owner_beta":"local_test").first<{mime:string;data:number[]|ArrayBuffer}>();
 if(!row)return new Response("Not found",{status:404});
 const bytes=Array.isArray(row.data)?Uint8Array.from(row.data):new Uint8Array(row.data);
 return new Response(bytes,{headers:{"Content-Type":row.mime,"X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
}
