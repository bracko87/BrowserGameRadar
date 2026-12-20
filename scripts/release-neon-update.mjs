// Routine Neon-hosted website updates. No database imports or migrations.
import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,openSync,closeSync,unlinkSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {selectSite,verifyLive} from "./release-production.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const dir=resolve(root,".wrangler"),receipt=resolve(dir,"neon-update-preflight.json");
function run(exe,args,capture=false){
 const p=spawnSync(exe,args,{cwd:root,encoding:"utf8",stdio:capture?["ignore","pipe","pipe"]:"inherit",timeout:600000,maxBuffer:32*1024*1024});
 if(p.error||p.status!==0)throw Error("Command failed: "+exe+" "+args[0]);
 return capture?p.stdout.trim():"";
}
const git=(...args)=>run("git",args,true);
const npm=(args,capture=false)=>run(process.execPath,[process.env.npm_execpath,...args],capture);
const nf=(args,capture=false)=>npm(["exec","--yes","--package=netlify-cli@27.23.1","--","netlify",...args],capture);
function checkout(){
 if(Number(process.versions.node.split(".")[0])!==24)throw Error("Use Node.js 24.");
 if(git("branch","--show-current")!=="main"||git("status","--porcelain"))throw Error("Use clean main.");
 if(!/^(https:\/\/github\.com\/|git@github\.com:)bracko87\/BrowserGameRadar(?:\.git)?$/i.test(git("remote","get-url","origin")))throw Error("Unexpected repository.");
 git("fetch","origin","main");
 const sha=git("rev-parse","HEAD");
 if(!/^[a-f0-9]{40}$/.test(sha)||sha!==git("rev-parse","origin/main"))throw Error("Pull latest main.");
 return sha;
}
function target(){
 const site=selectSite(JSON.parse(nf(["api","listSites"],true)));
 if(nf(["env:get","BGR_NEON_CUTOVER","--site",site,"--context","production","--scope","functions"],true)!=="approved")throw Error("Neon production configuration not approved.");
 return site;
}
let lock;
const lockPath=resolve(dir,"neon-update.lock");
try{
 mkdirSync(dir,{recursive:true});lock=openSync(lockPath,"wx");
 const sha=checkout(),site=target();
 if(process.argv.includes("--check")){
  npm(["run","build:netlify"]);
  nf(["functions:build","--src","netlify/functions","--functions",".wrangler/neon-update-functions"]);
  if(checkout()!==sha||target()!==site)throw Error("Release target changed.");
  writeFileSync(receipt,JSON.stringify({sha,site,checkedAt:Date.now()})+"\n");
  console.log("NEON UPDATE PREFLIGHT PASS: "+sha+" (no deployment)");
 }else{
  if(!process.argv.includes("--confirm-publish")||!process.stdin.isTTY)throw Error("Interactive --confirm-publish required.");
  const previous=JSON.parse(readFileSync(receipt,"utf8"));
  if(previous.sha!==sha||previous.site!==site||!Number.isFinite(previous.checkedAt)||Date.now()-previous.checkedAt>86400000)throw Error("Run fresh preflight.");
  const health=await fetch("https://www.browsergameradar.com/health",{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(!health.ok||(await health.json()).status!=="ok")throw Error("Live backend unhealthy; publishing blocked.");
  if(checkout()!==sha||target()!==site)throw Error("Release target changed.");
  const stamp=resolve(root,"netlify/release-stamp.mjs"),original=readFileSync(stamp);
  try{
   writeFileSync(stamp,"export const buildRelease = "+JSON.stringify(sha)+";\n");
   nf(["deploy","--prod","--site",site,"--context","production","--no-build","--skip-functions-cache","--message","BGR-Neon-Update-"+sha]);
  }finally{writeFileSync(stamp,original);}
  await verifyLive(sha);
  console.log("NEON UPDATE VERIFIED: "+sha);
 }
}catch(e){console.error("NEON UPDATE STOPPED: "+e.message);console.error("Check deployment history if publishing was attempted. No automatic rollback.");process.exitCode=1;}
finally{if(lock!==undefined){closeSync(lock);unlinkSync(lockPath);}}
