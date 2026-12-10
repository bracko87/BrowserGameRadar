import test from "node:test";
import assert from "node:assert/strict";
import {postgresApplicationSql as convert} from "../server/postgres-application-sql.mjs";
import {createPostgresDatabase,compileSql} from "../server/postgres-d1.mjs";
import {listGames,rankedGames,homepageGames,profileDetails} from "../src/catalog.ts";

test("UTC date translations preserve text dates",()=>{
 const sql=convert("SELECT date('now'),date('now','-6 days'),date('now','start of month'),date('now','start of year'),strftime('%Y-%m-%dT%H:%M:%fZ','now')");
 assert.match(sql,/CURRENT_TIMESTAMP AT TIME ZONE 'UTC'/);
 assert.match(sql,/interval '-6 days'/);
 assert.match(sql,/date_trunc\('month'/);
 assert.match(sql,/date_trunc\('year'/);
 assert.match(sql,/bgr_utc_now\(\)/);
});
test("search and reviewed conflict clauses translate",()=>{
 assert.equal(convert("SELECT instr(lower(title),lower(?)) FROM games"),"SELECT strpos(lower(title),lower(?)) FROM games");
 assert.match(convert("INSERT OR IGNORE INTO daily_visitors(visit_day,visitor_key) VALUES(date('now'),?)"),/^INSERT INTO daily_visitors.*ON CONFLICT DO NOTHING$/);
 assert.throws(()=>convert("INSERT OR IGNORE INTO accounts(id) VALUES (?)"),/Unconverted/);
 assert.throws(()=>convert("SELECT datetime('now')"),/Unconverted/);
});
test("optional translation preserves separate parameter binding",async()=>{
 const calls=[];const pool={query:async(sql,values)=>{calls.push({sql,values});return {rows:[],fields:[],command:"SELECT",rowCount:0}},connect:async()=>{}};
 const db=createPostgresDatabase(pool,{translateSql:convert});
 await db.prepare("SELECT instr(lower(title),lower(?1)) FROM games WHERE slug=?2").bind("a' ? --","sample").all();
 assert.deepEqual(calls,[{sql:"SELECT strpos(lower(title),lower($1)) FROM games WHERE slug=$2",values:["a' ? --","sample"]}]);
});
test("all catalogue scopes and ranking periods compile with correct bind counts",async()=>{
 let count=0;const day=new Date().toISOString().slice(0,10);
 const fake={prepare(sql){const stmt={values:[],bind(...v){this.values=v;return this},async all(){const compiled=compileSql(convert(sql));assert.equal(compiled.parameterCount,this.values.length);count++;return {results:[{id:"fixture",slug:"fixture",title:"Fixture",selected_on:day}]}},async first(){return (await this.all()).results[0]},async run(){throw Error("Unexpected write during read-only capture")}};return stmt;},async batch(stmts){return Promise.all(stmts.map(s=>s.all()))}};
 const filters={query:"tennis",category:"",language:"",platform:"browser",status:"",release:"",page:1,sort:"name",view:"grid"};
 for(const scope of ["all","recent","released","upcoming","coming-soon"])await listGames(fake,false,filters,scope);
 for(const period of ["daily","weekly","monthly","annual","all-time","category","winners"])await rankedGames(fake,false,false,5,0,period,"sports");
 await homepageGames(fake,false,"",false);
 await profileDetails(fake,false,{id:"fixture"});
 assert.equal(count,23);
});
