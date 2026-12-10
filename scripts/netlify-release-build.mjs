// Hosted Netlify release only. Local builds and previews never modify production.
import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const stamp=join(root,"netlify","release-stamp.mjs");
const database="browser-game-radar-prod";
const dbId="d9b42730-9625-438a-b2cc-ad034c32076c";
const api="https://api.browsergameradar.com";
const canonical="https://www.browsergameradar.com";
const remote=["--remote","--env","netlify_backend"];
const wrangler=join(root,"node_modules","wrangler","bin","wrangler.js");
const shaPattern=/^[a-f0-9]{40}$/;
export function releaseContext(env){
 if(env.NETLIFY!=="true"||!env.BUILD_ID||env.CONTEXT!=="production"||env.NETLIFY_PREVIEW_SERVER==="true")return null;
 if(env.SITE_NAME!=="browsergameradar"||env.BRANCH!=="main"||env.PULL_REQUEST==="true"||
 !/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)bracko87\/BrowserGameRadar(?:\.git)?$/i.test(env.REPOSITORY_URL??""))
  throw Error("Unexpected production site, repository or branch; no backend deployment.");
 if(env.INCOMING_HOOK_TITLE!=="Publish Browser Game Radar")throw Error("Use the designated private production build hook; no backend changes.");
 if(env.BGR_NETLIFY_RELEASE!=="enabled")throw Error("Complete the one-time coordinated Netlify release setup (BGR_NETLIFY_RELEASE). No backend changes.");
 if(!shaPattern.test(env.COMMIT_REF??""))throw Error("Missing Git commit for production build.");
 if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID??"")||!env.CLOUDFLARE_API_TOKEN||!(/^[a-f0-9]{64}$/.test(env.BGR_GATEWAY_KEY??"")))
  throw Error("Production build needs Cloudflare account ID, API token and existing gateway key. No backend changes.");
 return env.COMMIT_REF;
}
function run(exe,args,{env=process.env,capture=false}={}){
 const r=spawnSync(exe,args,{cwd:root,env,encoding:"utf8",stdio:capture?["ignore","pipe","pipe"]:["ignore","inherit","inherit"],maxBuffer:16*1024*1024});
 if(r.error||r.status!==0)throw Error("Release command failed: "+exe+" "+args.filter(a=>!a.includes("BGR_RELEASE_COMMIT")).join(" "));
 return capture?(r.stdout??"").trim():"";
}
const git=(...args)=>run("git",args,{capture:true});
function assertCommit(sha){
 if(git("rev-parse","HEAD")!==sha)throw Error("Git checkout does not match the Netlify build commit.");
 // Do not publish a queued or retried old commit. Netlify's origin is the linked repository.
 const latest=git("ls-remote","origin","refs/heads/main").split(/\s+/)[0];
 if(latest!==sha)throw Error("A newer main commit exists. Trigger a fresh production build.");
}
function assertTarget(){
 const t=JSON.parse(readFileSync(join(root,"wrangler.jsonc"),"utf8")).env?.netlify_backend;
 if(t?.name!=="browser-game-radar-backend"||t.main!=="src/netlify-backend.ts"||
 !t.routes?.some(r=>r.pattern==="api.browsergameradar.com"&&r.custom_domain===true)||
 !t.d1_databases?.some(d=>d.binding==="DB"&&d.database_name===database&&d.database_id===dbId&&d.jurisdiction==="eu"&&d.migrations_dir==="migrations-production"))
  throw Error("Unexpected Cloudflare target; no production mutation.");
}
function writeStamp(sha){writeFileSync(stamp,'export const buildRelease = '+JSON.stringify(sha)+';\n');}
function safeTestEnv(env){
 const clean={...env};
 for(const k of Object.keys(clean))if(/^(?:CLOUDFLARE_|BGR_|NETLIFY_AUTH_TOKEN$|NETLIFY_API_TOKEN$)/.test(k))delete clean[k];
 return clean;
}
export function prepareBuild(env=process.env){
 const sha=releaseContext(env);
 if(!sha){writeStamp("");return;}
 assertCommit(sha);assertTarget();
 // Full regression suite before credentials can be used to change production.
 if(!env.npm_execpath)throw Error("Run the hosted build through npm.");
 run(process.execPath,[env.npm_execpath,"test"],{env:safeTestEnv(env)});
 assertCommit(sha);
 writeStamp(sha);
 console.log("Validated and stamped Netlify build "+sha);
}
async function backendRequest(path,env){
 return fetch(api+path,{headers:{"x-bgr-gateway-key":env.BGR_GATEWAY_KEY,"x-bgr-public-origin":canonical,"x-bgr-owner":"0"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
}
export async function verifyBackend(sha,env=process.env){
 let last="health check";
 for(let i=0;i<12;i++){
  try{
   const health=await backendRequest("/health",env);
   if(health.status!==200||health.headers.get("x-bgr-backend-release")!==sha||(await health.json()).status!=="ok")throw Error("backend health or commit mismatch");
   const home=await backendRequest("/",env),html=await home.text();
   if(home.status!==200||home.headers.get("x-bgr-backend-release")!==sha||!html.includes("Ranking score = player votes + random platform points")||!html.includes('class="home-news-grid"'))throw Error("homepage update missing");
   const rankings=await backendRequest("/rankings",env);
   if(rankings.status!==200||rankings.headers.get("x-bgr-backend-release")!==sha||!(await rankings.text()).includes("Combined ranking scores."))throw Error("ranking update missing");
   const article=html.match(/href="(\/news\?article=[a-f0-9-]{36})">Read more/);
   if(article){
    const detail=await backendRequest(article[1],env);
    if(detail.status!==200||detail.headers.get("x-bgr-backend-release")!==sha||!(await detail.text()).includes("View game:"))throw Error("article navigation missing");
   }
   return;
  }catch(error){last=error.message;}
  if(i<11)await delay(5000);
 }
 throw Error("Cloudflare verification failed: "+last+". Netlify must not publish.");
}
export async function deployBackend(env=process.env){
 const sha=releaseContext(env);if(!sha)return;
 assertCommit(sha);assertTarget();
 if(readFileSync(stamp,"utf8").trim()!=='export const buildRelease = '+JSON.stringify(sha)+';')throw Error("Missing validated build stamp.");
 const before=await backendRequest("/health",env);
 if(before.status!==200||(await before.json()).status!=="ok")throw Error("Existing backend health or gateway credentials failed; no migration or deployment.");
 const cfEnv={...env,CI:"true",WRANGLER_SEND_METRICS:"false"};
 const cf=(args,capture=false)=>run(process.execPath,[wrangler,...args],{env:cfEnv,capture});
 cf(["deploy","--env","netlify_backend","--keep-vars","--dry-run","--var","BGR_RELEASE_COMMIT:"+sha]);
 const pending=cf(["d1","migrations","list",database,...remote],true);
 if(!pending.includes("No migrations to apply")){
  // Native D1 recovery bookmark; never upload private SQL dumps into Netlify artifacts.
  console.log("Recording D1 recovery bookmark before migrations...");
  cf(["d1","time-travel","info",database,"--env","netlify_backend"]);
  assertCommit(sha);
  cf(["d1","migrations","apply",database,...remote]);
  if(!cf(["d1","migrations","list",database,...remote],true).includes("No migrations to apply"))throw Error("Pending migrations remain.");
 }
 assertCommit(sha);
 console.log("Deploying matching Cloudflare backend "+sha);
 cf(["deploy","--env","netlify_backend","--keep-vars","--var","BGR_RELEASE_COMMIT:"+sha]);
 await verifyBackend(sha,env);
 assertCommit(sha);
 console.log("Cloudflare backend verified; Netlify may publish "+sha);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)prepareBuild();
