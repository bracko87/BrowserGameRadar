// Separate backend custom domain. No public SQL endpoint or Cloudflare API token.
import worker from "./worker";
import { awardPlatformPoints, platformPointsCron } from "./platform-points";
import { googleConfigured, googleRoute, type GoogleEnv } from "./google-auth";
import { recordVisitor, voteForGame, guestVoteForGame } from "./voting";
import { recordHomepageVisit } from "./homepage-activity";
import { recordOutboundClick } from "./monitoring";
import { sponsored } from "./marketplace";
import { advertisingMedia } from "./advertising-media";
import { stripeAdConfig, stripeAdConfigurationIssues, advertisingWebhook, type StripeAdEnv } from "./stripe-ads";
import { hostedBeta } from "./hosted-beta";
import { receiptDigest, receiveSubmission } from "./submissions";
import { submissionPage } from "./public-pages";
import { hostedReviewAdmin, privateReviewMedia, reviewMedia } from "./review-admin";
import { guestConfig, guestPage, verifyGuest, type GuestEnv } from "./guest-intake";
import { hostedAuthPaths, hostedAuth, hostedAccount, userSession, credentialPreflight } from "./hosted-accounts";
import { communityPaths, communityPostPaths, communityRoute, communityPublic, accountNavigation } from "./community";

const canonical="https://www.browsergameradar.com";
function secure(response:Response) {
 const headers=new Headers(response.headers);
 headers.set("Cache-Control","private, no-store");
 headers.set("X-Robots-Tag","noindex, nofollow");
 headers.set("X-Content-Type-Options","nosniff");
 headers.set("Referrer-Policy","no-referrer");
 headers.set("X-Frame-Options","DENY");
 if(headers.get("Content-Type")?.startsWith("text/html"))headers.set("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
 return new Response(response.body,{status:response.status,headers});
}
async function equal(a:string,b:string) {
 const [x,y]=await Promise.all([receiptDigest(a),receiptDigest(b)]);
 let diff=0;for(let i=0;i<x.length;i++)diff|=x.charCodeAt(i)^y.charCodeAt(i);
 return diff===0;
}
type BackendEnv={DB:D1Database;BGR_GATEWAY_KEY?:string;BGR_ACCOUNTS_LIVE?:string;BGR_RELEASE_COMMIT?:string}&GuestEnv&GoogleEnv&StripeAdEnv&{BGR_AD_RETURN_ORIGIN?:string};
export async function backendFetch(request:Request,env:BackendEnv,providerFetch:typeof fetch=(input,init)=>fetch(input,init), demoVotes=false) {
 const url=new URL(request.url);
 if(url.origin!=="https://api.browsergameradar.com")return secure(new Response("Not found",{status:404}));
 const key=env.BGR_GATEWAY_KEY;
 if(typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))return secure(new Response("Backend configuration unavailable",{status:503}));
 const supplied=request.headers.get("x-bgr-gateway-key")??"";
 if(!/^[a-f0-9]{64}$/.test(supplied)||!await equal(supplied,key))return secure(new Response("Not found",{status:404}));
 const route=url.pathname.replace(/\/+$/,"");
 // The gateway authenticates the internal hop; Stripe's signature authenticates the event.
 if(route==="/stripe-advertising-webhook"){
  if(env.BGR_AD_STRIPE_MODE!=="live")return secure(new Response("Advertising payments disabled",{status:503}));
  const config=stripeAdConfig(env,canonical,providerFetch);
  return secure(await advertisingWebhook(request,env.DB,config));
 }
 const isOwner=request.headers.get("x-bgr-owner")==="1";
 if((route==="/review-admin"||route.startsWith("/admin-media/"))&&!isOwner)return secure(new Response("Owner login required",{status:403}));
 if(!["GET","HEAD","POST"].includes(request.method))return secure(new Response("Method not allowed",{status:405}));
 if(request.method==="POST"&&(request.headers.get("origin")!==canonical||!(["/submit","/review-admin","/verify-submission","/internal/admin-email-check","/internal/credential-preflight","/game/vote","/game/guest-vote","/game/visit","/auth/google/start"].includes(route)||hostedAuthPaths.has(route)||communityPostPaths.has(route))))return secure(new Response("Request blocked",{status:403}));
 const target=new URL(canonical);target.pathname=url.pathname;target.search=url.search;
 const headers=new Headers();
 for(const name of ["content-type","accept","content-length"]) {
   const value=request.headers.get(name);if(value)headers.set(name,value);
 }
 if(request.method==="POST")headers.set("origin",canonical);
 // The existing application still enforces its protected owner routes. This
 // credential exists only on the server-to-server hop, never in the browser.
 if(isOwner)headers.set("authorization","Basic "+btoa("owner:"+key));
 const token=userSession(request);if(token)headers.set("cookie","__Host-bgr-user="+token);
 if(route==="/auth/google/callback"){const parts=(request.headers.get("cookie")??"").split(";").map(v=>v.trim()).filter(v=>v.startsWith("__Host-bgr-google="));if(parts.length===1&&/^__Host-bgr-google=[a-f0-9]{64}$/.test(parts[0]))headers.set("cookie",[headers.get("cookie"),parts[0]].filter(Boolean).join("; "));}
 try{
  // The gateway bounds POST bodies before this hop. Buffering preserves Web Request
  // compatibility in both workerd and Node (which requires duplex for streams).
  const internal=new Request(target.href,{method:request.method,headers,body:request.method==="POST"?await request.arrayBuffer():null});
  const guest=guestConfig(env,request.headers.get("x-bgr-public-origin")??"",key,providerFetch);
  if(route==="/internal/admin-email-check"){
   if(request.method!=="POST")return secure(new Response("Not found",{status:404}));
   const candidate=request.headers.get("x-bgr-admin-email")??"",expected=(env.BGR_ADMIN_EMAIL??"").trim().toLowerCase();
   if(!expected)return secure(new Response("Admin identity not configured",{status:503}));
   return secure(new Response(null,{status:candidate.length<=254&&await equal(candidate,expected)?204:401}));
  }
  const adPayments=env.BGR_AD_STRIPE_MODE===undefined?undefined:stripeAdConfig(env,env.BGR_AD_RETURN_ORIGIN??canonical,providerFetch);
  const live=env.BGR_ACCOUNTS_LIVE==="enabled"&&!!guest;
  if(route==="/internal/credential-preflight")return secure(live&&request.method==="POST"?await credentialPreflight(internal,env.DB):new Response("Not found",{status:404}));
  // Published review media is independent of account identity; private media retains its owner checks.
  const publicMedia=/^\/review-media\/([a-f0-9-]{36})$/.exec(route);
  if(publicMedia&&request.method==="GET")return secure(await reviewMedia(env.DB,publicMedia[1],true));
  const account=live?await hostedAccount(internal,env.DB):null;
  const adMedia=/^\/ad-media\/([a-f0-9-]{36})$/.exec(route);
  if(adMedia)return secure(request.method==="GET"||request.method==="HEAD"?await advertisingMedia(env.DB,adMedia[1],account?.id??null,isOwner,request.method==="HEAD"):new Response(null,{status:405}));
  const googleEnabled=live&&googleConfigured(env,request.headers.get("x-bgr-public-origin")??"");
  if(route==="/auth/google/start"||route==="/auth/google/callback")return secure(googleEnabled?await googleRoute(internal,env.DB,env,account,providerFetch):new Response("Google sign-in is not configured.",{status:503}));
  const visitorAnalytics=request.headers.get("x-bgr-analytics-enabled")==="1";
  if(route==="/game/visit"){
   if(request.method!=="POST")return secure(new Response(null,{status:405}));
   if(!visitorAnalytics||request.headers.get("x-bgr-analytics-consent")!=="yes")return secure(new Response(null,{status:204}));
   return secure(await recordOutboundClick(internal,env.DB,request.headers.get("x-bgr-outbound-key")??""));
  }
  const guestBallot={browser:request.headers.get("x-bgr-guest-browser")??"",network:request.headers.get("x-bgr-guest-network")??"",day:request.headers.get("x-bgr-guest-day")??""};
  if(route==="/game/guest-vote")return secure(live&&!demoVotes?(account?await voteForGame(internal,env.DB,account,false,true,guestBallot):await guestVoteForGame(internal,env.DB,guestBallot)):new Response("Voting unavailable.",{status:503}));
  if(route==="/game/vote")return secure(live?await voteForGame(internal,env.DB,account,demoVotes,request.headers.get("x-bgr-guest-enabled")==="1",guestBallot):new Response("Voting unavailable",{status:503}));
  if((demoVotes||visitorAnalytics&&request.headers.get("x-bgr-analytics-consent")==="yes")&&request.method==="GET"&&request.headers.has("x-bgr-visitor-key")){try{await recordVisitor(env.DB,request.headers.get("x-bgr-visitor-key")??"");}catch{ /* Analytics must not block browsing. */ }}
  if(live&&guest&&hostedAuthPaths.has(route))return secure(await accountNavigation(await hostedAuth(internal,env.DB,guest,googleEnabled),account));
  if(live&&guest&&communityPaths.has(route))return secure(await accountNavigation(await communityRoute(internal,env.DB,account,guest,googleEnabled,adPayments,isOwner),account));
  if(route==="/review-admin"){
   if(request.method==="GET"&&url.searchParams.get("section")==="ads"&&url.searchParams.get("stripe-check")==="1"){
    const issues=stripeAdConfigurationIssues(env,env.BGR_AD_RETURN_ORIGIN??canonical);
    return secure(new Response(issues.length?"Stripe checkout unavailable. Check these settings in Netlify Functions / Production:\n"+issues.join("\n"):"Stripe checkout configuration is present and valid in format. Live payments still require provider verification.",{headers:{"Content-Type":"text/plain; charset=utf-8"}}));
   }
   return secure(await hostedReviewAdmin(internal,env.DB,guest??undefined,demoVotes,visitorAnalytics,adPayments));
  }
  const privateMedia=/^\/admin-media\/([a-f0-9-]{36})$/.exec(route);
  if(privateMedia&&request.method==="GET")return secure(await privateReviewMedia(env.DB,privateMedia[1]));
  if(route==="/submit"||route==="/verify-submission"){
    if(guest){
      if(route==="/verify-submission")return secure(await verifyGuest(internal,env.DB,guest));
      if(request.method==="GET")return secure(await accountNavigation(submissionPage(true,false,true,true,live),account));
      if(request.method==="POST")return secure(await receiveSubmission(internal,env.DB,undefined,true,guest));
      return secure(new Response("Method not allowed",{status:405}));
    }
    if(!isOwner||route==="/verify-submission")return secure(guestPage("Submit your game","Public submissions are not open yet. Administrator notification configuration is being completed. No administrator login is required for guest submissions.",503));
    // Preserve the existing owner-only acceptance path until public configuration is ready.
  }
  const result=await hostedBeta(internal,env.DB,key);
  if(result)return secure(result);
  if(live&&request.method==="GET"&&url.pathname==="/"&&request.headers.get("x-bgr-home-visit")==="1"){try{await recordHomepageVisit(env.DB);}catch{/* Aggregate metrics must not block browsing. */}}
  const community=live?await communityPublic(internal,env.DB,account,demoVotes,visitorAnalytics,request.headers.get("x-bgr-guest-enabled")==="1"&&!demoVotes?guestBallot:undefined):null;
  const response=community??await worker.fetch(internal,{DB:env.DB,PUBLIC_PREVIEW:"disabled",SUBMISSIONS_PILOT:"disabled",ACCOUNTS_PILOT:"disabled",LOCAL_REVIEW_ADMIN_KEY:"disabled",VOTES_LIVE:live?"enabled":"disabled"});
  return secure(await accountNavigation(live?await sponsored(response,env.DB,url.pathname):response,account));
 }catch{return secure(new Response("Backend temporarily unavailable",{status:503}));}
}
export default {
 async scheduled(controller,env){
  if(controller.cron===platformPointsCron)await awardPlatformPoints(env.DB,controller.scheduledTime);
 },
 async fetch(request,env){
 const response=await backendFetch(request,env);
 const commit=env.BGR_RELEASE_COMMIT??"";
 if(!/^[a-f0-9]{40}$/.test(commit))return response;
 const headers=new Headers(response.headers);headers.set("x-bgr-backend-release",commit);
 return new Response(response.body,{status:response.status,headers});
}} satisfies ExportedHandler<BackendEnv>;
