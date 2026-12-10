// Real read-only PostgreSQL test using the shared catalogue functions.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {connectionFromClipboard} from "./neon-import-d1.mjs";
import {createPostgresDatabase} from "../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../server/postgres-application-sql.mjs";
import {catalogFilters,listCategories,listGames,listLanguages,getGame,profileDetails,rankedGames,homepageHousePromotions} from "../src/catalog.ts";
const require=createRequire(resolve(".wrangler/neon-import/package.json"));
const {Client}=require("pg");
let client,connected=false,stage="connect";
try{
 const config=await connectionFromClipboard();
 client=new Client({...config,statement_timeout:20000});await client.connect();connected=true;
 await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
 const mode=await client.query("SHOW default_transaction_read_only");
 assert.equal(mode.rows[0].default_transaction_read_only,"on");
 const db=createPostgresDatabase({query:(...args)=>client.query(...args),connect:async()=>({query:(...args)=>client.query(...args),release(){}})},{translateSql:postgresApplicationSql});
 stage="catalogue";
 const base=catalogFilters(new URLSearchParams("sort=name"));
 const all=await listGames(db,false,base,"all");assert.ok(all.games.length>0);
 for(const scope of ["recent","released","upcoming","coming-soon"])await listGames(db,false,base,scope);
 const search=await listGames(db,false,catalogFilters(new URLSearchParams("q=tennis&platform=browser&sort=name")),"all");
 assert.ok(search.games.length>0);
 assert.ok((await listCategories(db)).results.length>0);await listLanguages(db,false);
 const game=await getGame(db,false,all.games[0].slug);assert.equal(game.id,all.games[0].id);
 await profileDetails(db,false,game);await homepageHousePromotions(db,false);
 console.log("PASS: catalogue, search, categories, game profiles and house promotions");
 stage="rankings";
 for(const period of ["daily","weekly","monthly","annual","all-time","category","winners"]){
  const ranked=await rankedGames(db,false,false,100,0,period,"sports");
  for(const item of ranked){
   assert.equal(typeof item.total_votes,"number");
   assert.equal(typeof item.platform_points,"number");
   assert.equal(item.ranking_score,item.total_votes+item.platform_points);
  }
  console.log("PASS: "+period+" ranking ("+ranked.length+" entries)");
 }
 stage="date and JSON compatibility";
 const example=await db.prepare("SELECT date('now','start of month') AS month, date(?,'+30 days') AS ends, instr(lower(?),lower(?)) AS found").bind("2026-01-01","Tennis Legacy","tennis").first();
 assert.match(example.month,/^\d{4}-\d{2}-01$/);assert.equal(example.ends,"2026-01-31");assert.equal(example.found,1);
 console.log("PASS: UTC month, advertising date and keyword matching");
 console.log("APPLICATION SQL SMOKE PASS – read-only development database.");
}catch(e){
 console.error("APPLICATION SQL SMOKE FAILED at "+stage+" ("+String(e.code??e.name??"error").replace(/[^a-zA-Z0-9_-]/g,"")+")");process.exitCode=1;
}finally{if(connected)await client.end();}
