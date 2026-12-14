// Explicit development-only run, with the same endpoint pinning as local startup.
import pg from "pg";
import {connectionFromClipboard} from "./neon-import-d1.mjs";
import {createPostgresDatabase} from "../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../server/postgres-application-sql.mjs";
import {releaseDueGames} from "../src/automatic-releases.ts";
const config=await connectionFromClipboard();
const pool=new pg.Pool({...config,max:1,statement_timeout:15000});
try{
 const db=createPostgresDatabase(pool,{translateSql:postgresApplicationSql});
 const result=await releaseDueGames(db);
 console.log("Development-only automatic release check complete.",result.meta?.changes??"");
}finally{await pool.end();}
