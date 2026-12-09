// The platform awards these points by chance, not by player activity.
export const platformPointsCron="5 0 * * *";
export async function awardPlatformPoints(db:D1Database,scheduledTime:number){
 const scheduled=new Date(scheduledTime);
 if(!Number.isFinite(scheduled.getTime()))throw new Error("Invalid scheduled time");
 const day=scheduled.toISOString().slice(0,10);
 // No historical catch-up using current catalogue state, and no future awards.
 if(day!==new Date().toISOString().slice(0,10))return;
 // A duplicate invocation does not fire the AFTER INSERT trigger again.
 await db.prepare("INSERT INTO platform_point_runs(award_day) VALUES (?) ON CONFLICT(award_day) DO NOTHING").bind(day).run();
}
export async function gamePlatformPoints(db:D1Database,gameId:string){
 const row=await db.prepare("SELECT coalesce(sum(points),0) AS total FROM platform_point_daily WHERE game_id=?").bind(gameId).first<{total:number}>();
 return row?.total??0;
}
