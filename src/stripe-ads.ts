// Advertising checkout only. No recurring billing, no card data stored locally.
export type StripeAdEnv={BGR_AD_STRIPE_MODE?:string;BGR_AD_STRIPE_KEY?:string;BGR_AD_STRIPE_PRICE?:string;BGR_AD_STRIPE_WEBHOOK?:string};
export type StripeAdConfig={live:boolean;key:string;price:string;webhook:string;origin:string;send:typeof fetch};
type Row={request_id:string;stripe_price:string;live_mode:boolean;return_origin:string;billing_email:string;checkout_expires:number;session_id:string|null;state:string};
type StripeSession={id:string;object:string;livemode:boolean;mode:string;currency:string;amount_total:number;status:string;payment_status:string;client_reference_id:string;metadata:Record<string,string>;payment_intent:string|null;url:string|null;expires_at:number};
const canonical="https://www.browsergameradar.com";
const prefix=(s:string,p:string)=>s.startsWith(p)&&/^[a-zA-Z0-9_]+$/.test(s);
// Configuration diagnostics contain only fixed setting names, never values.
export function stripeAdConfigurationIssues(env:StripeAdEnv,origin:string){
 const live=env.BGR_AD_STRIPE_MODE==="live",test=env.BGR_AD_STRIPE_MODE==="test",issues:string[]=[];
 if(!live&&!test)issues.push("BGR_AD_STRIPE_MODE");
 if(live?origin!==canonical:test&&!/^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(origin))issues.push("Advertising return origin");
 const key=env.BGR_AD_STRIPE_KEY??"",price=env.BGR_AD_STRIPE_PRICE??"",webhook=env.BGR_AD_STRIPE_WEBHOOK??"";
 if(!(prefix(key,live?"sk_live_":"sk_test_")||prefix(key,live?"rk_live_":"rk_test_")))issues.push("BGR_AD_STRIPE_KEY");
 if(!prefix(price,"price_"))issues.push("BGR_AD_STRIPE_PRICE");
 if(!prefix(webhook,"whsec_"))issues.push("BGR_AD_STRIPE_WEBHOOK");
 return issues;
}
export function stripeAdConfig(env:StripeAdEnv,origin:string,send:typeof fetch=fetch):StripeAdConfig|null{
 if(stripeAdConfigurationIssues(env,origin).length)return null;
 return {live:env.BGR_AD_STRIPE_MODE==="live",key:env.BGR_AD_STRIPE_KEY!,price:env.BGR_AD_STRIPE_PRICE!,webhook:env.BGR_AD_STRIPE_WEBHOOK!,origin,send};
}
export function checkoutUrl(value:unknown,sessionId:string){
 // Stripe may change its hosted Checkout path. Bind the destination to the
 // session independently verified by the Stripe API, not a single path prefix.
 if(typeof value!=="string"||!/^cs_(?:test|live)_[A-Za-z0-9_]+$/.test(sessionId))return null;
 try{
  const u=new URL(value);
  return u.protocol==="https:"&&u.origin==="https://checkout.stripe.com"&&!u.username&&!u.password&&u.pathname.split(/[^A-Za-z0-9_]+/).includes(sessionId)?u.href:null;
 }catch{return null;}
}
async function api<T>(c:StripeAdConfig,path:string,body?:URLSearchParams,idempotency?:string):Promise<T>{
 const headers:Record<string,string>={Authorization:"Bearer "+c.key};
 if(body)headers["Content-Type"]="application/x-www-form-urlencoded";
 if(idempotency)headers["Idempotency-Key"]=idempotency;
 const res=await c.send("https://api.stripe.com/v1/"+path,{method:body?"POST":"GET",headers,body,redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!res.ok){
  // Report only a fixed operation name and status; never provider messages, keys,
  // email addresses, request payloads, or response bodies.
  const operation=path.startsWith("prices/")?"PRICE_READ":path.startsWith("checkout/sessions")?"SESSION":path.startsWith("charges/")?"CHARGE_READ":"API";
  throw Object.assign(Error("Stripe operation not confirmed."),{code:"STRIPE_"+operation+"_HTTP_"+res.status});
 }
 return await res.json() as T;
}
export function checkoutParams(p:Row){
 const params=new URLSearchParams({"mode":"payment","line_items[0][price]":p.stripe_price,"line_items[0][quantity]":"1","payment_method_types[0]":"card","client_reference_id":p.request_id,"metadata[bgr_ad_request]":p.request_id,"metadata[bgr_product]":"advertising-30d","payment_intent_data[metadata][bgr_ad_request]":p.request_id,"payment_intent_data[metadata][bgr_product]":"advertising-30d","customer_email":p.billing_email,"billing_address_collection":"required","tax_id_collection[enabled]":"true","expires_at":String(p.checkout_expires),"success_url":p.return_origin+"/advertise?payment=returned","cancel_url":p.return_origin+"/advertise?payment=cancelled","allow_promotion_codes":"false"});
 return params;
}
function stateOf(s:StripeSession){
 if(s.status==="complete"&&s.payment_status==="paid"&&typeof s.payment_intent==="string"&&prefix(s.payment_intent,"pi_"))return "paid";
 if(s.status==="expired"&&s.payment_status!=="paid")return "expired";
 if(s.status==="open"&&s.payment_status==="unpaid")return "open";
 return "review";
}
export function validSession(s:StripeSession,p:Row){
 return s.object==="checkout.session"&&prefix(s.id,p.live_mode?"cs_live_":"cs_test_")&&s.livemode===p.live_mode&&s.mode==="payment"&&s.currency==="eur"&&s.amount_total===900&&s.client_reference_id===p.request_id&&s.metadata?.bgr_ad_request===p.request_id&&s.metadata?.bgr_product==="advertising-30d"&&s.expires_at===Number(p.checkout_expires)&&(!p.session_id||p.session_id===s.id);
}
async function sync(db:D1Database,p:Row,s:StripeSession,event=""){
 if(!validSession(s,p))throw Error("Stripe session does not match reservation.");
 const r=await db.prepare("SELECT bgr_ad_sync(?,?,?,?,?,?) AS ok").bind(p.request_id,s.id,s.payment_intent??"",stateOf(s),p.live_mode,event).first<{ok:boolean}>();
 if(!r?.ok)throw Error("Payment synchronization unavailable.");
}
export async function verifyAdvertisingPrice(c:StripeAdConfig){
 const price=await api<{id:string;active:boolean;currency:string;unit_amount:number;type:string;livemode:boolean;tax_behavior:string}>(c,"prices/"+c.price);
 const mismatch=price.id!==c.price?"ID":!price.active?"INACTIVE":price.currency!=="eur"?"CURRENCY":price.unit_amount!==900?"AMOUNT":price.type!=="one_time"?"TYPE":price.livemode!==c.live?"MODE":price.tax_behavior!=="inclusive"?"TAX_BEHAVIOR":null;
 if(mismatch)throw Object.assign(Error("Advertising price configuration unavailable."),{code:"STRIPE_PRICE_"+mismatch});
}
export async function beginAdvertisingCheckout(db:D1Database,c:StripeAdConfig,id:string,account:string){
 if(!/^[a-f0-9-]{36}$/.test(id))return null;
 // Validate the configured price before reserving a checkout attempt.
 await verifyAdvertisingPrice(c);
 let p:Row|null;
 try{p=await db.prepare("SELECT * FROM bgr_ad_begin(?,?,?,?,?)").bind(id,account,c.price,c.live,c.origin).first<Row>();}
 catch(error){const code=(error as {code?:unknown})?.code;throw Object.assign(Error("Advertising payment reservation unavailable."),{code:typeof code==="string"&&/^[0-9A-Z]{5}$/.test(code)?"STRIPE_RESERVATION_DB_"+code:"STRIPE_RESERVATION_DB_ERROR"});}
 if(!p)return null;
 let s:StripeSession;
 if(p.session_id)s=await api<StripeSession>(c,"checkout/sessions/"+p.session_id);
 else{
  // Never reuse a possibly pruned Stripe idempotency key after the checkout deadline.
  if(Number(p.checkout_expires)<=Math.floor(Date.now()/1000)+1800)return null;
  s=await api<StripeSession>(c,"checkout/sessions",checkoutParams(p),"bgr-ad-"+p.request_id);
 }
 await sync(db,p,s);
 if(stateOf(s)!=="open")return null;
 const url=checkoutUrl(s.url,s.id);
 if(!url)throw Object.assign(Error("Stripe hosted checkout URL not accepted."),{code:"STRIPE_CHECKOUT_URL_REJECTED"});
 return url;
}
// Recovery path for a delayed or missed webhook. Never creates a Checkout
// Session, takes a payment, or trusts the browser's claimed payment state.
export async function reconcileExistingAdvertisingPayment(db:D1Database,c:StripeAdConfig,id:string,account:string){
 if(!/^[a-f0-9-]{36}$/.test(id))return false;
 const p=await db.prepare("SELECT p.* FROM advertising_payments p JOIN advertising_requests r ON r.id=p.request_id WHERE p.request_id=? AND r.account_id=?").bind(id,account).first<Row>();
 if(!p||p.live_mode!==c.live||p.return_origin!==c.origin||!p.session_id||!prefix(p.session_id,c.live?"cs_live_":"cs_test_")||!["creating","open","review"].includes(p.state))return false;
 const s=await api<StripeSession>(c,"checkout/sessions/"+p.session_id);
 await sync(db,p,s);
 return true;
}
export async function verifyStripeSignature(raw:string,header:string,secret:string,now=Math.floor(Date.now()/1000)){
 const parts=header.split(",").map(x=>x.split("="));
 const times=parts.filter(x=>x[0]==="t").map(x=>x[1]);
 if(times.length!==1||!/^\d{1,12}$/.test(times[0])||Math.abs(now-Number(times[0]))>300)return false;
 const signatures=parts.filter(x=>x[0]==="v1"&&/^[a-f0-9]{64}$/.test(x[1]??"")).map(x=>x[1]);
 if(!signatures.length)return false;
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const data=encoder.encode(times[0]+"."+raw);
 for(const sig of signatures){
  const bytes=new Uint8Array(sig.match(/../g)!.map(x=>parseInt(x,16)));
  if(await crypto.subtle.verify("HMAC",key,bytes,data))return true;
 }
 return false;
}
type StripeEvent={id:string;type:string;livemode:boolean;data:{object:{id:string;metadata?:Record<string,string>;payment_intent?:string}}};
export async function advertisingWebhook(request:Request,db:D1Database,c:StripeAdConfig|null){
 if(request.method!=="POST")return new Response(null,{status:405});
 if(!c)return new Response("Advertising payments disabled",{status:503});
 const size=Number(request.headers.get("content-length")??"0");
 if(size>256000)return new Response(null,{status:413});
 const raw=await request.text();if(raw.length>256000)return new Response(null,{status:413});
 if(!await verifyStripeSignature(raw,request.headers.get("stripe-signature")??"",c.webhook))return new Response("Invalid signature",{status:400});
 let event:StripeEvent;try{event=JSON.parse(raw);}catch{return new Response(null,{status:400});}
 if(event.livemode!==c.live||!prefix(event.id??"","evt_")||!event.data?.object?.id)return new Response(null,{status:400});
 try{
  if(["checkout.session.completed","checkout.session.expired","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed"].includes(event.type)){
   const object=event.data.object;
   if(object.metadata?.bgr_product!=="advertising-30d")return new Response(null,{status:204});
   if(!prefix(object.id,c.live?"cs_live_":"cs_test_"))return new Response(null,{status:400});
   const s=await api<StripeSession>(c,"checkout/sessions/"+object.id);
   const p=await db.prepare("SELECT * FROM advertising_payments WHERE request_id=?").bind(s.metadata?.bgr_ad_request??"").first<Row>();
   if(!p||p.live_mode!==c.live)throw Error("Payment reservation unavailable.");
   await sync(db,p,s,event.id);
  }else if(event.type==="charge.refunded"){
   const object=event.data.object;if(!prefix(object.id,"ch_"))return new Response(null,{status:400});
   const charge=await api<{id:string;livemode:boolean;currency:string;amount:number;amount_refunded:number;payment_intent:string;metadata:Record<string,string>}>(c,"charges/"+object.id);
   if(charge.metadata?.bgr_product!=="advertising-30d")return new Response(null,{status:204});
   if(charge.livemode!==c.live||charge.currency!=="eur"||charge.amount!==900||!prefix(charge.payment_intent,"pi_")||!Number.isInteger(charge.amount_refunded)||charge.amount_refunded<0||charge.amount_refunded>900)throw Error("Refund mismatch.");
   const r=await db.prepare("SELECT bgr_ad_refund(?,?,?,?) AS ok").bind(charge.payment_intent,c.live,charge.amount_refunded,event.id).first<{ok:boolean}>();
   if(!r?.ok)throw Error("Refund reconciliation pending.");
  }
  return new Response(null,{status:204});
 }catch{return new Response("Advertising payment reconciliation pending",{status:503});}
}
