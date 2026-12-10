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

import {releaseContext} from "../scripts/netlify-release-build.mjs";
test("hosted production release refuses preview, local, wrong target and incomplete setup",()=>{
 const valid={NETLIFY:"true",BUILD_ID:"test",CONTEXT:"production",SITE_NAME:"browsergameradar",BRANCH:"main",REPOSITORY_URL:"https://github.com/bracko87/BrowserGameRadar.git",PULL_REQUEST:"false",COMMIT_REF:"a".repeat(40),INCOMING_HOOK_TITLE:"Publish Browser Game Radar",BGR_NETLIFY_RELEASE:"enabled",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"synthetic-test",BGR_GATEWAY_KEY:"b".repeat(64)};
 assert.equal(releaseContext(valid),valid.COMMIT_REF);
 for(const env of [{},{...valid,NETLIFY:"false"},{...valid,CONTEXT:"deploy-preview"},{...valid,CONTEXT:"branch-deploy"},{...valid,NETLIFY_PREVIEW_SERVER:"true"}])assert.equal(releaseContext(env),null);
 for(const overrides of [{SITE_NAME:"other"},{BRANCH:"other"},{PULL_REQUEST:"true"},{REPOSITORY_URL:"https://github.com/other/repo"},{INCOMING_HOOK_TITLE:""},{BGR_NETLIFY_RELEASE:""},{CLOUDFLARE_ACCOUNT_ID:""},{CLOUDFLARE_API_TOKEN:""},{BGR_GATEWAY_KEY:""},{COMMIT_REF:"invalid"}])assert.throws(()=>releaseContext({...valid,...overrides}));
});
