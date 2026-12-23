import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const bundle=await build({entryPoints:["src/catalog.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
const {listGames,catalogFilters,profileDetails}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const filters=(q="")=>catalogFilters(new URLSearchParams(q));
function fixture(){
 const state={queries:0,fail:false};
 const db={prepare(){return {bind(){return this},async all(){state.queries++;if(state.fail)throw Error("synthetic failure");return {results:[]}}}},async batch(statements){return Promise.all(statements.map(s=>s.all()))}};
 return {db,state};
}
for(const n of [100,500,1000,5000]){
 test("warm instance: "+n+" catalogue and profile requests",async()=>{
  const {db,state}=fixture();
  await Promise.all(Array.from({length:n},()=>listGames(db,false,filters(),"all")));
  assert.equal(state.queries,1);
  await Promise.all(Array.from({length:n},()=>profileDetails(db,false,{id:"game"})));
  assert.equal(state.queries,5);
  console.log("Requests per route:",n,"uncached queries:",5*n,"cached queries:",state.queries);
 });
}
test("filters, preview, scope, sort and database isolation",async()=>{
 const {db,state}=fixture();
 await listGames(db,false,filters(),"all");
 await listGames(db,false,filters("view=list"),"all");
 assert.equal(state.queries,1);
 for(const q of ["q=test","category=strategy","language=en","page=2","status=Beta","release=2027-01"]){
  await listGames(db,false,filters(q),"all");
  await listGames(db,false,filters(q),"all");
 }
 assert.equal(state.queries,13);
 await listGames(db,true,filters(),"all");
 await listGames(db,true,filters(),"all");
 await listGames(db,false,filters("sort=name"),"all");
 await listGames(db,false,filters(),"released");
 assert.equal(state.queries,17);
 const other=fixture();await listGames(other.db,false,filters(),"all");assert.equal(other.state.queries,1);
});
test("expiry, failed load recovery, profile preview and bounded eviction",async(t)=>{
 t.mock.method(Date,"now",()=>100000);
 const {db,state}=fixture();
 state.fail=true;await assert.rejects(listGames(db,false,filters(),"all"));
 state.fail=false;await listGames(db,false,filters(),"all");assert.equal(state.queries,2);
 Date.now.mock.mockImplementation(()=>160001);
 await listGames(db,false,filters(),"all");assert.equal(state.queries,3);
 await profileDetails(db,true,{id:"game"});await profileDetails(db,true,{id:"game"});assert.equal(state.queries,11);
 for(let i=0;i<101;i++)await profileDetails(db,false,{id:String(i)});
 const before=state.queries;
 await profileDetails(db,false,{id:"0"});assert.equal(state.queries,before+4);
});
