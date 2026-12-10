import test from "node:test";
import assert from "node:assert/strict";
import {compileSql,createPostgresDatabase} from "../server/postgres-d1.mjs";

test("anonymous and repeated numbered placeholders",()=>{
 assert.deepEqual(compileSql("SELECT ?1, ?, ?1, ?3"),{text:"SELECT $1, $2, $1, $3",parameterCount:3});
 assert.deepEqual(compileSql("SELECT ?2, ?1"),{text:"SELECT $2, $1",parameterCount:2});
});
test("quoted text, identifiers and comments do not create binds",()=>{
 const sql="SELECT '?', 'it''s ?', \"?\", $$?;$$, $tag$?$tag$, ? /* outer /* ? */ ? */ -- ?\n";
 assert.equal(compileSql(sql).text,sql.replace(", ? /*",", $1 /*"));
 assert.equal(compileSql(sql).parameterCount,1);
});
test("invalid or ambiguous SQL is rejected",()=>{
 for(const sql of ["","SELECT ?2","SELECT ?0","SELECT ?65536","SELECT $1","SELECT 'oops","SELECT /* broken","SELECT $$broken","SELECT 1; SELECT 2"])assert.throws(()=>compileSql(sql));
});
function fixture({failAt="",rollbackFails=false}={}){
 const calls=[];let releases=[];
 const query=async(sql,values)=>{
  calls.push({sql,values});
  if(sql===failAt||rollbackFails&&sql==="ROLLBACK")throw Error("simulated failure");
  if(sql.startsWith("SELECT"))return {command:"SELECT",rowCount:1,fields:[{name:"n",dataTypeID:20},{name:"label",dataTypeID:25}],rows:[{n:"12",label:"42"}]};
  return {command:sql.startsWith("INSERT")?"INSERT":"UPDATE",rowCount:sql==="INSERT NOTHING"?0:1,fields:[],rows:[]};
 };
 const pool={query,connect:async()=>({query,release:destroy=>releases.push(destroy)})};
 return {db:createPostgresDatabase(pool),pool,calls,releases};
}
test("bind values remain separate; statements are reusable",async()=>{
 const {db,calls}=fixture();const p=db.prepare("SELECT ?1, ?1");
 const a=p.bind("x' OR 1=1 --"),b=p.bind("other");
 assert.deepEqual(await a.first(),{n:12,label:"42"});
 assert.equal(await b.first("n"),12);
 assert.deepEqual(calls.map(x=>x.values),[["x' OR 1=1 --"],["other"]]);
 assert.equal(calls[0].sql,"SELECT $1, $1");
 await assert.rejects(p.run(),/unbound/);
 assert.throws(()=>p.bind(1,2),/count mismatch/);
});
test("result metadata distinguishes actual writes and reads",async()=>{
 const {db}=fixture();
 assert.equal((await db.prepare("INSERT NOTHING").run()).meta.changes,0);
 assert.equal((await db.prepare("UPDATE item SET x=1").run()).meta.changes,1);
 const result=await db.prepare("SELECT 1").all();
 assert.equal(result.success,true);assert.equal(result.meta.changes,0);assert.equal(result.meta.rows_read,1);
 assert.deepEqual(await db.prepare("SELECT 1").raw({columnNames:true}),[["n","label"],[12,"42"]]);
});
test("empty results and invalid column names",async()=>{
 const pool={connect:async()=>{},query:async()=>({command:"SELECT",rowCount:0,fields:[],rows:[]})};
 assert.equal(await createPostgresDatabase(pool).prepare("SELECT 1").first(),null);
 await assert.rejects(fixture().db.prepare("SELECT 1").first("absent"),/does not exist/);
});
test("binary values and unsafe integers",async()=>{
 const calls=[];const pool={connect:async()=>{},query:async(sql,values)=>{calls.push(values);return {command:"SELECT",rowCount:1,fields:[{name:"data",dataTypeID:17}],rows:[{data:Buffer.from([0,255,1])}]};}};
 const db=createPostgresDatabase(pool);const blob=new Uint8Array([0,255,1]);
 assert.deepEqual(await db.prepare("SELECT ?").bind(blob).first("data"),[0,255,1]);
 assert.deepEqual([...calls[0][0]],[0,255,1]);
 assert.throws(()=>db.prepare("SELECT ?").bind(Number.MAX_SAFE_INTEGER+1));
 assert.throws(()=>db.prepare("SELECT ?").bind(undefined));
});
test("batch uses a single connection, preserves order and commits",async()=>{
 const {db,calls,releases}=fixture();
 const r=await db.batch([db.prepare("INSERT example VALUES (?)").bind(1),db.prepare("SELECT ?").bind(2)]);
 assert.deepEqual(calls.map(c=>c.sql),["BEGIN","INSERT example VALUES ($1)","SELECT $1","COMMIT"]);
 assert.equal(r[0].meta.changes,1);assert.deepEqual(releases,[false]);
});
test("failed batch rolls back and releases",async()=>{
 const {db,calls,releases}=fixture({failAt:"UPDATE broken"});
 await assert.rejects(db.batch([db.prepare("INSERT example"),db.prepare("UPDATE broken")]),/simulated failure/);
 assert.deepEqual(calls.map(c=>c.sql),["BEGIN","INSERT example","UPDATE broken","ROLLBACK"]);
 assert.deepEqual(releases,[false]);
});
test("rollback failure destroys connection; foreign statements rejected",async()=>{
 const {db,calls,releases}=fixture({failAt:"UPDATE broken",rollbackFails:true});
 await assert.rejects(db.batch([fixture().db.prepare("SELECT 1")]),/another database/);
 assert.equal(calls.length,0);
 await assert.rejects(db.batch([db.prepare("UPDATE broken")]),/simulated failure/);
 assert.deepEqual(releases,[true]);
});
