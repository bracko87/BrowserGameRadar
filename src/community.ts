import {displayDate} from "./display-date";
import { feedbackPanel } from "./action-feedback";
import { isUnreleased, requestedSchedule, scheduledReleaseField, validReleaseDate } from "./automatic-releases";
import { escapeHtml, page, homepage, profile, newsPage } from "./pages";
import { homepageActivity } from "./homepage-activity";
import { reviewSection, submitReview } from "./player-reviews";
import { catalogFilters, getGame, gameRankingScore, homepageGames, listCategories, profileDetails, rankingPageGames, type Game } from "./catalog";
import { newsMember, platformNewsMember } from "./news-review";
import { cover, uuid } from "./expansion-common";
import { promotionPublic,promotionMember,advertisePublic,advertisingMember } from "./marketplace";
import type { StripeAdConfig } from "./stripe-ads";
import type { GuestBallot } from "./voting";
import { awardsPublic,profileAwards,voteLanding,voteKit } from "./annual-awards";
import { rankingsPage, submissionPage } from "./public-pages";
import { readForm, receiveSubmission, InvalidSubmission, submissionStatuses, submissionInput } from "./submissions";
import { field, hostedView, hostedMessage, go, communityLimit, googleButton, type HostedAccount } from "./hosted-accounts";
import { type GuestConfig } from "./guest-intake";

const stamp=()=>new Date().toISOString();
const visible="d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const slugPattern=/^[a-z0-9-]{1,80}$/;
const link=(slug:string)=>"/games/"+encodeURIComponent(slug);
const esc=escapeHtml;
const input=(label:string,name:string,value:string,max:number,type="text")=>'<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"></label>';
const area=(label:string,name:string,value:string,max:number,required=true)=>'<label>'+label+'<textarea name="'+name+'" maxlength="'+max+'" rows="5" '+(required?"required":"")+'>'+esc(value)+'</textarea></label>';
const button=(text:string)=>'<button class="button primary" type="submit">'+text+'</button>';
const hidden=(name:string,value:string)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const menu='<nav class="community-nav" aria-label="My Game Radar"><a href="/account">Overview</a><a href="/developer/games">My games</a><a href="/developer/submit">Submit game</a><a href="/account/following">Following</a><a href="/account/likes">Liked games</a><a href="/account/notifications">Notifications</a><a href="/news/submit">My news</a><a href="/cross-promotion/manage">Partnerships</a><a href="/advertise/request">Advertising</a><a href="/account/settings">Settings</a></nav>';
function view(title:string,html:string,status=200){return hostedView(title,'<div class="workspace">'+menu+'<div class="workspace-body">'+html+'</div></div>',status);}
// Give member-specific forms the same sidebar and card workspace as the dashboard.
async function memberWorkspace(response:Response){
 if(!response.headers.get("content-type")?.startsWith("text/html"))return response;
 const html=await response.text();
 const wrapped=html.replace(/(<main id="main" tabindex="-1"><div class="wrap interior">\s*<h1>[^<]*<\/h1>)([\s\S]*?)(<\/div>\s*<\/main>)/,(_,heading,content,end)=>heading+'<div class="workspace">'+menu+'<div class="workspace-body">'+content+'</div></div>'+end);
 return new Response(wrapped,{status:response.status,headers:response.headers});
}
function fail(message:string,status=400,returnTo="/account"){return view("Request not completed",feedbackPanel(message,status,{actions:[{label:returnTo==="/account"?"My Game Radar":"Return to the form",href:returnTo},{label:"Browse games",href:"/games"}]}),status);}
function safeLink(value:string){
 if(!value)return "";
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||u.hostname.endsWith(".")||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname))throw Error();return u.href;}catch{throw new InvalidSubmission("Use a public HTTPS media link.");}
}
type News={id:string;slug:string;game_title:string;title:string;body:string;published_at:string;updated_at:string;image_url:string;source_url:string;article_type:string;artwork:string|null};
async function latestNews(db:D1Database,gameId?:string,limit=20,offset=0,articleId?:string,compact=false){
 const body=(column:string)=>compact?`CASE WHEN length(${column})>220 THEN substr(${column},1,220)||'…' ELSE ${column} END AS body`:column;
 const games="SELECT n.id,g.slug,g.title AS game_title,n.title,"+body("n.body")+",n.published_at,n.updated_at,n.image_url,n.source_url,n.article_type,d.artwork FROM game_news n JOIN games g ON g.id=n.game_id JOIN public_game_details d ON d.game_id=g.id WHERE "+visible+(gameId?" AND g.id=?":"");
 const platform="SELECT id,'' AS slug,'Browser Game Radar' AS game_title,title,"+body("body")+",published_at,updated_at,image_url,source_url,'platform' AS article_type,NULL AS artwork FROM platform_news WHERE published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')";
 const q="SELECT * FROM ("+games+(gameId?"":" UNION ALL "+platform)+") AS articles"+(articleId?" WHERE id=?":"")+" ORDER BY published_at DESC,id LIMIT ? OFFSET ?";
 return (await db.prepare(q).bind(...(gameId?[gameId]:[]),...(articleId?[articleId]:[]),limit,offset).all<News>()).results;
}
const articleLink=(id:string)=>"/news?article="+encodeURIComponent(id);
const newsType=(n:News)=>n.article_type==="platform"?"Platform news":n.article_type==="official"?"Official developer update":"Community news";
function newsCards(items:News[],compact=false){
 return items.length?items.map(n=>{
  const art=/^https:\/\//.test(n.image_url??"")?n.image_url:n.artwork;
  const image=cover(art).replace('class="market-cover"','class="news-image"');
  return '<article class="card news-entry'+(compact?' news-preview':'')+'">'+image+'<div class="news-card-content"><p class="eyebrow">'+esc(n.game_title)+' · <time datetime="'+esc(n.published_at)+'">'+esc(displayDate(n.published_at))+'</time></p><h3>'+esc(n.title)+'</h3><p class="eyebrow">'+newsType(n)+'</p><p class="community-copy">'+esc(compact&&n.body.length>220?n.body.slice(0,220)+"…":n.body)+'</p>'+(compact?'<a class="news-read-more" href="'+articleLink(n.id)+'">Read more →</a>':(n.slug?'<p><a href="'+link(n.slug)+'">View game: '+esc(n.game_title)+'</a></p>':'<p><a href="'+articleLink(n.id)+'">Read more →</a></p>')+(/^https:\/\//.test(n.source_url??"")?'<p><a href="'+esc(n.source_url)+'" rel="noopener noreferrer">Source</a></p>':''))+'</div></article>';
 }).join(""):'<p class="card empty">No developer announcements yet.</p>';
}

function newsArticle(n:News){
 const art=/^https:\/\//.test(n.image_url??"")?n.image_url:n.artwork;
 const image=cover(art).replace('class="market-cover"','class="news-detail-image"');
 const paragraphs=n.body.trim().split(/\r?\n\s*\r?\n/).filter(Boolean).map(p=>'<p>'+esc(p)+'</p>').join("");
 const published=n.published_at.slice(0,10),updated=n.updated_at?.slice(0,10);
 return page(n.title,'<div class="wrap interior news-detail"><nav class="news-detail-back" aria-label="News navigation"><a href="/news">← All news</a></nav><article class="card news-detail-card"><header class="news-detail-heading"><p class="eyebrow">'+esc(n.game_title)+' · '+newsType(n)+'</p><h1>'+esc(n.title)+'</h1><p class="news-detail-date">Published <time datetime="'+esc(n.published_at)+'">'+esc(displayDate(published))+'</time>'+(updated&&updated!==published?' · Updated <time datetime="'+esc(n.updated_at)+'">'+esc(displayDate(updated))+'</time>':"")+'</p></header>'+image+'<div class="news-detail-body">'+paragraphs+'</div><footer class="news-detail-actions">'+(n.slug?'<a class="button primary" href="'+link(n.slug)+'">View game: '+esc(n.game_title)+'</a>':"")+(/^https:\/\//.test(n.source_url??"")?'<a class="button secondary" href="'+esc(n.source_url)+'" rel="noopener noreferrer">Original source ↗</a>':"")+'<a class="news-detail-return" href="/news">Back to all news</a></footer></article></div>');
}

async function ownedGame(db:D1Database,a:HostedAccount,slug:string){
 if(!slugPattern.test(slug))return null;
 const row=await db.prepare("SELECT g.id FROM games g JOIN game_owners o ON o.game_id=g.id JOIN public_game_details d ON d.game_id=g.id WHERE g.slug=? AND o.account_id=? AND "+visible).bind(slug,a.id).first();
 return row?getGame(db,false,slug):null;
}
async function unreadCount(db:D1Database,a:HostedAccount){
 const r=await db.prepare("SELECT COUNT(*) AS n FROM game_activity e JOIN public_game_details d ON d.game_id=e.game_id LEFT JOIN account_preferences p ON p.account_id=?1 WHERE "+visible+" AND (EXISTS(SELECT 1 FROM game_follows f WHERE f.account_id=?1 AND f.game_id=e.game_id AND e.created_at>=f.created_at) OR EXISTS(SELECT 1 FROM game_owners o WHERE o.account_id=?1 AND o.game_id=e.game_id AND (e.created_at>=o.verified_at OR e.message='Game listing published.')) OR (e.message='Game listing published.' AND EXISTS(SELECT 1 FROM submission_publications sp JOIN game_submissions s ON s.id=sp.submission_id WHERE sp.game_id=e.game_id AND s.submitted_by_account_id=?1 AND e.created_at>=s.created_at))) AND e.created_at>COALESCE(p.notifications_read_at,'1970-01-01T00:00:00.000Z')").bind(a.id).first<{n:number}>();
 return r?.n??0;
}
type ProfileDetails={country:string;bio:string;website:string;has_avatar:number};
async function privateProfile(db:D1Database,id:string){
 return await db.prepare("SELECT country,bio,website,CASE WHEN avatar_data IS NOT NULL THEN 1 ELSE 0 END AS has_avatar FROM account_profiles WHERE account_id=?").bind(id).first<ProfileDetails>()??{country:"",bio:"",website:"",has_avatar:0};
}
const avatar=(a:HostedAccount,p:ProfileDetails)=>p.has_avatar?'<img class="account-avatar" src="/account/avatar" alt="Profile image">':'<span class="account-avatar account-initials" aria-hidden="true">'+esc(a.display_name.slice(0,2).toUpperCase())+'</span>';
async function dashboard(db:D1Database,a:HostedAccount){
 const counts=await db.prepare("SELECT (SELECT COUNT(*) FROM game_owners WHERE account_id=?1) AS owned,(SELECT COUNT(*) FROM game_follows WHERE account_id=?1) AS following,(SELECT COUNT(*) FROM game_likes WHERE account_id=?1) AS liked,(SELECT COUNT(*) FROM game_submissions WHERE submitted_by_account_id=?1) AS submissions,(SELECT COUNT(*) FROM news_review WHERE account_id=?1) AS news,(SELECT COUNT(*) FROM promotion_offers WHERE account_id=?1) AS partnerships,(SELECT COUNT(*) FROM advertising_requests WHERE account_id=?1) AS advertising").bind(a.id).first<{owned:number;following:number;liked:number;submissions:number;news:number;partnerships:number;advertising:number}>();
 const tile=(href:string,label:string,value:string|number,detail:string)=>'<a class="card info-panel account-tile" href="'+href+'"><strong>'+esc(String(value))+'</strong><span>'+esc(label)+'</span><small>'+esc(detail)+'</small></a>';
 return view("My Game Radar",'<div class="account-overview-grid">'+tile("/developer/games","My games",counts?.owned??0,"Manage published listings")+tile("/developer/submit","Submit game",counts?.submissions??0,"Game submissions")+tile("/account/following","Following",counts?.following??0,"Games you follow")+tile("/account/likes","Liked games",counts?.liked??0,"Your favorites")+tile("/account/notifications","Unread notifications",await unreadCount(db,a),"Game activity")+tile("/news/submit","My news",counts?.news??0,"Announcements and submissions")+tile("/cross-promotion/manage","Partnerships",counts?.partnerships??0,"Promotion offers")+tile("/advertise/request","Advertising",counts?.advertising??0,"Campaign requests")+tile("/account/settings","Settings","Profile","Manage your account")+tile("/games","Discover games","Browse","Explore the catalogue")+'</div>');
}
async function myGames(db:D1Database,a:HostedAccount,request:Request){
 const query=new URL(request.url).searchParams;
 const pageNumber=(key:string)=>{const n=Number(query.get(key)??"1");return Number.isSafeInteger(n)&&n>=1?n:1;};
 const gp=pageNumber("games_page"),sp=pageNumber("submissions_page"),size=30;
 const pageNav=(key:string,n:number,more:boolean)=>{const href=(page:number)=>{const q=new URLSearchParams({games_page:String(gp),submissions_page:String(sp)});q.set(key,String(page));return "/developer/games?"+esc(q.toString());};return '<nav class="pagination" aria-label="'+(key==="games_page"?"Managed games pages":"Submission history pages")+'">'+(n>1?'<a class="button secondary" href="'+href(n-1)+'">Previous</a> ':"")+'Page '+n+(more?' <a class="button secondary" href="'+href(n+1)+'">Next</a>':"")+'</nav>';};
 const subs=await db.prepare("SELECT s.title,s.status,s.decision_body,g.slug FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id LEFT JOIN games g ON g.id=p.game_id WHERE s.submitted_by_account_id=? AND s.intake_kind='owner_beta' ORDER BY s.created_at DESC,s.id LIMIT ? OFFSET ?").bind(a.id,size+1,(sp-1)*size).all<{title:string;status:string;decision_body:string|null;slug:string|null}>();
 const games=await db.prepare("SELECT g.title,g.slug,d.artwork,d.development_status FROM game_owners o JOIN games g ON g.id=o.game_id JOIN public_game_details d ON d.game_id=g.id WHERE o.account_id=? AND "+visible+" ORDER BY g.title,g.id LIMIT ? OFFSET ?").bind(a.id,size+1,(gp-1)*size).all<{title:string;slug:string;artwork:string|null;development_status:string}>();
 return view("My games",'<section class="workspace-section managed-games-section"><div class="managed-section-heading"><div><h2>Published games you manage</h2><p class="muted">Manage your listings, news and voting links.</p></div><a class="button primary" href="/developer/submit">Submit another game</a></div><div class="managed-grid managed-published-grid">'+(games.results.length?games.results.slice(0,size).map(g=>'<article class="card managed-game managed-published">'+(g.artwork&&(/^\/review-media\/[a-f0-9-]{36}$/.test(g.artwork)||/^https:\/\/[^\s]+$/.test(g.artwork))?'<img class="managed-cover" loading="lazy" referrerpolicy="no-referrer" src="'+esc(g.artwork)+'" alt="">':'<div class="managed-cover managed-placeholder"><img src="/brand/radar.svg" alt="" width="44" height="44"></div>')+'<div class="managed-game-body"><div class="managed-game-meta"><span class="managed-status">Published</span><span class="managed-stage">'+esc(g.development_status)+'</span></div><h3><a href="'+link(g.slug)+'">'+esc(g.title)+'</a></h3><div class="managed-game-actions"><a class="button primary" href="/developer/edit?game='+encodeURIComponent(g.slug)+'">Edit game</a><a class="button secondary" href="/developer/news?game='+encodeURIComponent(g.slug)+'">Manage news</a></div>'+voteKit(g.slug,false)+'</div></article>').join(""):'<p class="card info-panel">No approved games on this page.</p>')+'</div>'+pageNav("games_page",gp,games.results.length>size)+'</section><section class="workspace-section"><h2>Submission history</h2><div class="managed-grid">'+(subs.results.length?subs.results.slice(0,size).map(s=>'<article class="card managed-game"><h3>'+esc(s.title)+'</h3><p>'+(s.slug?'<a href="'+link(s.slug)+'">Published</a>':s.status==="rejected"?"Rejected":"Awaiting administrator review")+'</p>'+(s.decision_body?'<details><summary>Administrator decision</summary><p class="community-copy">'+esc(s.decision_body)+'</p></details>':"")+'</article>').join(""):'<p class="card info-panel">No submissions on this page.</p>')+'</div>'+pageNav("submissions_page",sp,subs.results.length>size)+'</section>');
}
async function savedGames(db:D1Database,a:HostedAccount,kind:"following"|"likes"){
 const table=kind==="following"?"game_follows":"game_likes";
 const {results}=await db.prepare("SELECT g.title,g.slug,d.development_status,d.release_period FROM "+table+" s JOIN games g ON g.id=s.game_id JOIN public_game_details d ON d.game_id=g.id WHERE s.account_id=? AND "+visible+" ORDER BY s.created_at DESC LIMIT 100").bind(a.id).all<{title:string;slug:string;development_status:string;release_period:string|null}>();
 return view(kind==="following"?"Following":"Liked games",results.length?results.map(g=>'<section class="card info-panel"><h2><a href="'+link(g.slug)+'">'+esc(g.title)+'</a></h2><p>'+esc(g.development_status)+(g.release_period?" · "+esc(displayDate(g.release_period)):"")+'</p><form method="post" action="/game/reaction">'+hidden("game",g.slug)+hidden("kind",kind==="following"?"follow":"like")+hidden("operation","remove")+hidden("return",kind)+'<button class="button secondary" type="submit">'+(kind==="following"?"Unfollow":"Remove like")+'</button></form></section>').join(""):'<p class="card info-panel">No saved games yet. <a href="/games">Browse games</a>.</p>');
}
async function notifications(db:D1Database,a:HostedAccount,request:Request){
 if(request.method==="POST"){
  const form=await readForm(request);
  // Only a server-generated timestamp from the displayed page is accepted; newer events remain unread.
  const read=field(form,"read_through",24);
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(read)||!Number.isFinite(Date.parse(read))||read>stamp())return fail("Invalid notification date.");
  await db.prepare("INSERT INTO account_preferences(account_id,notifications_read_at) VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET notifications_read_at=CASE WHEN account_preferences.notifications_read_at>excluded.notifications_read_at THEN account_preferences.notifications_read_at ELSE excluded.notifications_read_at END").bind(a.id,read).run();
  return go("/account/notifications");
 }
 const {results}=await db.prepare("SELECT e.message,e.kind,e.created_at,g.slug,g.title,CASE WHEN e.created_at>COALESCE(p.notifications_read_at,'1970-01-01T00:00:00.000Z') THEN 1 ELSE 0 END AS unread FROM game_activity e JOIN games g ON g.id=e.game_id JOIN public_game_details d ON d.game_id=g.id LEFT JOIN account_preferences p ON p.account_id=?1 WHERE "+visible+" AND (EXISTS(SELECT 1 FROM game_follows f WHERE f.account_id=?1 AND f.game_id=e.game_id AND e.created_at>=f.created_at) OR EXISTS(SELECT 1 FROM game_owners o WHERE o.account_id=?1 AND o.game_id=e.game_id AND (e.created_at>=o.verified_at OR e.message='Game listing published.')) OR (e.message='Game listing published.' AND EXISTS(SELECT 1 FROM submission_publications sp JOIN game_submissions s ON s.id=sp.submission_id WHERE sp.game_id=e.game_id AND s.submitted_by_account_id=?1 AND e.created_at>=s.created_at))) ORDER BY e.created_at DESC,e.id LIMIT 100").bind(a.id).all<{message:string;kind:string;created_at:string;slug:string;title:string;unread:number}>();
 return view("Notifications",'<p>Notifications for games you follow or manage, including publication, release changes, approved news and listing updates. Follow a game to activate its notifications; unfollow to stop them.</p>'+(results.length?'<form method="post" action="/account/notifications">'+hidden("read_through",results[0].created_at)+'<button class="button secondary" type="submit">Mark all as read</button></form>'+results.map(n=>'<article class="card info-panel"><p class="eyebrow">'+(n.unread?"New · ":"")+esc(n.kind==='release'?'Release':n.kind==='news'?'News':'Game update')+' · '+esc(displayDate(n.created_at))+'</p><h2><a href="'+link(n.slug)+'">'+esc(n.title)+'</a></h2><p>'+esc(n.message)+'</p></article>').join(""):'<p class="card info-panel">No notifications yet.</p>'));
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
  '<label>Release status<select name="status">'+submissionStatuses.map(s=>'<option'+(s===game.development_status?" selected":"")+'>'+esc(s)+'</option>').join("")+'</select></label>'+input("Release date or expected period","release_period",game.release_period??game.planned_release_date??"",100)+(game.auto_release_eligible===1&&isUnreleased(game.development_status)?scheduledReleaseField(game.auto_release_date):"")+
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
 const schedule=requestedSchedule(form,status,game.auto_release_eligible===1,game.auto_release_date);
 if(schedule&&(!validReleaseDate(schedule)||!game.official_url))return fail("Automatic release requires a valid date and approved official destination.");
 const effectivePeriod=schedule||period;
 const date=/^\d{4}-\d{2}-\d{2}$/.test(effectivePeriod)?effectivePeriod:null;
 steps.push(db.prepare("UPDATE public_game_details SET short_description=?,description=?,development_status=?,upcoming=?,planned_release_date=?,release_period=?,auto_release_date=?,auto_release_eligible=CASE WHEN ?='Released' THEN 0 ELSE auto_release_eligible END,media_links_json=?,artwork=?,logo=?,verified_release_date=CASE WHEN ?='Released' THEN verified_release_date ELSE NULL END WHERE game_id=? AND EXISTS(SELECT 1 FROM game_owners WHERE game_id=? AND account_id=?)").bind(short,description,status,status==="Released"?0:1,status==="Released"?null:date,effectivePeriod||null,schedule||null,status,JSON.stringify({...media,videoUrl:video,logoUrl:logo,coverUrl:cover,screenshots}),asset("cover")||cover||game.artwork,asset("logo")||logo||game.logo,status,game.id,game.id,a.id));
 const retained=new Set([asset("cover")||cover||game.artwork,asset("logo")||logo||game.logo,...screenshots]);
 const removed=[...new Set([game.artwork,game.logo,...(media.screenshots??[])].filter((value):value is string=>typeof value==="string"&&/^\/review-media\/[a-f0-9-]{36}$/.test(value)&&!retained.has(value)))].map(value=>value.split("/").pop()!);
 const queuedAt=new Date().toISOString();
 for(const id of removed)steps.push(db.prepare("INSERT INTO public_media_purge_queue(id,cache_tag,created_at,next_attempt_at,attempts) VALUES (?,?,?,?,0)").bind(crypto.randomUUID(),"bgr-review-media-"+id,queuedAt,queuedAt));
 await db.batch(steps);
 return go(link(slug));
}
export const communityPaths=new Set(["/account","/developer","/developer/games","/developer/submit","/developer/edit","/developer/news","/news/submit","/cross-promotion/manage","/cross-promotion/apply","/advertise/request","/account/following","/account/likes","/account/notifications","/account/settings","/account/avatar","/game/reaction","/game/review"]);
export const communityPostPaths=new Set(["/developer/submit","/developer/edit","/developer/news","/news/submit","/cross-promotion/manage","/cross-promotion/apply","/advertise/request","/account/notifications","/account/settings","/game/reaction","/game/review"]);
export async function communityRoute(request:Request,db:D1Database,account:HostedAccount|null,config:GuestConfig,googleEnabled=false,adPayments?:StripeAdConfig|null,administrator=false){
 const path=new URL(request.url).pathname;
 if(path==="/news/submit"&&administrator&&!account){
  try{return memberWorkspace(await platformNewsMember(request,db,administrator));}
  catch(e){if(e instanceof InvalidSubmission)return fail(e.message,400);throw e;}
 }
 if(!account)return request.method==="GET"?go("/login"):hostedMessage("Login required","Sign in to your account first.",401);
 if(request.method!=="GET"&&request.method!=="POST")return fail("Method not allowed.",405);
 if(request.method==="POST"&&(request.headers.get("origin")!==new URL(request.url).origin||!communityPostPaths.has(path)))return fail("Request blocked.",403);
 try{
  if(path==="/account"||path==="/developer")return dashboard(db,account);
  if(path==="/developer/games")return myGames(db,account,request);
  if(path==="/developer/submit"){
   if(!["developer","player"].includes(account.role))return fail("Verified member account required.",403);
   return request.method==="GET"?memberWorkspace(submissionPage(true,true,true,true,true,account.role==="player")):memberWorkspace(await receiveSubmission(request,db,account,true,config));
  }
  if(path==="/developer/edit")return editGame(db,account,request);
  if(path==="/developer/news"||path==="/news/submit")return memberWorkspace(await newsMember(request,db,account,path==="/developer/news",administrator));
  if(path==="/cross-promotion/manage"||path==="/cross-promotion/apply")return memberWorkspace(await promotionMember(db,account,request,config));
  if(path==="/advertise/request")return memberWorkspace(await advertisingMember(db,account,request,adPayments,config));
  if(path==="/account/following"||path==="/account/likes")return savedGames(db,account,path.endsWith("likes")?"likes":"following");
  if(path==="/account/notifications")return notifications(db,account,request);
  if(path==="/account/avatar"){
   if(request.method!=="GET")return new Response(null,{status:405});
   const image=await db.prepare("SELECT avatar_mime,avatar_data FROM account_profiles WHERE account_id=? AND avatar_data IS NOT NULL").bind(account.id).first<{avatar_mime:string;avatar_data:number[]|ArrayBuffer}>();
   if(!image||!["image/png","image/jpeg","image/webp"].includes(image.avatar_mime))return new Response(null,{status:404});
   return new Response(Array.isArray(image.avatar_data)?Uint8Array.from(image.avatar_data):new Uint8Array(image.avatar_data),{headers:{"Content-Type":image.avatar_mime,"Cache-Control":"private, no-store"}});
  }
  if(path==="/account/settings"){
   const p=await privateProfile(db,account.id);
   if(request.method==="GET"){
    const google=await db.prepare("SELECT 1 FROM google_identities WHERE account_id=?").bind(account.id).first();
    const meta=await db.prepare("SELECT created_at FROM accounts WHERE id=?").bind(account.id).first<{created_at:string}>();
    return view("Account settings",(new URL(request.url).searchParams.get("saved")==="1"?feedbackPanel("Your profile changes have been saved.",200,{heading:"Settings saved.",kind:"success"}):"")+'<section class="card info-panel account-profile-header">'+avatar(account,p)+'<div><h2>'+esc(account.display_name)+'</h2><p>'+esc(account.username??"Username not set")+'</p></div></section><section class="card info-panel"><h2>Account details</h2><dl class="profile-facts"><dt>Email</dt><dd>'+esc(account.email)+' (verified)</dd><dt>Username</dt><dd>'+esc(account.username??"Not configured")+'</dd><dt>Member since</dt><dd>'+esc(displayDate(meta?.created_at))+'</dd></dl><p><a href="/forgot-password">'+(account.username?"Change password":"Set up username and password")+'</a></p></section><section class="card info-panel"><h2>Connected accounts</h2><p>'+(google?"Google connected":googleEnabled?"Connect Google to use the same account for sign-in.":"Google sign-in is not configured yet.")+'</p>'+(!google&&googleEnabled?googleButton("",true):"")+'</section><form class="card info-panel submission-preview" method="post" enctype="multipart/form-data" action="/account/settings"><h2>Personal profile</h2><p>Optional information is private. Leave it blank if you prefer.</p>'+input("Display name","display_name",account.display_name,80)+input("Country / region (optional)","country",p.country,80)+area("About me (optional)","bio",p.bio,500,false)+input("Website (optional)","website",p.website,1000,"url")+'<label>Profile image (optional, PNG/JPEG/WebP, max. 512 KiB)<input type="file" name="upload_logo" accept="image/png,image/jpeg,image/webp"></label>'+(p.has_avatar?'<label><input type="checkbox" name="remove_avatar" value="yes"> Remove profile image</label>':"")+button("Save settings")+'</form>');
   }
   const {form,media}=await submissionInput(request),name=field(form,"display_name",80);
   if(/[\r\n\t]/.test(name)||media.some(m=>m.slot!=="logo"))throw new InvalidSubmission("Check profile details.");
   const country=field(form,"country",80,false),bio=field(form,"bio",500,false),website=safeLink(field(form,"website",1000,false)),upload=media[0];
   const steps=[db.prepare("UPDATE accounts SET display_name=? WHERE id=?").bind(name,account.id),db.prepare("INSERT INTO account_profiles(account_id,country,bio,website) VALUES (?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET country=excluded.country,bio=excluded.bio,website=excluded.website").bind(account.id,country,bio,website)];
   if(upload)steps.push(db.prepare("UPDATE account_profiles SET avatar_mime=?,avatar_data=? WHERE account_id=?").bind(upload.mime,upload.data,account.id));
   else if(form.get("remove_avatar")==="yes")steps.push(db.prepare("UPDATE account_profiles SET avatar_mime=NULL,avatar_data=NULL WHERE account_id=?").bind(account.id));
   await db.batch(steps);return go("/account/settings?saved=1");
  }
  if(path==="/game/review")return await submitReview(db,account,request);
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
 }catch(e){const back=["/advertise/request","/developer/submit","/developer/edit","/developer/news","/news/submit","/cross-promotion/manage","/cross-promotion/apply","/account/settings"].includes(path)?path+new URL(request.url).search:"/account";if(e instanceof InvalidSubmission)return fail(e.message,400,back);return fail("This action could not be completed. Please try again.",503,back);}
}
// Public taxonomy only; never cache personalized or mutable voting data.
const publicCategoryCache = new WeakMap<D1Database, { expires: number; value: ReturnType<typeof listCategories> }>();
function cachedPublicCategories(db: D1Database) {
 const now=Date.now(), cached=publicCategoryCache.get(db);
 if(cached && cached.expires>now)return cached.value;
 const value=listCategories(db), entry={expires:now+60_000,value};
 publicCategoryCache.set(db,entry);
 void value.catch(()=>{if(publicCategoryCache.get(db)===entry)publicCategoryCache.delete(db);});
 return value;
}
export async function communityPublic(request:Request,db:D1Database,account:HostedAccount|null,demoVotes=false,visitorAnalytics=false,ballot?:GuestBallot):Promise<Response|null>{
 if(request.method!=="GET")return null;
 const url=new URL(request.url),path=url.pathname;
 if(path==="/cross-promotion")return promotionPublic(db,request);
 if(path==="/advertise")return advertisePublic(db,request);
 if(path==="/awards")return awardsPublic(db,request,demoVotes);
 if(/^\/vote\/[a-z0-9-]{1,80}$/.test(path))return voteLanding(db,request,account,demoVotes,ballot);
 if(path==="/"){
  const [categories,games,latest,members,activity]=await Promise.all([cachedPublicCategories(db),homepageGames(db,false,catalogFilters(url.searchParams).query,demoVotes),latestNews(db,undefined,3,0,undefined,true),db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE disabled_at IS NULL AND email_verified_at IS NOT NULL AND role IN ('player','developer')").first<{n:number}>(),homepageActivity(db,demoVotes).catch(()=>undefined)]);
  return homepage(categories.results,{...games,members:members?.n??0},'<div class="home-news-grid">'+newsCards(latest,true)+'</div>',true,url.searchParams.get("vote")??undefined,activity);
 }
 if(path==="/rankings")return rankingsPage((await cachedPublicCategories(db)).results,url.searchParams,await rankingPageGames(db,false,url.searchParams,demoVotes),demoVotes,true);
 if(path==="/news"){
  const articleId=url.searchParams.get("article");
  if(articleId!==null){
   const items=uuid.test(articleId)?await latestNews(db,undefined,1,0,articleId):[];
   if(!items.length)return page("News not found",'<div class="wrap interior"><h1>News not found</h1><p><a href="/news">All news</a></p></div>',404);
   return newsArticle(items[0]);
  }
  const requested=Number(url.searchParams.get("page")??"1"),n=Number.isSafeInteger(requested)?Math.max(1,Math.min(400,requested)):1;
  const items=await latestNews(db,undefined,21,(n-1)*20);
  const featured=n===1?items.slice(0,1):[];
  const older=items.slice(n===1?1:0,20);
  return newsPage('<div class="news-index-toolbar"><p>Latest announcements, releases and updates from game developers.</p><a class="button primary" href="/news/submit">Submit News / My submissions</a></div>'+(featured.length?'<section class="news-featured"><p class="eyebrow">Latest published news</p>'+newsCards(featured,true)+'</section>':"")+'<section class="news-archive"><h2>'+(n===1?"More news":"News archive")+'</h2><div class="home-news-grid">'+(older.length?newsCards(older,true):'<p class="card empty">No more announcements yet.</p>')+'</div></section><nav class="news-pagination" aria-label="News pages">'+(n>1?'<a href="/news?page='+(n-1)+'">Previous</a> · ':"")+"Page "+n+(items.length>20?' · <a href="/news?page='+(n+1)+'">Next</a>':"")+'</nav>');
 }
 const match=/^\/games\/([a-z0-9-]{1,80})$/.exec(path);
 if(!match)return null;
 const game=await getGame(db,false,match[1]);if(!game)return null;
 const [details,latest,score,counts]=await Promise.all([profileDetails(db,false,game),latestNews(db,game.id,5),gameRankingScore(db,game.id,demoVotes),db.prepare("SELECT (SELECT COUNT(*) FROM game_likes WHERE game_id=?) AS likes,(SELECT COUNT(*) FROM game_follows WHERE game_id=?) AS follows,(SELECT COUNT(*) FROM game_likes WHERE game_id=? AND account_id=?) AS liked,(SELECT COUNT(*) FROM game_follows WHERE game_id=? AND account_id=?) AS followed").bind(game.id,game.id,game.id,account?.id??"",game.id,account?.id??"").first<{likes:number;follows:number;liked:number;followed:number}>()]);
 const action=(kind:string,active:boolean,label:string)=>'<form method="post" action="/game/reaction">'+hidden("game",game.slug)+hidden("kind",kind)+hidden("operation",active?"remove":"add")+'<button class="button secondary" type="submit">'+label+'</button></form>';
 const social='<p>'+ (counts?.follows??0)+' followers · '+(counts?.likes??0)+' likes</p>'+(account?'<div class="community-actions">'+action("follow",!!counts?.followed,counts?.followed?"Unfollow":"Follow game")+action("like",!!counts?.liked,counts?.liked?"Unlike":"Like game")+'</div><p>'+(counts?.followed?'Notifications active for this game. You will receive release, news and listing updates.':'Follow to activate notifications for publication, releases, news and listing changes.')+'</p>':'<p><a href="/login">Sign in</a> or <a href="/register">create an account</a> to follow or like this game.</p>');
 return profile(game,details,{social,news:newsCards(latest,true),awards:await profileAwards(db,game.id),reviews:await reviewSection(db,game,account),platformPoints:game.development_status==="Released"?score.platform_points:undefined,playerVotes:score.total_votes,voteStatus:url.searchParams.get("vote")??undefined});
}
export async function accountNavigation(response:Response,account:HostedAccount|null){
 if(!account||!response.headers.get("content-type")?.startsWith("text/html"))return response;
 const html=await response.text();
 return new Response(html.replaceAll('<a href="/submit">Submit Game</a><a href="/login">Login</a><a class="register" href="/register">Register</a>','<a href="/developer/submit">Submit Game</a><a href="/account/notifications">Notifications</a><a class="register account-identity" href="/account">'+esc(account.username??account.display_name)+'</a><form class="header-logout" method="post" action="/logout"><button type="submit">Sign out</button></form>').replace('<a class="hero-submit" href="/submit">','<a class="hero-submit" href="/developer/submit">'),{status:response.status,headers:response.headers});
}
