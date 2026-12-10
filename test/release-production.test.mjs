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

import {assertNoHostedProduction} from "../scripts/netlify-build-guard.mjs";
test("only owner-initiated local releases publish production; independent hosted builds fail closed",()=>{
 assert.throws(()=>assertNoHostedProduction({NETLIFY:"true",CONTEXT:"production"}),/npm run release:production/);
 for(const env of [{},{NETLIFY:"false",CONTEXT:"production"},{NETLIFY:"true",CONTEXT:"deploy-preview"},{NETLIFY:"true",CONTEXT:"branch-deploy"}])assert.doesNotThrow(()=>assertNoHostedProduction(env));
});
