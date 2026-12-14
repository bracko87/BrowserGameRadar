// Shared Node runtime. No Cloudflare fetch, no public SQL route.
import {createPostgresDatabase} from "./postgres-d1.mjs";
import {postgresApplicationSql} from "./postgres-application-sql.mjs";
const apiOrigin="https://api.browsergameradar.com";
const endpointBase={development:"ep-flat-cake-bh4l03wk",production:"ep-square-hall-bhib0clw"};
const suffix=".c-10.eu-central-1.aws.neon.tech";
export function neonConnectionConfig(raw,mode){
 const endpoint=endpointBase[mode];
 if(!endpoint||typeof raw!=="string"||!raw.trim())throw Error("Neon connection is not configured");
 let u;try{u=new URL(raw.trim());}catch{throw Error("Invalid Neon connection configuration");}
 const allowed=new Set([endpoint,endpoint+"-pooler",endpoint+"-kws",endpoint+"-kws-pooler"].map(s=>s+suffix));
 if(!allowed.has(u.hostname)||!["postgres:","postgresql:"].includes(u.protocol)||u.port&&u.port!=="5432"||u.pathname!=="/neondb"||!u.username||!u.password||u.password.includes("*")||u.hash)throw Error("Neon connection does not match the selected environment");
 // Never let URL options override TLS or connect to a different host.
 return {host:u.hostname,port:5432,database:"neondb",user:decodeURIComponent(u.username),password:decodeURIComponent(u.password),ssl:{rejectUnauthorized:true},enableChannelBinding:true,connectionTimeoutMillis:10000};
}
const backendKeys=["BGR_GATEWAY_KEY","BGR_ACCOUNTS_LIVE","BGR_RELEASE_COMMIT","BGR_PUBLIC_INTAKE","BGR_RESEND_API_KEY","BGR_MAIL_PROVIDER","BGR_MAILERSEND_API_KEY","BGR_BREVO_API_KEY","BGR_MAIL_FROM","BGR_ADMIN_EMAIL","BGR_SUPPORT_EMAIL","BGR_GOOGLE_CLIENT_ID","BGR_GOOGLE_CLIENT_SECRET","BGR_AD_STRIPE_MODE","BGR_AD_STRIPE_KEY","BGR_AD_STRIPE_PRICE","BGR_AD_STRIPE_WEBHOOK","BGR_AD_RETURN_ORIGIN","BGR_TENNIS_VOTE_RECEIPTS","BGR_TENNIS_VOTE_SECRET"];
export function createNeonUpstream({pool,env,backendFetch,providerFetch=fetch,demoVotes=false}){
 if(typeof backendFetch!=="function")throw TypeError("Shared backend handler required");
 if(!/^[a-f0-9]{64}$/.test(env.BGR_GATEWAY_KEY??""))throw Error("Gateway key not configured");
 const DB=createPostgresDatabase(pool,{translateSql:postgresApplicationSql});
 const backendEnv={DB,BGR_AD_STRIPE_MODE:"disabled"};
 for(const key of backendKeys)if(typeof env[key]==="string")backendEnv[key]=env[key];
 return async(input,init)=>{
  const u=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
  if(u.origin!==apiOrigin||u.username||u.password||u.hash)throw Error("Unexpected backend target");
  const request=new Request(u.href,init);
  if(request.signal.aborted)throw new Error("Request cancelled");
  const response=await backendFetch(request,backendEnv,providerFetch,demoVotes);
  const commit=backendEnv.BGR_RELEASE_COMMIT??"";
  if(!/^[a-f0-9]{40}$/.test(commit))return response;
  const headers=new Headers(response.headers);headers.set("x-bgr-backend-release",commit);
  return new Response(response.body,{status:response.status,headers});
 };
}
