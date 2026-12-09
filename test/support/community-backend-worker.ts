// Isolated test entry only. Mail captured in process memory; not deployed.
import {backendFetch} from "../../src/netlify-backend";
const key="a".repeat(64);
const messages:{to:string[];subject:string;text:string;reply_to?:string}[]=[];
const providerFetch:typeof fetch=async(input,init)=>{
 const url=typeof input==="string"?input:input instanceof URL?input.href:input.url;
 // Only synthetic Google identities; never contact an actual OAuth provider in tests.
 if(url==="https://oauth2.googleapis.com/token"){
  const form=new URLSearchParams(String(init?.body)),code=form.get("code")??"";
  if(!["google-new","google-existing","google-external","google-unverified"].includes(code)||! /^[a-f0-9]{64}$/.test(form.get("code_verifier")??"")||form.get("client_secret")!=="synthetic-secret"||form.get("redirect_uri")!=="https://www.browsergameradar.com/auth/google/callback")return new Response("Bad synthetic exchange",{status:400});
  return Response.json({access_token:code});
 }
 if(url==="https://openidconnect.googleapis.com/v1/userinfo"){
  const token=new Headers(init?.headers).get("authorization")?.replace(/^Bearer /,"");
  const profiles:Record<string,{sub:string;email:string;email_verified:boolean;name:string}>={"google-new":{sub:"new-sub",email:"new-google@gmail.com",email_verified:true,name:"New Google user"},"google-existing":{sub:"existing-sub",email:"existing-google@gmail.com",email_verified:true,name:"Different provider name"},"google-external":{sub:"external-sub",email:"external@example.com",email_verified:true,name:"External Google user"},"google-unverified":{sub:"unverified-sub",email:"unverified@gmail.com",email_verified:false,name:"Unverified"}};
  return token&&profiles[token]?Response.json(profiles[token]):new Response("Unknown synthetic identity",{status:401});
 }
 if(url!=="https://api.resend.com/emails")return new Response("Unexpected network",{status:400});
 const body=JSON.parse(String(init?.body));
 if(body.from!=="Browser Game Radar <sender@example.com>"||typeof body.html!=="string"||typeof body.text!=="string"||(body.subject.includes("account setup")&&!body.html.includes("Set password")))return new Response("Missing branded email",{status:400});
 if(body.subject.includes("account setup")){
  const url=body.text.match(/https:\/\/[^\s]+\/account\/confirm\?token=[a-f0-9]{64}(?:&next=[^\s]+)?/)?.[0];
  if(!url||!body.html.includes('href="'+url.replaceAll("&","&amp;")+'"')||body.html.includes(">"+url+"<")||body.html.replace(/<[^>]*>/g,"").includes(url)||!body.html.includes("15 minutes")||!body.html.includes("Use the secure button below"))return new Response("Invalid sign-in layout",{status:400});
 }
 messages.push(body);
 return Response.json({id:"synthetic-"+messages.length});
};
export default {async fetch(request:Request,env:Env){
 const u=new URL(request.url);
 // Test runner calls this loopback-only fixture to inspect simulated mail.
 if(u.pathname==="/__test-mail"){
  if(!["localhost","127.0.0.1"].includes(u.hostname))return new Response("Not found",{status:404});
  return Response.json(messages);
 }
 const target=new URL("https://api.browsergameradar.com");
 target.pathname=u.pathname;target.search=u.search;
 return backendFetch(new Request(target.href,request),{DB:env.DB,BGR_GATEWAY_KEY:key,BGR_PUBLIC_INTAKE:"enabled",BGR_ACCOUNTS_LIVE:"enabled",BGR_RESEND_API_KEY:"re_synthetic",BGR_MAIL_FROM:"sender@example.com",BGR_ADMIN_EMAIL:"administrator@example.com",BGR_GOOGLE_CLIENT_ID:"synthetic.apps.googleusercontent.com",BGR_GOOGLE_CLIENT_SECRET:"synthetic-secret"},providerFetch,true);
}};
