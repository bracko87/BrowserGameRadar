// Aggregate homepage requests only. No cookie, IP, fingerprint or personal identifier.
export type HomepageActivity={visits_today:number;visits_total:number;votes_today:number;votes_total:number;points_today:number;points_total:number};
export async function recordHomepageVisit(db:D1Database){
 await db.prepare("INSERT INTO homepage_visit_daily(visit_day,visits) VALUES(date('now'),1) ON CONFLICT(visit_day) DO UPDATE SET visits=homepage_visit_daily.visits+1").run();
}
export async function homepageActivity(db:D1Database,demo=false):Promise<HomepageActivity>{
 const r=await db.prepare("SELECT (SELECT coalesce(sum(visits),0) FROM homepage_visit_daily WHERE visit_day=date('now')) AS visits_today,(SELECT coalesce(sum(visits),0) FROM homepage_visit_daily WHERE visit_day<=date('now')) AS visits_total,(SELECT count(*) FROM game_vote_events WHERE demo_only=?1 AND vote_day=date('now')) AS votes_today,(SELECT coalesce(sum(total_votes),0) FROM game_vote_totals WHERE demo_only=?1) AS votes_total,(SELECT coalesce(sum(points),0) FROM platform_point_daily WHERE award_day=date('now')) AS points_today,(SELECT coalesce(sum(points),0) FROM platform_point_daily WHERE award_day<=date('now')) AS points_total").bind(demo?1:0).first<HomepageActivity>();
 if(!r)throw Error("Homepage statistics unavailable");
 return r;
}
