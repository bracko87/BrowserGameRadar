import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {validReleaseDate,requestedSchedule,releaseDueGames} from "../src/automatic-releases.ts";
import {runScheduledReleases} from "../server/scheduled-releases.mjs";
test("strict dates, opt-in and cancellation",()=>{
 assert.equal(validReleaseDate("2027-02-29"),false);
 assert.equal(validReleaseDate("2028-02-29"),true);
 assert.equal(validReleaseDate("2027-13-01"),false);
 const f=new URLSearchParams({auto_release_date:"2027-01-01"});
 assert.equal(requestedSchedule(f,"Coming Soon",true),"2027-01-01");
 assert.equal(requestedSchedule(f,"Coming Soon",false),"");
 assert.equal(requestedSchedule(f,"Released",true),"");
 assert.equal(requestedSchedule(new URLSearchParams({auto_release_date:""}),"Coming Soon",true,"2027-01-01"),"");
});
test("migration protects old games; releases only due approved verified opted-in games, once",async()=>{
 const sql=new DatabaseSync(":memory:");
 sql.exec("CREATE TABLE public_game_details(game_id TEXT PRIMARY KEY,development_status TEXT,upcoming INTEGER,release_period TEXT,planned_release_date TEXT,listing_status TEXT,published_at TEXT,website_verification_status TEXT,official_url TEXT)");
 const insert=sql.prepare("INSERT INTO public_game_details VALUES (?,?,?,?,?,?,?,?,?)");
 for(const [id,status,listing,verification,url,published] of [
 ["legacy","Coming Soon","published","verified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["due","Coming Soon","published","verified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["future","Beta","published","verified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["pending","Coming Soon","draft","verified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["unverified","Coming Soon","published","unverified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["no-link","Coming Soon","published","verified",null,"2026-12-01T00:00:00.000Z"],
 ["cancelled","Coming Soon","published","verified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["released","Released","published","verified","https://example.com","2026-12-01T00:00:00.000Z"],
 ["hidden","Coming Soon","published","verified","https://example.com","2027-02-01T00:00:00.000Z"]])insert.run(id,status,status==="Released"?0:1,"2027-01-01","2027-01-01",listing,published,verification,url);
 sql.exec(readFileSync(new URL("../migrations/0029_automatic_releases.sql",import.meta.url),"utf8"));
 sql.exec("UPDATE public_game_details SET auto_release_eligible=1,auto_release_date='2027-01-01' WHERE game_id<>'legacy'; UPDATE public_game_details SET auto_release_date='2027-02-01' WHERE game_id='future'; UPDATE public_game_details SET auto_release_date=NULL WHERE game_id='cancelled';");
 const db={prepare(q){return {bind(...v){return {async run(){return sql.prepare(q).run(...v);}};}};}};
 const now=Date.parse("2027-01-01T00:00:00Z");
 assert.equal((await releaseDueGames(db,now-1)).changes,0);
 assert.equal((await releaseDueGames(db,now)).changes,1);
 assert.equal((await releaseDueGames(db,now)).changes,0);
 const due=sql.prepare("SELECT * FROM public_game_details WHERE game_id='due'").get();
 assert.equal(due.development_status,"Released");assert.equal(due.upcoming,0);assert.equal(due.auto_release_date,null);assert.equal(due.auto_released_on,"2027-01-01");assert.equal(due.release_period,"2027-01-01");
 assert.equal(sql.prepare("SELECT count(*) AS n FROM public_game_details WHERE development_status='Released'").get().n,2);
 assert.equal(sql.prepare("SELECT auto_release_eligible FROM public_game_details WHERE game_id='legacy'").get().auto_release_eligible,0);
 sql.close();
});
test("scheduled function refuses unpublished previews and reports failure",async()=>{
 let calls=0;const release=async()=>{calls++};
 assert.equal((await runScheduledReleases({env:{},published:true,release})).status,204);
 assert.equal((await runScheduledReleases({env:{BGR_NEON_CUTOVER:"approved"},published:false,release})).status,204);
 assert.equal(calls,0);
 assert.equal((await runScheduledReleases({env:{BGR_NEON_CUTOVER:"approved"},published:true,release})).status,204);
 assert.equal(calls,1);
});
