import { getGame } from "./catalog";
import { go, type HostedAccount } from "./hosted-accounts";
import { tennisIntent } from "./tennis-vote-receipts";

export type GuestBallot={browser:string;network:string;day:string};
const validBallot=(b:GuestBallot|undefined)=>!!b&&/^[a-f0-9]{64}$/.test(b.browser)&&/^[a-f0-9]{64}$/.test(b.network)&&/^\d{4}-\d{2}-\d{2}$/.test(b.day);
export async function voteForGame(request:Request,db:D1Database,account:HostedAccount|null,demoVotes:boolean,guestEnabled=false,ballot?:GuestBallot,tennisEnabled=false) {
 const inline=(request.headers.get("accept")??"").split(",").some(v=>v.trim().split(";")[0]==="application/json");
 const reply=(status:string,message:string,code:number)=>Response.json({status,message},{status:code,headers:{"Cache-Control":"no-store"}});
 const failure=(status:string,message:string,code:number)=>inline?reply(status,message,code):new Response(message,{status:code});
 if(request.method!=="POST")return failure("invalid","Method not allowed",405);
 if(!account&&!guestEnabled)return inline?reply("signin","Sign in to cast your vote.",401):go("/login");
 if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return failure("invalid","Invalid vote",400);
 const raw=await request.text();if(raw.length>2048)return failure("invalid","Invalid vote",400);
 const form=new URLSearchParams(raw),slug=form.get("game")??"";
 if(form.getAll("game").length!==1||!/^[a-z0-9-]{1,80}$/.test(slug))return failure("invalid","Invalid game",400);
 if(guestEnabled&&!demoVotes&&(!account||!validBallot(ballot)))return inline?reply("guest","Open the voting page to cast your vote.",200):go("/vote/"+encodeURIComponent(slug));
 if(!account)return failure("signin","Sign in to cast your vote.",401);
 const game=await getGame(db,false,slug);if(!game)return failure("missing","Game not found",404);
 if(game.development_status!=="Released"||game.website_verification_status!=="verified")return failure("unavailable","Voting is available only for released, verified games.",409);
 const intent=tennisIntent(form,slug,tennisEnabled&&!demoVotes&&guestEnabled&&validBallot(ballot));
 const result=guestEnabled&&!demoVotes&&ballot?{meta:{changes:(await (intent?db.prepare("SELECT bgr_cast_tennis_account_vote(?,?,?,?,?::uuid) AS status").bind(game.id,account.id,ballot.day,ballot.browser,intent):db.prepare("SELECT bgr_cast_account_vote(?,?,?,?) AS status").bind(game.id,account.id,ballot.day,ballot.browser)).first<string>("status"))==="accepted"?1:0}}:await db.prepare("INSERT INTO game_vote_events(game_id,account_id,vote_day,demo_only) SELECT g.id,a.id,date('now'),? FROM games g JOIN public_game_details d ON d.game_id=g.id JOIN accounts a ON a.id=? WHERE g.id=? AND d.listing_status='published' AND d.development_status='Released' AND d.website_verification_status='verified' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL AND a.role IN ('player','developer') ON CONFLICT DO NOTHING").bind(demoVotes?1:0,account.id,game.id).run();
 if(inline)return result.meta.changes?reply("accepted","Thanks! Your vote has been counted.",200):reply("already","You have already used your one vote today. Voting resets at midnight UTC.",409);
 const back=form.get("return")??"/games";
 const target=new URL("https://www.browsergameradar.com/games");
 try{const u=new URL(back,target);if(u.origin===target.origin&&/^\/(?:$|games(?:\/[a-z0-9-]{1,80})?$|rankings$|new-games(?:\/(?:released|upcoming))?$|coming-soon$|categories\/[a-z0-9-]{1,80}$|vote\/[a-z0-9-]{1,80}$)/.test(u.pathname)){target.pathname=u.pathname;target.search=u.search;}}catch{}
 target.searchParams.set("vote",result.meta.changes?"accepted":"already");
 return go(target.pathname+target.search);
}

export async function recordVisitor(db:D1Database,key:string) {
 if(!/^[a-f0-9]{64}$/.test(key))return;
 await db.batch([db.prepare("DELETE FROM daily_visitors WHERE visit_day<date('now','-1 day')"),db.prepare("INSERT OR IGNORE INTO daily_visitors(visit_day,visitor_key) VALUES(date('now'),?)").bind(key)]);
}
export async function siteCounts(db:D1Database,demoVotes:boolean,visitorAnalytics=false) {
 const result=await db.prepare("SELECT (SELECT count(*) FROM daily_visitors WHERE visit_day=date('now')) AS visitors,(SELECT coalesce(sum(v.total_votes),0) FROM game_vote_totals v WHERE v.demo_only=?) AS total,(SELECT count(*) FROM game_vote_events WHERE demo_only=? AND vote_day=date('now')) AS today").bind(demoVotes?1:0,demoVotes?1:0).first<{visitors:number;total:number;today:number}>();
 return {...(result??{visitors:0,total:0,today:0}),visitors:demoVotes||visitorAnalytics?(result?.visitors??0):null};
}

export async function guestVoteForGame(request:Request,db:D1Database,ballot:GuestBallot,tennisEnabled=false){
 if(request.method!=="POST"||!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response("Invalid vote",{status:400});
 if(!validBallot(ballot))return new Response("Reopen the voting page and try again.",{status:409});
 const raw=await request.text();if(raw.length>2048)return new Response("Invalid vote",{status:400});
 const f=new URLSearchParams(raw),slug=f.get("game")??"";
 if(f.getAll("game").length!==1||!/^[a-z0-9-]{1,80}$/.test(slug))return new Response("Invalid game",{status:400});
 const game=await getGame(db,false,slug);if(!game)return new Response("Game not found",{status:404});
 const intent=tennisIntent(f,slug,tennisEnabled);
 const result=await (intent?db.prepare("SELECT bgr_cast_tennis_guest_vote(?,?,?,?,?::uuid) AS status").bind(game.id,ballot.day,ballot.browser,ballot.network,intent):db.prepare("SELECT bgr_cast_guest_vote(?,?,?,?) AS status").bind(game.id,ballot.day,ballot.browser,ballot.network)).first<string>("status");
 if(result!=="accepted"&&result!=="already")return go("/vote/"+encodeURIComponent(slug)+"?vote="+(result==="unavailable"?"unavailable":"retry"));
 return go("/vote/"+encodeURIComponent(slug)+"?vote="+result);
}
