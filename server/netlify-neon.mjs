// Netlify-only entry: lazy import from site.mjs. Never use development data here.
import pg from "pg";
import {backendFetch} from "../src/netlify-backend.ts";
import {neonConnectionConfig,createNeonUpstream} from "./neon-runtime.mjs";
let upstream,pool;
export function productionNeonPool(env){
 if(env.BGR_NEON_CUTOVER!=="approved")throw Error("Neon production cutover has not been approved");
 const connection=neonConnectionConfig(env.BGR_NEON_DATABASE_URL,"production");
 if(!pool){
  pool=new pg.Pool({...connection,max:3,idleTimeoutMillis:10000,statement_timeout:18000,query_timeout:22000});
  pool.on("error",error=>console.error("Neon idle connection error",String(error.code??"connection").replace(/[^a-zA-Z0-9_-]/g,"")));
 }
 return pool;
}
export function productionNeonUpstream(env){
 const pool=productionNeonPool(env);
 if(!upstream)upstream=createNeonUpstream({pool,env,backendFetch});
 return upstream;
}
