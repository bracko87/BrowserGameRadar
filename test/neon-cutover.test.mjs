import test from "node:test";
import assert from "node:assert/strict";
import {validateConnection} from "../scripts/neon-import-d1.mjs";
import maintenance from "../scripts/d1-cutover-maintenance.mjs";
const dev="ep-flat-cake-bh4l03wk.c-10.eu-central-1.aws.neon.tech";
const prod="ep-square-hall-bhib0clw.c-10.eu-central-1.aws.neon.tech";
const uri=host=>"postgresql://test:synthetic@"+host+"/neondb?sslmode=disable";
test("snapshot importer defaults to isolated development, explicit production pins direct endpoint",()=>{
 assert.equal(validateConnection(uri(dev)).host,dev);
 assert.equal(validateConnection(uri(prod),"production").host,prod);
 assert.equal(validateConnection(uri(prod.replace(".c-10","-pooler.c-10")),"production").host,prod);
 assert.equal(validateConnection(uri(prod),"production").ssl.rejectUnauthorized,true);
 assert.throws(()=>validateConnection(uri(prod)),/Connection refused/);
 assert.throws(()=>validateConnection(uri(dev),"production"),/Connection refused/);
 assert.throws(()=>validateConnection(uri(prod+".evil.invalid"),"production"),/Connection refused/);
 assert.throws(()=>validateConnection(uri(prod).replace("/neondb","/other"),"production"));
 assert.throws(()=>validateConnection(uri(prod).replace(":synthetic@",":****@"),"production"));
});
test("maintenance serves explicit freeze marker for any method and no scheduled writes",async()=>{
 for(const method of ["GET","POST","HEAD"]){
  const res=maintenance.fetch(new Request("https://api.browsergameradar.com/game/vote",{method}));
  assert.equal(res.status,503);assert.equal(res.headers.get("x-bgr-cutover"),"d1-frozen-v1");
  assert.equal(res.headers.get("cache-control"),"no-store");
 }
 await maintenance.scheduled();
});
