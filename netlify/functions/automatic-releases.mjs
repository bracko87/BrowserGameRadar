import {productionNeonPool} from "../../server/netlify-neon.mjs";
import {createPostgresDatabase} from "../../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../../server/postgres-application-sql.mjs";
import {releaseDueGames} from "../../src/automatic-releases.ts";
import {runScheduledReleases} from "../../server/scheduled-releases.mjs";
export default async function(_request,context){
 return runScheduledReleases({env:process.env,published:context?.deploy?.published===true,release:async(now)=>{
  const db=createPostgresDatabase(productionNeonPool(process.env),{translateSql:postgresApplicationSql});
  await releaseDueGames(db,now);
 }});
}
export const config={schedule:"0 * * * *"};
