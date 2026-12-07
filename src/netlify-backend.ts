// Separate backend custom domain. No public SQL endpoint or Cloudflare API token.
import worker from "./worker";
import { hostedBeta } from "./hosted-beta";
import { receiptDigest, receiveSubmission } from "./submissions";
import { submissionPage } from "./public-pages";
import { hostedReviewAdmin, privateReviewMedia } from "./review-admin";
import { guestConfig, guestPage, verifyGuest, type GuestEnv } from "./guest-intake";

const canonical="https://www.browsergameradar.com";
function secure(response:Response) {
 const headers=new Headers(response.headers);
 headers.set("Cache-Control","private, no-store");
 headers.set("X-Robots-Tag","noindex, nofollow");
 headers.set("X-Content-Type-Options","nosniff");
 headers.set("Referrer-Policy","no-referrer");
 headers.set("X-Frame-Options","DENY");
 return new Response(response.body,{status:response.status,headers});
}
async function equal(a:string,b:string) {
 const [x,y]=await Promise.all([receiptDigest(a),receiptDigest(b)]);
 let diff=0;for(let i=0;i<x.length;i++)diff|=x.charCodeAt(i)^y.charCodeAt(i);
 return diff===0;
}
type BackendEnv={DB:D1Database;BGR_GATEWAY_KEY?:string}&GuestEnv;
export async function backendFetch(request:Request,env:BackendEnv,providerFetch:typeof fetch=(input,init)=>fetch(input,init)) {
 const url=new URL(request.url);
 if(url.origin!=="https://api.browsergameradar.com")return secure(new Response("Not found",{status:404}));
 const key=env.BGR_GATEWAY_KEY;
 if(typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))return secure(new Response("Backend configuration unavailable",{status:503}));
 const supplied=request.headers.get("x-bgr-gateway-key")??"";
 if(!/^[a-f0-9]{64}$/.test(supplied)||!await equal(supplied,key))return secure(new Response("Not found",{status:404}));
 const route=url.pathname.replace(/\/+$/,"");
 const isOwner=request.headers.get("x-bgr-owner")==="1";
 if((route==="/review-admin"||route.startsWith("/admin-media/"))&&!isOwner)return secure(new Response("Owner login required",{status:403}));
 if(!["GET","HEAD","POST"].includes(request.method))return secure(new Response("Method not allowed",{status:405}));
 if(request.method==="POST"&&(request.headers.get("origin")!==canonical||!["/submit","/review-admin","/verify-submission"].includes(route)))return secure(new Response("Request blocked",{status:403}));
 const target=new URL(canonical);target.pathname=url.pathname;target.search=url.search;
 const headers=new Headers();
 for(const name of ["content-type","accept","content-length"]) {
   const value=request.headers.get(name);if(value)headers.set(name,value);
 }
 if(request.method==="POST")headers.set("origin",canonical);
 // The existing application still enforces its protected owner routes. This
 // credential exists only on the server-to-server hop, never in the browser.
 if(isOwner)headers.set("authorization","Basic "+btoa("owner:"+key));
 const internal=new Request(target.href,{method:request.method,headers,body:request.method==="POST"?request.body:null});
 try{
  const guest=guestConfig(env,request.headers.get("x-bgr-public-origin")??"",key,providerFetch);
  if(route==="/review-admin")return secure(await hostedReviewAdmin(internal,env.DB,guest??undefined));
  const privateMedia=/^\/admin-media\/([a-f0-9-]{36})$/.exec(route);
  if(privateMedia&&request.method==="GET")return secure(await privateReviewMedia(env.DB,privateMedia[1]));
  if(route==="/submit"||route==="/verify-submission"){
    if(guest){
      if(route==="/verify-submission")return secure(await verifyGuest(internal,env.DB,guest));
      if(request.method==="GET")return secure(submissionPage(true,false,true,true));
      if(request.method==="POST")return secure(await receiveSubmission(internal,env.DB,undefined,true,guest));
      return secure(new Response("Method not allowed",{status:405}));
    }
    if(!isOwner||route==="/verify-submission")return secure(guestPage("Submit your game","Public submissions are not open yet. Administrator notification configuration is being completed. No administrator login is required for guest submissions.",503));
    // Preserve the existing owner-only acceptance path until public configuration is ready.
  }
  const result=await hostedBeta(internal,env.DB,key);
  if(result)return secure(result);
  return secure(await worker.fetch(internal,{DB:env.DB,PUBLIC_PREVIEW:"disabled",SUBMISSIONS_PILOT:"disabled",ACCOUNTS_PILOT:"disabled",LOCAL_REVIEW_ADMIN_KEY:"disabled"}));
 }catch{return secure(new Response("Backend temporarily unavailable",{status:503}));}
}
export default {fetch(request,env){return backendFetch(request,env);}} satisfies ExportedHandler<BackendEnv>;
