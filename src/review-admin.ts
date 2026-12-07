import { escapeHtml, page } from "./pages";
import { readForm, receiptDigest, submissionGenres, submissionPlatforms } from "./submissions";
import { platformOptions } from "./catalog";

type Row={id:string;title:string;developer:string;details_json:string;status:string;published_game:string|null};
type Details={shortDescription:string;description:string;platforms:string[];genre:string;additionalGenres:string[];model:string;modes:string[];languages:string;status:string;releasePeriod:string;officialUrl:string;storeUrl:string;videoUrl:string;logoUrl:string;coverUrl:string;screenshots:string[]};
function screen(html:string,status=200){return page("Local review administrator",'<div class="wrap interior"><h1>Local review administrator</h1><p class="card info-panel">Isolated local test only. Approval publishes to this local catalogue without verifying real email or website ownership. Nothing is sent to production.</p>'+html+'</div>',status);}
const keyField='<label>Local review key <input type="password" name="key" required autocomplete="off"></label>';
function login(){return screen('<form method="post" action="/review-admin" class="card info-panel submission-preview">'+keyField+'<button class="button primary" name="action" value="list">Open submission queue</button></form>');}
function form(id:string){return '<form method="post" action="/review-admin" class="submission-preview"><input type="hidden" name="id" value="'+escapeHtml(id)+'">'+keyField+'<label><input type="checkbox" name="confirm" value="yes" required> I reviewed this test listing and authorize local publication.</label><button class="button primary" name="action" value="publish">Approve and publish locally</button></form>';}
async function queue(db:D1Database){
 const {results}=await db.prepare("SELECT s.id,s.title,s.developer,s.details_json,s.status,p.game_id AS published_game FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id ORDER BY s.created_at DESC LIMIT 100").all<Row>();
 return screen('<p><a href="/review-admin">Refresh queue</a> · <a href="/games">View catalogue</a></p>'+(results.length?results.map(r=>'<section class="card info-panel"><h2>'+escapeHtml(r.title)+'</h2><p>'+escapeHtml(r.developer)+' · '+(r.published_game?'Published locally':escapeHtml(r.status))+'</p><details><summary>Review submitted information</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(JSON.stringify(JSON.parse(r.details_json),null,2))+'</pre></details>'+(!r.published_game&&["pending_email","pending_review"].includes(r.status)?form(r.id):"")+'</section>').join(""):'<p>No submissions yet.</p>'));
}
function categorySlug(name:string){return name==="Idle & Incremental"?"idle-incremental":name.toLowerCase();}
async function publish(db:D1Database,id:string){
 const row=await db.prepare("SELECT s.id,s.title,s.developer,s.details_json,s.status,p.game_id AS published_game FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.id=?").bind(id).first<Row>();
 if(!row||!["pending_email","pending_review"].includes(row.status))return screen("<p>Submission unavailable.</p>",404);
 if(row.published_game)return screen('<p>Already published locally.</p><a href="/games">View catalogue</a>',409);
 const d=JSON.parse(row.details_json) as Details;
 if(!submissionGenres.some(x=>x===d.genre)||!d.platforms.every(p=>submissionPlatforms.some(x=>x===p)))return screen("<p>Invalid stored submission.</p>",400);
 const slugBase=row.title.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60).replace(/-$/,"")||"game";
 const gameId="review-"+id;
 let slug=slugBase;
 if(await db.prepare("SELECT id FROM games WHERE slug=?").bind(slug).first())slug=slugBase+"-"+id.slice(0,8);
 const {results:media}=await db.prepare("SELECT id,slot FROM submission_media WHERE submission_id=?").bind(id).all<{id:string;slot:string}>();
 const asset=(slot:string)=>{const found=media.find(m=>m.slot===slot);return found?"/review-media/"+found.id:null;};
 const screenshots=[1,2,3].map(n=>asset("screenshot_"+n)??d.screenshots[n-1]??"").filter(Boolean);
 const primary=categorySlug(d.genre),genres=[...new Set([d.genre,...d.additionalGenres])];
 const period=/^\d{4}-\d{2}-\d{2}$/.test(d.releasePeriod)?d.releasePeriod:null;
 const stamp=new Date().toISOString();
 const statements=[
  db.prepare("INSERT INTO games(id,slug,title) VALUES (?,?,?)").bind(gameId,slug,row.title),
  db.prepare("INSERT INTO public_game_details(game_id,description,short_description,developer,business_model,artwork,logo,official_url,upcoming,published_at,primary_category_id,development_status,listing_status,website_verification_status,planned_release_date,release_period,media_links_json,multiplayer_availability) VALUES (?,?,?,?,?,?,?,?,?,?,(SELECT id FROM categories WHERE slug=?),?,'published','unverified',?,?,?,?)").bind(gameId,d.description||d.shortDescription,d.shortDescription,row.developer,d.model||null,asset("cover"),asset("logo"),d.officialUrl||d.storeUrl||null,d.status==="Released"?0:1,stamp,primary,d.status,d.status==="Released"?null:period,d.releasePeriod||null,JSON.stringify({screenshots,videoUrl:d.videoUrl,storeUrl:d.storeUrl,logoUrl:d.logoUrl,coverUrl:d.coverUrl,languages:d.languages,modes:d.modes}),d.modes.includes("Multiplayer")?1:0),
  ...genres.map(name=>db.prepare("INSERT INTO game_categories(game_id,category_id) SELECT ?,id FROM categories WHERE slug=?").bind(gameId,categorySlug(name))),
  ...d.platforms.map(name=>db.prepare("INSERT INTO game_platforms(game_id,platform_slug) VALUES (?,?)").bind(gameId,platformOptions.find(x=>x[1]===name)![0])),
  db.prepare("INSERT INTO submission_publications(submission_id,game_id,review_kind) VALUES (?,?,'local_test')").bind(id,gameId)
 ];
 await db.batch(statements);
 return screen('<h2>Game published successfully</h2><p><a class="button primary" href="/games/'+escapeHtml(slug)+'">Open game profile</a> <a class="button secondary" href="/review-admin">Review another submission</a></p>',201);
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
export async function reviewMedia(db:D1Database,id:string){
 const row=await db.prepare("SELECT m.mime,m.data FROM submission_media m JOIN submission_publications p ON p.submission_id=m.submission_id JOIN public_game_details d ON d.game_id=p.game_id WHERE m.id=? AND d.listing_status='published'").bind(id).first<{mime:string;data:number[]|ArrayBuffer}>();
 if(!row)return new Response("Not found",{status:404});
 const bytes=Array.isArray(row.data)?Uint8Array.from(row.data):new Uint8Array(row.data);
 return new Response(bytes,{headers:{"Content-Type":row.mime,"X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
}
