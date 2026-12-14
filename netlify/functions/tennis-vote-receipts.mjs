// Independent receipt delivery. No vote creation, no ranking or traffic writes.
import {productionNeonPool} from "../../server/netlify-neon.mjs";
import {createPostgresDatabase} from "../../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../../server/postgres-application-sql.mjs";
import {deliverTennisReceipts,tennisReceiptsEnabled} from "../../src/tennis-vote-receipts.ts";
export default async function(_request,context){
 if(context?.deploy?.published!==true||process.env.BGR_NEON_CUTOVER!=="approved"||!tennisReceiptsEnabled(process.env))return new Response(null,{status:204});
 try{
  const db=createPostgresDatabase(productionNeonPool(process.env),{translateSql:postgresApplicationSql});
  await deliverTennisReceipts(db,process.env);
  return new Response(null,{status:204});
 }catch{return new Response(null,{status:503});}
}
export const config={schedule:"* * * * *"};
