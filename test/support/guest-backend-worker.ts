// Isolated provider simulation. No external email or challenge calls.
import {backendFetch} from "../../src/netlify-backend";
const key="a".repeat(64);
const providerFetch:typeof fetch=async (input,init)=>{
 const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
 if(url==="https://challenges.cloudflare.com/turnstile/v0/siteverify"){
  const fields=new URLSearchParams(String(init?.body));
  if(new Headers(init?.headers).get("Content-Type")!=="application/x-www-form-urlencoded")return new Response("Unexpected format",{status:400});
  if(fields.get("response")==="expired-challenge")return Response.json({success:false,"error-codes":["timeout-or-duplicate"]});
  if(fields.get("response")==="bad-secret")return Response.json({success:false,"error-codes":["invalid-input-secret"]});
  if(fields.get("response")==="wrong-host")return Response.json({success:true,hostname:"other.invalid",action:"game-submit"});
  if(fields.get("response")==="wrong-action")return Response.json({success:true,hostname:"browsergameradar.netlify.app",action:"different"});
  return Response.json({success:fields.get("response")==="synthetic-challenge",hostname:"browsergameradar.netlify.app",action:"game-submit"});
 }
 if(url==="https://api.resend.com/emails"){
  const body=JSON.parse(String(init?.body));
  const idempotency=new Headers(init?.headers).get("Idempotency-Key")??"";
  if(idempotency.startsWith("guest-verify/")&&body.to[0]==="guest@example.com"&&body.text.includes("https://browsergameradar.netlify.app/verify-submission?token="))return Response.json({id:"synthetic-verification"});
  if(idempotency.startsWith("guest-admin/")&&body.to[0]==="administrator@example.com"&&body.text.includes("/review-admin"))return Response.json({id:"synthetic-admin-notice"});
  return new Response("Unexpected test email",{status:400});
 }
 return new Response("Unexpected network",{status:400});
};
export default {async fetch(request:Request,env:Env){
 const u=new URL(request.url),target=new URL("https://api.browsergameradar.com");
 target.pathname=u.pathname;target.search=u.search;
 return backendFetch(new Request(target.href,request),{DB:env.DB,BGR_GATEWAY_KEY:key,BGR_PUBLIC_INTAKE:"enabled",BGR_TURNSTILE_SITE_KEY:"synthetic-site-key",BGR_TURNSTILE_SECRET:"synthetic-test-secret-123456",BGR_RESEND_API_KEY:"re_synthetic",BGR_MAIL_FROM:"sender@example.com",BGR_ADMIN_EMAIL:"administrator@example.com"},providerFetch);
}};
