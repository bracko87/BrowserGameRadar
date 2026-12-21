import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
async function load(path){
 const bundle=await build({entryPoints:[path],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
 return import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
}
const {advertisingMedia}=await load("src/advertising-media.ts");
const {reviewMedia}=await load("src/review-admin.ts");
function fixture(){
 const state={allowed:true,data:[1,2,3],calls:[]};
 const db={prepare(sql){return {bind(...args){return {async first(){state.calls.push({sql,args});if(!state.allowed)return null;return sql.includes("AS byte_length")?{mime:"image/png",byte_length:state.data.length}:{mime:"image/png",data:state.data};}};}};}};
 return {db,state};
}
for(const [name,read] of [["advertising",(db)=>advertisingMedia(db,"test",null,false)],["published",(db)=>reviewMedia(db,"test",true)]]){
 test(name+" cache avoids binary retrieval and rechecks access",async()=>{
  const {db,state}=fixture();
  assert.deepEqual([...new Uint8Array(await (await read(db)).arrayBuffer())],[1,2,3]);
  assert.deepEqual([...new Uint8Array(await (await read(db)).arrayBuffer())],[1,2,3]);
  assert.match(state.calls[0].sql,/SELECT m.mime,m.data/);
  assert.match(state.calls[1].sql,/length\(m.data\) AS byte_length/);
  state.allowed=false;assert.equal((await read(db)).status,404);
  state.allowed=true;state.data=[4,5,6,7];
  assert.deepEqual([...new Uint8Array(await (await read(db)).arrayBuffer())],[4,5,6,7]);
 });
}
test("advertising HEAD retrieves length only",async()=>{
 const {db,state}=fixture();
 const r=await advertisingMedia(db,"test",null,false,true);
 assert.equal(r.headers.get("content-length"),"3");
 assert.equal((await r.arrayBuffer()).byteLength,0);
 assert.match(state.calls[0].sql,/length\(m.data\) AS byte_length/);
});

test("expired media cache retrieves fresh bytes even when length is unchanged",async(t)=>{
 t.mock.method(Date,"now",()=>100000);
 const {db,state}=fixture();
 await advertisingMedia(db,"test",null,false);
 await reviewMedia(db,"test",true);
 state.data=[7,8,9];
 Date.now.mock.mockImplementation(()=>160001);
 for(const read of [()=>advertisingMedia(db,"test",null,false),()=>reviewMedia(db,"test",true)]){
  assert.deepEqual([...new Uint8Array(await (await read()).arrayBuffer())],[7,8,9]);
 }
});
