import {displayDate} from "./display-date";
import { escapeHtml as esc } from "./pages";
import { adminScreen } from "./admin-layout";
import {adminFocus,focusNotice} from "./admin-overview";
import { getGame, type Game } from "./catalog";
import { field, go, communityLimit, type HostedAccount } from "./hosted-accounts";
import { readForm } from "./submissions";
const now=()=>new Date().toISOString();
const hidden=(name:string,value:string)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const url=(slug:string)=>"/games/"+encodeURIComponent(slug)+"#player-reviews";
const error=(message:string,status:number)=>new Response(message,{status,headers:{"content-type":"text/plain; charset=utf-8"}});
export async function reviewSection(db:D1Database,game:Game,account:HostedAccount|null){
 if(game.development_status!=="Released")return '<p>Player reviews open when this game is released.</p>';
 const {results}=await db.prepare("SELECT r.body,r.published_at,a.display_name FROM player_reviews r JOIN accounts a ON a.id=r.account_id WHERE r.game_id=? AND r.status='approved' AND a.disabled_at IS NULL ORDER BY r.published_at DESC,r.id DESC LIMIT 5").bind(game.id).all<{body:string;published_at:string;display_name:string}>();
 const list=results.length?results.map(r=>'<article class="player-review"><strong>'+esc(r.display_name)+'</strong> <time datetime="'+esc(r.published_at)+'">'+esc(displayDate(r.published_at))+'</time><p class="community-copy">'+esc(r.body)+'</p></article>').join(""):'<p>No player reviews yet.</p>';
 if(!account)return list+'<p><a href="/login">Sign in</a> to leave a short review.</p>';
 if(await db.prepare("SELECT 1 FROM game_owners WHERE game_id=? AND account_id=?").bind(game.id,account.id).first())return list+'<p>Game owners cannot review their own game.</p>';
 const own=await db.prepare("SELECT body,status FROM player_reviews WHERE game_id=? AND account_id=?").bind(game.id,account.id).first<{body:string;status:string}>();
 return list+'<form class="submission-preview player-review-form" method="post" action="/game/review">'+hidden("game",game.slug)+(own?'<p>Your review: '+esc(own.status==='pending'?'Awaiting moderation':own.status==='approved'?'Published':'Not approved')+'</p>':'')+'<label>Your review (maximum 500 characters)<textarea name="body" maxlength="500" rows="3" required>'+esc(own?.body??"")+'</textarea></label><div class="actions"><button class="button primary" name="operation" value="save" type="submit">'+(own?'Update review':'Submit review')+'</button>'+(own?'<button class="button secondary" name="operation" value="delete" type="submit" formnovalidate>Remove my review</button>':'')+'</div><p class="muted">One review per account. New and edited reviews are checked before publication.</p></form>';
}
export async function submitReview(db:D1Database,account:HostedAccount,request:Request){
 if(request.method!=="POST")return error("Method not allowed.",405);
 const form=await readForm(request),slug=field(form,"game",80),operation=field(form,"operation",10);
 const game=await getGame(db,false,slug);
 if(!game)return error("Game not found.",404);
 if(operation==="delete"){await db.prepare("DELETE FROM player_reviews WHERE game_id=? AND account_id=?").bind(game.id,account.id).run();return go(url(slug));}
 if(operation!=="save"||game.development_status!=="Released")return error("Reviews are available for released games only.",400);
 if(await db.prepare("SELECT 1 FROM game_owners WHERE game_id=? AND account_id=?").bind(game.id,account.id).first())return error("Game owners cannot review their own game.",403);
 const body=field(form,"body",500);
 if(!await communityLimit(db,"review:"+account.id,now().slice(0,10),10))return error("Daily review limit reached.",429);
 await db.prepare("INSERT INTO player_reviews(id,game_id,account_id,body,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(game_id,account_id) DO UPDATE SET body=excluded.body,status='pending',updated_at=excluded.updated_at,published_at=NULL WHERE player_reviews.body<>excluded.body OR player_reviews.status='rejected'").bind(crypto.randomUUID(),game.id,account.id,body,now()).run();
 return go(url(slug));
}
export async function reviewsAdmin(db:D1Database,request:Request){
 const path="/review-admin?section=reviews";
 if(request.method==="POST"){
  if(request.headers.get("origin")!==new URL(request.url).origin)return error("Request blocked.",403);
  const form=await readForm(request),id=field(form,"id",80),action=field(form,"action",10),revision=field(form,"revision",30);
  if(!["approve","reject"].includes(action))return error("Invalid review action.",400);
  const status=action==="approve"?"approved":"rejected";
  const changed=await db.prepare("UPDATE player_reviews SET status=?,published_at=? WHERE id=? AND updated_at=? AND (status='pending' OR (?='rejected' AND status='approved')) RETURNING id").bind(status,status==="approved"?now():null,id,revision,status).first();
  return changed?go(path):error("Review changed or already decided. Refresh the queue.",409);
 }
 const focus=adminFocus(request);
 const {results}=await db.prepare("SELECT r.id,r.body,r.status,r.updated_at,g.title,g.slug,a.display_name FROM player_reviews r JOIN games g ON g.id=r.game_id JOIN accounts a ON a.id=r.account_id WHERE r.status IN ('pending','approved')"+(focus?" AND r.id=?":"")+" ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END,r.updated_at DESC LIMIT 100").bind(...(focus?[focus]:[])).all<{id:string;body:string;status:string;updated_at:string;title:string;slug:string;display_name:string}>();
 return adminScreen("Player reviews","reviews",focusNotice(focus)+'<p>Review short player comments before publishing. Approved comments can be removed here.</p>'+(results.map(r=>'<article class="card info-panel"><h3><a href="/games/'+esc(r.slug)+'">'+esc(r.title)+'</a></h3><p>'+esc(r.display_name)+' · '+esc(r.status)+'</p><p class="community-copy">'+esc(r.body)+'</p><form method="post" action="'+path+'">'+hidden("id",r.id)+hidden("revision",r.updated_at)+(r.status==="pending"?'<button class="button primary" name="action" value="approve">Approve</button> ':'')+'<button class="button secondary" name="action" value="reject">'+(r.status==="pending"?"Reject":"Remove")+'</button></form></article>').join("")||'<p>No reviews awaiting moderation.</p>'));
}
