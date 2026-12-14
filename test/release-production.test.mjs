import test from "node:test";
import assert from "node:assert/strict";
import {selectSite,matchesRelease} from "../scripts/release-production.mjs";
const site={name:"browsergameradar",custom_domain:"www.browsergameradar.com",id:"11111111-2222-4333-8444-555555555555",git_provider:"github",build_settings:{stop_builds:true}};
test("release targets only existing canonical site and stops on automatic builds or locked publishing",()=>{
 assert.equal(selectSite([site]),site.id);
 assert.throws(()=>selectSite([{...site,custom_domain:"other.invalid"}]));
 assert.throws(()=>selectSite([{...site,build_settings:{stop_builds:false}}]));
 assert.throws(()=>selectSite([{...site,published_deploy:{locked:true}}]));
 assert.throws(()=>selectSite([{...site,prevent_non_git_prod_deploys:true}]));
 assert.throws(()=>selectSite([site,site]));
});
test("release verification requires health and both exact commit identifiers",()=>{
 const sha="a".repeat(40);
 const res=(a,b,status=200)=>new Response(null,{status,headers:{"x-bgr-gateway-release":a,"x-bgr-backend-release":b}});
 assert.equal(matchesRelease(res(sha,sha),{status:"ok"},sha),true);
 assert.equal(matchesRelease(res(sha,"b".repeat(40)),{status:"ok"},sha),false);
 assert.equal(matchesRelease(res(sha,sha,503),{status:"ok"},sha),false);
 assert.equal(matchesRelease(res(sha,sha),{status:"unavailable"},sha),false);
});

import {assertHostedProduction,verifyHostedTarget} from "../scripts/netlify-build-guard.mjs";
const env={NETLIFY:"true",CONTEXT:"production",COMMIT_REF:"a".repeat(40),BGR_MANUAL_RELEASE_COMMIT:"a".repeat(40),BGR_NEON_CUTOVER:"approved",BGR_PUBLIC_INTAKE:"enabled",BGR_ACCOUNTS_LIVE:"enabled",BGR_GUEST_VOTING:"enabled",BGR_NEON_DAILY_POINTS:"enabled",BGR_NEON_DATABASE_URL:"postgresql://test:synthetic@ep-square-hall-bhib0clw.c-10.eu-central-1.aws.neon.tech/neondb"};
test("hosted production requires explicit approval, exact commit and production endpoint",()=>{
 assert.equal(assertHostedProduction(env).host,"ep-square-hall-bhib0clw.c-10.eu-central-1.aws.neon.tech");
 for(const bad of [{BGR_MANUAL_RELEASE_COMMIT:""},{BGR_MANUAL_RELEASE_COMMIT:"b".repeat(40)},{BGR_NEON_CUTOVER:""},{COMMIT_REF:"bad"},{BGR_GUEST_VOTING:""},{BGR_NEON_DATABASE_URL:env.BGR_NEON_DATABASE_URL.replace("ep-square-hall-bhib0clw","ep-flat-cake-bh4l03wk")}])assert.throws(()=>assertHostedProduction({...env,...bad}));
 assert.equal(assertHostedProduction({}),null);
 assert.equal(assertHostedProduction({...env,CONTEXT:"deploy-preview"}),null);
});
test("hosted readiness check uses read-only transaction and rejects incomplete database",async()=>{
 const good={tables:51,triggers:14,games:true,details:true,guests:true,keys:true,totals:true,events:true,ballot:true,adpayments:true,adcreative:true,adevents:true,adexpiry:true,platformnews:true,homevisits:true,autoreleases:true,accountballot:true};
 for(const [row,ok] of [[good,true],[{...good,guests:false},false],[{...good,games:false},false],[{...good,platformnews:false},false],[{...good,accountballot:false},false],[{...good,tables:50},false],[{...good,adcreative:false},false],[{...good,homevisits:false},false],[{...good,autoreleases:false},false]]){
  const calls=[];const client={query:async(sql)=>{calls.push(sql);return {rows:[row]};}};
  if(ok)await verifyHostedTarget(client);else await assert.rejects(verifyHostedTarget(client),/incomplete/);
  assert.equal(calls[0],"BEGIN READ ONLY");
  assert.equal(calls.at(-1),ok?"COMMIT":"ROLLBACK");
 }
});
