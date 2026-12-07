// Isolated email provider simulation; any other outbound request is rejected.
import {backendFetch} from "../../src/netlify-backend";
const key="a".repeat(64);
const providerFetch:typeof fetch=async (input,init)=>{
 const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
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
 return backendFetch(new Request(target.href,request),{DB:env.DB,BGR_GATEWAY_KEY:key,BGR_PUBLIC_INTAKE:"enabled",BGR_RESEND_API_KEY:"re_synthetic",BGR_MAIL_FROM:"sender@example.com",BGR_ADMIN_EMAIL:"administrator@example.com"},providerFetch);
}};
