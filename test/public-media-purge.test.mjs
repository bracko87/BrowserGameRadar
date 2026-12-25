import test from "node:test";
import assert from "node:assert/strict";
import {recoverPublicMediaPurges} from "../server/public-media-purge.mjs";
const now=new Date("2026-12-25T12:00:00Z");
const tag="bgr-review-media-1551f4f1-6587-485b-b099-529f947790fe";
function fake(rows){const calls=[];return {calls,async query(sql,args){calls.push({sql,args});return {rows:sql.startsWith("SELECT")?rows:[]};}};}
test("empty recovery queue makes no purge calls",async()=>{
 const pool=fake([]);assert.deepEqual(await recoverPublicMediaPurges(pool,()=>assert.fail("unexpected purge"),{now}),{processed:0,failed:0});assert.equal(pool.calls.length,1);
});
test("successful recovery deduplicates tags and deletes only selected rows",async()=>{
 const pool=fake([{id:"a",cache_tag:tag,attempts:0},{id:"b",cache_tag:tag,attempts:1}]);
 assert.deepEqual(await recoverPublicMediaPurges(pool,async tags=>assert.deepEqual(tags,[tag]),{now}),{processed:2,failed:0});
 assert.match(pool.calls[1].sql,/^DELETE/);assert.deepEqual(pool.calls[1].args,[["a","b"]]);
});
test("failed recovery preserves rows and increases bounded retry delays",async()=>{
 const pool=fake([{id:"a",cache_tag:tag,attempts:0},{id:"b",cache_tag:tag,attempts:99}]);
 assert.deepEqual(await recoverPublicMediaPurges(pool,async()=>{throw Error("synthetic");},{now}),{processed:0,failed:2});
 assert.deepEqual(pool.calls[1].args,["2026-12-25T12:01:00.000Z","a",0]);
 assert.deepEqual(pool.calls[2].args,["2026-12-25T13:00:00.000Z","b",99]);
 assert.ok(pool.calls.every(c=>!c.sql.startsWith("DELETE")));
});
test("invalid tag never reaches purge provider",async()=>{
 const pool=fake([{id:"a",cache_tag:"invalid",attempts:0}]);
 assert.deepEqual(await recoverPublicMediaPurges(pool,()=>assert.fail("unexpected purge"),{now}),{processed:0,failed:1});
 assert.match(pool.calls[1].sql,/^UPDATE/);
});
