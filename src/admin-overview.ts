import {displayDate,displayTimestamp} from "./display-date";
import {adminScreen} from "./admin-layout";
import {escapeHtml as esc} from "./pages";
const sections=[
 ["submissions","Game submissions","New games awaiting review"],
 ["news","News submissions","New articles and revisions"],
 ["reviews","Player reviews","New or edited player comments"],
 ["promotion","Cross-promotion","Partnership offers awaiting moderation"],
 ["ads","Advertising requests","Campaign requests awaiting a decision"],
 ["payments","Payment exceptions","Payments flagged for administrator review"],
 ["email","Decision emails","Game decisions whose email has not been sent"]
] as const;
type Task={kind:string;id:string;title:string;detail:string;received:string};
export function adminTaskSql(managed:boolean){
 return [
 "SELECT 'submissions' AS kind,s.id,s.title,s.developer AS detail,s.created_at AS received FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.intake_kind='owner_beta' AND p.game_id IS NULL AND s.status IN ('pending_email','pending_review')",
 "SELECT 'news' AS kind,r.id,r.title,g.title AS detail,r.created_at AS received FROM news_review r JOIN games g ON g.id=r.game_id WHERE r.status='pending'",
 "SELECT 'reviews' AS kind,r.id,g.title,a.display_name AS detail,r.updated_at AS received FROM player_reviews r JOIN games g ON g.id=r.game_id JOIN accounts a ON a.id=r.account_id WHERE r.status='pending'",
 "SELECT 'promotion' AS kind,r.id,g.title,'Partnership offer' AS detail,r.updated_at AS received FROM promotion_offers r JOIN games g ON g.id=r.game_id WHERE r.status='pending'",
 "SELECT 'ads' AS kind,r.id,g.title,'Requested start: '||r.requested_start AS detail,r.created_at AS received FROM advertising_requests r JOIN games g ON g.id=r.game_id WHERE r.status='pending'",
 ...(managed?["SELECT 'payments' AS kind,r.id,g.title,'Payment needs review' AS detail,r.created_at AS received FROM advertising_requests r JOIN games g ON g.id=r.game_id JOIN advertising_payments p ON p.request_id=r.id WHERE p.state='review'"]:[]),
 "SELECT 'email' AS kind,s.id,s.title,'Decision email pending' AS detail,s.created_at AS received FROM game_submissions s WHERE s.intake_kind='owner_beta' AND s.decision_body IS NOT NULL AND s.decision_body<>'' AND s.decision_sent_at IS NULL AND (s.status='rejected' OR EXISTS(SELECT 1 FROM submission_publications p WHERE p.submission_id=s.id))"
 ];
}
export function adminFocus(request:Request){const id=new URL(request.url).searchParams.get("focus")??"";return /^[a-zA-Z0-9_-]{1,100}$/.test(id)?id:"";}
export function focusedAdminLink(section:string,id:string){return "/review-admin?"+(section==="submissions"?"status=pending":section==="email"?"status=all":"section="+(section==="payments"?"ads":section))+"&focus="+encodeURIComponent(id);}
export function focusNotice(focus:string){return focus?'<p class="admin-focus-notice"><a href="/review-admin?section=overview">← Back to pending requests</a> · Showing selected request only.</p>':"";}
export async function adminOverview(db:D1Database,request:Request,managed:boolean){
 const tasks=adminTaskSql(managed),url=new URL(request.url),kind=url.searchParams.get("kind")??"all",groups=sections.filter(s=>managed||s[0]!=="payments"),selected=groups.some(s=>s[0]===kind)?kind:"all",pageSize=40;
 const counts=await Promise.all(tasks.map(async (sql,i)=>({kind:groups[i][0],n:Number((await db.prepare("SELECT COUNT(*) AS n FROM ("+sql+") AS pending_tasks").first<{n:number}>())?.n??0)})));
 const count=(key:string)=>counts.find(r=>r.kind===key)?.n??0,total=counts.reduce((sum,r)=>sum+r.n,0);
 const filtered=selected==="all"?total:count(selected),pages=Math.max(1,Math.ceil(filtered/pageSize));
 const raw=Number(url.searchParams.get("page")??1),current=Math.min(pages,Math.max(1,Number.isSafeInteger(raw)?raw:1));
 const active=tasks.filter((sql,i)=>selected==="all"||groups[i][0]===selected);
 const batches=await Promise.all(active.map(sql=>db.prepare("SELECT kind,id,title,detail,received FROM ("+sql+") AS pending_tasks ORDER BY received DESC,kind,id LIMIT ?").bind(current*pageSize).all<Task>()));
 const cmp=(a:string,b:string)=>a===b?0:a<b?-1:1;
 const rows=batches.flatMap(r=>r.results).sort((a,b)=>cmp(b.received,a.received)||cmp(a.kind,b.kind)||cmp(a.id,b.id)).slice((current-1)*pageSize,current*pageSize);
 const href=(key:string,page=1)=>"/review-admin?section=overview&kind="+encodeURIComponent(key)+(page>1?"&page="+page:"");
 const cards=groups.map(([key,label,desc])=>'<a class="card admin-stat '+(count(key)>0?'admin-stat-pending':'')+'" href="'+esc(href(key))+'"'+(selected===key?' aria-current="page"':'')+'><span>'+esc(label)+'</span><strong>'+count(key)+'</strong><small>'+esc(desc)+'</small></a>').join("");
 const entries=rows.map(r=>'<article class="card admin-task-row"><div class="admin-task-type"><span class="admin-status status-pending">'+esc(sections.find(s=>s[0]===r.kind)?.[1]??r.kind)+'</span><small>'+esc(displayTimestamp(r.received))+' UTC</small></div><div class="admin-task-description"><h3>'+esc(r.title)+'</h3><p>'+esc(r.kind==="ads"&&r.detail.startsWith("Requested start: ")?"Requested start: "+displayDate(r.detail.slice('Requested start: '.length)):r.detail)+'</p></div><a class="button secondary" href="'+esc(focusedAdminLink(r.kind,r.id))+'">Open request</a></article>').join("");
 return adminScreen("Overview & pending requests","overview",'<div class="admin-overview-head"><div><p class="admin-overview-total"><strong>'+total+'</strong> outstanding tasks</p><p>All requests requiring an administrator decision or follow-up, in one place. Approved campaigns awaiting customer payment are not counted as pending approval.</p></div><a class="button secondary" href="'+esc(href(selected,current))+'">Refresh</a></div><div class="admin-overview-grid">'+cards+'</div><div class="admin-task-heading"><h3>'+esc(selected==="all"?"All outstanding tasks":sections.find(s=>s[0]===selected)?.[1]??"Tasks")+' ('+filtered+')</h3>'+(selected!=="all"?'<a href="'+esc(href("all"))+'">View all tasks</a>':"")+'</div><div class="admin-task-list">'+(entries||'<section class="card info-panel admin-overview-empty"><h3>No outstanding tasks in this view</h3><p>New requests will appear here as soon as they are submitted.</p></section>')+'</div>'+(pages>1?'<nav class="admin-task-pagination" aria-label="Pending request pages">'+(current>1?'<a href="'+esc(href(selected,current-1))+'">Previous</a> ':"")+'Page '+current+' of '+pages+(current<pages?' <a href="'+esc(href(selected,current+1))+'">Next</a>':"")+'</nav>':""));
}
