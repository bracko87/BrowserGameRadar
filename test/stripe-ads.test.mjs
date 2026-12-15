import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {stripeAdConfig,stripeAdConfigurationIssues,verifyAdvertisingPrice,checkoutUrl,checkoutParams,validSession,beginAdvertisingCheckout,reconcileExistingAdvertisingPayment,verifyStripeSignature,advertisingWebhook} from "../src/stripe-ads.ts";
const id="11111111-2222-4333-8444-555555555555",origin="http://127.0.0.1:8787";
const env={BGR_AD_STRIPE_MODE:"test",BGR_AD_STRIPE_KEY:"sk_test_fixture",BGR_AD_STRIPE_PRICE:"price_fixture",BGR_AD_STRIPE_WEBHOOK:"whsec_fixture"};
const p={request_id:id,stripe_price:"price_fixture",live_mode:false,return_origin:origin,billing_email:"test@example.com",checkout_expires:Math.floor(Date.now()/1000)+3600,session_id:null,state:"creating"};
const session={id:"cs_test_fixture",object:"checkout.session",livemode:false,mode:"payment",currency:"eur",amount_total:900,status:"open",payment_status:"unpaid",client_reference_id:id,metadata:{bgr_ad_request:id,bgr_product:"advertising-30d"},payment_intent:null,url:"https://checkout.stripe.com/c/pay/cs_test_fixture#fixture",expires_at:p.checkout_expires};
const price={id:"price_fixture",active:true,currency:"eur",unit_amount:900,type:"one_time",livemode:false,tax_behavior:"inclusive"};
const config=send=>stripeAdConfig(env,origin,send);
function mockDb({row=p,ok=true}={}){
 const calls=[];return {calls,prepare(sql){return {bind(...args){calls.push({sql,args});return {async first(){return sql.includes("bgr_ad_begin")||sql.includes("FROM advertising_payments")?row:{ok};}};}};}};
}
function signed(event,time=Math.floor(Date.now()/1000),secret=env.BGR_AD_STRIPE_WEBHOOK){
 const raw=JSON.stringify(event),sig=createHmac("sha256",secret).update(time+"."+raw).digest("hex");
 return {raw,header:"t="+time+",v1="+sig,request:()=>new Request(origin+"/stripe-advertising-webhook",{method:"POST",headers:{"stripe-signature":"t="+time+",v1="+sig},body:raw})};
}
test("Stripe mode, host and keys cannot cross production and development",()=>{
 assert.ok(config(fetch));assert.equal(stripeAdConfig(env,"https://www.browsergameradar.com"),null);
 assert.equal(stripeAdConfig({...env,BGR_AD_STRIPE_KEY:"sk_live_fixture"},origin),null);
 assert.equal(stripeAdConfig({...env,BGR_AD_STRIPE_MODE:"live",BGR_AD_STRIPE_KEY:"sk_live_fixture"},origin),null);
 assert.equal(checkoutUrl("https://checkout.stripe.com.evil.invalid/c/pay/cs_test_fixture",session.id),null);
 assert.equal(checkoutUrl("https://checkout.stripe.com/c/pay/cs_test_fixture#test",session.id),"https://checkout.stripe.com/c/pay/cs_test_fixture#test");
});
test("checkout parameters fixed to one price, one purchase and stable reservation",()=>{
 const form=checkoutParams(p);assert.equal(form.get("mode"),"payment");assert.equal(form.get("line_items[0][price]"),p.stripe_price);assert.equal(form.get("line_items[0][quantity]"),"1");assert.equal(form.get("client_reference_id"),id);assert.equal(form.get("expires_at"),String(p.checkout_expires));assert.equal(form.get("success_url"),origin+"/advertise?payment=returned");
 assert.equal(validSession(session,p),true);
 for(const patch of [{amount_total:901},{currency:"usd"},{livemode:true},{client_reference_id:"someone-else"},{expires_at:p.checkout_expires+1}])assert.equal(validSession({...session,...patch},p),false);
});
test("checkout uses same idempotency key and payload on retry; paid request cannot create another checkout",async()=>{
 const calls=[];const send=async(url,init)=>{if(url.endsWith("/prices/price_fixture"))return Response.json(price);calls.push({url,key:new Headers(init.headers).get("idempotency-key"),body:String(init.body)});return Response.json(session);};
 const db=mockDb();assert.equal(await beginAdvertisingCheckout(db,config(send),id,"owner"),session.url);
 assert.equal(await beginAdvertisingCheckout(db,config(send),id,"owner"),session.url);
 assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0].key,"bgr-ad-"+id);
 assert.equal(await beginAdvertisingCheckout(mockDb({row:null}),config(send),id,"owner"),null);assert.equal(calls.length,2);
});
test("checkout fails closed for wrong price; open recorded session is retrieved not recreated",async()=>{
 let posts=0;const wrong=async(url,init)=>{if(init.method==="POST")posts++;return Response.json({...price,unit_amount:1200});};
 await assert.rejects(beginAdvertisingCheckout(mockDb(),config(wrong),id,"owner"),/price configuration/);assert.equal(posts,0);
 const send=async(url,init)=>{if(init.method==="POST")posts++;return Response.json(url.includes("/prices/")?price:session);};
 assert.equal(await beginAdvertisingCheckout(mockDb({row:{...p,session_id:session.id,state:"open"}}),config(send),id,"owner"),session.url);assert.equal(posts,0);
});
test("webhook rejects forged, stale and altered signatures",async()=>{
 const event={id:"evt_fixture",type:"checkout.session.completed",livemode:false,data:{object:{id:session.id,metadata:session.metadata}}};
 const current=signed(event);assert.equal(await verifyStripeSignature(current.raw,current.header,env.BGR_AD_STRIPE_WEBHOOK),true);
 assert.equal(await verifyStripeSignature(current.raw+" ",current.header,env.BGR_AD_STRIPE_WEBHOOK),false);
 const old=signed(event,Math.floor(Date.now()/1000)-301);assert.equal(await verifyStripeSignature(old.raw,old.header,env.BGR_AD_STRIPE_WEBHOOK),false);
 const bad=signed(event,Math.floor(Date.now()/1000),"whsec_wrong");const db=mockDb();let fetched=0;
 const r=await advertisingWebhook(bad.request(),db,config(async()=>{fetched++;return Response.json(session);}));
 assert.equal(r.status,400);assert.equal(fetched,0);assert.equal(db.calls.length,0);
});
test("webhook re-fetches session, can win the save race and sends idempotent event to database",async()=>{
 const paid={...session,status:"complete",payment_status:"paid",payment_intent:"pi_fixture",url:null};
 const db=mockDb();const c=config(async()=>Response.json(paid));
 const ev={id:"evt_paid",type:"checkout.session.completed",livemode:false,data:{object:{id:session.id,metadata:session.metadata}}};
 for(let i=0;i<2;i++)assert.equal((await advertisingWebhook(signed(ev).request(),db,c)).status,204);
 const sync=db.calls.filter(x=>x.sql.includes("bgr_ad_sync"));assert.equal(sync.length,2);
 assert.deepEqual(sync[0].args,[id,session.id,"pi_fixture","paid",false,"evt_paid"]);
 assert.deepEqual(sync[0],sync[1]);
 const expired={...ev,id:"evt_old",type:"checkout.session.expired"};
 assert.equal((await advertisingWebhook(signed(expired).request(),db,c)).status,204);
 assert.equal(db.calls.at(-1).args[3],"paid");
 const mismatch=config(async()=>Response.json({...paid,amount_total:999}));
 assert.equal((await advertisingWebhook(signed(ev).request(),db,mismatch)).status,503);
});
test("refund reconciles exact paid campaign and rejects unrelated payment events",async()=>{
 const db=mockDb();const charge={id:"ch_fixture",livemode:false,currency:"eur",amount:900,amount_refunded:900,payment_intent:"pi_fixture",metadata:{bgr_product:"advertising-30d"}};
 const e={id:"evt_refund",type:"charge.refunded",livemode:false,data:{object:{id:charge.id}}};
 assert.equal((await advertisingWebhook(signed(e).request(),db,config(async()=>Response.json(charge)))).status,204);
 assert.deepEqual(db.calls.at(-1).args,["pi_fixture",false,900,"evt_refund"]);
 const before=db.calls.length;
 assert.equal((await advertisingWebhook(signed(e).request(),db,config(async()=>Response.json({...charge,metadata:{}})))).status,204);assert.equal(db.calls.length,before);
});

test("sandbox price preflight rejects incorrect tax behavior and provider access without exposing secrets",async()=>{
 await verifyAdvertisingPrice(config(async()=>Response.json(price)));
 await assert.rejects(verifyAdvertisingPrice(config(async()=>Response.json({...price,tax_behavior:"exclusive"}))),{code:"STRIPE_PRICE_TAX_BEHAVIOR"});
 await assert.rejects(verifyAdvertisingPrice(config(async()=>Response.json({...price,type:"recurring"}))),{code:"STRIPE_PRICE_TYPE"});
 await assert.rejects(verifyAdvertisingPrice(config(async()=>new Response("private provider response",{status:404}))),{code:"STRIPE_PRICE_READ_HTTP_404",message:"Stripe operation not confirmed."});
});

test("hosted checkout accepts path variants only for the verified session on the exact HTTPS Stripe origin",()=>{
 for(const path of ["/c/pay/","/c/session/","/some-new-path/"]){const url="https://checkout.stripe.com"+path+session.id+"#fixture";assert.equal(checkoutUrl(url,session.id),url);}
 for(const url of ["https://checkout.stripe.com/c/session/cs_test_other","https://checkout.stripe.com/c/session/cs_test_fixture_extra","https://checkout.stripe.com/c/session/?id=cs_test_fixture","https://checkout.stripe.com/c/session/#cs_test_fixture","https://checkout.stripe.com.evil.invalid/c/session/cs_test_fixture","http://checkout.stripe.com/c/session/cs_test_fixture","https://checkout.stripe.com:444/c/session/cs_test_fixture","https://user@checkout.stripe.com/c/session/cs_test_fixture","blob:https://checkout.stripe.com/c/session/cs_test_fixture"])assert.equal(checkoutUrl(url,session.id),null,url);
});
test("existing open session on alternate hosted path is resumed without creating another payment",async()=>{
 const alternate={...session,url:"https://checkout.stripe.com/c/session/"+session.id+"#fixture"};
 let posts=0;const send=async(url,init)=>{if(init.method==="POST")posts++;return Response.json(url.includes("/prices/")?price:alternate);};
 assert.equal(await beginAdvertisingCheckout(mockDb({row:{...p,session_id:session.id,state:"open"}}),config(send),id,"owner"),alternate.url);assert.equal(posts,0);
 const invalid=async(url)=>Response.json(url.includes("/prices/")?price:{...alternate,url:"https://checkout.stripe.com/c/session/cs_test_other"});
 await assert.rejects(beginAdvertisingCheckout(mockDb({row:{...p,session_id:session.id,state:"open"}}),config(invalid),id,"owner"),{code:"STRIPE_CHECKOUT_URL_REJECTED"});
});

test("payment status recovery retrieves only an owned existing session and never creates another checkout",async()=>{
 const paid={...session,status:"complete",payment_status:"paid",payment_intent:"pi_fixture",url:null};
 const row={...p,session_id:session.id,state:"open"};const calls=[];const queries=[];
 const db={prepare(sql){return {bind(...args){queries.push({sql,args});return {async first(){return sql.includes("SELECT p.*")?(args[1]==="owner"?row:null):{ok:true};}};}};}};
 const c=config(async(url,init)=>{calls.push({url,method:init.method});return Response.json(paid);});
 assert.equal(await reconcileExistingAdvertisingPayment(db,c,id,"other"),false);assert.equal(calls.length,0);
 assert.equal(await reconcileExistingAdvertisingPayment(db,c,id,"owner"),true);assert.equal(calls.length,1);assert.equal(calls[0].method,"GET");assert.ok(calls[0].url.endsWith("/checkout/sessions/"+session.id));
 assert.deepEqual(queries.at(-1).args,[id,session.id,"pi_fixture","paid",false,""]);
});

test("cancelled browser checkout is resumable and an expired Stripe session never creates a replacement or activates a campaign",async()=>{
 const row={...p,session_id:session.id,state:"open"};
 const expired={...session,status:"expired",payment_status:"unpaid",url:null};
 let posts=0;
 const send=async(url,init)=>{if(init.method==="POST")posts++;return Response.json(url.includes("/prices/")?price:expired);};
 const db=mockDb({row});
 assert.equal(await beginAdvertisingCheckout(db,config(send),id,"owner"),null);
 assert.equal(posts,0);
 assert.deepEqual(db.calls.at(-1).args,[id,session.id,"","expired",false,""]);
 const event={id:"evt_expired",type:"checkout.session.expired",livemode:false,data:{object:{id:session.id,metadata:session.metadata}}};
 assert.equal((await advertisingWebhook(signed(event).request(),db,config(send))).status,204);
 assert.deepEqual(db.calls.at(-1).args,[id,session.id,"","expired",false,"evt_expired"]);
 assert.equal(posts,0);
});
test("partial and full refund events pass verified cumulative amounts; invalid or cross-mode charges are rejected",async()=>{
 const db=mockDb();
 const charge={id:"ch_fixture",livemode:false,currency:"eur",amount:900,amount_refunded:300,payment_intent:"pi_fixture",metadata:{bgr_product:"advertising-30d"}};
 const event={id:"evt_partial",type:"charge.refunded",livemode:false,data:{object:{id:charge.id}}};
 assert.equal((await advertisingWebhook(signed(event).request(),db,config(async()=>Response.json(charge)))).status,204);
 assert.deepEqual(db.calls.at(-1).args,["pi_fixture",false,300,"evt_partial"]);
 const full={...event,id:"evt_full"};
 assert.equal((await advertisingWebhook(signed(full).request(),db,config(async()=>Response.json({...charge,amount_refunded:900})))).status,204);
 assert.deepEqual(db.calls.at(-1).args,["pi_fixture",false,900,"evt_full"]);
 const before=db.calls.length;
 for(const patch of [{livemode:true},{amount_refunded:901},{currency:"usd"},{amount:1000}]){
  assert.equal((await advertisingWebhook(signed(full).request(),db,config(async()=>Response.json({...charge,...patch})))).status,503);
 }
 assert.equal(db.calls.length,before);
});


test("published gateway and shared backend deliver authentic live Stripe events, without browser Origin or session",async()=>{
 const {build}=await import("esbuild");
 const {createGateway}=await import("../netlify/functions/site.mjs");
 const bundle=await build({entryPoints:["src/netlify-backend.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
 const {backendFetch}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
 const canonical="https://www.browsergameradar.com",key="a".repeat(64);
 const liveEnv={BGR_GATEWAY_KEY:key,BGR_AD_STRIPE_MODE:"live",BGR_AD_STRIPE_KEY:"rk_live_fixture",BGR_AD_STRIPE_PRICE:"price_fixture",BGR_AD_STRIPE_WEBHOOK:"whsec_fixture"};
 const liveSession={...session,id:"cs_live_fixture",livemode:true,status:"complete",payment_status:"paid",payment_intent:"pi_fixture",url:null};
 const db=mockDb({row:{...p,live_mode:true,return_origin:canonical,session_id:liveSession.id,state:"open"}});
 let providerCalls=0,forwarded=0;
 const provider=async(url)=>{providerCalls++;assert.ok(url.endsWith("/checkout/sessions/"+liveSession.id));return Response.json(liveSession);};
 const gateway=createGateway(liveEnv,async(url,init)=>{forwarded++;return backendFetch(new Request(url,init),{...liveEnv,DB:db},provider);});
 const event={id:"evt_live_fixture",type:"checkout.session.completed",livemode:true,data:{object:{id:liveSession.id,metadata:liveSession.metadata}}};
 const current=signed(event);
 const request=(body=current.raw,signature=current.header,host=canonical)=>new Request(host+"/stripe-advertising-webhook",{method:"POST",headers:{"stripe-signature":signature,"content-type":"application/json"},body});
 assert.equal((await gateway(request())).status,204);
 assert.deepEqual(db.calls.at(-1).args,[id,liveSession.id,"pi_fixture","paid",true,event.id]);
 assert.equal(providerCalls,1);
 assert.equal((await gateway(request(current.raw+" "))).status,400);
 assert.equal(providerCalls,1);
 assert.equal((await gateway(request(current.raw,""))).status,400);
 assert.equal((await gateway(request("x".repeat(256001)))).status,413);
 assert.equal((await gateway(new Request(canonical+"/stripe-advertising-webhook"))).status,405);
 assert.equal((await gateway(new Request(canonical+"/advertise/request",{method:"POST",body:"x"}))).status,403);
 assert.equal((await gateway(request(current.raw,current.header,"https://browsergameradar.netlify.app"))).status,405);
 assert.equal((await backendFetch(new Request("https://api.browsergameradar.com/stripe-advertising-webhook",{method:"POST",headers:{"stripe-signature":current.header},body:current.raw}),{...liveEnv,DB:db},provider)).status,404);
 assert.equal((await createGateway({...liveEnv,BGR_AD_STRIPE_MODE:"disabled"},async()=>{throw Error("Must not forward");})(request())).status,503);
 assert.equal(forwarded,2);
});

test("Stripe diagnostics identify invalid settings without exposing any supplied values",()=>{
 const canonical="https://www.browsergameradar.com";
 const good={BGR_AD_STRIPE_MODE:"live",BGR_AD_STRIPE_KEY:"rk_live_fixture",BGR_AD_STRIPE_PRICE:"price_fixture",BGR_AD_STRIPE_WEBHOOK:"whsec_fixture"};
 assert.deepEqual(stripeAdConfigurationIssues(good,canonical),[]);
 assert.deepEqual(stripeAdConfigurationIssues({...good,BGR_AD_STRIPE_KEY:"sk_test_fixture",BGR_AD_STRIPE_WEBHOOK:"sensitive-invalid-value"},canonical),["BGR_AD_STRIPE_KEY","BGR_AD_STRIPE_WEBHOOK"]);
 assert.ok(stripeAdConfigurationIssues({...good,BGR_AD_STRIPE_MODE:"disabled"},canonical).includes("BGR_AD_STRIPE_MODE"));
 assert.equal(stripeAdConfig({...good,BGR_AD_STRIPE_WEBHOOK:"sensitive-invalid-value"},canonical),null);
});
