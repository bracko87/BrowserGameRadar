import {displayDate} from "./display-date";
import { adminScreen } from "./admin-layout";
import { escapeHtml as esc } from "./pages";
import { getGame } from "./catalog";
import { siteCounts } from "./voting";
import { visible } from "./expansion-common";

export async function recordOutboundClick(request:Request,db:D1Database,key:string){
 if(request.method!=="POST")return new Response(null,{status:405});
 if(!/^[a-f0-9]{64}$/.test(key))return new Response(null,{status:204});
 if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response(null,{status:400});
 const raw=await request.text();if(raw.length>256)return new Response(null,{status:400});
 const f=new URLSearchParams(raw),slug=f.get("game")??"";
 if(f.getAll("game").length!==1||!/^[a-z0-9-]{1,80}$/.test(slug))return new Response(null,{status:400});
 const game=await getGame(db,false,slug);
 if(!game||game.website_verification_status!=="verified"||!game.official_url)return new Response(null,{status:204});
 try{const u=new URL(game.official_url);if(u.protocol!=="https:"||u.username||u.password)return new Response(null,{status:204});}catch{return new Response(null,{status:204});}
 await db.batch([
  db.prepare("DELETE FROM outbound_click_keys WHERE click_day<date('now','-1 day')"),
  db.prepare("DELETE FROM outbound_click_daily WHERE click_day<date('now','-29 days')"),
  db.prepare("INSERT OR IGNORE INTO outbound_click_keys(game_id,click_day,browser_key) SELECT g.id,date('now'),? FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE g.id=? AND d.website_verification_status='verified' AND d.official_url=? AND "+visible).bind(key,game.id,game.official_url)
 ]);
 return new Response(null,{status:204});
}
const number=(n:number|null)=>n===null?"Disabled":n.toLocaleString("en");
const tile=(name:string,n:number|null,sub:string)=>'<div class="card admin-stat"><span>'+esc(name)+'</span><strong>'+number(n)+'</strong><small>'+esc(sub)+'</small></div>';
export async function monitoringAdmin(db:D1Database,request:Request,demo:boolean,analyticsEnabled:boolean){
 if(request.method!=="GET")return adminScreen("Monitoring & Statistics","monitoring","<p>Method not allowed.</p>",405);
 const counts=await siteCounts(db,demo,analyticsEnabled);
 const sums=await db.prepare("SELECT coalesce(sum(CASE WHEN click_day=date('now') THEN clicks ELSE 0 END),0) AS today,coalesce(sum(clicks),0) AS month FROM outbound_click_daily WHERE click_day>=date('now','-29 days')").first<{today:number;month:number}>();
 const rows=await db.prepare("SELECT g.title,g.slug,coalesce(sum(CASE WHEN c.click_day=date('now') THEN c.clicks ELSE 0 END),0) AS today,coalesce(sum(c.clicks),0) AS month FROM games g JOIN public_game_details d ON d.game_id=g.id LEFT JOIN outbound_click_daily c ON c.game_id=g.id AND c.click_day>=date('now','-29 days') WHERE "+visible+" GROUP BY g.id,g.title,g.slug ORDER BY today DESC,month DESC,g.title LIMIT 100").all<{title:string;slug:string;today:number;month:number}>();
 const history=await db.prepare("WITH RECURSIVE dates(day,n) AS (SELECT date('now'),0 UNION ALL SELECT date(day,'-1 day'),n+1 FROM dates WHERE n<6) SELECT day,(SELECT count(*) FROM game_vote_events WHERE vote_day=dates.day AND demo_only=?) AS votes,(SELECT coalesce(sum(clicks),0) FROM outbound_click_daily WHERE click_day=dates.day) AS clicks FROM dates ORDER BY day DESC").bind(demo?1:0).all<{day:string;votes:number;clicks:number}>();
 const lastPointRun=await db.prepare("SELECT max(award_day) AS day FROM platform_point_runs").first<{day:string|null}>();
 const points=await db.prepare("SELECT g.title,g.slug,coalesce(sum(CASE WHEN p.award_day=date(\'now\') THEN p.points ELSE 0 END),0) AS today,coalesce(sum(p.points),0) AS total FROM games g JOIN public_game_details d ON d.game_id=g.id LEFT JOIN platform_point_daily p ON p.game_id=g.id WHERE "+visible+" AND d.development_status=\'Released\' GROUP BY g.id,g.title,g.slug ORDER BY g.title,g.slug LIMIT 100").all<{title:string;slug:string;today:number;total:number}>();
 const table=(headers:string[],body:string)=>'<div class="monitor-table-wrap"><table class="monitor-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table></div>';
 return adminScreen("Monitoring & Statistics","monitoring",
  '<p class="admin-section-description">'+(demo?"LOCAL TEST ENVIRONMENT — all numbers below are local test data, never production statistics.":"Production statistics — excludes local test data.")+' UTC reporting. Optional analytics '+(analyticsEnabled?"enabled; consent required.":"disabled.")+'</p>'+
  '<div class="monitor-stat-grid">'+tile("Visitors today",analyticsEnabled?counts.visitors:null,"Consenting browsers, not people")+tile("Votes today",counts.today,"Accepted ballots")+tile("Total votes",counts.total,"All-time totals")+tile("Outbound clicks today",analyticsEnabled?sums?.today??0:null,"Unique browser/game/day")+tile("Outbound clicks — 30 days",analyticsEnabled?sums?.month??0:null,"Rolling 30 UTC dates")+'</div>'+
  '<section class="card info-panel"><h3>Seven-day activity</h3>'+table(["UTC date","Votes","Outbound clicks"],history.results.map(r=>'<tr><td>'+esc(displayDate(r.day))+'</td><td>'+number(r.votes)+'</td><td>'+number(analyticsEnabled?r.clicks:null)+'</td></tr>').join(""))+'</section>'+
  '<section class="card info-panel"><h3>Game outbound clicks</h3><p>Click totals measure link selections on Browser Game Radar. They do not prove that the external game loaded or was played.</p>'+table(["Game","Today","30 days"],rows.results.map(r=>'<tr><td><a href="/games/'+esc(r.slug)+'">'+esc(r.title)+'</a></td><td>'+number(analyticsEnabled?r.today:null)+'</td><td>'+number(analyticsEnabled?r.month:null)+'</td></tr>').join("")||'<tr><td colspan="3">No published games</td></tr>')+'</section>'+
  '<section class="card info-panel"><h3>Random daily platform points</h3><p>Included in public ranking scores, but recorded separately from player votes and traffic. Each eligible released listing starts at zero and receives 0–4 platform points per daily run. Latest recorded UTC run: '+esc(displayDate(lastPointRun?.day??"Not yet run"))+'.</p>'+table(["Game","Today","Total platform points"],points.results.map(r=>'<tr><td><a href="/games/'+esc(r.slug)+'">'+esc(r.title)+'</a></td><td>'+number(r.today)+'</td><td>'+number(r.total)+'</td></tr>').join("")||'<tr><td colspan="3">No released games</td></tr>')+'</section>'+ 
  '<section class="card info-panel" id="monitor-qa"><h3>Automated functional checks</h3><!-- LOCAL_MONITOR_REPORT --><p>Scheduled QA runs only with the local development server. No production voting, artificial visits or external game requests are made. Production uptime is not measured by this local monitor.</p></section>'+
  '<p><a class="button secondary" href="/review-admin?section=monitoring">Refresh statistics</a></p>');
}
