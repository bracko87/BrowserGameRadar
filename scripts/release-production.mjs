// Owner-initiated coordinated release. No deploy on import or local build.
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, writeFileSync, statSync, openSync, closeSync, unlinkSync} from "node:fs";
import {homedir} from "node:os";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const website="https://www.browsergameradar.com";
const project="browsergameradar";
const database="browser-game-radar-prod";
const netlifyVersion="27.23.1";
const remote=["--remote","--env","netlify_backend"];
const wrangler=join(root,"node_modules","wrangler","bin","wrangler.js");
const validSha=s=>/^[a-f0-9]{40}$/.test(s??"");

export function selectSite(sites) {
 if(!Array.isArray(sites))throw Error("Netlify did not return a site list.");
 const matches=sites.filter(s=>s.name===project&&s.custom_domain==="www.browsergameradar.com");
 if(matches.length!==1||!/^[a-f0-9-]{36}$/.test(matches[0].id??""))throw Error("Cannot identify the existing BrowserGameRadar Netlify project. No production changes made.");
 const site=matches[0];
 if((site.git_provider||site.build_settings?.provider||site.build_settings?.repo_path)&&site.build_settings?.stop_builds!==true)
  throw Error("Stop automatic Netlify builds in Project configuration > Build settings before releasing. Manual CLI deployments remain available.");
 if(site.published_deploy?.locked)throw Error("Unlock the Netlify published deploy after stopping automatic builds, then retry.");
 if(site.prevent_non_git_prod_deploys)throw Error("The project disallows manual production deployments. Check Netlify settings.");
 return site.id;
}
export function matchesRelease(response,body,sha) {
 return response.status===200&&body?.status==="ok"&&validSha(sha)&&response.headers.get("x-bgr-gateway-release")===sha&&response.headers.get("x-bgr-backend-release")===sha;
}
function command(exe,args,{capture=false,quiet=false,env=process.env,timeout=0}={}) {
 const result=spawnSync(exe,args,{cwd:root,env,encoding:"utf8",stdio:capture?["ignore","pipe","pipe"]:["inherit","inherit","inherit"],maxBuffer:32*1024*1024,timeout:timeout||undefined,shell:false});
 if(result.error||result.status!==0)throw Error(quiet?"Preflight command failed. Check your credentials, CLI and project settings.":("Command failed: "+exe+" "+args.filter(a=>!a.includes("BGR_RELEASE_COMMIT")).join(" ")));
 return capture?(result.stdout??"").trim():"";
}
const git=(...args)=>command("git",args,{capture:true});
function npm(args,opts){if(!process.env.npm_execpath)throw Error("Run this script through npm run release:production.");return command(process.execPath,[process.env.npm_execpath,...args],opts);}
const nf=(args,opts)=>npm(["exec","--yes","--package=netlify-cli@"+netlifyVersion,"--","netlify",...args],opts);
const cf=(args,opts)=>command(process.execPath,[wrangler,...args],opts);

function assertCheckout(){
 if(git("branch","--show-current")!=="main")throw Error("Switch to main before releasing.");
 if(git("status","--porcelain","--untracked-files=all"))throw Error("Working tree is not clean. Commit or move untracked files out of the repository before releasing. Nothing has been changed.");
 const origin=git("remote","get-url","origin");
 if(!/^(https:\/\/github\.com\/|git@github\.com:)bracko87\/BrowserGameRadar(?:\.git)?$/i.test(origin))throw Error("Unexpected GitHub repository.");
 git("fetch","origin","main");
 const sha=git("rev-parse","HEAD");
 if(!validSha(sha)||sha!==git("rev-parse","origin/main"))throw Error("Run git pull --ff-only origin main first. The local commit is not the latest main.");
 return sha;
}
function assertTarget(){
 const cfg=JSON.parse(readFileSync(join(root,"wrangler.jsonc"),"utf8"));
 const target=cfg.env?.netlify_backend;
 if(target?.name!=="browser-game-radar-backend"||target.main!=="src/netlify-backend.ts"||
 !target.routes?.some(r=>r.pattern==="api.browsergameradar.com")||
 !target.d1_databases?.some(d=>d.binding==="DB"&&d.database_name===database&&d.database_id==="d9b42730-9625-438a-b2cc-ad034c32076c"&&d.migrations_dir==="migrations-production"))
 throw Error("Unexpected Cloudflare production configuration.");
 if(!existsSync(wrangler))throw Error("Run npm ci first.");
}
export async function verifyLive(sha) {
 for(let n=0;n<12;n++){
  try{
   const response=await fetch(website+"/health?release="+sha,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error("Health HTTP "+response.status);
   if(matchesRelease(response,await response.json(),sha)){
    for(const path of ["/","/games","/rankings","/news","/submit","/login","/register"]){
     const page=await fetch(website+path,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
     if(page.status!==200||page.headers.get("x-bgr-gateway-release")!==sha||page.headers.get("x-bgr-backend-release")!==sha)throw Error("Live page verification failed: "+path);
     if(path==="/"){
      const html=await page.text();
      if(!html.includes('class="home-news-grid"'))throw Error("Live homepage news layout missing.");
      if(!html.includes('class="home-promotions-band"'))throw Error("Live homepage promotion band missing.");
      const article=html.match(/href="(\/news\?article=[a-f0-9-]{36})">Read more/);
      if(article){
       const detail=await fetch(website+article[1],{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
       const articleHtml=await detail.text();
       if(detail.status!==200||detail.headers.get("x-bgr-gateway-release")!==sha||detail.headers.get("x-bgr-backend-release")!==sha||!articleHtml.includes("news-detail-card")||!(articleHtml.includes("View game:")||articleHtml.includes("Platform news")))throw Error("Live news article navigation verification failed.");
      }
     }else if(path==="/rankings"){
      if(!(await page.text()).includes("Game rankings are based on player votes and daily platform points."))throw Error("Live ranking score disclosure missing.");
     }else await page.body?.cancel();
    }
    const css=await fetch(website+"/styles.css",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    if(css.status!==200||!css.headers.get("content-type")?.includes("text/css"))throw Error("Live CSS unavailable.");
    await css.body?.cancel();
    return;
   }
  }catch(error){ console.warn("Live verification attempt "+(n+1)+": "+error.message); }
  if(n<11)await delay(5000);
 }
 throw Error("Live verification failed. Both services must report the same commit and all public pages must load. Check deploy output and /health before declaring success.");
}
export function assertMigrationReleaseBlocked(){
 throw Error("Production release disabled during Neon migration. Use the existing live main checkout only for the old architecture; no cutover has been approved.");
}
async function release(){
 let stage="preflight",lock;
 const lockPath=join(root,".wrangler","release-production.lock");
 try{
  assertMigrationReleaseBlocked();
  if(!process.stdin.isTTY)throw Error("Use an interactive terminal for owner-initiated production release.");
  if(Number(process.versions.node.split(".")[0])!==24)throw Error("Use the project's Node.js 24 runtime.");
  mkdirSync(dirname(lockPath),{recursive:true});
  try{lock=openSync(lockPath,"wx");}
  catch(error){if(error.code==="EEXIST")throw Error("Another release may be running, or an earlier interrupted release left a lock. Check all release windows first. Only if no release is running, delete .wrangler/release-production.lock and retry. No deployment started by this attempt.");throw error;}
  writeFileSync(lock,JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()})+"\n");
  const sha=assertCheckout();assertTarget();
  console.log("Release "+sha+" to "+website);
  console.log("Checking the existing Netlify project (no deployment)...");
  // Do not print site API responses: they may contain private project metadata.
  const site=selectSite(JSON.parse(nf(["api","listSites"],{capture:true,quiet:true,timeout:180000})));
  cf(["deploy","--env","netlify_backend","--keep-vars","--dry-run","--var","BGR_RELEASE_COMMIT:"+sha]);
  cf(["d1","migrations","list",database,...remote]);
  cf(["deployments","list","--env","netlify_backend"]);
  stage="local validation";
  npm(["run","build:netlify"]);
  npm(["test"]);
  // Build/test scripts must not change the release sources.
  if(assertCheckout()!==sha)throw Error("main changed during validation. Retry using the latest commit.");
  stage="database backup";
  const backupDir=join(homedir(),"Desktop","Nexus-Backups");
  mkdirSync(backupDir,{recursive:true});
  const backup=join(backupDir,"BGR-before-release-"+new Date().toISOString().replace(/[:.]/g,"-")+"-"+sha.slice(0,8)+"-"+randomUUID().slice(0,8)+".sql");
  console.log("Exporting production database...");
  cf(["d1","export",database,...remote,"--output",backup,"--skip-confirmation"],{capture:true,quiet:true,timeout:300000});
  if(!existsSync(backup)||statSync(backup).size===0)throw Error("Database export not verified; no migrations or deployments attempted.");
  console.log("Backup saved: "+backup+" ("+statSync(backup).size+" bytes). Keep it private.");
  stage="database migrations";
  cf(["d1","migrations","apply",database,...remote],{env:{...process.env,CI:"true"}});
  const pending=cf(["d1","migrations","list",database,...remote],{capture:true});
  if(!pending.includes("No migrations to apply"))throw Error("Pending migrations could not be ruled out. No deployment attempted.");
  stage="Cloudflare backend";
  cf(["deploy","--env","netlify_backend","--keep-vars","--var","BGR_RELEASE_COMMIT:"+sha]);
  stage="Netlify production";
  // Embed the exact release in the bundled function rather than relying on
  // a deploy-time CLI environment override being available at runtime.
  const stamp=join(root,"netlify","release-stamp.mjs");
  const original=readFileSync(stamp);
  try{
   writeFileSync(stamp,'export const buildRelease = '+JSON.stringify(sha)+';\n');
   nf(["deploy","--prod","--site",site,"--context","production","--no-build","--skip-functions-cache","--message","BGR-"+sha]);
  }finally{writeFileSync(stamp,original);}
  stage="live verification";
  await verifyLive(sha);
  console.log("RELEASE SUCCESS: both services and public pages verified for "+sha);
  console.log(website);
 }catch(error){
  console.error("RELEASE STOPPED at "+stage+": "+(error?.message??"Unknown error"));
  console.error("Do not assume both services are synchronized. If a provider deployment was attempted, check its deployment history; migrations are not automatically reversed. Do not restore an old database over new live data.");
  process.exitCode=1;
 }finally{if(lock!==undefined){closeSync(lock);unlinkSync(lockPath);}}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await release();
