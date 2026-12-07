// Isolated email provider simulation; any other outbound request is rejected.
import {backendFetch} from "../../src/netlify-backend";
const key="a".repeat(64);
const providerFetch:typeof fetch=async (input,init)=>{
 const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
 if(url==="https://api.resend.com/emails"){
  const body=JSON.parse(String(init?.body));
  const idempotency=new Headers(init?.headers).get("Idempotency-Key")??"";
  if(body.from!=="Browser Game Radar <sender@example.com>"||typeof body.html!=="string"||!body.html.includes("Browser Game <span")||!body.html.includes("www.browsergameradar.com")||typeof body.text!=="string")return new Response("Missing branded email",{status:400});
  if(idempotency.startsWith("guest-admin/")&&!body.html.includes("Review submission"))return new Response("Missing review link",{status:400});
  if(idempotency.startsWith("review-decision/")&&["guest@example.com","guest2@example.com"].includes(body.to[0])&&body.reply_to==="administrator@example.com")return Response.json({id:"synthetic-decision"});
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
