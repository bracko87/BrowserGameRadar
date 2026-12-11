import test from "node:test";
import assert from "node:assert/strict";
import {runDailyPoints} from "../server/daily-points.mjs";
import {awardPlatformPoints,platformPointsCron} from "../src/platform-points.ts";
import {assertMigrationReleaseBlocked} from "../scripts/release-production.mjs";
const env={BGR_NEON_CUTOVER:"approved",BGR_NEON_DAILY_POINTS:"enabled"};
const now=Date.parse("2026-12-11T00:05:00Z");
test("daily scheduler is gated by cutover, explicit activation and published deploy",async()=>{
 let calls=0;const award=async()=>{calls++};
 for(const options of [{env:{}},{env:{BGR_NEON_CUTOVER:"approved"}},{env:{BGR_NEON_DAILY_POINTS:"enabled"}},{published:false},{published:undefined}]){
  const r=await runDailyPoints({env,published:true,now,award,...options});assert.equal(r.status,204);
 }
 assert.equal(calls,0);
});
test("daily scheduler preserves 00:05 UTC and rejects late or invalid runs",async()=>{
 assert.equal(platformPointsCron,"5 0 * * *");
 const calls=[];const award=async(t)=>calls.push(t);
 for(const stamp of ["2026-12-11T00:04:59Z","2026-12-11T01:00:00Z","2026-12-11T23:59:59Z"])assert.equal((await runDailyPoints({env,published:true,now:Date.parse(stamp),award})).status,204);
 assert.equal((await runDailyPoints({env,published:true,now:NaN,award})).status,400);
 assert.equal((await runDailyPoints({env,published:true,now,award})).status,204);
 assert.deepEqual(calls,[now]);
});
test("shared daily award uses current UTC date and duplicate-safe insert, skips past and future",async()=>{
 const calls=[];const db={prepare(sql){return {bind(day){return {async run(){calls.push({sql,day})}}}}}};
 const t=Date.now();
 await awardPlatformPoints(db,t-86400000);await awardPlatformPoints(db,t+86400000);
 assert.equal(calls.length,0);
 await awardPlatformPoints(db,t);await awardPlatformPoints(db,t);
 assert.equal(calls.length,2);
 for(const c of calls){assert.equal(c.day,new Date(t).toISOString().slice(0,10));assert.match(c.sql,/ON CONFLICT\(award_day\) DO NOTHING/);}
});
test("scheduler returns failure without logging raw provider error",async()=>{
 const result=await runDailyPoints({env,published:true,now,award:async()=>{throw Object.assign(Error("sensitive provider details"),{code:"TEST_FAILURE"})}});
 assert.equal(result.status,503);assert.equal(await result.text(),"");
});
test("legacy release is blocked before any production operation",()=>assert.throws(()=>assertMigrationReleaseBlocked(),/disabled during Neon migration/));
