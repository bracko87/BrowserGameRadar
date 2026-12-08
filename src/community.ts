import { escapeHtml, page, homepage, profile, newsPage } from "./pages";
import { catalogFilters, getGame, homepageGames, listCategories, profileDetails, rankingPageGames, type Game } from "./catalog";
import { siteCounts } from "./voting";
import { rankingsPage, submissionPage } from "./public-pages";
import { readForm, receiveSubmission, InvalidSubmission, submissionStatuses, submissionInput } from "./submissions";
import { field, hostedView, hostedMessage, go, communityLimit, type HostedAccount } from "./hosted-accounts";
import { type GuestConfig } from "./guest-intake";

const stamp=()=>new Date().toISOString();
const visible="d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const slugPattern=/^[a-z0-9-]{1,80}$/;
const uuid=/^[a-f0-9-]{36}$/;
const link=(slug:string)=>"/games/"+encodeURIComponent(slug);
const esc=escapeHtml;
const input=(label:string,name:string,value:string,max:number,type="text")=>'<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"></label>';
const area=(label:string,name:string,value:string,max:number,required=true)=>'<label>'+label+'<textarea name="'+name+'" maxlength="'+max+'" rows="5" '+(required?"required":"")+'>'+esc(value)+'</textarea></label>';
const button=(text:string)=>'<button class="button primary" type="submit">'+text+'</button>';
const hidden=(name:string,value:string)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const menu='<nav class="community-nav" aria-label="My Game Radar"><a href="/account">Overview</a><a href="/developer/games">My games</a><a href="/developer/submit">Submit game</a><a href="/account/following">Following</a><a href="/account/likes">Liked games</a><a href="/account/notifications">Notifications</a><a href="/account/settings">Settings</a></nav>';
function view(title:string,html:string,status=200){return hostedView(title,'<div class="workspace">'+menu+'<div class="workspace-body">'+html+'</div></div>',status);}
function fail(message:string,status=400){return view("Game Radar",'<p role="alert">'+esc(message)+'</p>',status);}
function safeLink(value:string){
 if(!value)return "";
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||u.hostname.endsWith(".")||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname))throw Error();return u.href;}catch{throw new InvalidSubmission("Use a public HTTPS media link.");}
}
type News={id:string;slug:string;game_title:string;title:string;body:string;published_at:string;updated_at:string};
async function latestNews(db:D1Database,gameId?:string,limit=20,offset=0){
 const q="SELECT n.id,g.slug,g.title AS game_title,n.title,n.body,n.published_at,n.updated_at FROM game_news n JOIN games g ON g.id=n.game_id JOIN public_game_details d ON d.game_id=g.id WHERE "+visible+(gameId?" AND g.id=?":"")+" ORDER BY n.published_at DESC,n.id LIMIT ? OFFSET ?";
 return (await db.prepare(q).bind(...(gameId?[gameId,limit,offset]:[limit,offset])).all<News>()).results;
}
function newsCards(items:News[],compact=false){
 return items.length?items.map(n=>'<article class="card news-entry"><p class="eyebrow"><a href="'+link(n.slug)+'">'+esc(n.game_title)+'</a> · <time datetime="'+esc(n.published_at)+'">'+esc(n.published_at.slice(0,10))+'</time></p><h3>'+esc(n.title)+'</h3><p class="community-copy">'+esc(compact&&n.body.length>400?n.body.slice(0,400)+"…":n.body)+'</p></article>').join(""):'<p class="card empty">No developer announcements yet.</p>';
}
async function ownedGame(db:D1Database,a:HostedAccount,slug:string){
 if(!slugPattern.test(slug))return null;
 const row=await db.prepare("SELECT g.id FROM games g JOIN game_owners o ON o.game_id=g.id JOIN public_game_details d ON d.game_id=g.id WHERE g.slug=? AND o.account_id=? AND "+visible).bind(slug,a.id).first();
 return row?getGame(db,false,slug):null;
}
function event(db:D1Database,gameId:string,kind:"release"|"update"|"news",message:string,newsId:string|null=null){
 return db.prepare("INSERT INTO game_activity(id,game_id,kind,message,created_at,news_id) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),gameId,kind,message,stamp(),newsId);
}
async function unreadCount(db:D1Database,a:HostedAccount){
 const r=await db.prepare("SELECT COUNT(*) AS n FROM game_activity e JOIN game_follows f ON f.game_id=e.game_id JOIN public_game_details d ON d.game_id=e.game_id LEFT JOIN account_preferences p ON p.account_id=f.account_id WHERE f.account_id=? AND "+visible+" AND e.created_at>=f.created_at AND e.created_at>COALESCE(p.notifications_read_at,'1970-01-01T00:00:00.000Z')").bind(a.id).first<{n:number}>();
 return r?.n??0;
}
async function dashboard(db:D1Database,a:HostedAccount){
 const counts=await db.prepare("SELECT (SELECT COUNT(*) FROM game_owners WHERE account_id=?) AS owned,(SELECT COUNT(*) FROM game_follows WHERE account_id=?) AS following,(SELECT COUNT(*) FROM game_likes WHERE account_id=?) AS liked").bind(a.id,a.id,a.id).first<{owned:number;following:number;liked:number}>();
 return view("My Game Radar",'<p>Welcome, '+esc(a.display_name)+'.</p><div class="admin-review-summary"><div class="card info-panel"><strong>'+ (counts?.owned??0)+'</strong><p><a href="/developer/games">My games</a></p></div><div class="card info-panel"><strong>'+(counts?.following??0)+'</strong><p><a href="/account/following">Following</a></p></div><div class="card info-panel"><strong>'+await unreadCount(db,a)+'</strong><p><a href="/account/notifications">Unread notifications</a></p></div></div><p><a class="button primary" href="/developer/submit">Submit a game</a> <a class="button secondary" href="/games">Discover games</a></p>');
}
async function myGames(db:D1Database,a:HostedAccount){
 const subs=await db.prepare("SELECT s.title,s.status,s.decision_body,g.slug FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id LEFT JOIN games g ON g.id=p.game_id WHERE s.submitted_by_account_id=? AND s.intake_kind='owner_beta' ORDER BY s.created_at DESC LIMIT 100").bind(a.id).all<{title:string;status:string;decision_body:string|null;slug:string|null}>();
 const games=await db.prepare("SELECT g.title,g.slug,d.artwork,d.development_status FROM game_owners o JOIN games g ON g.id=o.game_id JOIN public_game_details d ON d.game_id=g.id WHERE o.account_id=? AND "+visible+" ORDER BY g.title LIMIT 100").bind(a.id).all<{title:string;slug:string;artwork:string|null;development_status:string}>();
 return view("My games",'<p><a class="button primary" href="/developer/submit">Submit another game</a></p><section class="workspace-section"><h2>Published games you manage</h2><div class="managed-grid">'+(games.results.length?games.results.map(g=>'<article class="card managed-game">'+(g.artwork&&(/^\/review-media\/[a-f0-9-]{36}$/.test(g.artwork)||/^https:\/\/[^\s]+$/.test(g.artwork))?'<img class="managed-cover" loading="lazy" referrerpolicy="no-referrer" src="'+esc(g.artwork)+'" alt="">':'<div class="managed-cover managed-placeholder"><img src="/brand/radar.svg" alt="" width="44" height="44"></div>')+'<p class="eyebrow">Published · '+esc(g.development_status)+'</p><h3><a href="'+link(g.slug)+'">'+esc(g.title)+'</a></h3><p><a href="/developer/edit?game='+encodeURIComponent(g.slug)+'">Edit game</a> · <a href="/developer/news?game='+encodeURIComponent(g.slug)+'">Manage news</a></p></article>').join(""):'<p>No approved games yet.</p>')+'</div></section><section class="workspace-section"><h2>Submission history</h2><div class="managed-grid">'+(subs.results.length?subs.results.map(s=>'<article class="card managed-game"><h3>'+esc(s.title)+'</h3><p>'+(s.slug?'<a href="'+link(s.slug)+'">Published</a>':s.status==="rejected"?"Rejected":"Awaiting administrator review")+'</p>'+(s.decision_body?'<details><summary>Administrator decision</summary><p class="community-copy">'+esc(s.decision_body)+'</p></details>':"")+'</article>').join(""):'<p>No submissions yet.</p>')+'</div></section>');
}
async function savedGames(db:D1Database,a:HostedAccount,kind:"following"|"likes"){
 const table=kind==="following"?"game_follows":"game_likes";
 const {results}=await db.prepare("SELECT g.title,g.slug,d.development_status,d.release_period FROM "+table+" s JOIN games g ON g.id=s.game_id JOIN public_game_details d ON d.game_id=g.id WHERE s.account_id=? AND "+visible+" ORDER BY s.created_at DESC LIMIT 100").bind(a.id).all<{title:string;slug:string;development_status:string;release_period:string|null}>();
 return view(kind==="following"?"Following":"Liked games",results.length?results.map(g=>'<section class="card info-panel"><h2><a href="'+link(g.slug)+'">'+esc(g.title)+'</a></h2><p>'+esc(g.development_status)+(g.release_period?" · "+esc(g.release_period):"")+'</p><form method="post" action="/game/reaction">'+hidden("game",g.slug)+hidden("kind",kind==="following"?"follow":"like")+hidden("operation","remove")+hidden("return",kind)+'<button class="button secondary" type="submit">'+(kind==="following"?"Unfollow":"Remove like")+'</button></form></section>').join(""):'<p>No saved games yet. <a href="/games">Browse games</a>.</p>');
}
async function notifications(db:D1Database,a:HostedAccount,request:Request){
 if(request.method==="POST"){
  const form=await readForm(request);
  // Only a server-generated timestamp from the displayed page is accepted; newer events remain unread.
  const read=field(form,"read_through",24);
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(read)||!Number.isFinite(Date.parse(read))||read>stamp())return fail("Invalid notification date.");
  await db.prepare("INSERT INTO account_preferences(account_id,notifications_read_at) VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET notifications_read_at=MAX(notifications_read_at,excluded.notifications_read_at)").bind(a.id,read).run();
  return go("/account/notifications");
 }
 const {results}=await db.prepare("SELECT e.message,e.kind,e.created_at,g.slug,g.title,CASE WHEN e.created_at>COALESCE(p.notifications_read_at,'1970-01-01T00:00:00.000Z') THEN 1 ELSE 0 END AS unread FROM game_activity e JOIN game_follows f ON f.game_id=e.game_id JOIN games g ON g.id=e.game_id JOIN public_game_details d ON d.game_id=g.id LEFT JOIN account_preferences p ON p.account_id=f.account_id WHERE f.account_id=? AND "+visible+" AND e.created_at>=f.created_at ORDER BY e.created_at DESC,e.id LIMIT 100").bind(a.id).all<{message:string;kind:string;created_at:string;slug:string;title:string;unread:number}>();
 return view("Notifications",'<p>Release changes and news from games you follow. These notifications are available in your account.</p>'+(results.length?'<form method="post" action="/account/notifications">'+hidden("read_through",results[0].created_at)+'<button class="button secondary" type="submit">Mark all as read</button></form>'+results.map(n=>'<article class="card info-panel"><p class="eyebrow">'+(n.unread?"New · ":"")+esc(n.kind)+' · '+esc(n.created_at.slice(0,10))+'</p><h2><a href="'+link(n.slug)+'">'+esc(n.title)+'</a></h2><p>'+esc(n.message)+'</p></article>').join(""):'<p>No notifications yet.</p>'));
}
function gameMedia(game:Game){
 try{return JSON.parse(game.media_links_json??"{}") as {screenshots?:string[];logoUrl?:string;coverUrl?:string;videoUrl?:string;storeUrl?:string;languages?:string;modes?:string[]};}catch{return {};}
}
async function editGame(db:D1Database,a:HostedAccount,request:Request){
 const slug=new URL(request.url).searchParams.get("game")??"",game=await ownedGame(db,a,slug);
 if(!game)return fail("You do not manage this published game.",403);
 const media=gameMedia(game);
 if(request.method==="GET"){
  return view("Edit "+game.title,'<p>Changes to descriptions, release status and media are published to your own approved listing. For an official website or ownership change, contact the administrator.</p><form method="post" enctype="multipart/form-data" action="/developer/edit?game='+encodeURIComponent(slug)+'" class="card info-panel submission-preview" id="owner-edit-form">'+area("Short description","short_description",game.short_description??"",300)+area("Description","description",game.description,5000)+
  '<label>Release status<select name="status">'+submissionStatuses.map(s=>'<option'+(s===game.development_status?" selected":"")+'>'+esc(s)+'</option>').join("")+'</select></label>'+input("Release date or expected period","release_period",game.release_period??game.planned_release_date??"",100)+
  input("Video URL","video_url",media.videoUrl??"",1000,"url")+input("Logo URL (optional)","logo_url",media.logoUrl??"",1000,"url")+input("Cover URL (optional)","cover_url",media.coverUrl??"",1000,"url")+
  [1,2,3].map(n=>input("Screenshot "+n+" URL (optional)","screenshot_"+n,media.screenshots?.[n-1]?.startsWith("https://")?media.screenshots[n-1]:"",1000,"url")).join("")+
  '<p>Optional replacement images: PNG, JPEG or WebP, up to 5 MB each, compressed to 512 KiB. Existing images are retained when no replacement is selected.</p>'+["logo","cover","screenshot_1","screenshot_2","screenshot_3"].map(s=>'<label>'+esc(s.replaceAll("_"," "))+'<input type="file" name="upload_'+s+'" accept="image/png,image/jpeg,image/webp"></label>').join("")+
  '<p id="owner-edit-status" role="status" hidden></p>'+button("Save game changes")+'</form>');
 }
 const {form,media:uploads}=await submissionInput(request);
 const short=field(form,"short_description",300),description=field(form,"description",5000),status=field(form,"status",40),period=field(form,"release_period",100,false);
 if(!submissionStatuses.some(s=>s===status))return fail("Invalid release status.");
 if(status==="Released"&&!game.official_url)return fail("A released game needs an approved official website or store page. Contact the administrator.");
 const video=safeLink(field(form,"video_url",1000,false)),logo=safeLink(field(form,"logo_url",1000,false)),cover=safeLink(field(form,"cover_url",1000,false));
 const newScreens=[1,2,3].map(n=>safeLink(field(form,"screenshot_"+n,1000,false)));
 const source=await db.prepare("SELECT submission_id FROM submission_publications WHERE game_id=? AND review_kind='owner_beta'").bind(game.id).first<{submission_id:string}>();
 if(uploads.length&&!source)return fail("This listing does not have a managed upload record. Contact the administrator.",409);
 if(!await communityLimit(db,"edit:"+a.id,stamp().slice(0,10),20))return fail("Daily update limit reached.",429);
 const steps:D1PreparedStatement[]=[];
 const asset=(slot:string)=>{const m=uploads.find(v=>v.slot===slot);return m?"/review-media/"+m.id:null;};
 for(const m of uploads){
  // Replace the slot atomically with the metadata below; old public URL no longer resolves.
  steps.push(db.prepare("DELETE FROM submission_media WHERE submission_id=? AND slot=?").bind(source!.submission_id,m.slot),db.prepare("INSERT INTO submission_media(id,submission_id,slot,mime,data) VALUES (?,?,?,?,?)").bind(m.id,source!.submission_id,m.slot,m.mime,m.data));
 }
 const screenshots=[1,2,3].map(n=>asset("screenshot_"+n)||newScreens[n-1]||((media.screenshots?.[n-1]??"").startsWith("/review-media/")?media.screenshots![n-1]:"")).filter(Boolean);
 const date=/^\d{4}-\d{2}-\d{2}$/.test(period)?period:null;
 const changed=status!==game.development_status||period!==(game.release_period??game.planned_release_date??"");
 steps.push(db.prepare("UPDATE public_game_details SET short_description=?,description=?,development_status=?,upcoming=?,planned_release_date=?,release_period=?,media_links_json=?,artwork=?,logo=?,verified_release_date=CASE WHEN ?='Released' THEN verified_release_date ELSE NULL END WHERE game_id=? AND EXISTS(SELECT 1 FROM game_owners WHERE game_id=? AND account_id=?)").bind(short,description,status,status==="Released"?0:1,status==="Released"?null:date,period||null,JSON.stringify({...media,videoUrl:video,logoUrl:logo,coverUrl:cover,screenshots}),asset("cover")||cover||game.artwork,asset("logo")||logo||game.logo,status,game.id,game.id,a.id));
 steps.push(event(db,game.id,changed?"release":"update",changed?"Release information updated: "+status+(period?" ("+period+")":""):"Game information and media updated."));
 await db.batch(steps);
 return go(link(slug));
}
async function manageNews(db:D1Database,a:HostedAccount,request:Request){
 const url=new URL(request.url),slug=url.searchParams.get("game")??"",game=await ownedGame(db,a,slug);
 if(!game)return fail("You do not manage this game.",403);
 const id=url.searchParams.get("edit")??"";
 const rows=await latestNews(db,game.id,100);
 if(request.method==="GET"){
  const selected=id&&uuid.test(id)?rows.find(n=>n.id===id):undefined;
  if(id&&!selected)return fail("News item not found.",404);
  return view("News — "+game.title,'<form class="card info-panel submission-preview" method="post" action="/developer/news?game='+encodeURIComponent(slug)+'">'+hidden("id",selected?.id??"")+'<h2>'+(selected?"Edit announcement":"Publish an announcement")+'</h2>'+input("Headline","title",selected?.title??"",120)+area("Announcement","body",selected?.body??"",5000)+button(selected?"Save changes":"Publish news")+'</form><h2>Published announcements</h2>'+(rows.length?rows.map(n=>'<section class="card info-panel"><h3>'+esc(n.title)+'</h3><p class="community-copy">'+esc(n.body)+'</p><p><a href="/developer/news?game='+encodeURIComponent(slug)+'&amp;edit='+encodeURIComponent(n.id)+'">Edit</a></p><form method="post" action="/developer/news?game='+encodeURIComponent(slug)+'">'+hidden("id",n.id)+hidden("delete","yes")+'<label><input type="checkbox" name="confirm" value="yes" required> Confirm removal</label><button type="submit" class="button secondary">Delete news</button></form></section>').join(""):'<p>No news yet.</p>'));
 }
 const form=await readForm(request),newsId=field(form,"id",36,false);
 if(newsId&&!uuid.test(newsId))return fail("Invalid announcement.");
 if(newsId&&!await db.prepare("SELECT 1 FROM game_news WHERE id=? AND game_id=? AND account_id=?").bind(newsId,game.id,a.id).first())return fail("Announcement not found.",404);
 if(form.get("delete")==="yes"){
  if(form.get("confirm")!=="yes")return fail("Confirm removal.");
  await db.prepare("DELETE FROM game_news WHERE id=? AND game_id=? AND account_id=?").bind(newsId,game.id,a.id).run();
  return go("/developer/news?game="+encodeURIComponent(slug));
 }
 const title=field(form,"title",120),body=field(form,"body",5000);
 if(!await communityLimit(db,"news:"+a.id,stamp().slice(0,10),10))return fail("Daily news limit reached.",429);
 if(newsId)await db.prepare("UPDATE game_news SET title=?,body=?,updated_at=? WHERE id=? AND game_id=? AND account_id=?").bind(title,body,stamp(),newsId,game.id,a.id).run();
 else{
  const count=await db.prepare("SELECT COUNT(*) AS n FROM game_news WHERE game_id=?").bind(game.id).first<{n:number}>();
  if((count?.n??0)>=100)return fail("This game has 100 announcements. Remove an older one first.",409);
  const newId=crypto.randomUUID(),date=stamp();
  await db.batch([db.prepare("INSERT INTO game_news(id,game_id,account_id,title,body,published_at,updated_at) VALUES (?,?,?,?,?,?,?)").bind(newId,game.id,a.id,title,body,date,date),event(db,game.id,"news",title,newId)]);
 }
 return go("/developer/news?game="+encodeURIComponent(slug));
}
export const communityPaths=new Set(["/account","/developer","/developer/games","/developer/submit","/developer/edit","/developer/news","/account/following","/account/likes","/account/notifications","/account/settings","/game/reaction"]);
export const communityPostPaths=new Set(["/developer/submit","/developer/edit","/developer/news","/account/notifications","/account/settings","/game/reaction"]);
export async function communityRoute(request:Request,db:D1Database,account:HostedAccount|null,config:GuestConfig){
 const path=new URL(request.url).pathname;
 if(!account)return request.method==="GET"?go("/login"):hostedMessage("Login required","Sign in to your account first.",401);
 if(request.method!=="GET"&&request.method!=="POST")return fail("Method not allowed.",405);
 if(request.method==="POST"&&(request.headers.get("origin")!==new URL(request.url).origin||!communityPostPaths.has(path)))return fail("Request blocked.",403);
 try{
  if(path==="/account"||path==="/developer")return dashboard(db,account);
  if(path==="/developer/games")return myGames(db,account);
  if(path==="/developer/submit"){
   if(account.role!=="developer")return fail("Developer account required.",403);
   return request.method==="GET"?submissionPage(true,true,true,true,true):receiveSubmission(request,db,account,true,config);
  }
  if(path==="/developer/edit")return editGame(db,account,request);
  if(path==="/developer/news")return manageNews(db,account,request);
  if(path==="/account/following"||path==="/account/likes")return savedGames(db,account,path.endsWith("likes")?"likes":"following");
  if(path==="/account/notifications")return notifications(db,account,request);
  if(path==="/account/settings"){
   if(request.method==="GET")return view("Account settings",'<p>Email: '+esc(account.email)+' (verified)</p><p>Username: '+esc(account.username??"Not configured")+'</p><p><a href="/forgot-password">'+(account.username?"Change password":"Set up your password")+'</a></p><p>Your verified email remains your account identity. Contact the administrator if it needs to change.</p><form class="card info-panel submission-preview" method="post" action="/account/settings">'+input("Display name","display_name",account.display_name,80)+button("Save settings")+'</form>');
   const form=await readForm(request),name=field(form,"display_name",80);
   if(/[\r\n\t]/.test(name))throw new InvalidSubmission("Enter a single-line display name.");
   await db.prepare("UPDATE accounts SET display_name=? WHERE id=?").bind(name,account.id).run();return go("/account");
  }
  if(path==="/game/reaction"&&request.method==="POST"){
   const form=await readForm(request),slug=field(form,"game",80),kind=field(form,"kind",10),operation=field(form,"operation",10);
   if(!slugPattern.test(slug)||!["follow","like"].includes(kind)||!["add","remove"].includes(operation))return fail("Invalid game action.");
   const game=await getGame(db,false,slug);if(!game)return fail("Game not found.",404);
   const table=kind==="follow"?"game_follows":"game_likes";
   if(operation==="add"){
    const count=await db.prepare("SELECT COUNT(*) AS n FROM "+table+" WHERE account_id=?").bind(account.id).first<{n:number}>();
    if((count?.n??0)>=100)return fail("You have reached the 100-game limit.",409);
    await db.prepare("INSERT INTO "+table+"(account_id,game_id,created_at) VALUES (?,?,?) ON CONFLICT DO NOTHING").bind(account.id,game.id,stamp()).run();
   }else await db.prepare("DELETE FROM "+table+" WHERE account_id=? AND game_id=?").bind(account.id,game.id).run();
   const back=form.get("return");
   return go(back==="following"?"/account/following":back==="likes"?"/account/likes":link(slug));
  }
  return fail("Page not found.",404);
 }catch(e){if(e instanceof InvalidSubmission)return fail(e.message);return fail("This action could not be completed. Please try again.",503);}
}
export async function communityPublic(request:Request,db:D1Database,account:HostedAccount|null,demoVotes=false):Promise<Response|null>{
 if(request.method!=="GET")return null;
 const url=new URL(request.url),path=url.pathname;
 if(path==="/"){
  const [categories,games,latest,members]=await Promise.all([listCategories(db),homepageGames(db,false,catalogFilters(url.searchParams).query,demoVotes),latestNews(db,undefined,3),db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE disabled_at IS NULL AND email_verified_at IS NOT NULL AND role IN ('player','developer')").first<{n:number}>()]);
  return homepage(categories.results,{...games,members:members?.n??0},newsCards(latest,true),await siteCounts(db,demoVotes));
 }
 if(path==="/rankings")return rankingsPage((await listCategories(db)).results,url.searchParams,await rankingPageGames(db,false,url.searchParams,demoVotes),demoVotes);
 if(path==="/news"){
  const requested=Number(url.searchParams.get("page")??"1"),n=Number.isSafeInteger(requested)?Math.max(1,Math.min(400,requested)):1;
  const items=await latestNews(db,undefined,21,(n-1)*20);
  return newsPage(newsCards(items.slice(0,20))+'<p>'+(n>1?'<a href="/news?page='+(n-1)+'">Previous</a> · ':"")+"Page "+n+(items.length>20?' · <a href="/news?page='+(n+1)+'">Next</a>':"")+'</p>');
 }
 const match=/^\/games\/([a-z0-9-]{1,80})$/.exec(path);
 if(!match)return null;
 const game=await getGame(db,false,match[1]);if(!game)return null;
 const [details,latest,counts]=await Promise.all([profileDetails(db,false,game),latestNews(db,game.id,5),db.prepare("SELECT (SELECT COUNT(*) FROM game_likes WHERE game_id=?) AS likes,(SELECT COUNT(*) FROM game_follows WHERE game_id=?) AS follows,(SELECT COUNT(*) FROM game_likes WHERE game_id=? AND account_id=?) AS liked,(SELECT COUNT(*) FROM game_follows WHERE game_id=? AND account_id=?) AS followed").bind(game.id,game.id,game.id,account?.id??"",game.id,account?.id??"").first<{likes:number;follows:number;liked:number;followed:number}>()]);
 const action=(kind:string,active:boolean,label:string)=>'<form method="post" action="/game/reaction">'+hidden("game",game.slug)+hidden("kind",kind)+hidden("operation",active?"remove":"add")+'<button class="button secondary" type="submit">'+label+'</button></form>';
 const social='<p>'+ (counts?.follows??0)+' followers · '+(counts?.likes??0)+' likes</p>'+(account?'<div class="community-actions">'+action("follow",!!counts?.followed,counts?.followed?"Unfollow":"Follow game")+action("like",!!counts?.liked,counts?.liked?"Unlike":"Like game")+'</div><p>Follow to receive release and news updates in your account.</p>':'<p><a href="/login">Sign in</a> or <a href="/register">create an account</a> to follow or like this game.</p>');
 return profile(game,details,{social,news:newsCards(latest,true)});
}
export async function accountNavigation(response:Response,account:HostedAccount|null){
 if(!account||!response.headers.get("content-type")?.startsWith("text/html"))return response;
 const html=await response.text();
 return new Response(html.replaceAll('<a href="/submit">Submit Game</a><a href="/login">Login</a><a class="register" href="/register">Register</a>','<a href="/developer/submit">Submit Game</a><a href="/account/notifications">Notifications</a><a class="register account-identity" href="/account">'+esc(account.username??account.display_name)+'</a><form class="header-logout" method="post" action="/logout"><button type="submit">Sign out</button></form>').replace('<a class="hero-submit" href="/submit">','<a class="hero-submit" href="/developer/submit">'),{status:response.status,headers:response.headers});
}
