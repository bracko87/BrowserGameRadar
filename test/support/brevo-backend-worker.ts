// Isolated test fixture; no real outbound provider requests.
import {backendFetch} from "../../src/netlify-backend";
import {guestConfig,mail} from "../../src/guest-intake";
const key="a".repeat(64);
const origin="https://browsergameradar.netlify.app";
const providerFetch:typeof fetch=async(input,init)=>{
 const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
 if(url!=="https://api.brevo.com/v3/smtp/email")return new Response("Unexpected network",{status:400});
 const data=JSON.parse(String(init?.body));
 if(new Headers(init?.headers).get("api-key")!=="synthetic-brevo"||typeof data.headers?.IdempotencyKey!=="string"||
 data.sender?.email!=="noreply@browsergameradar.com"||data.sender?.name!=="Browser Game Radar"||
 data.replyTo?.email!=="support@browsergameradar.com"||typeof data.htmlContent!=="string"||!data.htmlContent.includes("Browser Game <span")||typeof data.textContent!=="string")return new Response("Unexpected payload",{status:400});
 if(data.to[0]?.email==="suppressed@example.com")return Response.json({code:"invalid_parameter"},{status:400});
 if(data.to[0]?.email==="paused@example.com")return Response.json({},{status:201});
 if(data.to[0]?.email==="administrator@example.com"&&!data.htmlContent.includes("Review submission"))return new Response("Missing admin button",{status:400});
 if(data.to[0]?.email==="guest@example.com"&&!data.htmlContent.includes("View your game"))return new Response("Missing approval button",{status:400});
 if(data.to[0]?.email==="guest2@example.com"&&!data.htmlContent.includes("Submission information"))return new Response("Missing rejection button",{status:400});
 return Response.json({messageId:"synthetic-message"},{status:201});
};
const vars={BGR_GATEWAY_KEY:key,BGR_PUBLIC_INTAKE:"enabled",BGR_MAIL_PROVIDER:"brevo",BGR_BREVO_API_KEY:"synthetic-brevo",BGR_RESEND_API_KEY:"re_old",BGR_MAIL_FROM:"old@example.com",BGR_SUPPORT_EMAIL:"support@browsergameradar.com",BGR_ADMIN_EMAIL:"administrator@example.com"};
export default {async fetch(request:Request,env:Env){
 const u=new URL(request.url);
 if(u.pathname==="/__test-provider"){
  const config=guestConfig(vars,origin,key,providerFetch)!;
  const accepted=await mail(config,"suppressed@example.com","Test","Test","test",undefined,{kind:"signin"});
  const paused=await mail(config,"paused@example.com","Test","Test","test",undefined,{kind:"signin"});
  const missing=guestConfig({...vars,BGR_SUPPORT_EMAIL:""},origin,key,providerFetch);
  return Response.json({accepted,paused,missing:missing===null});
 }
 const target=new URL("https://api.browsergameradar.com");target.pathname=u.pathname;target.search=u.search;
 return backendFetch(new Request(target.href,request),{...vars,DB:env.DB},providerFetch);
}};
