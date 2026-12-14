// Netlify scheduled function only: not a public HTTP route.
import {productionNeonPool} from "../../server/netlify-neon.mjs";
import {createPostgresDatabase} from "../../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../../server/postgres-application-sql.mjs";
import {releaseDueGames} from "../../src/automatic-releases.ts";
import {awardPlatformPoints} from "../../src/platform-points.ts";
import {runDailyPoints} from "../../server/daily-points.mjs";
export default async function(_request,context){
 return runDailyPoints({env:process.env,published:context?.deploy?.published===true,award:async(now)=>{
  const db=createPostgresDatabase(productionNeonPool(process.env),{translateSql:postgresApplicationSql});
  try{await releaseDueGames(db,now);}catch(error){console.error("Automatic release check failed before daily points",String(error.code??error.name??"error").replace(/[^a-zA-Z0-9_-]/g,""));}
  await awardPlatformPoints(db,now);
  await db.prepare("DELETE FROM guest_vote_daily_keys WHERE vote_day<date('now')").run();
  await db.prepare("SELECT bgr_ad_expire_unpaid() AS expired").first();
 }});
}
export const config={schedule:"5 0 * * *"};
