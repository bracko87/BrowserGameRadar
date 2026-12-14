import {feedbackPanel} from "./action-feedback";
import {adminFocus,focusNotice} from "./admin-overview";
import { adminScreen } from "./admin-layout";
import { field, go, type HostedAccount } from "./hosted-accounts";
import { readForm, InvalidSubmission } from "./submissions";
import { mail, type GuestConfig } from "./guest-intake";
import { esc, now, uuid, screen, fail, input, area, hidden, button, startForm, safeHttps, represents, selectGames, selectedGame, visible } from "./expansion-common";

type Review={id:string;article_id:string;game_id:string;account_id:string;title:string;body:string;image_url:string;source_url:string;article_type:string;status:string;reason:string;created_at:string;game_title:string;slug:string;email:string;notice_sent:number};
const rowSelect="SELECT r.*,g.title AS game_title,g.slug,a.email FROM news_review r JOIN games g ON g.id=r.game_id JOIN accounts a ON a.id=r.account_id";
const weekStart="date('now','-'||((CAST(strftime('%w','now') AS INTEGER)+6)%7)||' days')";
const platformOption="__platform__";
type PlatformNews={id:string;title:string;body:string;image_url:string;source_url:string;published_at:string;updated_at:string};
// This route is reachable only via the gateway's verified administrator session.
export async function platformNewsMember(request:Request,db:D1Database,administrator:boolean,form?:URLSearchParams){
 if(!administrator)return fail("Administrator login required.",403);
 if(request.method!=="GET"&&request.method!=="POST")return fail("Method not allowed.",405);
 const u=new URL(request.url),path="/news/submit";
 if(request.method==="POST"){
  if(request.headers.get("origin")!==u.origin)return fail("Request blocked.",403);
  const f=form??await readForm(request);
  if(field(f,"game",80)!==platformOption||field(f,"id",36,false))return fail("Choose No game – Platform news for an independent article.");
  const edit=field(f,"platform_id",36,false);
  const title=field(f,"title",120),body=field(f,"body",5000),image=safeHttps(field(f,"image_url",1000,false)),source=safeHttps(field(f,"source_url",1000,false)),stamp=now();
  const id=edit||crypto.randomUUID();
  if(edit){
   if(!uuid.test(edit))return fail("Article not found.",404);
   const result=await db.prepare("UPDATE platform_news SET title=?,body=?,image_url=?,source_url=?,updated_at=? WHERE id=?").bind(title,body,image,source,stamp,id).run();
   if(!result.meta.changes)return fail("Article not found.",404);
  }else{
   await db.prepare("INSERT INTO platform_news(id,title,body,image_url,source_url,published_at,updated_at) VALUES (?,?,?,?,?,?,?)").bind(id,title,body,image,source,stamp,stamp).run();
  }
  return go("/news?article="+encodeURIComponent(id));
 }
 const edit=u.searchParams.get("platform_edit")??"";
 const old=edit&&uuid.test(edit)?await db.prepare("SELECT * FROM platform_news WHERE id=?").bind(edit).first<PlatformNews>():null;
 if(edit&&!old)return fail("Article not found.",404);
 const published=(await db.prepare("SELECT * FROM platform_news ORDER BY published_at DESC,id LIMIT 50").all<PlatformNews>()).results;
 return screen("Submit game news",'<p>Administrator: publish platform announcements, partnerships and general news without associating a game. These articles are published directly.</p>'+startForm(path)+hidden("platform_id",old?.id??"")+'<label>Game<select name="game" required><option value="'+platformOption+'" selected>No game – Platform news</option></select></label>'+input("Headline","title",old?.title??"",120,"text",true)+area("Article","body",old?.body??"")+input("Image URL (optional)","image_url",old?.image_url??"",1000,"url")+input("Source URL (optional)","source_url",old?.source_url??"",1000,"url")+'<p>Type: Platform news</p>'+button(old?"Save published article":"Publish platform news")+'</form><h2>Published platform news</h2>'+published.map(r=>'<p><a href="/news?article='+esc(r.id)+'">'+esc(r.title)+'</a> · <a href="/news/submit?platform_edit='+esc(r.id)+'">Edit article</a></p>').join("")+'<p><a href="/review-admin?section=news">News moderation</a></p>');
}
export async function newsMember(request:Request,db:D1Database,a:HostedAccount,ownerOnly=false,administrator=false){
 const u=new URL(request.url),slug=u.searchParams.get("game")??"",id=u.searchParams.get("edit")??"";
 const action=ownerOnly?"/developer/news?game="+encodeURIComponent(slug):"/news/submit";
 if(ownerOnly)try{await selectedGame(db,a,slug,true);}catch{return fail("You do not manage this game.",403);}
 if(request.method==="GET"){
  if(!ownerOnly&&administrator&&(u.searchParams.has("platform_edit")||u.searchParams.get("platform")==="1"))return platformNewsMember(request,db,administrator);
  const old=id&&uuid.test(id)?await db.prepare("SELECT n.*,g.slug FROM game_news n JOIN games g ON g.id=n.game_id WHERE n.id=? AND n.account_id=?").bind(id,a.id).first<Review>():null;
  if(id&&!old)return fail("Article not found.",404);
  if(old)try{await selectedGame(db,a,old.slug,true);}catch{return fail("You do not manage this game.",403);}
  const rows=(await db.prepare(rowSelect+" WHERE r.account_id=? ORDER BY r.created_at DESC LIMIT 50").bind(a.id).all<Review>()).results;
  const published=(await db.prepare("SELECT n.id,n.title,g.slug FROM game_news n JOIN games g ON g.id=n.game_id WHERE n.account_id=? ORDER BY n.published_at DESC LIMIT 50").bind(a.id).all<{id:string;title:string;slug:string}>()).results;
  const limits=await db.prepare("SELECT game_week,account_week FROM news_limits WHERE id=1").first<{game_week:number;account_week:number}>();
  const gameSelect=ownerOnly?hidden("game",slug):await selectGames(db,a,true,old?.slug??slug);
  const allowPlatform=administrator&&!ownerOnly&&!old;
  const selector=allowPlatform?gameSelect.replace('<option value="">Select a game</option>','<option value="">Select a game</option><option value="'+platformOption+'">No game – Platform news</option>'):gameSelect;
  return screen("Submit game news",(u.searchParams.get("submitted")==="1"?feedbackPanel("News submitted successfully. Awaiting administrator approval.",202,{heading:"News received",kind:"success",next:"You can track the review status below."}):'')+(allowPlatform?'<p>Administrator: choose No game – Platform news for direct publication. <a href="/news/submit?platform=1">Manage platform news</a>.</p>':'')+'<p>Game-specific news is limited to games you manage and requires administrator approval. Limits: '+(limits?.game_week??2)+' per game and '+(limits?.account_week??5)+' per account per week (UTC).</p>'+startForm(action)+hidden("id",old?.id??"")+selector+input("Headline","title",old?.title??"",120,"text",true)+area("Article","body",old?.body??"")+input("Image URL (optional)","image_url",old?.image_url??"",1000,"url")+input("Source URL (optional)","source_url",old?.source_url??"",1000,"url")+'<label>Type<select name="article_type"><option value="community">Community news</option><option value="official"'+(!old||old.article_type==="official"?' selected':'')+'>Official developer update (owners only)</option></select></label>'+button(allowPlatform?"Submit for review / publish platform news":"Submit for review")+'</form><h2>My submissions</h2>'+rows.map(r=>'<section class="card info-panel"><strong>'+esc(r.title)+'</strong><p>'+esc(r.status)+' · '+esc(r.game_title)+'</p><p>'+esc(r.reason)+'</p>'+(r.status==="pending"?startForm(action)+hidden("withdraw",r.id)+button("Withdraw pending submission")+'</form>':'')+'</section>').join("")+'<h2>My published articles</h2>'+published.map(r=>'<p>'+esc(r.title)+' · <a href="/news/submit?edit='+r.id+'">Submit revision</a></p>').join(""));
 }
 const f=await readForm(request),withdraw=f.get("withdraw");
 if(!ownerOnly&&f.get("game")===platformOption)return platformNewsMember(request,db,administrator,f);
 if(withdraw){await db.prepare("UPDATE news_review SET status='withdrawn',decided_at=? WHERE id=? AND account_id=? AND status='pending'").bind(now(),withdraw,a.id).run();return go(action);}
 const selectedSlug=ownerOnly?slug:field(f,"game",80);
 let game;try{game=await selectedGame(db,a,selectedSlug,true);}catch{return fail("You may submit news only for games you manage.",403);}
 const articleId=field(f,"id",36,false)||crypto.randomUUID();
 if(f.get("id")&&!await db.prepare("SELECT 1 FROM game_news WHERE id=? AND game_id=? AND account_id=?").bind(articleId,game.id,a.id).first())return fail("Article not found.",404);
 const kind=f.get("article_type")??(ownerOnly?"official":"community");
 if(!["official","community"].includes(kind)||kind==="official"&&!await represents(db,a,game.id))return fail("Only verified owners may submit official announcements.",403);
 const title=field(f,"title",120),body=field(f,"body",5000),image=safeHttps(field(f,"image_url",1000,false)),source=safeHttps(field(f,"source_url",1000,false));
 const result=await db.prepare("INSERT INTO news_review(id,game_id,account_id,article_id,title,body,image_url,source_url,article_type,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM news_review WHERE game_id=? AND created_at>="+weekStart+")<(SELECT game_week FROM news_limits WHERE id=1) AND (SELECT COUNT(*) FROM news_review WHERE account_id=? AND created_at>="+weekStart+")<(SELECT account_week FROM news_limits WHERE id=1) AND NOT EXISTS(SELECT 1 FROM news_review WHERE article_id=? AND status='pending')").bind(crypto.randomUUID(),game.id,a.id,articleId,title,body,image,source,kind,now(),game.id,a.id,articleId).run();
 if(!result.meta.changes)return fail("Weekly limit reached or this article already has a pending review.",429);
 return go(action+(action.includes("?")?"&":"?")+"submitted=1");
}
export async function newsAdmin(request:Request,db:D1Database,config?:GuestConfig){
 const path="/review-admin?section=news";
 if(request.method==="POST"){
  const f=await readForm(request);
  if(f.get("action")==="limits"){
   const g=Number(f.get("game_week")),a=Number(f.get("account_week"));
   if(!Number.isInteger(g)||g<1||g>20||!Number.isInteger(a)||a<1||a>50)return fail("Invalid quota.");
   await db.prepare("UPDATE news_limits SET game_week=?,account_week=? WHERE id=1").bind(g,a).run();return go(path);
  }
  const id=field(f,"id",36),action=field(f,"action",20);
  if(!uuid.test(id)||!["approve","reject"].includes(action))return fail("Invalid review.");
  const row=await db.prepare(rowSelect+" WHERE r.id=? AND r.status='pending'").bind(id).first<Review>();
  if(!row)return fail("Review already decided.",409);
  if(action==="approve"&&!await db.prepare("SELECT 1 FROM game_owners WHERE game_id=? AND account_id=?").bind(row.game_id,row.account_id).first())return fail("This author no longer manages the game. Reject the submission or ask the verified owner to submit it.",409);
  const reason=field(f,"reason",1000,action==="reject");
  const title=action==="approve"?field(f,"title",120):row.title,body=action==="approve"?field(f,"body",5000):row.body;
  const result=await db.prepare("UPDATE news_review SET title=?,body=?,status=?,decided_at=?,reason=? WHERE id=? AND status='pending' AND (?='rejected' OR EXISTS(SELECT 1 FROM public_game_details d WHERE d.game_id=news_review.game_id AND "+visible+") AND EXISTS(SELECT 1 FROM game_owners o WHERE o.game_id=news_review.game_id AND o.account_id=news_review.account_id))").bind(title,body,action==="approve"?"approved":"rejected",now(),reason,id,action==="approve"?"approved":"rejected").run();
  if(!result.meta.changes)return fail("Review unavailable.",409);
  if(config&&await mail(config,row.email,"Browser Game Radar: news "+(action==="approve"?"approved":"rejected"),title+"\n\n"+reason+"\n\n"+config.origin+"/news/submit","news-decision/"+id,undefined,{kind:"community",url:config.origin+"/news/submit",label:"View your submissions"}))await db.prepare("UPDATE news_review SET notice_sent=1 WHERE id=?").bind(id).run();
  return go(path);
 }
 const limits=await db.prepare("SELECT game_week,account_week FROM news_limits WHERE id=1").first<{game_week:number;account_week:number}>();
 const focus=adminFocus(request);
 const rows=(await db.prepare(rowSelect+(focus?" WHERE r.id=?":"")+" ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100").bind(...(focus?[focus]:[])).all<Review>()).results;
 return adminScreen("News moderation","news",focusNotice(focus)+'<p><a class="button primary" href="/news/submit?platform=1">Publish / manage platform news (no game)</a></p>'+startForm(path)+hidden("action","limits")+input("Per game / week","game_week",String(limits?.game_week??2),2,"number",true)+input("Per account / week","account_week",String(limits?.account_week??5),2,"number",true)+button("Save limits")+'</form>'+rows.map(r=>'<section class="card info-panel"><h2>'+esc(r.game_title)+' · '+esc(r.status)+'</h2><p>'+esc(r.article_type)+' · '+esc(r.email)+'</p>'+(r.image_url?'<img class="market-cover" src="'+esc(r.image_url)+'" alt="" referrerpolicy="no-referrer">':'')+(r.source_url?'<p><a href="'+esc(r.source_url)+'" rel="noopener noreferrer">Source</a></p>':'')+(r.status==="pending"?startForm(path)+hidden("id",r.id)+input("Headline","title",r.title,120,"text",true)+area("Article","body",r.body)+input("Decision note / rejection reason","reason","",1000)+'<button class="button primary" name="action" value="approve">Approve and publish</button><button class="button secondary" name="action" value="reject">Reject</button></form>':'<h3>'+esc(r.title)+'</h3><p>'+esc(r.body)+'</p><p>'+esc(r.reason)+'</p>')+'</section>').join(""));
}
