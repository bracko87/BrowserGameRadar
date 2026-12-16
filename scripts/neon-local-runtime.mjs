// Localhost-only Node backend; never read production environment credentials.
import pg from "pg";
import {build} from "esbuild";
import {emitKeypressEvents} from "node:readline";
import {spawnSync} from "node:child_process";
import {connectionFromClipboard} from "./neon-import-d1.mjs";
import {createNeonUpstream} from "../server/neon-runtime.mjs";
import {createPostgresDatabase} from "../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../server/postgres-application-sql.mjs";
import {stripeAdConfig,advertisingWebhook,verifyAdvertisingPrice} from "../src/stripe-ads.ts";

// Accept clipboard values without printing them or persisting them. This avoids
// CMD set /p paste and quoting issues on Windows. The mode still refuses live keys.
const stripeFields=[
 ["BGR_AD_STRIPE_KEY",/^(?:sk_test_|rk_test_)[A-Za-z0-9_]+$/,"Stripe sandbox SECRET key (sk_test_ or rk_test_)"],
 ["BGR_AD_STRIPE_PRICE",/^price_[A-Za-z0-9_]+$/,"Stripe sandbox Price ID (price_)"],
 ["BGR_AD_STRIPE_WEBHOOK",/^whsec_[A-Za-z0-9_]+$/,"Stripe CLI webhook signing secret (whsec_)"]
];
async function stripeClipboardValue(name,pattern,hint){
 const input=process.stdin;
 if(process.platform!=="win32"||!input.isTTY)throw Object.assign(Error("Interactive Windows CMD required for clipboard setup"),{code:"STRIPE_CLIPBOARD_UNAVAILABLE"});
 emitKeypressEvents(input);
 for(;;){
  process.stdout.write("Copy "+hint+", return here and press Enter ONLY (Ctrl+C cancels): ");
  await new Promise((ok,fail)=>{
   input.setRawMode(true);input.resume();
   function cleanup(){input.off("keypress",listener);input.setRawMode(false);input.pause();process.stdout.write("\n");}
   function listener(str,key){
    if(key?.ctrl&&key.name==="c"){cleanup();fail(Object.assign(Error("Cancelled"),{code:"STRIPE_SETUP_CANCELLED"}));return;}
    if(key?.name==="return"||key?.name==="enter"||str==="\r"||str==="\n"){cleanup();ok();}
   }
   input.on("keypress",listener);
  });
  const result=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Clipboard -Raw"],{encoding:"utf8",windowsHide:true,timeout:10000,maxBuffer:16384});
  const value=result.status===0&&!result.error?String(result.stdout??"").replace(/^\uFEFF/,"").trim():"";
  if(pattern.test(value)){console.log(name+": accepted (format only; value hidden).");return value;}
  console.log(name+": clipboard does not contain the expected value. Copy ONLY the "+hint+" and try again. No secret printed.");
 }
}
export async function startNeonLocal({key,ownerEmail,ownerPassword,syntheticOrigin,localOrigin,reviewMode=false}){
 const clipboardSetup=process.argv.includes("--stripe-sandbox");
 const requested=clipboardSetup||process.env.BGR_AD_STRIPE_MODE==="test";
 const testStripe={BGR_AD_STRIPE_MODE:"test",BGR_AD_STRIPE_KEY:process.env.BGR_AD_STRIPE_KEY,BGR_AD_STRIPE_PRICE:process.env.BGR_AD_STRIPE_PRICE,BGR_AD_STRIPE_WEBHOOK:process.env.BGR_AD_STRIPE_WEBHOOK,BGR_AD_RETURN_ORIGIN:localOrigin};
 if(clipboardSetup){
  console.log("Stripe sandbox clipboard setup: values are held in memory only. Do not paste them into CMD.");
  for(const [name,pattern,hint] of stripeFields){
   if(name==="BGR_AD_STRIPE_PRICE"&&pattern.test(testStripe[name]??"")){console.log(name+": existing Price ID accepted.");continue;}
   testStripe[name]=await stripeClipboardValue(name,pattern,hint);
  }
 }
 const stripe=stripeAdConfig(testStripe,localOrigin);
 const stripeEnabled=requested&&!!stripe;
 if(requested&&!stripe){
  for(const [name,pattern,hint] of stripeFields){
   if(!pattern.test(testStripe[name]??""))console.error("Stripe local configuration: "+name+" is missing or invalid; expected "+hint+".");
  }
  console.error("Local Stripe preflight refused startup. No credentials printed; live keys are never accepted locally.");
  throw Object.assign(Error("Local Stripe configuration invalid"),{code:"STRIPE_TEST_CONFIG_INVALID"});
 }
 if(stripeEnabled){
  console.log("Stripe sandbox configuration format verified. Checking the actual Stripe price (read-only)...");
  try{await verifyAdvertisingPrice(stripe);console.log("Stripe sandbox price verified: active, EUR 9.00, one-off, tax inclusive, test mode.");}
  catch(error){
   const code=typeof error?.code==="string"&&/^STRIPE_PRICE_[A-Z0-9_]+$/.test(error.code)?error.code:"STRIPE_PRICE_CONNECTION_ERROR";
   console.error("Stripe sandbox price check failed: "+code+". No secret printed. No payment or database operation performed.");
   throw Object.assign(Error("Stripe sandbox price preflight failed"),{code});
  }
 }
 else console.log("Stripe sandbox checkout disabled for this local session.");
 const config=await connectionFromClipboard(reviewMode?"review":"development"); // exact branch endpoint only
 const bundle=await build({entryPoints:["src/netlify-backend.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
 const {backendFetch}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
 const pool=new pg.Pool({...config,max:3,idleTimeoutMillis:10000,statement_timeout:18000,query_timeout:22000});
 pool.on("error",error=>console.error("Local Neon idle connection error ("+String(error.code??"connection").replace(/[^a-zA-Z0-9_-]/g,"")+")"));
 try{
  const result=await pool.query("SELECT count(*)::int AS n FROM games");
  console.log((reviewMode?"Neon isolated production-snapshot catalogue: ":"Neon development catalogue: ")+result.rows[0].n+" games (no seed or import run).");
  const messages=[];

  const providerFetch=async(input,init)=>{
   const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
   if(stripeEnabled&&url.startsWith("https://api.stripe.com/v1/")&&new Headers(init?.headers).get("authorization")==="Bearer "+stripe.key)return fetch(input,init);
   if(url!=="https://api.resend.com/emails")return new Response("External provider blocked in local development",{status:403});
   let data;try{data=JSON.parse(String(init?.body));}catch{return new Response("Invalid synthetic mail",{status:400});}
   if(data.from!=="Browser Game Radar <sender@example.com>"||!Array.isArray(data.to)||typeof data.subject!=="string"||typeof data.text!=="string")return new Response("Invalid synthetic mail",{status:400});
   // Only retain mail in memory. Never contact an actual provider.
   messages.push({to:data.to,subject:data.subject,text:data.text});
   if(messages.length>100)messages.shift();
   return Response.json({id:"local-"+crypto.randomUUID()});
  };
  const env={...(stripeEnabled?testStripe:{BGR_AD_STRIPE_MODE:"disabled"}),BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:ownerPassword,BGR_ADMIN_EMAIL:ownerEmail,BGR_PREVIEW_ORIGIN:syntheticOrigin,BGR_PUBLIC_INTAKE:"enabled",BGR_ACCOUNTS_LIVE:"enabled",BGR_RESEND_API_KEY:"re_synthetic",BGR_MAIL_FROM:"sender@example.com",BGR_VISITOR_ANALYTICS:"enabled",BGR_GUEST_VOTING:"enabled",BGR_GUEST_VOTE_KEY:"local-development-only-ballot-key-v1"};
  return {env,adWebhook:async(request)=>advertisingWebhook(request,createPostgresDatabase(pool,{translateSql:postgresApplicationSql}),stripeEnabled?stripeAdConfig(testStripe,localOrigin,providerFetch):null),upstream:createNeonUpstream({pool,env,backendFetch,providerFetch,demoVotes:false}),readMail:async()=>messages.slice(),stop:()=>pool.end()};
 }catch(error){await pool.end();throw error;}
}
