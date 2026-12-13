import test from "node:test";
import assert from "node:assert/strict";
import {postgresApplicationSql as convert} from "../server/postgres-application-sql.mjs";
import {createPostgresDatabase,compileSql} from "../server/postgres-d1.mjs";
import {listGames,rankedGames,homepageGames,profileDetails,gameRankingScore} from "../src/catalog.ts";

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

test("monitoring, advertising and Monday UTC quotas",()=>{
 assert.match(convert("SELECT date(day,'-1 day'),date(?,'+30 days')"),/CAST\(day AS date\) - interval '1 day'/);
 assert.match(convert("SELECT date('now','-'||((CAST(strftime('%w','now') AS INTEGER)+6)%7)||' days')"),/date_trunc\('week'/);
 assert.equal(compileSql(convert("SELECT date(?,'+30 days')")).parameterCount,1);
});
test("guarded period cast does not corrupt SQL suffix",()=>{
 const sql=convert("DELETE FROM community_limits WHERE scope='google-start' AND CAST(period AS INTEGER)<?");
 assert.match(sql,/\^\[0-9\]\{1,18\}\$/);
 assert.equal(compileSql(sql).parameterCount,1);
 assert.match(sql,/END\)<\?$/);
});
test("JSON array filtering and platform names",()=>{
 assert.match(convert("SELECT value FROM json_each(o.types)"),/jsonb_array_elements_text/);
 assert.match(convert("SELECT value FROM json_each(CASE WHEN json_valid(d.media_links_json) THEN d.media_links_json ELSE '{}' END,'$.screenshots')"),/jsonb_array_elements_text/);
 assert.match(convert("SELECT group_concat(p.name,', ')"),/string_agg/);
 assert.throws(()=>convert("SELECT group_concat(unknown)"),/Unconverted/);
});

test("single game public score uses the same votes view and daily point cutoff as all-time ranking",async()=>{
 const calls=[];const fake={prepare(sql){const stmt={bind(...values){calls.push({sql:compileSql(convert(sql)),values});return this},async first(){return {total_votes:4,platform_points:7,ranking_score:11}},async all(){return {results:[]}}};return stmt;}};
 assert.deepEqual(await gameRankingScore(fake,"fixture"),{total_votes:4,platform_points:7,ranking_score:11});
 await rankedGames(fake,false,false);
 const [single,ranking]=calls;
 assert.equal(single.sql.parameterCount,2);
 assert.deepEqual(single.values,[0,"fixture"]);
 const scoreSql=single.sql.text,rankingSql=ranking.sql.text;
 assert.match(scoreSql,/bgr_public_vote_totals/);
 assert.match(scoreSql,/award_day<=to_char\(CURRENT_TIMESTAMP AT TIME ZONE 'UTC'/);
 assert.equal(scoreSql.split(" SELECT total_votes,platform_points,ranking_score FROM scores WHERE")[0].trim(),rankingSql.split(/\s+SELECT v.total_votes/)[0].trim());
 const empty={prepare(){return {bind(){return this},async first(){return null}}}};
 assert.deepEqual(await gameRankingScore(empty,"empty"),{total_votes:0,platform_points:0,ranking_score:0});
});

test("aggregate homepage counters compile and votes include guest ballot views",async()=>{
 const {homepageActivity,recordHomepageVisit}=await import("../src/homepage-activity.ts");
 const calls=[];const row={visits_today:2,visits_total:9,votes_today:1,votes_total:3,points_today:2,points_total:7};
 const fake={prepare(sql){const stmt={bind(...values){calls.push({sql:compileSql(convert(sql)),values});return this},async first(){return row},async run(){calls.push({sql:compileSql(convert(sql)),values:[]});return {meta:{changes:1}}}};return stmt}};
 await recordHomepageVisit(fake);await recordHomepageVisit(fake);
 assert.deepEqual(await homepageActivity(fake),row);
 assert.match(calls[0].sql.text,/ON CONFLICT\(visit_day\) DO UPDATE SET visits=homepage_visit_daily.visits\+1/);
 assert.equal(calls[1].sql.text,calls[0].sql.text);
 assert.match(calls[2].sql.text,/bgr_public_vote_events/);assert.match(calls[2].sql.text,/bgr_public_vote_totals/);assert.equal(calls[2].sql.parameterCount,1);
});
