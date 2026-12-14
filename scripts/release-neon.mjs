// Manual Neon cutover. No automatic deployment or live D1 writes.
import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,existsSync,openSync,closeSync,unlinkSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import pg from "pg";
import {build} from "esbuild";
import {selectSite,matchesRelease} from "./release-production.mjs";
import {assertSourceFrozen,connectionFromClipboard} from "./neon-import-d1.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const dir=resolve(root,".wrangler"),receipt=resolve(dir,"neon-production-import.json"),preflight=resolve(dir,"neon-preflight.json");
const base="https://www.browsergameradar.com";
const tests=["test/postgres-d1.test.mjs","test/postgres-application-sql.test.mjs","test/netlify-gateway.test.mjs","test/neon-runtime.test.mjs","test/neon-daily-points.test.mjs","test/guest-voting-gateway.test.mjs","test/neon-cutover.test.mjs"];
function run(exe,args,capture=false,timeout=0){
 const p=spawnSync(exe,args,{cwd:root,encoding:"utf8",stdio:capture?["ignore","pipe","pipe"]:"inherit",maxBuffer:32*1024*1024,timeout:timeout||undefined,shell:false});
 if(p.error||p.status!==0)throw Error(capture?"Provider or Git preflight command failed. Check project access and settings.":"Local command failed; stop and review the output.");
 return capture?p.stdout.trim():"";
}
const git=(...args)=>run("git",args,true);
const npm=(args,capture=false,timeout=0)=>{if(!process.env.npm_execpath)throw Error("Run using npm run.");return run(process.execPath,[process.env.npm_execpath,...args],capture,timeout);};
const nf=(args,capture=false,timeout=0)=>npm(["exec","--yes","--package=netlify-cli@27.23.1","--","netlify",...args],capture,timeout);
function checkout(){
 if(Number(process.versions.node.split(".")[0])!==24)throw Error("Use Node.js 24.");
 if(!/^(https:\/\/github\.com\/|git@github\.com:)bracko87\/BrowserGameRadar(?:\.git)?$/i.test(git("remote","get-url","origin")))throw Error("Unexpected repository.");
 if(git("status","--porcelain","--untracked-files=all"))throw Error("Working tree not clean. Do not release uncommitted changes.");
 git("fetch","origin","migration/neon-postgres");
 const sha=git("rev-parse","HEAD");
 if(!/^[a-f0-9]{40}$/.test(sha)||sha!==git("rev-parse","origin/migration/neon-postgres"))throw Error("Checkout latest origin/migration/neon-postgres before cutover.");
 return sha;
}
function siteId(){
 // Keep all provider metadata private.
 return selectSite(JSON.parse(nf(["api","listSites"],true,180000)));
}
const requiredFlags={BGR_NEON_CUTOVER:"approved",BGR_NEON_DAILY_POINTS:"enabled",BGR_GUEST_VOTING:"enabled",BGR_PUBLIC_INTAKE:"enabled",BGR_ACCOUNTS_LIVE:"enabled",BGR_MAIL_PROVIDER:"brevo",BGR_MAIL_FROM:"noreply@browsergameradar.com",BGR_SUPPORT_EMAIL:"support@browsergameradar.com"};
function checkSettings(site){
 for(const [key,value] of Object.entries(requiredFlags)){
  if(nf(["env:get",key,"--site",site,"--context","production","--scope","functions"],true,60000)!==value)throw Error("Netlify function variable not configured: "+key);
 }
 console.log("PASS: non-secret production function settings. Confirm secret credentials in the dashboard.");
}
async function check(){
 const sha=checkout();
 npm(["run","typecheck"]);
 run(process.execPath,["--test",...tests]);
 await build({entryPoints:["netlify/functions/site.mjs","netlify/functions/daily-points.mjs","netlify/functions/automatic-releases.mjs"],outdir:"dist/neon-preflight",bundle:true,platform:"node",target:"node24",format:"esm",packages:"external",write:false,logLevel:"silent"});
 console.log("PASS: both Netlify function dependency graphs");
 const site=siteId();
 nf(["functions:build","--src","netlify/functions","--functions",".wrangler/neon-functions"],false,180000);
 console.log("PASS: Netlify CLI local function packaging");
 if(process.argv.includes("--check-config"))checkSettings(site);
 // Only a dry run: no Worker deployment or remote database changes.
 run(process.execPath,[resolve(root,"node_modules/wrangler/bin/wrangler.js"),"deploy","--config","wrangler.cutover.json","--dry-run","--outdir",".wrangler/cutover-dry-run"]);
 if(checkout()!==sha)throw Error("Release commit changed during checks.");
 mkdirSync(dir,{recursive:true});
 writeFileSync(preflight,JSON.stringify({sha,site,checkedAt:new Date().toISOString()})+"\n");
 console.log("NEON PREFLIGHT PASS – no deployments. Commit "+sha);
}
async function verifyTarget(record){
 if(record.target!=="ep-square-hall-bhib0clw.c-10.eu-central-1.aws.neon.tech"||record.guestSchema!==true||!record.tables||Object.keys(record.tables).length!==44||!/^[a-f0-9]{64}$/.test(record.sourceSha256??""))throw Error("Invalid production import receipt.");
 const config=await connectionFromClipboard("production");
 const client=new pg.Client(config);
 await client.connect();
 try{
  await client.query("BEGIN READ ONLY");
  const actual=(await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'")).rows.map(r=>r.table_name);
  if(actual.length!==46||!actual.includes("guest_vote_events")||!actual.includes("guest_vote_daily_keys"))throw Error("Production schema incomplete.");
  for(const [table,count] of Object.entries(record.tables)){
   if(!/^[a-z_]+$/.test(table)||!actual.includes(table)||!Number.isSafeInteger(count)||count<0)throw Error("Invalid receipt table.");
   const n=(await client.query('SELECT count(*)::text AS n FROM public."'+table+'"')).rows[0].n;
   if(n!==String(count))throw Error("Production snapshot count changed: "+table);
  }
  const guest=(await client.query("SELECT (SELECT count(*) FROM guest_vote_events) AS guests,(SELECT count(*) FROM guest_vote_daily_keys) AS keys,(SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O') AS triggers,(SELECT count(*) FROM bgr_public_vote_totals) AS totals")).rows[0];
  if(guest.guests!=="0"||guest.keys!=="0"||guest.triggers!=="14")throw Error("Unexpected production vote or trigger state.");
  await client.query("COMMIT");
  console.log("PASS: production snapshot counts, guest schema and triggers");
 }finally{await client.end();}
}
async function verifyLive(sha){
 for(let attempt=0;attempt<6;attempt++){
  try{
   const health=await fetch(base+"/health",{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
   if(!matchesRelease(health,await health.json(),sha))throw Error("Health mismatch");
   for(const path of ["/","/games","/rankings","/news","/submit","/login","/register","/vote/tennis-legacy-rise-to-glory","/vote/propeloton-manager"]){
    const res=await fetch(base+path,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
    if(res.status!==200||res.headers.get("x-bgr-gateway-release")!==sha||res.headers.get("x-bgr-backend-release")!==sha)throw Error("Page failed: "+path);
    const html=await res.text();
    if(path.startsWith("/vote/")&&!html.includes('action="/game/guest-vote"')&&!html.includes("network has reached"))throw Error("Guest ballot unavailable: "+path);
    console.log("PASS: "+path);
   }
   return;
  }catch{if(attempt<5)await delay(4000);}
 }
 throw Error("Live verification incomplete. Inspect Netlify function logs; do not restore D1 over Neon writes.");
}
async function publish(){
 if(!process.argv.includes("--confirm-publish")||!process.stdin.isTTY)throw Error("Manual publishing requires --confirm-publish and interactive CMD.");
 const sha=checkout();
 if(!existsSync(preflight)||!existsSync(receipt))throw Error("Preflight or verified production import missing.");
 const previous=JSON.parse(readFileSync(preflight,"utf8"));
 if(previous.sha!==sha)throw Error("Run preflight again on this exact commit.");
 const site=siteId();
 if(site!==previous.site)throw Error("Netlify site changed since preflight.");
 const record=JSON.parse(readFileSync(receipt,"utf8"));
 await assertSourceFrozen();
 // Read non-secret configuration only; never print values or fetch credentials.
 checkSettings(site);
 await verifyTarget(record);
 await assertSourceFrozen();
 if(checkout()!==sha)throw Error("Release source changed.");
 const stamp=resolve(root,"netlify/release-stamp.mjs"),original=readFileSync(stamp);
 try{
  writeFileSync(stamp,"export const buildRelease = "+JSON.stringify(sha)+";\n");
  console.log("Publishing the new Netlify architecture. Keep the old D1 writer frozen.");
  nf(["deploy","--prod","--site",site,"--context","production","--no-build","--skip-functions-cache","--message","BGR-Neon-"+sha]);
 }finally{writeFileSync(stamp,original);}
 await verifyLive(sha);
 console.log("NEON RELEASE VERIFIED – public routes and exact release stamps passed. Test real guest voting next.");
}
let lock;
const lockPath=resolve(dir,"neon-cutover.lock");
try{
 mkdirSync(dir,{recursive:true});lock=openSync(lockPath,"wx");
 if(process.argv.includes("--check"))await check();else await publish();
}catch(e){
 console.error("NEON CUTOVER STOPPED: "+(e?.code?"("+String(e.code).replace(/[^a-zA-Z0-9_-]/g,"")+")":e?.message??"Unknown error"));
 console.error("No automatic rollback. Check deployment history; never reopen the old D1 writer after new Neon writes without reconciliation.");
 process.exitCode=1;
}finally{if(lock!==undefined){closeSync(lock);unlinkSync(lockPath);}}
