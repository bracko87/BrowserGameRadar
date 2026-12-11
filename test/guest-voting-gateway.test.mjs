import test from "node:test";
import assert from "node:assert/strict";
import {createGateway} from "../netlify/functions/site.mjs";
const origin="https://www.browsergameradar.com";
const env={BGR_GATEWAY_KEY:"a".repeat(64),BGR_GUEST_VOTING:"enabled"};
const fixture=()=>{
 const calls=[];
 const gateway=createGateway(env,async(url,options)=>{
  calls.push({path:new URL(url).pathname,method:options.method,headers:options.headers});
  return options.method==="POST"?new Response(null,{status:303,headers:{Location:"/vote/fixture?vote=accepted"}}):new Response('<html><footer class="site-footer"></footer></html>',{headers:{"content-type":"text/html"}});
 });
 const get=(ip,headers={})=>gateway(new Request(origin+"/vote/fixture",{headers}),ip?{ip}:undefined);
 const post=(cookie,ip,headers={},source=origin)=>gateway(new Request(origin+"/game/guest-vote",{method:"POST",headers:{origin:source,cookie,...headers},body:new URLSearchParams({game:"fixture"})}),ip?{ip}:undefined);
 return {calls,get,post};
};
test("opening a voting page sets a signed cookie but never submits a ballot",async()=>{
 const {calls,get,post}=fixture(),first=await get("192.0.2.10");
 assert.equal(first.status,200);assert.equal(calls.length,1);assert.equal(calls[0].method,"GET");
 const cookie=first.headers.getSetCookie().find(c=>c.startsWith("__Host-bgr-ballot="));
 assert.match(cookie,/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400$/);
 const browser=calls[0].headers.get("x-bgr-guest-browser"),network=calls[0].headers.get("x-bgr-guest-network");
 assert.match(browser,/^[a-f0-9]{64}$/);assert.match(network,/^[a-f0-9]{64}$/);
 const posted=await post(cookie.split(";")[0],"192.0.2.10");
 assert.equal(posted.status,303);assert.equal(calls[1].headers.get("x-bgr-guest-browser"),browser);assert.equal(calls[1].headers.get("x-bgr-guest-network"),network);
});
test("forged cookies, caller-supplied IP headers and cross-origin requests cannot vote",async()=>{
 const {calls,get,post}=fixture();
 assert.equal((await post("","192.0.2.10")).status,409);
 assert.equal((await post("__Host-bgr-ballot=forged","192.0.2.10")).status,409);
 const first=await get("192.0.2.10"),cookie=first.headers.getSetCookie()[0].split(";")[0];
 assert.equal((await post(cookie,undefined,{"x-forwarded-for":"192.0.2.10","x-bgr-guest-network":"f".repeat(64)})).status,503);
 assert.equal((await post(cookie,"192.0.2.10",{},"https://other.invalid")).status,403);
 assert.equal(calls.length,1);
});
test("same network across browsers is stable, distinct network differs; spoofed headers ignored",async()=>{
 const {calls,get}=fixture();
 await get("192.0.2.10");
 await get("::ffff:192.0.2.10",{"x-forwarded-for":"203.0.113.99","x-bgr-guest-network":"f".repeat(64)});
 await get("192.0.2.11");
 const key=i=>calls[i].headers.get("x-bgr-guest-network");
 assert.equal(key(0),key(1));assert.notEqual(key(0),key(2));
 assert.notEqual(calls[0].headers.get("x-bgr-guest-browser"),calls[1].headers.get("x-bgr-guest-browser"));
 await get("2001:db8:abcd:1234::1");await get("2001:db8:abcd:1234::2");await get("2001:db8:abcd:1235::1");
 assert.equal(key(3),key(4));assert.notEqual(key(3),key(5));
});
test("guest voting is disabled by default and cannot be activated by public headers",async()=>{
 let called=false;
 const gateway=createGateway({BGR_GATEWAY_KEY:env.BGR_GATEWAY_KEY},async()=>{called=true;return new Response("unexpected");});
 const response=await gateway(new Request(origin+"/game/guest-vote",{method:"POST",headers:{origin,"x-bgr-guest-enabled":"1"},body:new URLSearchParams({game:"fixture"})}),{ip:"192.0.2.10"});
 assert.equal(response.status,503);assert.equal(called,false);
});
