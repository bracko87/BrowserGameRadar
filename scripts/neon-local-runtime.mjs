// Localhost-only Node backend; never read production environment credentials.
import pg from "pg";
import {build} from "esbuild";
import {connectionFromClipboard} from "./neon-import-d1.mjs";
import {createNeonUpstream} from "../server/neon-runtime.mjs";
import {createPostgresDatabase} from "../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../server/postgres-application-sql.mjs";
import {stripeAdConfig,advertisingWebhook} from "../src/stripe-ads.ts";

export async function startNeonLocal({key,ownerEmail,ownerPassword,syntheticOrigin,localOrigin}){
 const testStripe={BGR_AD_STRIPE_MODE:"test",BGR_AD_STRIPE_KEY:process.env.BGR_AD_STRIPE_KEY,BGR_AD_STRIPE_PRICE:process.env.BGR_AD_STRIPE_PRICE,BGR_AD_STRIPE_WEBHOOK:process.env.BGR_AD_STRIPE_WEBHOOK,BGR_AD_RETURN_ORIGIN:localOrigin};
 const stripe=stripeAdConfig(testStripe,localOrigin);
 const stripeEnabled=process.env.BGR_AD_STRIPE_MODE==="test"&&!!stripe;
 if(process.env.BGR_AD_STRIPE_MODE==="test"&&!stripe){
  const checks=[
   ["BGR_AD_STRIPE_KEY",/^(?:sk_test_|rk_test_)[A-Za-z0-9_]+$/,"a sandbox secret key beginning sk_test_ or rk_test_"],
   ["BGR_AD_STRIPE_PRICE",/^price_[A-Za-z0-9_]+$/,"a price ID beginning price_"],
   ["BGR_AD_STRIPE_WEBHOOK",/^whsec_[A-Za-z0-9_]+$/,"the Stripe CLI signing secret beginning whsec_"]
  ];
  for(const [name,pattern,hint] of checks){
   if(!pattern.test(testStripe[name]??""))console.error("Stripe local configuration: "+name+" is missing or invalid; expected "+hint+".");
  }
  console.error("Local Stripe preflight refused startup. No credentials printed; live keys are never accepted locally.");
  throw Object.assign(Error("Local Stripe configuration invalid"),{code:"STRIPE_TEST_CONFIG_INVALID"});
 }
 if(stripeEnabled)console.log("Stripe sandbox configuration format verified (provider connection not yet tested).");
 const config=await connectionFromClipboard(); // importer pins the direct development endpoint
 const bundle=await build({entryPoints:["src/netlify-backend.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
 const {backendFetch}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
 const pool=new pg.Pool({...config,max:3,idleTimeoutMillis:10000,statement_timeout:18000,query_timeout:22000});
 pool.on("error",error=>console.error("Local Neon idle connection error ("+String(error.code??"connection").replace(/[^a-zA-Z0-9_-]/g,"")+")"));
 try{
  const result=await pool.query("SELECT count(*)::int AS n FROM games");
  console.log("Neon development catalogue: "+result.rows[0].n+" games (no seed or import run).");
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
