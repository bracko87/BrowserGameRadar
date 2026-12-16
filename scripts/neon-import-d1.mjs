// Snapshot import. Development by default; production requires the explicit frozen-source cutover mode.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { emitKeypressEvents } from "node:readline";
import { spawnSync } from "node:child_process";

const devHost="ep-flat-cake-bh4l03wk.c-10.eu-central-1.aws.neon.tech";
const allowedDevHosts=new Set([devHost,devHost.replace(".c-10","-pooler.c-10"),devHost.replace(".c-10","-kws.c-10"),devHost.replace(".c-10","-kws-pooler.c-10")]);
const prodHost="ep-square-hall-bhib0clw.c-10.eu-central-1.aws.neon.tech";
const allowedProdHosts=new Set([prodHost,prodHost.replace(".c-10","-pooler.c-10"),prodHost.replace(".c-10","-kws.c-10"),prodHost.replace(".c-10","-kws-pooler.c-10")]);
const reviewHost="ep-sparkling-dawn-bhdzajew.c-10.eu-central-1.aws.neon.tech";
const allowedReviewHosts=new Set([reviewHost,reviewHost.replace(".c-10","-pooler.c-10"),reviewHost.replace(".c-10","-kws.c-10"),reviewHost.replace(".c-10","-kws-pooler.c-10")]);
const expectedTables=44;
export async function assertSourceFrozen(){
 const response=await fetch("https://api.browsergameradar.com/health",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(response.status!==503||response.headers.get("x-bgr-cutover")!=="d1-frozen-v1")throw Error("Old D1 backend is not confirmed frozen. No production import.");
 await response.body?.cancel();
}

const ignored=new Set(["_cf_KV","_cf_metadata","d1_migrations","sqlite_sequence","sqlite_stat1","sqlite_stat4"]);
const quoteIdent=x=>'"'+x.replaceAll('"','""')+'"';
const safeMessage=e=>String(e?.code??"error").replace(/[^A-Za-z0-9_-]/g,"").slice(0,40);

// Split a trusted SQLite SQL dump without splitting string literals, comments or trigger bodies.
// Remove triggers from replay so imported counters and historical activity cannot be generated twice.
export function splitDump(s) {
 const result=[]; let start=0, i=0, words=[], trigger=false, inBody=false, cases=0, terminal=false;
 const word=w=>{
  w=w.toUpperCase();
  if(words.length<5)words.push(w);
  if(!trigger&&words[0]==="CREATE"&&words.slice(1).includes("TRIGGER"))trigger=true;
  if(!trigger)return;
  if(!inBody){if(w==="BEGIN")inBody=true;return;}
  if(w==="CASE"){cases++;terminal=false;}
  else if(w==="END"){if(cases>0)cases--;else terminal=true;}
  else terminal=false;
 };
 const flush=end=>{
  if(words.length)result.push({sql:s.slice(start,end).trim(),words:[...words],trigger});
  start=end;words=[];trigger=false;inBody=false;cases=0;terminal=false;
 };
 while(i<s.length){
  const c=s[i],n=s[i+1];
  if(c==="-"&&n==="-"){i+=2;while(i<s.length&&s[i]!=="\n")i++;continue;}
  if(c==="/"&&n==="*"){const end=s.indexOf("*/",i+2);if(end<0)throw Error("Unterminated comment in dump");i=end+2;continue;}
  if(c==="'"||c==='"'||c==="\x60"||c==="["){
   const close=c==="["?"]":c;i++;let closed=false;
   while(i<s.length){if(s[i]===close){if(c!=="["&&s[i+1]===close){i+=2;continue;}i++;closed=true;break;}i++;}
   if(!closed)throw Error("Unterminated quoted SQL in dump");continue;
  }
  if(/[A-Za-z_]/.test(c)){let j=i+1;while(j<s.length&&/[A-Za-z_0-9$]/.test(s[j]))j++;word(s.slice(i,j));i=j;continue;}
  if(c===";"&&(!trigger||inBody&&terminal)){flush(i+1);i++;continue;}
  i++;
 }
 if(words.length){if(trigger&&!terminal)throw Error("Unterminated trigger in dump");flush(s.length);}
 return result;
}
export function replayDump(raw) {
 const db=new DatabaseSync(":memory:",{allowExtension:false,enableForeignKeyConstraints:false});
 let skippedTriggers=0;
 try{
  db.exec("PRAGMA foreign_keys=OFF");
  for(const entry of splitDump(raw)){
   if(entry.trigger){skippedTriggers++;continue;}
   const [a,b]=entry.words;
   if(["PRAGMA","BEGIN","COMMIT","END","ROLLBACK"].includes(a))continue;
   if(a==="DELETE"&&/^\s*(?:(?:--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*DELETE\s+FROM\s+["`\[]?sqlite_sequence["`\]]?\s*;?\s*$/i.test(entry.sql))continue;
   if(!(a==="CREATE"&&["TABLE","INDEX","UNIQUE"].includes(b)||a==="INSERT"||a==="REPLACE"))
    throw Error("Unexpected dump statement type: "+a+" "+b);
   try{db.exec(entry.sql);}catch(e){throw Error("SQLite restore failed ("+a+" "+b+", "+safeMessage(e)+")");}
  }
  const integrity=db.prepare("PRAGMA integrity_check").all();
  if(integrity.length!==1||integrity[0].integrity_check!=="ok")throw Error("SQLite integrity check failed");
  const violations=db.prepare("PRAGMA foreign_key_check").all();
  if(violations.length)throw Error("SQLite snapshot contains foreign key violations: "+violations.length);
  return {db,skippedTriggers};
 }catch(e){db.close();throw e;}
}
export function normalizeConnection(raw){
 const value=raw.replace(/^\uFEFF/,"").trim();
 const wrapped=/^psql\s+(['"])(postgres(?:ql)?:\/\/[^\r\n]+)\1$/i.exec(value);
 const quoted=/^(['"])(postgres(?:ql)?:\/\/[^\r\n]+)\1$/i.exec(value);
 const result=wrapped?.[2]??quoted?.[2]??value;
 if(!/^postgres(?:ql)?:\/\/[^\s]+$/i.test(result))throw Error("Connection input invalid: copy the full connection URI for the requested branch, not a masked example.");
 return result;
}
export function validateConnection(raw,mode="development"){
 if(!["development","production","review"].includes(mode))throw Error("Invalid target mode");
 const production=mode==="production",hostExpected=production?prodHost:mode==="review"?reviewHost:devHost,hosts=production?allowedProdHosts:mode==="review"?allowedReviewHosts:allowedDevHosts;
 let u;
 try{u=new URL(normalizeConnection(raw));}catch{throw Error("Connection input invalid: copy the full connection URI for the requested branch, not a masked example.");}
 if(u.password.includes("*"))throw Error("Connection input invalid: copy the unmasked connection URI.");
 if(!hosts.has(u.hostname)){
  const host=/^ep-[a-z0-9-]+\.c-10\.eu-central-1\.aws\.neon\.tech$/.test(u.hostname)?u.hostname:"unrecognized host";
  const type=u.hostname.startsWith("ep-square-hall-bhib0clw")?"production endpoint":host;
  throw Error("Connection refused: clipboard contains "+type+". Expected "+mode+" endpoint "+hostExpected+".");
 }
 if(!["postgres:","postgresql:"].includes(u.protocol)||u.port&&u.port!=="5432"||u.pathname!=="/neondb"||!u.username||!u.password)throw Error("Connection refused: select database neondb and copy the full URI for the requested branch with credentials.");
 return {host:hostExpected,port:5432,database:"neondb",user:decodeURIComponent(u.username),password:decodeURIComponent(u.password),ssl:{rejectUnauthorized:true},enableChannelBinding:true,connectionTimeoutMillis:20000};
}
async function promptSecret(){
 const input=process.stdin;
 if(!input.isTTY)throw Error("Run in interactive CMD");
 emitKeypressEvents(input);
 input.setRawMode(true);input.resume();
 process.stdout.write("Paste the Neon development connection string (hidden), then press Enter: ");
 return await new Promise((ok,fail)=>{
  let value="";
  const listener=(str,key)=>{
   if(key?.ctrl&&key.name==="c"){cleanup();fail(Error("Cancelled"));return;}
   if(key?.name==="return"||key?.name==="enter"||str==="\r"||str==="\n"){cleanup();ok(value);return;}
   if(key?.name==="backspace"){value=value.slice(0,-1);return;}
   if(typeof str==="string"&&!key?.ctrl&&!key?.meta&&str!=="\t")value+=str;
  };
  function cleanup(){input.off("keypress",listener);input.setRawMode(false);input.pause();process.stdout.write("\n");}
  input.on("keypress",listener);
 });
}
export async function connectionFromClipboard(mode="development"){
 if(!["development","production","review"].includes(mode))throw Error("Invalid target mode");
 if(process.platform!=="win32")throw Error("Clipboard mode requires Windows.");
 const input=process.stdin;
 if(!input.isTTY)throw Error("Run in interactive CMD");
 emitKeypressEvents(input);
 for(;;){
  process.stdout.write("Copy the "+mode.toUpperCase()+" URI in Neon ("+(mode==="production"?"ep-square-hall-bhib0clw":mode==="review"?"ep-sparkling-dawn-bhdzajew":"ep-flat-cake-bh4l03wk")+"), return here, and press Enter only (Ctrl+C cancels): ");
  await new Promise((ok,fail)=>{
   input.setRawMode(true);input.resume();
   const listener=(str,key)=>{
    if(key?.ctrl&&key.name==="c"){cleanup();fail(Error("Cancelled"));return;}
    if(key?.name==="return"||key?.name==="enter"||str==="\r"||str==="\n"){cleanup();ok();}
   };
   function cleanup(){input.off("keypress",listener);input.setRawMode(false);input.pause();process.stdout.write("\n");}
   input.on("keypress",listener);
  });
  const result=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Clipboard -Raw"],{encoding:"utf8",windowsHide:true,timeout:10000,maxBuffer:16384});
  if(result.error||result.status!==0||!result.stdout.trim()){console.log("Clipboard could not be read. Copy the requested branch URI again.");continue;}
  try{const config=validateConnection(result.stdout,mode);console.log((mode==="production"?"Production":mode==="review"?"Isolated review":"Development")+" endpoint verified: "+config.host);return config;}
  catch(e){console.log(e.message+" No database connection made. Try again.");}
 }
}
export function topoOrder(tables,dependencies){
 const result=[],remaining=new Set(tables);
 while(remaining.size){
  const ready=[...remaining].filter(t=>!(dependencies.get(t)??[]).some(d=>remaining.has(d))).sort();
  if(!ready.length)throw Error("Foreign key cycle: "+[...remaining].join(", "));
  for(const t of ready){result.push(t);remaining.delete(t);}
 }
 return result;
}
function asValue(value,type){
 if(value===null)return null;
 if(type==="bytea"){if(!(value instanceof Uint8Array))throw Error("Expected binary column");return Buffer.from(value);}
 if(["bigint","integer","smallint"].includes(type)){if(!/^-?\d+$/.test(String(value)))throw Error("Invalid integer");return String(value);}
 if(typeof value!=="string")throw Error("Unexpected column type: "+type);
 return value;
}
function rowHash(row,cols){
 return createHash("sha256").update(JSON.stringify(cols.map(c=>{
  const v=asValue(row[c.column_name],c.data_type);
  return Buffer.isBuffer(v)?["binary",v.toString("base64")]:v;
 }))).digest("hex");
}
function tableHash(hashes){return createHash("sha256").update(hashes.sort().join("\n")).digest("hex");}

async function main(){
 const filename=resolve(process.argv[2]??join(homedir(),"Desktop","BGR-migration-backup.sql"));
 const auditOnly=process.argv.includes("--audit-only");
 const production=process.argv.includes("--production");
 if(production&&(!process.argv.includes("--clipboard")||!process.argv.includes("--confirm-frozen-production")||auditOnly||!process.argv[2]||process.argv[2].startsWith("--")))throw Error("Production requires a fresh explicit snapshot path, --production --clipboard --confirm-frozen-production.");
 if(!existsSync(filename))throw Error("Backup not found: "+filename);
 if(production&&existsSync(resolve(".wrangler/neon-production-import.json")))throw Error("Production import receipt already exists; do not overwrite or reimport.");
 if(production){const age=Date.now()-statSync(filename).mtimeMs;if(age<0||age>30*60*1000)throw Error("Production snapshot must be freshly exported within 30 minutes.");await assertSourceFrozen();}
 const raw=readFileSync(filename,"utf8").replace(/^\uFEFF/,"");
 console.log("Backup SHA-256: "+createHash("sha256").update(raw).digest("hex"));
 const {db,skippedTriggers}=replayDump(raw);
 let client,connected=false,inTransaction=false,stage="source audit";
 try{
  const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(r=>r.name).filter(n=>!ignored.has(n));
  const sourceCounts=new Map(tables.map(t=>[t,Number(db.prepare("SELECT count(*) AS n FROM "+quoteIdent(t)).get().n)]));
  console.log("SQLite snapshot: "+tables.length+" application tables; "+skippedTriggers+" source triggers excluded from replay.");
  for(const t of tables)console.log(t+": "+sourceCounts.get(t));
  if(auditOnly){console.log("AUDIT SUCCESS (no database connection)");return;}
  if(tables.length!==expectedTables)throw Error("Unexpected source table count: "+tables.length+"; expected "+expectedTables+". Stop for schema review.");
  stage="connection";
  const require=createRequire(import.meta.url);
  let pg;try{pg=require("pg");}catch(e){if(production)throw e;pg=createRequire(resolve(".wrangler/neon-import/package.json"))("pg");}
  const {Client}=pg;
  const config=process.argv.includes("--clipboard")?await connectionFromClipboard(production?"production":"development"):validateConnection(await promptSecret());
  client=new Client(config);await client.connect();connected=true;
  stage="target validation";
  await client.query("BEGIN");inTransaction=true;
  await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='180s'");
  const meta=(await client.query("SELECT table_name,column_name,data_type,is_identity FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position")).rows;
  const target=new Map();for(const c of meta){if(!target.has(c.table_name))target.set(c.table_name,[]);target.get(c.table_name).push(c);}
  if(target.size!==expectedTables||tables.some(t=>!target.has(t)))throw Error("Neon target schema differs from backup. No import performed.");
  await client.query("LOCK TABLE "+tables.map(t=>"public."+quoteIdent(t)).join(",")+" IN ACCESS EXCLUSIVE MODE");
  for(const t of tables){
   const names=db.prepare("PRAGMA table_info("+quoteIdent(t)+")").all().map(r=>r.name);
   const cols=target.get(t).map(c=>c.column_name);
   if(names.length!==cols.length||names.some(n=>!cols.includes(n)))throw Error("Column mismatch in "+t);
   if((await client.query("SELECT count(*) AS n FROM public."+quoteIdent(t))).rows[0].n!=="0")throw Error("Target not empty: "+t+". No rows overwritten.");
  }
  const deps=(await client.query("SELECT child.relname AS child,parent.relname AS parent FROM pg_constraint k JOIN pg_class child ON child.oid=k.conrelid JOIN pg_namespace n ON n.oid=child.relnamespace JOIN pg_class parent ON parent.oid=k.confrelid WHERE k.contype='f' AND n.nspname='public'")).rows;
  const graph=new Map();for(const {child,parent} of deps){if(child===parent)throw Error("Self-referencing table requires explicit review: "+child);if(!graph.has(child))graph.set(child,[]);graph.get(child).push(parent);}
  const order=topoOrder(tables,graph);
  stage="transactional import";
  for(const t of tables)await client.query("ALTER TABLE public."+quoteIdent(t)+" DISABLE TRIGGER USER");
  for(const t of order){
   const cols=target.get(t),names=cols.map(c=>quoteIdent(c.column_name)).join(",");
   const stmt=db.prepare("SELECT "+names+" FROM "+quoteIdent(t));stmt.setReadBigInts(true);
   const hashes=[];let batch=[],bytes=0;
   async function flush(){
    if(!batch.length)return;
    const values=batch.flat();
    const placeholders=batch.map((row,i)=>"("+row.map((_,j)=>"$"+(i*cols.length+j+1)).join(",")+")").join(",");
    await client.query("INSERT INTO public."+quoteIdent(t)+" ("+names+") VALUES "+placeholders,values);
    batch=[];bytes=0;
   }
   for(const row of stmt.iterate()){
    hashes.push(rowHash(row,cols));
    const vals=cols.map(c=>asValue(row[c.column_name],c.data_type));
    const size=vals.reduce((a,v)=>a+(Buffer.isBuffer(v)?v.length:v===null?0:Buffer.byteLength(v)),0);
    if(batch.length>=100||bytes+size>2*1024*1024)await flush();
    batch.push(vals);bytes+=size;
   }
   await flush();
   const dest=(await client.query("SELECT "+names+" FROM public."+quoteIdent(t))).rows;
   if(dest.length!==sourceCounts.get(t)||tableHash(hashes)!==tableHash(dest.map(r=>rowHash(r,cols))))throw Error("Row count or content verification failed: "+t);
   for(const col of cols.filter(c=>c.is_identity==="YES")){
    const max=(await client.query("SELECT max("+quoteIdent(col.column_name)+") AS m FROM public."+quoteIdent(t))).rows[0].m;
    const next=max===null?1n:BigInt(max)+1n;
    await client.query("ALTER TABLE public."+quoteIdent(t)+" ALTER COLUMN "+quoteIdent(col.column_name)+" RESTART WITH "+next);
   }
   console.log("Verified "+t+": "+dest.length+" rows");
  }
  for(const t of tables)await client.query("ALTER TABLE public."+quoteIdent(t)+" ENABLE TRIGGER USER");
  if(production){
   stage="guest schema";
   await client.query(readFileSync(new URL("../migrations-neon/05-guest-voting.sql",import.meta.url),"utf8"));
   const check=(await client.query("SELECT (SELECT count(*) FROM guest_vote_events) AS guests,(SELECT count(*) FROM guest_vote_daily_keys) AS keys")).rows[0];
   if(check.guests!=="0"||check.keys!=="0")throw Error("Unexpected guest ballots in fresh target");
   await assertSourceFrozen();
  }
  stage="commit";
  await client.query("COMMIT");inTransaction=false;
  if(production){
   const receipt=resolve(".wrangler/neon-production-import.json");mkdirSync(dirname(receipt),{recursive:true});
   writeFileSync(receipt,JSON.stringify({target:prodHost,sourceSha256:createHash("sha256").update(raw).digest("hex"),importedAt:new Date().toISOString(),tables:Object.fromEntries(sourceCounts),guestSchema:true},null,2)+"\n",{flag:"wx"});
  }
  console.log("IMPORT SUCCESS: "+tables.length+" tables, "+[...sourceCounts.values()].reduce((a,b)=>a+b,0)+" rows, content hashes matched. "+(production?"Production baseline and guest schema verified.":"Development only."));
 }catch(e){
  if(inTransaction)await client.query("ROLLBACK").catch(()=>{});
  if(stage==="connection"||stage==="transactional import"||stage==="guest schema"||stage==="commit"){const code=safeMessage(e);const detail=/^Connection (?:refused|input invalid):/.test(String(e.message))?e.message:code==="MODULE_NOT_FOUND"?"PostgreSQL driver missing; run the documented npm install command.":code;throw Error("Import stopped at "+stage+" ("+detail+"). No credentials or row data printed. If connection failed during commit, verify target counts before retry.");}
  throw e;
 }finally{if(connected)await client.end().catch(()=>{});db.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
