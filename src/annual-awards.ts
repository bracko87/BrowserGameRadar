import { adminScreen } from "./admin-layout";
import { voteControl } from "./pages";
import type { GuestBallot } from "./voting";
import { validIntent,TENNIS_SLUG } from "./tennis-vote-receipts";
import { field, go, type HostedAccount } from "./hosted-accounts";
import { readForm } from "./submissions";
import { getGame, gameRankingScore } from "./catalog";
import { esc, now, day, visible, eligible, screen, fail, input, area, hidden, button, startForm, cover } from "./expansion-common";
const labels={community:"Game of the Year",editor:"Editor's Choice",rookie:"Rookie of the Year",free:"Best Free-to-Play Game"} as const;
type Category=keyof typeof labels;
const categories=Object.keys(labels) as Category[];
const validYear=(value:string)=>/^\d{4}$/.test(value)&&Number(value)>=2026&&Number(value)<=Number(day().slice(0,4));
type Standing={game_id:string;title:string;slug:string;votes:number};
type Award={year:number;category:Category;title_snapshot:string;slug:string;votes:number|null;reason:string};
function awardBadge(category:Category,year:number){
 return '<span class="award-badge award-'+category+'" aria-label="'+esc(labels[category]+' '+year)+'"><img src="/brand/radar.svg" alt="" width="32" height="32"><strong>'+esc(labels[category])+'</strong><span>'+year+'</span></span>';
}
export async function profileAwards(db:D1Database,gameId:string){
 const rows=(await db.prepare("SELECT year,category FROM annual_awards WHERE game_id=? ORDER BY year DESC,category LIMIT 24").bind(gameId).all<{year:number;category:Category}>()).results;
 return rows.length?'<div class="game-award-badges">'+rows.map(r=>awardBadge(r.category,r.year)).join("")+'</div>':"";
}
function condition(category:Category){
 return category==="rookie"?" AND substr(d.published_at,1,4)=?":category==="free"?" AND d.business_model IN ('Free to play','Free without purchases')":"";
}
async function standings(db:D1Database,year:number,category:Category,limit:number,demo=false){
 const sql="SELECT g.id AS game_id,g.title,g.slug,COUNT(*) AS votes FROM game_vote_events v JOIN games g ON g.id=v.game_id JOIN public_game_details d ON d.game_id=g.id WHERE v.demo_only=? AND v.vote_day>=? AND v.vote_day<? AND "+eligible+condition(category)+" GROUP BY g.id,g.title,g.slug ORDER BY votes DESC,g.slug LIMIT ?";
 return (await db.prepare(sql).bind(demo?1:0,year+"-01-01",(year+1)+"-01-01",...(category==="rookie"?[String(year)]:[]),limit).all<Standing>()).results;
}
export async function awardsPublic(db:D1Database,request:Request,demo=false){
 const current=Number(day().slice(0,4)),requested=new URL(request.url).searchParams.get("year")??String(current),year=validYear(requested)?Number(requested):current;
 const history=(await db.prepare("SELECT a.year,a.category,a.title_snapshot,g.slug,a.votes,a.reason FROM annual_awards a JOIN games g ON g.id=a.game_id ORDER BY a.year DESC,a.category,g.slug LIMIT 400").all<Award>()).results;
 const closed=(await db.prepare("SELECT category FROM award_finalized WHERE year=?").bind(year).all<{category:Category}>()).results;
 const cards=await Promise.all(categories.map(async category=>{
  const winners=history.filter(a=>a.year===year&&a.category===category),final=closed.some(x=>x.category===category);
  const list=category!=="editor"&&!final?await standings(db,year,category,5,demo):[];
  return '<section class="card info-panel award-card">'+awardBadge(category,year)+'<h2>'+esc(labels[category])+'</h2><p>'+esc(category==="editor"?"Independent editorial selection. Ownership or conflicts are disclosed.":category==="rookie"?"Most votes among games first listed this year.":category==="free"?"Most votes among qualifying free-to-play games.":"Most eligible votes during the calendar year.")+'</p>'+(final?(winners.map(w=>'<p><a href="/games/'+esc(w.slug)+'">'+esc(w.title_snapshot)+'</a> · '+esc(w.reason)+(w.votes===null?"":" · "+w.votes+" votes")+'</p>').join("")||'<p>No eligible winner.</p>'):('<p>Provisional · awards finalized after December 31.</p>'+(category==="editor"?"<p>Selection pending.</p>":list.map(w=>'<p><a href="/games/'+esc(w.slug)+'">'+esc(w.title)+'</a> · '+w.votes+' votes</p>').join("")||'<p>No eligible votes yet.</p>')))+'</section>';
 }));
 return screen("Annual Game Awards",'<p>Four annual awards. The '+year+' voting period ends December 31 (UTC); results are confirmed after review. Sponsored placements never count. '+(demo?"Local test standings only.":"Only genuine accepted votes count.")+'</p><form method="get" action="/awards">'+input("Award year","year",String(year),4,"number",true)+button("View year")+'</form><div class="annual-awards-grid">'+cards.join("")+'</div><h2>Hall of Fame — latest winners first</h2>'+(history.map(w=>'<section class="card info-panel hall-winner">'+awardBadge(w.category,w.year)+' <a href="/games/'+esc(w.slug)+'">'+esc(w.title_snapshot)+'</a><p>'+esc(w.reason)+'</p></section>').join("")||'<p>No annual results have been finalized yet.</p>'));
}
export async function awardsAdmin(db:D1Database,request:Request,demo=false){
 const path="/review-admin?section=awards";
 if(request.method==="POST"){
  const f=await readForm(request),year=Number(field(f,"year",4)),category=field(f,"category",20) as Category;
  if(!Number.isInteger(year)||year<2026||year>=Number(day().slice(0,4))||!categories.includes(category)||f.get("confirm")!=="yes")return fail("Only completed calendar years may be finalized. Confirm your selection.");
  if(demo)return fail("Finalized genuine awards cannot be created in the synthetic test partition. Use an isolated non-demo test fixture for this action.",403);
  if(await db.prepare("SELECT 1 FROM award_finalized WHERE year=? AND category=?").bind(year,category).first())return fail("This award is already finalized.",409);
  const date=now(),steps:D1PreparedStatement[]=[];
  if(category==="editor"){
   const slug=field(f,"game",80),reason=field(f,"reason",2000);
   if(reason==="Not applicable for vote-based awards")return fail("Explain the editorial selection and disclose conflicts.");
   const game=await getGame(db,false,slug);
   if(!game||game.development_status!=="Released"||game.website_verification_status!=="verified")return fail("Choose an eligible released game.");
   steps.push(db.prepare("INSERT INTO annual_awards(year,category,game_id,title_snapshot,votes,reason,finalized_at) VALUES (?,?,?,?,NULL,?,?)").bind(year,category,game.id,game.title,reason+(game.platform_owned?" (Platform-owned game; conflict disclosed.)":""),date));
  }else{
   // Calculate all tied winners in one database statement; no paid or test votes.
   const cond=condition(category);
   const sql="INSERT INTO annual_awards(year,category,game_id,title_snapshot,votes,reason,finalized_at) SELECT ?,?,s.id,s.title,s.votes,'Highest eligible annual vote total',? FROM (SELECT g.id,g.title,COUNT(*) AS votes,rank() OVER(ORDER BY COUNT(*) DESC) AS place FROM game_vote_events v JOIN games g ON g.id=v.game_id JOIN public_game_details d ON d.game_id=g.id WHERE v.demo_only=0 AND v.vote_day>=? AND v.vote_day<? AND "+eligible+cond+" GROUP BY g.id,g.title) s WHERE s.place=1";
   steps.push(db.prepare(sql).bind(year,category,date,year+"-01-01",(year+1)+"-01-01",...(category==="rookie"?[String(year)]:[])));
  }
  steps.push(db.prepare("INSERT INTO award_finalized(year,category,finalized_at) VALUES (?,?,?)").bind(year,category,date));
  await db.batch(steps);return go(path);
 }
 const last=Number(day().slice(0,4))-1;
 return adminScreen("Annual awards administration","awards",'<p>Finalized records are permanent. Ties in community categories share the award. No winner is created if there are no eligible votes.</p>'+(last<2026?'<p>The first award period is still open. Finalization starts January 1, 2027.</p>':startForm(path)+input("Completed year","year",String(last),4,"number",true)+'<label>Award<select name="category">'+categories.map(c=>'<option value="'+c+'">'+esc(labels[c])+'</option>').join("")+'</select></label>'+input("Editor's Choice game slug (only for editorial award)","game","",80)+area("Editorial reasons and conflicts (required for Editor's Choice)","reason","Not applicable for vote-based awards",2000)+'<label><input type="checkbox" name="confirm" value="yes" required> Confirm permanent finalization</label>'+button("Finalize award")+'</form>')+'<p><a href="/awards">Review current standings and Hall of Fame</a></p>');
}
export const voteUrl=(slug:string)=>"https://www.browsergameradar.com/vote/"+encodeURIComponent(slug);
export function voteKit(slug:string,expanded=false){
 const url=voteUrl(slug),html='<a href="'+url+'"><img src="https://www.browsergameradar.com/brand/vote-for-us.svg" alt="Vote for us on Browser Game Radar" width="240" height="72"></a>';
 return '<details class="vote-kit"'+(expanded?' open':'')+'><summary>Vote for us — website integration</summary><div class="vote-kit-body"><div class="vote-kit-preview"><img src="/brand/vote-for-us.svg" alt="Vote for us on Browser Game Radar" width="240" height="72"><a class="button secondary" href="/vote/'+encodeURIComponent(slug)+'">Open voting page →</a></div><div class="vote-kit-field"><label>Voting link<input class="vote-kit-value" readonly value="'+esc(url)+'"></label><button class="button secondary vote-copy-button" type="button" data-vote-copy="link">Copy link</button></div><div class="vote-kit-field vote-kit-code"><label>HTML banner code<textarea class="vote-kit-value" readonly rows="4">'+esc(html)+'</textarea></label><button class="button secondary vote-copy-button" type="button" data-vote-copy="html">Copy HTML</button></div><p class="vote-copy-status" role="status" aria-live="polite"></p><p class="vote-kit-note">Paste the link or HTML into your website. Visitors must explicitly vote; opening the link never counts as a vote.</p></div></details>';
}

export async function voteLanding(db:D1Database,request:Request,a:HostedAccount|null,demo=false,ballot?:GuestBallot,tennisEnabled=false){
 const u=new URL(request.url),slug=u.pathname.slice(6),g=await getGame(db,false,slug);
 if(!g)return fail("Game not found.",404);
 const path="/vote/"+encodeURIComponent(slug),eligibleGame=g.development_status==="Released"&&g.website_verification_status==="verified";
 const used=a?await db.prepare("SELECT g.title FROM game_vote_events v JOIN games g ON g.id=v.game_id WHERE v.account_id=? AND v.vote_day=date('now') AND v.demo_only=? LIMIT 1").bind(a.id,demo?1:0).first<{title:string}>():null;
 const guestAvailable=!!ballot&&/^[a-f0-9]{64}$/.test(ballot.browser)&&/^[a-f0-9]{64}$/.test(ballot.network);
 const usedBrowser=guestAvailable?await db.prepare("SELECT 1 FROM guest_vote_daily_keys WHERE vote_day=? AND browser_key=? LIMIT 1").bind(ballot!.day,ballot!.browser).first():null;
 const usedNetwork=guestAvailable&&!a?await db.prepare("SELECT 1 FROM guest_vote_daily_keys WHERE vote_day=? AND network_key=? LIMIT 1").bind(ballot!.day,ballot!.network).first():null;
 const accepted=u.searchParams.get("vote")==="accepted"&&(used?.title===g.title||!!usedBrowser);
 const already=!!used||!!usedBrowser||!!usedNetwork;
 const score=await gameRankingScore(db,g.id,demo);
 const label=accepted?"Vote counted":already?"Daily vote used":eligibleGame?"Ready to vote":"Voting unavailable";
 const feedback=accepted?'<div class="ballot-feedback ballot-success" role="status"><strong>Thank you for voting!</strong><p>Your daily ballot has been recorded. Come back tomorrow.</p></div>':already?'<div class="ballot-feedback" role="status"><strong>'+(usedNetwork&&!usedBrowser&&!used?'This network has reached today’s guest vote limit.':'Today’s vote has already been used.')+'</strong><p>'+ (used?'You voted for '+esc(used.title)+'. ':'')+'Voting resets at midnight UTC.</p></div>':u.searchParams.get("vote")==="retry"?'<p class="ballot-feedback" role="alert">Your vote could not be confirmed. Please try again.</p>':"";
 let action=!eligibleGame?'<p>Voting opens when the game is released and verified.</p>':already?(usedNetwork&&!usedBrowser&&!used?'<p class="ballot-optional">Sharing this network with another voter? <a href="/login?next='+encodeURIComponent(path)+'">Sign in to your verified account</a>.</p>':""):a?voteControl(g,false,path):guestAvailable?'<form class="guest-ballot-form" method="post" action="/game/guest-vote"><input type="hidden" name="game" value="'+esc(g.slug)+'"><input type="hidden" name="return" value="'+esc(path)+'"><button class="button primary ballot-submit" type="submit">Vote for '+esc(g.title)+'</button></form><p class="ballot-optional">Already a member? <a href="/login?next='+encodeURIComponent(path)+'">Sign in</a> (optional).</p>':'<p>Guest voting is currently unavailable. You can still vote with your account.</p><div class="ballot-auth"><a class="button primary" href="/login?next='+encodeURIComponent(path)+'">Sign in to vote</a> <a class="button secondary" href="/register?next='+encodeURIComponent(path)+'">Register</a></div>';
 // Explicitly disclose the optional receipt before the user chooses to vote.
 const tokens=u.searchParams.getAll('tennis_intent');
 if(tennisEnabled&&!demo&&slug===TENNIS_SLUG&&guestAvailable&&eligibleGame&&!already&&tokens.length===1&&validIntent(tokens[0])){
  action=action.replace(/(<form[^>]*>)/,'$1<input type="hidden" name="tennis_intent" value="'+esc(tokens[0])+'">');
  action='<p class="ballot-optional">Tennis Legacy voting challenge: if your ballot is accepted, we will send an anonymous verification receipt to Tennis Legacy. The game may award an in-game reward. <a href="'+esc(path)+'">Vote without the reward connection</a>.</p>'+action;
 }
 const art=cover(g.artwork).replace('class="market-cover"','class="ballot-art"');
 return screen("Vote for "+g.title,'<div class="ballot-layout"><article class="card ballot-game">'+art+'<div class="ballot-game-body"><p class="eyebrow">SUPPORT YOUR FAVORITE GAME</p><h2>'+esc(g.title)+'</h2><p>'+esc(g.short_description??g.description)+'</p><div class="ballot-game-links"><a class="button secondary" href="/games/'+esc(g.slug)+'">View game profile →</a><a href="/rankings">View rankings →</a></div></div></article><section class="card ballot-panel"><div class="ballot-status"><span>'+label+'</span><strong title="'+score.total_votes+' player votes + '+score.platform_points+' random platform points">'+score.ranking_score.toLocaleString("en")+' '+(score.ranking_score===1?"point":"points")+'</strong></div><h2>Cast your daily vote</h2><p>'+ (guestAvailable?'No registration required. ':'')+'Support this game with one vote per UTC day across Browser Game Radar.</p>'+feedback+action+'<div class="ballot-rules"><strong>Fair voting</strong><p>Votes are counted only when you press the vote button. Daily limits reset at midnight UTC. '+(guestAvailable?'Guest voting uses a short-lived browser cookie and daily network identifier. Shared networks may reach their guest limit; verified accounts can vote from separate browsers. ':'')+'<a href="/privacy">Privacy information</a>.</p></div></section></div><div class="ballot-bottom"><a href="/games">← Browse more games</a>'+voteKit(slug)+'</div>');
}
