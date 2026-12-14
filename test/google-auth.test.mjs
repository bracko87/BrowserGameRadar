import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createGateway} from "../netlify/functions/site.mjs";

const bundle=await build({stdin:{contents:'export {hostedAuth,googleButton} from "./src/hosted-accounts.ts"; export {googleRoute,googleConfigured} from "./src/google-auth.ts";',resolveDir:process.cwd()},bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
const {hostedAuth,googleButton,googleRoute,googleConfigured}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const origin="https://www.browsergameradar.com";
const googleEnv={BGR_GOOGLE_CLIENT_ID:"fixture.apps.googleusercontent.com",BGR_GOOGLE_CLIENT_SECRET:"synthetic"};
const account={id:"test-account",email:"test@example.com",display_name:"Test account",role:"developer",username:"tester"};
const db={prepare(){throw Error("Rendering should not query database");}};
test("login and registration use separately labelled branded Google controls, and disabled preview has no active button",async()=>{
 for(const [path,label] of [["/login","Sign in with Google"],["/register","Sign up with Google"]]){
  const request=new Request(origin+path);
  const html=await (await hostedAuth(request,db,{},true)).text();
  assert.match(html,/action="\/auth\/google\/start"/);
  assert.match(html,/class="google-auth-logo"/);
  assert.ok(html.includes(label));
  assert.doesNotMatch(html,/class="button google-auth-button" type="submit" disabled/);
  const unavailable=await (await hostedAuth(request,db,{},false)).text();
  assert.match(unavailable,/class="button google-auth-button" type="submit" disabled/);
  assert.ok(unavailable.includes(label));
 }
 assert.match(googleButton("",true),/Connect Google account/);
 assert.equal(googleConfigured(googleEnv,origin),true);
 assert.equal(googleConfigured(googleEnv,"http://127.0.0.1:8787"),false);
});

test("actual OAuth start generates a chooser URL and PKCE state, gateway returns same-origin HTML instead of a form redirect",async()=>{
 const rows=[];
 const fakeDb={
  prepare(sql){return {bind(...args){rows.push({sql,args});return this;},async first(){return {attempts:1};},async run(){return {meta:{changes:1}};}};},
  async batch(statements){return Promise.all(statements.map(s=>s.run()));}
 };
 const key="a".repeat(64),env={BGR_GATEWAY_KEY:key,BGR_OWNER_PASSWORD:"b".repeat(48),BGR_ADMIN_EMAIL:"admin@example.com"};
 const gateway=createGateway(env,async(url,options)=>{
  const request=new Request(url,{...options});
  return googleRoute(request,fakeDb,googleEnv,null,async()=>{throw Error("Start must not contact Google server-to-server");});
 });
 const response=await gateway(new Request(origin+"/auth/google/start",{method:"POST",headers:{origin},body:new URLSearchParams({next:"/games"})}));
 assert.equal(response.status,200);
 assert.equal(response.headers.get("location"),null);
 assert.match(response.headers.get("content-security-policy"),/form-action 'self'/);
 assert.match(response.headers.get("set-cookie"),/__Host-bgr-google=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax/);
 const html=await response.text();
 const href=html.match(/id="google-oauth-start"[^>]+href="([^"]+)"/)?.[1];
 assert.ok(href);
 const dest=new URL(href.replaceAll("&amp;","&"));
 assert.equal(dest.origin,"https://accounts.google.com");assert.equal(dest.pathname,"/o/oauth2/v2/auth");
 assert.equal(dest.searchParams.get("prompt"),"select_account");
 assert.equal(dest.searchParams.get("redirect_uri"),origin+"/auth/google/callback");
 assert.equal(dest.searchParams.get("code_challenge_method"),"S256");
 assert.match(dest.searchParams.get("state"),/^[a-f0-9]{64}$/);
 assert.ok(rows.some(x=>x.sql.includes("INSERT INTO google_login_states")));
});

test("OAuth rejects forged callback state and cross-origin start before accessing provider or database",async()=>{
 const blocked=()=>{throw Error("Forbidden request must not query or contact provider");};
 const fakeDb={prepare:blocked};
 const start=new Request(origin+"/auth/google/start",{method:"POST",headers:{origin:"https://other.invalid"},body:new URLSearchParams()});
 assert.equal((await googleRoute(start,fakeDb,googleEnv,account,blocked)).status,403);
 const cb=new Request(origin+"/auth/google/callback?state="+"a".repeat(64)+"&code=fixture",{headers:{cookie:"__Host-bgr-google="+"b".repeat(64)}});
 assert.equal((await googleRoute(cb,fakeDb,googleEnv,null,blocked)).status,400);
});
