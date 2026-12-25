import {displayDate,displayTimestamp} from "./display-date";
import { isUnreleased, requestedSchedule, scheduledReleaseField, validReleaseDate } from "./automatic-releases";
import { escapeHtml as esc } from "./pages";
import { adminScreen } from "./admin-layout";
import { catalogFilters, getGame, listCategories, listGames, platformOptions, profileDetails, type Game } from "./catalog";
import { InvalidSubmission, submissionInput, submissionModels, submissionStatuses } from "./submissions";
import { field } from "./hosted-accounts";

const slots=["logo","cover","screenshot_1","screenshot_2","screenshot_3"] as const;
const editPath=(slug:string)=>"/review-admin?game="+encodeURIComponent(slug);
const publicPath=(slug:string)=>"/games/"+encodeURIComponent(slug);
const screen=(title:string,html:string,status=200)=>adminScreen(title,"games",html,status);
const input=(label:string,name:string,value:string,max:number,required=false,type="text")=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"'+(required?' required':'')+'></label>';
const area=(label:string,name:string,value:string,max:number,required=false)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="5" maxlength="'+max+'"'+(required?' required':'')+'>'+esc(value)+'</textarea><small data-count="'+name+'"></small></label>';
const option=(value:string,label:string,selected:boolean)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
const check=(name:string,value:string,label:string,selected=false)=>'<label><input type="checkbox" name="'+name+'" value="'+esc(value)+'"'+(selected?' checked':'')+'> '+esc(label)+'</label>';
function httpsLink(value:string){
 if(!value)return "";
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||u.hostname.endsWith(".")||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname))throw Error();return u.href;}
 catch{throw new InvalidSubmission("Links must be public HTTPS addresses.");}
}
type Media={screenshots?:string[];logoUrl?:string;coverUrl?:string;videoUrl?:string;storeUrl?:string;[key:string]:unknown};
function existingMedia(game:Game):Media{
 try{const parsed=JSON.parse(game.media_links_json??"{}");if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))return parsed;}catch{}
 return {};
}
const preview=(value:string|null|undefined)=>{
 const src=value&&(/^\/review-media\/[a-f0-9-]{36}$/.test(value)||/^https:\/\/[^\s]+$/.test(value))?value:value==="tennis"?"/art/tennis.svg":value==="cycling"?"/art/cycling.svg":"";
 return src?'<img class="admin-edit-preview" src="'+esc(src)+'" alt="Current image" referrerpolicy="no-referrer" loading="lazy">':'<small>No uploaded image</small>';
};
export async function adminPublishedGames(db:D1Database,request:Request){
 const query=new URL(request.url).searchParams;
 const filters=catalogFilters(query),result=await listGames(db,false,filters,"all");
 const pageLink=(n:number)=>"/review-admin?section=games&page="+n+"&q="+encodeURIComponent(filters.query);
 return screen("Manage published games",'<p>Update any published listing, including games added directly to the catalogue.</p><form method="get" action="/review-admin" class="card info-panel submission-preview"><input type="hidden" name="section" value="games"><label>Search games<input name="q" value="'+esc(filters.query)+'" maxlength="80"></label><button class="button primary" type="submit">Search</button></form><div class="review-grid">'+(result.games.map(g=>'<section class="card info-panel"><h2>'+esc(g.title)+'</h2><p>'+esc(g.development_status)+' · '+esc(g.developer??"")+'</p><p><a class="button primary" href="'+editPath(g.slug)+'">Edit game</a> <a class="button secondary" href="'+publicPath(g.slug)+'">View public listing</a></p></section>').join("")||'<p>No published games found.</p>')+'</div><p>'+(filters.page>1?'<a href="'+esc(pageLink(filters.page-1))+'">Previous</a> · ':'')+'Page '+filters.page+(result.hasNext?' · <a href="'+esc(pageLink(filters.page+1))+'">Next</a>':'')+'</p>');
}
export async function adminEditGame(request:Request,db:D1Database){
 const params=new URL(request.url).searchParams,slug=params.get("game")??"";
 if(!/^[a-z0-9-]{1,80}$/.test(slug))return screen("Game not found","<p>Invalid game.</p>",404);
 const game=await getGame(db,false,slug);
 if(!game)return screen("Game not found","<p>This published listing is unavailable.</p>",404);
 const [categories,details]=await Promise.all([listCategories(db),profileDetails(db,false,game)]);
 const originalDate=game.listing_date.slice(0,10),listingDate=game.corrected_listing_date??originalDate,today=new Date().toISOString().slice(0,10);
 const validateDate=(value:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"0001-01-01"||value>today||!Number.isFinite(Date.parse(value+"T00:00:00Z"))||new Date(value+"T00:00:00Z").toISOString().slice(0,10)!==value)throw new InvalidSubmission("Enter a valid listing date no later than today (UTC).");
  return value;
 };
 // Dedicated save does not revalidate or rewrite unrelated game data.
 const datePath=editPath(slug)+"&edit=listing-date";
 if(request.method==="POST"&&params.get("edit")==="listing-date"){
  if(request.headers.get("origin")!==new URL(request.url).origin)return screen("Request blocked","<p>Use the administrator edit form.</p>",403);
  try{
   const {form,media:uploads}=await submissionInput(request);
   if(uploads.length)throw new InvalidSubmission("Only the listing date can be changed with this form.");
   const proposed=validateDate(field(form,"listing_date",10));
   const previous=field(form,"previous_listing_date",10);
   const reason=field(form,"listing_date_reason",500);
   if(previous!==listingDate)throw new InvalidSubmission("The listing date has changed since you opened this page. Reload the editor and try again.");
   if(proposed!==listingDate){
    const result=await db.prepare("INSERT INTO listing_date_corrections(game_id,previous_date,corrected_date,reason) SELECT ?,?,?,? WHERE COALESCE((SELECT corrected_date FROM listing_date_corrections WHERE game_id=? ORDER BY id DESC LIMIT 1),?)=?").bind(game.id,listingDate,proposed,reason,game.id,originalDate,listingDate).run();
    if(result.meta.changes!==1)throw new InvalidSubmission("The listing date changed concurrently. Reload the editor.");
   }
   return new Response(null,{status:303,headers:{Location:editPath(slug)+"&date_saved=1"}});
  }catch(e){return screen("Listing date not saved",'<p role="alert">'+esc(e instanceof InvalidSubmission?e.message:"The listing date could not be saved. Check the listing before retrying.")+'</p><p><a href="'+editPath(slug)+'">Return to editor</a></p>',e instanceof InvalidSubmission?400:503);}
 }
 // The actual release date is distinct from the portal listing date. Save it independently.
 const releasePath=editPath(slug)+"&edit=release-date";
 if(request.method==="POST"&&params.get("edit")==="release-date"){
  if(request.headers.get("origin")!==new URL(request.url).origin)return screen("Request blocked","<p>Use the administrator edit form.</p>",403);
  try{
   if(game.development_status!=="Released")throw new InvalidSubmission("Set the game status to Released first.");
   const {form,media:uploads}=await submissionInput(request);
   if(uploads.length)throw new InvalidSubmission("Only the actual release date can be changed with this form.");
   const value=field(form,"verified_release_date",10,false);
   const actual=value?validateDate(value):null;
   const previous=field(form,"previous_release_date",10,false);
   if(previous!==(game.verified_release_date??""))throw new InvalidSubmission("The release date has changed. Reload the editor and try again.");
   const result=await db.prepare("UPDATE public_game_details SET verified_release_date=? WHERE game_id=? AND listing_status='published' AND development_status='Released' AND COALESCE(verified_release_date,'')=? RETURNING game_id").bind(actual,game.id,previous).first<{game_id:string}>();
   if(result?.game_id!==game.id)throw new InvalidSubmission("The release date changed concurrently. Reload the editor.");
   return new Response(null,{status:303,headers:{Location:editPath(slug)+"&release_saved=1"}});
  }catch(e){return screen("Release date not saved",'<p role="alert">'+esc(e instanceof InvalidSubmission?e.message:"The release date could not be saved. Check the listing before retrying.")+'</p><p><a href="'+editPath(slug)+'">Return to editor</a></p>',e instanceof InvalidSubmission?400:503);}
 }
 const media=existingMedia(game),screenshots=Array.isArray(media.screenshots)?media.screenshots:[];
 const current={logo:game.logo,cover:game.artwork,screenshot_1:screenshots[0]??null,screenshot_2:screenshots[1]??null,screenshot_3:screenshots[2]??null};
 if(request.method==="GET"){
  const models=[...new Set<string>(["",...submissionModels,game.business_model??""])];
  const labels={logo:"Game logo",cover:"Cover image",screenshot_1:"Gameplay screenshot 1",screenshot_2:"Gameplay screenshot 2",screenshot_3:"Gameplay screenshot 3"};
  const category=game.primary_category??details.categories[0]?.slug??"";
  const history=await db.prepare("SELECT previous_date,corrected_date,reason,changed_at FROM listing_date_corrections WHERE game_id=? ORDER BY id DESC LIMIT 10").bind(game.id).all<{previous_date:string;corrected_date:string;reason:string;changed_at:string}>();
  return screen("Edit "+game.title,(params.get("saved")==="1"?'<p role="status" class="card info-panel">Game changes saved successfully. <a href="'+publicPath(slug)+'">View updated game</a>.</p>':'')+
   (params.get("release_saved")==="1"?'<p role="status" class="card info-panel">Actual release date saved successfully: <strong>'+esc(displayDate(game.verified_release_date??"Not verified"))+'</strong>. <a href="'+publicPath(slug)+'">View updated game</a>.</p>':"")+
   (game.development_status==="Released"?'<form method="post" action="'+releasePath.replaceAll("&","&amp;")+'" class="card info-panel submission-preview" id="release-date-form"><h2>Actual game release date</h2><p>This is the verified date when the game originally launched, not the date it was listed on Browser Game Radar. Leave blank only if the release date is unknown.</p><input type="hidden" name="previous_release_date" value="'+esc(game.verified_release_date??"")+'"><label>Verified release date<input type="date" name="verified_release_date" min="0001-01-01" max="'+today+'" value="'+esc(game.verified_release_date??"")+'"></label><p><button class="button primary" type="submit">Save release date</button></p></form>':"")+
   (params.get("date_saved")==="1"?'<p role="status" class="card info-panel">Listing date saved successfully: <strong>'+esc(displayDate(listingDate))+'</strong>. <a href="'+publicPath(slug)+'">View updated game</a>.</p>':"")+
   '<form method="post" action="'+datePath.replaceAll("&","&amp;")+'" class="card info-panel submission-preview" id="listing-date-form"><h2>Directory publication date</h2><p>Current public listing date: <strong>'+esc(displayDate(listingDate))+'</strong> · Original recorded publication: '+esc(displayDate(originalDate))+'. Correct inaccurate listing history here. The original timestamp, vote eligibility and chronological ordering are preserved.</p><input type="hidden" name="previous_listing_date" value="'+esc(listingDate)+'"><label>Listing date<input type="date" name="listing_date" min="0001-01-01" max="'+today+'" value="'+esc(listingDate)+'" required></label>'+input("Reason for correction","listing_date_reason","",500,true)+'<p><button class="button primary" type="submit">Save listing date</button></p></form>'+
   (history.results.length?'<details><summary>Listing date correction history (latest 10)</summary><ul>'+history.results.map(h=>'<li>'+esc(displayDate(h.previous_date))+' → '+esc(displayDate(h.corrected_date))+' · '+esc(displayTimestamp(h.changed_at))+' · '+esc(h.reason)+'</li>').join("")+'</ul></details>':"")+
   '<p>Changes are published immediately when saved. The original submission, game address, ownership and votes are preserved.</p><form method="post" enctype="multipart/form-data" action="'+editPath(slug)+'" class="card info-panel submission-preview" id="owner-edit-form">'+
   '<h2>Game information</h2>'+input("Game title","title",game.title,120,true)+input("Developer / studio","developer",game.developer??"",120)+
   area("Short description","short_description",game.short_description??"",300)+area("Full description","description",game.description,5000,true)+
   '<label>Primary category<select name="category" required>'+option("","Select category",!category)+categories.results.map(c=>option(c.slug,c.name,c.slug===category)).join("")+'</select></label>'+
   '<fieldset><legend>Additional categories</legend><div class="submission-options">'+categories.results.map(c=>check("additional_category",c.slug,c.name,c.slug!==category&&details.categories.some(x=>x.slug===c.slug))).join("")+'</div></fieldset>'+
   '<fieldset><legend>Platforms</legend><div class="submission-options">'+platformOptions.map(([key,label])=>check("platform",key,label,details.platforms.some(p=>p.slug===key))).join("")+'</div></fieldset>'+
   '<label>Business model<select name="model">'+models.map(m=>option(m,m||"Not specified",m===(game.business_model??""))).join("")+'</select></label>'+
   '<label>Release status<select name="status" required>'+submissionStatuses.map(s=>option(s,s,s===game.development_status)).join("")+'</select></label>'+
   input("Release date or expected period","release_period",game.release_period??game.planned_release_date??"",100)+(game.auto_release_eligible===1&&isUnreleased(game.development_status)?scheduledReleaseField(game.auto_release_date):"")+

   '<h2>Links</h2>'+input("Official website","official_url",game.official_url??"",1000,false,"url")+check("verify_link","yes","I verified the official destination (required when changing it).")+
   input("Store page","store_url",media.storeUrl??"",1000,false,"url")+input("Video / trailer URL","video_url",media.videoUrl??"",1000,false,"url")+
   '<h2>Images</h2><p>Existing images stay unchanged unless you select a replacement or explicitly remove them. A replacement automatically replaces the current image; no removal checkbox is needed. PNG, JPEG or WebP, max. 5 MB each. Cover: recommended 1600 × 700 px (16:7).</p><div class="admin-edit-images">'+slots.map(slot=>'<fieldset><legend>'+labels[slot]+'</legend>'+preview(current[slot])+input("Replacement image URL (optional)",slot+"_url","",1000,false,"url")+'<label>Upload replacement<input type="file" name="upload_'+slot+'" accept="image/png,image/jpeg,image/webp"></label>'+check("remove_"+slot,"yes","Remove current image")+'</fieldset>').join("")+'</div>'+
   '<p id="owner-edit-status" role="status" hidden></p><p><button class="button primary" type="submit">Save game changes</button> <a class="button secondary" href="/review-admin?section=games">Cancel</a></p></form>');
 }
 if(request.method!=="POST")return screen("Method not allowed","<p>Use the edit form.</p>",405);
 if(request.headers.get("origin")!==new URL(request.url).origin)return screen("Request blocked","<p>Use the administrator edit form.</p>",403);
 try{
  const {form,media:uploads}=await submissionInput(request);
  const proposedDate=validateDate(form.has("listing_date")?field(form,"listing_date",10):listingDate);
  // The separate date form owns listing-date corrections. Normal game saves do not require a listing-date reason.
  const correctionReason=proposedDate!==listingDate?field(form,"listing_date_reason",500):"";
  const title=field(form,"title",120),developer=field(form,"developer",120,false),short=field(form,"short_description",300,false),description=field(form,"description",5000);
  const status=field(form,"status",40),period=field(form,"release_period",100,false),model=field(form,"model",80,false);
  if(!submissionStatuses.some(s=>s===status)||(model!==game.business_model&&model!==""&&!submissionModels.some(s=>s===model)))throw new InvalidSubmission("Select a valid release status and business model.");
  const category=field(form,"category",80),additional=form.getAll("additional_category"),platforms=[...new Set(form.getAll("platform"))];
  if(additional.length>categories.results.length||![category,...additional].every(v=>categories.results.some(c=>c.slug===v)))throw new InvalidSubmission("Select valid categories.");
  if(!platforms.length||platforms.length>platformOptions.length||!platforms.every(v=>platformOptions.some(([p])=>p===v)))throw new InvalidSubmission("Select at least one valid platform.");
  const official=httpsLink(field(form,"official_url",1000,false)),store=httpsLink(field(form,"store_url",1000,false)),video=httpsLink(field(form,"video_url",1000,false));
  const destination=official||store;
  if(status==="Released"&&!destination)throw new InvalidSubmission("A released game needs an official website or store page.");
  const linkChanged=destination!==(game.official_url??"");
  if(linkChanged&&destination&&form.get("verify_link")!=="yes")throw new InvalidSubmission("Confirm that you verified the changed official destination.");
  if(await db.prepare("SELECT 1 FROM games WHERE lower(title)=lower(?) AND id<>?").bind(title,game.id).first())throw new InvalidSubmission("Another game already uses this title.");
  // Every image slot can be explicitly cleared, including screenshot slots.
  const next:Record<(typeof slots)[number],string|null>={...current},steps:D1PreparedStatement[]=[];
  for(const slot of slots){
   const upload=uploads.find(m=>m.slot===slot),url=httpsLink(field(form,slot+"_url",1000,false)),remove=form.get("remove_"+slot)==="yes";
   // Replacement already removes the old image; a checked removal flag must not discard the replacement.
   if(upload&&url)throw new InvalidSubmission("Choose either an uploaded image or a replacement URL for "+slot.replaceAll("_"," ")+".");
   if(!upload&&!url&&!remove)continue;
   steps.push(db.prepare("DELETE FROM admin_game_media WHERE game_id=? AND slot=?").bind(game.id,slot));
   if(upload){
    steps.push(db.prepare("INSERT INTO admin_game_media(id,game_id,slot,mime,data) VALUES (?,?,?,?,?)").bind(upload.id,game.id,slot,upload.mime,upload.data));
    next[slot]="/review-media/"+upload.id;
   }else next[slot]=url||null;
   if(slot==="logo")media.logoUrl=url;
   if(slot==="cover")media.coverUrl=url;
  }
  media.screenshots=[next.screenshot_1??"",next.screenshot_2??"",next.screenshot_3??""];
  media.storeUrl=store;media.videoUrl=video;
  const schedule=requestedSchedule(form,status,game.auto_release_eligible===1,game.auto_release_date);
 if(schedule&&(!validReleaseDate(schedule)||!destination))throw new InvalidSubmission("Automatic release requires a valid date and official destination.");
 const effectivePeriod=schedule||period;
 const date=/^\d{4}-\d{2}-\d{2}$/.test(effectivePeriod)?effectivePeriod:null;
  if(date&&(!Number.isFinite(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date))throw new InvalidSubmission("Enter a valid release date.");
  steps.push(db.prepare("UPDATE games SET title=? WHERE id=?").bind(title,game.id),
   db.prepare("UPDATE public_game_details SET developer=?,short_description=?,description=?,business_model=?,development_status=?,upcoming=?,planned_release_date=?,release_period=?,auto_release_date=?,auto_release_eligible=CASE WHEN ?='Released' THEN 0 ELSE auto_release_eligible END,official_url=?,website_verification_status=?,last_verified_at=?,primary_category_id=(SELECT id FROM categories WHERE slug=?),artwork=?,logo=?,media_links_json=?,verified_release_date=? WHERE game_id=? AND listing_status='published'").bind(developer||null,short||null,description,model||null,status,status==="Released"?0:1,status==="Released"?null:date,effectivePeriod||null,schedule||null,status,destination||null,linkChanged?(destination?"verified":"unverified"):game.website_verification_status,linkChanged?(destination?new Date().toISOString():null):game.last_verified_at,category,next.cover,next.logo,JSON.stringify(media),status==="Released"?game.verified_release_date:null,game.id),
   db.prepare("DELETE FROM game_categories WHERE game_id=?").bind(game.id),
   ...[...new Set([category,...additional])].map(v=>db.prepare("INSERT INTO game_categories(game_id,category_id) SELECT ?,id FROM categories WHERE slug=?").bind(game.id,v)),
   db.prepare("DELETE FROM game_platforms WHERE game_id=?").bind(game.id),
   ...platforms.map(v=>db.prepare("INSERT INTO game_platforms(game_id,platform_slug) VALUES (?,?)").bind(game.id,v)));
  // Compare actual category/platform sets; the delete/reinsert below is not itself a change.
  const key=(values:string[])=>[...new Set(values)].sort().join("|");
  const categoryChanged=key([category,...additional])!==key(details.categories.map(v=>v.slug));
  const platformChanged=key(platforms)!==key(details.platforms.map(v=>v.slug));
  if(categoryChanged||platformChanged)steps.push(db.prepare("INSERT INTO game_activity(id,game_id,kind,message,created_at) VALUES (?,?, 'update',?,?)").bind(crypto.randomUUID(),game.id,categoryChanged&&platformChanged?"Game genres and platforms updated.":categoryChanged?"Game genres updated.":"Supported platforms updated.",new Date().toISOString()));
  if(proposedDate!==listingDate)steps.push(db.prepare("INSERT INTO listing_date_corrections(game_id,previous_date,corrected_date,reason) VALUES (?,?,?,?)").bind(game.id,listingDate,proposedDate,correctionReason));
  const retained=new Set(Object.values(next));
  const removed=[...new Set(Object.values(current).filter((value):value is string=>typeof value==="string"&&/^\/review-media\/[a-f0-9-]{36}$/.test(value)&&!retained.has(value)))].map(value=>value.split("/").pop()!);
  const queuedAt=new Date().toISOString();
  const purgeRecords=removed.map(id=>({id:crypto.randomUUID(),tag:"bgr-review-media-"+id}));
  for(const record of purgeRecords)steps.push(db.prepare("INSERT INTO public_media_purge_queue(id,cache_tag,created_at,next_attempt_at,attempts) VALUES (?,?,?,?,0)").bind(record.id,record.tag,queuedAt,queuedAt));
  await db.batch(steps);
  return new Response(null,{status:303,headers:{Location:editPath(slug)+"&saved=1","X-Bgr-Removed-Media":removed.join(","),"X-Bgr-Purge-Records":purgeRecords.map(record=>record.id).join(",")}});
 }catch(e){return screen("Game changes not saved",'<p role="alert">'+esc(e instanceof InvalidSubmission?e.message:"The update could not be completed. Check the listing before retrying.")+'</p><p><a href="'+editPath(slug)+'">Return to editor</a></p>',e instanceof InvalidSubmission?400:503);}
}
