import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {promotionPool,choosePromotions,promotionCapacity} from "../src/ad-rotation.ts";
const bundle=await build({entryPoints:["src/marketplace.ts"],bundle:true,platform:"node",target:"node24",format:"esm",write:false,logLevel:"silent"});
const {sponsored,advertisingMember,advertisingAdmin}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const p=(slug,paid=true)=>({slug,title:slug,artwork:null,message:"Promotion for "+slug,paid});
const house=[p("propeloton-manager",false),p("grepolis",false)];
test("five unique promotion slots, paid campaigns take precedence over complimentary",()=>{
 assert.equal(promotionCapacity,5);
 assert.deepEqual(promotionPool([],house),house);
 const paid=[p("propeloton-manager"),p("a"),p("b"),p("c")];
 const pool=promotionPool(paid,house);
 assert.equal(pool.length,5);assert.equal(pool.filter(x=>x.slug==="propeloton-manager").length,1);assert.equal(pool[0].paid,true);
 assert.deepEqual(promotionPool([...paid,p("d")],house).map(x=>x.slug),["propeloton-manager","a","b","c","d"]);
});
test("each render makes a fresh choice; homepage banner and popup differ if possible",()=>{
 const pool=promotionPool([p("a")],house);
 const first=choosePromotions(pool,()=>0),second=choosePromotions(pool,()=>0.99999);
 assert.notEqual(first.banner.slug,second.banner.slug);assert.notEqual(first.banner.slug,first.popup.slug);assert.notEqual(second.banner.slug,second.popup.slug);
 assert.equal(choosePromotions([p("a")]).banner.slug,choosePromotions([p("a")]).popup.slug);
 assert.equal(choosePromotions([]).banner,undefined);assert.equal(pool[0].slug,"a");
});
const game={id:"owned-game",slug:"owned-game",title:"Owned Game",description:"Description",short_description:"Short description",artwork:null,logo:null};
const account={id:"owner",email:"owner@example.com",display_name:"Test owner",role:"developer",username:"testowner"};
const id="11111111-2222-4333-8444-555555555555";
const date=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
function fakeDb({owned=true,inserted=true,ads=[],houses=[],current=null,daily=0}={}){
 const calls=[];
 return {calls,async batch(statements){return Promise.all(statements.map(s=>s.run()));},prepare(sql){
  let args=[];const stmt={bind(...values){args=values;return stmt;},
   async all(){calls.push({sql,args,op:"all"});if(sql.includes("FROM advertising_requests r"))return {results:ads};if(sql.includes("lower(trim(g.title))"))return {results:houses};if(sql.includes("g.slug,g.title"))return {results:[game]};throw Error("Unexpected all: "+sql);},
   async first(){calls.push({sql,args,op:"first"});if(sql.includes("bgr_ad_approve"))return {ok:true};if(sql.includes("bgr_ad_cancel"))return {ok:false};if(sql.startsWith("SELECT status FROM advertising_requests"))return current;if(sql.startsWith("SELECT COUNT(*) AS n FROM advertising_requests"))return {n:daily};if(sql.includes("WHERE g.slug = ?"))return game;if(sql.startsWith("SELECT 1 FROM game_owners"))return owned?{yes:1}:null;throw Error("Unexpected first: "+sql);},
   async run(){calls.push({sql,args,op:"run"});return {meta:{changes:inserted?1:0}};}
  };return stmt;
 }};
}
function req(path,fields){return new Request("https://www.browsergameradar.com"+path,fields?{method:"POST",headers:{origin:"https://www.browsergameradar.com"},body:new URLSearchParams(fields)}:undefined);}
const form={game:game.slug,creative_url:"",message:"A real form regression test",email:account.email,requested_start:date};
test("advertising request form renders and actual member handler submits pending reservation only",async()=>{
 const db=fakeDb();
 const get=await advertisingMember(db,account,req("/advertise/request"),null);
 assert.equal(get.status,200);const html=await get.text();assert.match(html,/Submit advertising request/);assert.match(html,/name="upload_banner"/);assert.match(html,/multipart\/form-data/);
 const post=await advertisingMember(db,account,req("/advertise/request",form),null);
 assert.equal(post.status,303);assert.match(post.headers.get("location"),/^\/advertise\/request\?submitted=[a-f0-9-]{36}$/);
 const write=db.calls.find(x=>x.op==="run");assert.ok(write.sql.includes("'pending'"));assert.equal(write.args[1],game.id);assert.equal(write.args[2],account.id);assert.equal(write.args[4],form.message);
 assert.equal(db.calls.filter(x=>x.op==="run").length,1);
});
test("request rejects unowned game, ignores client billing email, reports duplicate and quota, and refuses disabled checkout",async()=>{
 const unowned=fakeDb({owned:false});const denied=await advertisingMember(unowned,account,req("/advertise/request",form),null);assert.equal(denied.status,400);assert.match(await denied.text(),/authorized to represent/);
 assert.equal(unowned.calls.filter(x=>x.op==="run").length,0);
 const db=fakeDb();assert.equal((await advertisingMember(db,account,req("/advertise/request",{...form,email:"other@example.com"}),null)).status,303);
 assert.equal(db.calls.find(x=>x.op==="run").args[5],account.email);
 const noEmail={...form};delete noEmail.email;assert.equal((await advertisingMember(fakeDb(),account,req("/advertise/request",noEmail),null)).status,303);
 const duplicate=await advertisingMember(fakeDb({inserted:false,current:{status:"pending"}}),account,req("/advertise/request",form),null);assert.equal(duplicate.status,409);assert.match(await duplicate.text(),/request awaiting review/);
 const quota=await advertisingMember(fakeDb({inserted:false,daily:3}),account,req("/advertise/request",form),null);assert.equal(quota.status,429);assert.match(await quota.text(),/three advertising requests per UTC day/);
 assert.equal((await advertisingMember(db,account,req("/advertise/request",{action:"checkout",id,terms:"yes"}),null)).status,503);
});
test("admin approval reserves dates; manual paid activation is refused in managed mode",async()=>{
 const db=fakeDb(),path="/review-admin?section=ads";
 assert.equal((await advertisingAdmin(db,req(path,{id,action:"approve",start:date}),null)).status,303);
 assert.deepEqual(db.calls[0].args,[id,date,""]);
 assert.equal((await advertisingAdmin(db,req(path,{id,action:"activate",start:date,paid:"yes"}),null)).status,409);
 assert.equal(db.calls.length,1);
});
const active={...game,creative_url:"",message:"Paid test campaign",slug:"owned-game"};
const complimentary=house.map(x=>({...x,description:x.message,short_description:x.message,logo:null}));
const page=body=>new Response('<main id="main" tabindex="-1">'+body+'</main>',{headers:{"content-type":"text/html; charset=utf-8"}});
test("homepage placements are below spotlight and distinct, sidebar pages wrap main content",async()=>{
 const db=fakeDb({ads:[active],houses:complimentary});
 const homepage=await sponsored(page('<section class="hero">Hero</section><section id="game-of-the-day">Day</section><section id="rankings">Top</section><!-- BGR_HOME_SPONSOR_START --><!-- BGR_HOME_SPONSOR_END --><section id="categories">Categories</section><section id="recent">Recent</section><section id="coming-soon">Upcoming</section><section class="home-promotions-band">Original two promotional covers</section><section id="news">News</section>'),db,"/");
 const html=await homepage.text();assert.match(html,/id="rankings"[\s\S]*paid-ad-home[\s\S]*id="categories"/);assert.match(html,/id="categories"[\s\S]*id="recent"[\s\S]*id="coming-soon"[\s\S]*class="home-promotions-band">Original two promotional covers[\s\S]*id="news"/);assert.equal((html.match(/Original two promotional covers/g)||[]).length,1);
 const banner=html.match(/data-sponsored-game="([^"]+)"/)[1],popup=html.match(/data-sponsored-dialog data-sponsored-game="([^"]+)"/)[1];assert.notEqual(banner,popup);
 for(const path of ["/news","/cross-promotion"]){
  const res=await sponsored(page('<div class="wrap interior"><h1>Title</h1><section>Editorial content</section></div>'),db,path);
  assert.match(await res.text(),/ad-sidebar-layout[\s\S]*ad-sidebar-content[\s\S]*Editorial content[\s\S]*paid-ad-side/);
 }
 for(const path of ["/games","/rankings","/new-games","/coming-soon"]){
  const res=await sponsored(page('<div class="wrap interior"><h1>Title</h1><section>Listings</section></div>'),db,path);
  assert.match(await res.text(),/<h1>Title<\/h1><aside[^>]*paid-ad-slim[\s\S]*Listings/);
  assert.equal(res.headers.get("cache-control"),"no-store");
 }
});

// The production homepage is the design baseline; the new advertising slot is additive.
test("published homepage section order and original cover strip remain intact",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../src/pages.ts",import.meta.url),"utf8");
 const home=source.slice(source.indexOf("export function homepage("),source.indexOf("export function directory("));
 const order=['class="hero"','id="game-of-the-day"','id="rankings"','BGR_HOME_SPONSOR_START','BGR_HOME_SPONSOR_END','id="categories"','id="recent"','id="coming-soon"','class="home-promotions-band"','id="news"'];
 let last=-1;for(const marker of order){const index=home.indexOf(marker);assert.ok(index>last,marker+" in published order");last=index;}
 assert.match(home,/housePromotionCard\(games\.premiumPromotion,"premium",true\)/);
 assert.match(home,/housePromotionCard\(games\.housePromotion,"sponsored",true\)/);
 const css=await readFile(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.doesNotMatch(css,/\.home-discovery-band\{background:#fff\}/);
});

test("custom uploaded banner is saved with pending request; URL conflict is rejected",async()=>{
 const make=(url="")=>{
  const data=new FormData();for(const [k,v] of Object.entries({...form,creative_url:url}))data.set(k,v);
  data.set("upload_banner",new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0])],{type:"image/png"}),"banner.png");
  return new Request("https://www.browsergameradar.com/advertise/request",{method:"POST",headers:{origin:"https://www.browsergameradar.com"},body:data});
 };
 const db=fakeDb();
 assert.equal((await advertisingMember(db,account,make(),null)).status,303);
 const writes=db.calls.filter(c=>c.op==="run");assert.equal(writes.length,2);
 assert.match(writes[0].args[3],/^\/ad-media\/[a-f0-9-]{36}$/);
 assert.equal(writes[1].args[0],writes[0].args[0]);assert.equal(writes[1].args[1],"image/png");
 const conflict=fakeDb();assert.equal((await advertisingMember(conflict,account,make("https://example.com/banner.png"),null)).status,400);
 assert.equal(conflict.calls.filter(c=>c.op==="run").length,0);
});

test("invalid advertising date displays specific feedback and retains draft",async()=>{
 const db=fakeDb();
 const response=await advertisingMember(db,account,req("/advertise/request",{...form,requested_start:"2000-01-01",creative_url:"https://example.com/banner.png"}),null);
 assert.equal(response.status,400);const html=await response.text();
 assert.match(html,/action-feedback-warning/);assert.match(html,/start date is too early or invalid/);
 assert.match(html,/A real form regression test/);assert.match(html,/https:\/\/example.com\/banner.png/);
 assert.match(html,/type="date" min="/);assert.doesNotMatch(html,/name="email"/);assert.match(html,/Automatically taken from your verified account/);assert.match(html,/30 days · €9 total/);
 assert.equal(db.calls.filter(x=>x.op==="run").length,0);
});

test("rejection requires an explanation and campaign shows it",async()=>{
 const db=fakeDb(),path="/review-admin?section=ads";
 const missing=await advertisingAdmin(db,req(path,{id,action:"reject",reason:"  "}),null);
 assert.equal(missing.status,400);assert.match(await missing.text(),/clear rejection reason/);assert.equal(db.calls.length,0);
 const reason="Banner does not match the game.";
 assert.equal((await advertisingAdmin(db,req(path,{id,action:"reject",reason}),null)).status,303);
 assert.deepEqual(db.calls[0].args,[reason,id]);
 const rejected={...game,id,status:"rejected",reason,creative_url:"",requested_start:date,starts_at:null,ends_at:null};
 const response=await advertisingMember(fakeDb({ads:[rejected]}),account,req("/advertise/request"),null);
 assert.match(await response.text(),/Reason for rejection[\s\S]*Banner does not match the game/);
});

test("approved campaign explains payment is still required and is not activated",async()=>{
 // Match the real advertising SELECT row: campaign ID is not the game ID.
 const approved={...game,id,game_id:game.id,account_id:account.id,status:"approved",reason:"",
  creative_url:"",message:form.message,billing_email:account.email,requested_start:date,
  starts_at:date,ends_at:new Date(Date.parse(date)+30*86400000).toISOString().slice(0,10),
  payment_state:null,payment_intent:null,refunded_cents:0,live_mode:null};
 const db=fakeDb({ads:[approved]});
 const member=await advertisingMember(db,account,req("/advertise/request"),null);
 assert.equal(member.status,200);
 const memberHtml=await member.text();assert.match(memberHtml,/dates have been approved, but online payment is currently unavailable/);assert.match(memberHtml,/member-campaign-status-warning[^>]*>Approved · awaiting payment/);assert.match(memberHtml,/Confirmed campaign \(UTC\)/);assert.doesNotMatch(memberHtml,/Pay €9 securely with Stripe/);
 const admin=await advertisingAdmin(db,req("/review-admin?section=ads&focus="+id+"&decision=approve"),null);
 assert.equal(admin.status,200);
 const html=await admin.text();assert.match(html,/Advertising request approved/);assert.match(html,/complete the €9 payment/);assert.match(html,/Back to pending requests/);
 assert.match(html,/A real form regression test/);assert.match(html,/owner@example\.com/);
 assert.doesNotMatch(html,/Activate paid promotion/);
 assert.equal(db.calls.filter(c=>c.op==="run").length,0);
});

test("member campaign cards group banner, status, dates and billing without changing campaign state",async()=>{
 const pending={...game,id,status:"pending",reason:"",creative_url:"/ad-media/"+id,requested_start:date,starts_at:null,ends_at:null,message:form.message,billing_email:account.email};
 const db=fakeDb({ads:[pending]});
 const result=await advertisingMember(db,account,req("/advertise/request"),null);
 assert.equal(result.status,200);const html=await result.text();
 assert.match(html,/member-campaign-list-heading[\s\S]*1 campaign/);
 assert.match(html,/member-campaign-status-warning[^>]*>Awaiting review/);
 assert.match(html,/member-campaign-creative[\s\S]*Custom advertising banner/);
 assert.match(html,/Requested campaign \(UTC\)/);
 assert.match(html,/<dt>Duration<\/dt><dd>30 days<\/dd>/);
 assert.match(html,/<dt>Campaign price<\/dt><dd>€9\.00<\/dd>/);
 assert.match(html,/<dt>Payment status<\/dt><dd>Not paid<\/dd>/);
 assert.match(html,/No payment is due yet/);
 assert.doesNotMatch(html,/Pay €9 securely with Stripe/);
 assert.equal(db.calls.filter(c=>c.op==="run").length,0);
 const scheduled={...pending,status:"active",starts_at:date,ends_at:new Date(Date.parse(date)+30*86400000).toISOString().slice(0,10),payment_state:"paid"};
 const paidHtml=await (await advertisingMember(fakeDb({ads:[scheduled]}),account,req("/advertise/request"),null)).text();
 assert.match(paidHtml,/member-campaign-status-success[^>]*>Scheduled/);assert.match(paidHtml,/<dt>Payment status<\/dt><dd>Paid<\/dd>/);
});

test("campaign dates are displayed day.month.year but date input stays ISO",async()=>{
 const pending={...game,id,status:"pending",reason:"",creative_url:"",requested_start:"2026-12-15",starts_at:null,ends_at:null};
 const html=await (await advertisingMember(fakeDb({ads:[pending]}),account,req("/advertise/request"),null)).text();
 assert.match(html,/15\.12\.2026 – 13\.01\.2027/);
 assert.match(html,/name="requested_start" value="\d{4}-\d{2}-\d{2}"/);
});

 test("valid live configuration exposes a €9 checkout only for an approved unpaid campaign",async()=>{
 const {stripeAdConfig}=await import("../src/stripe-ads.ts");
 const config=stripeAdConfig({BGR_AD_STRIPE_MODE:"live",BGR_AD_STRIPE_KEY:"sk_live_fixture",BGR_AD_STRIPE_PRICE:"price_fixture",BGR_AD_STRIPE_WEBHOOK:"whsec_fixture"},"https://www.browsergameradar.com",async()=>{throw Error("Rendering must not contact Stripe");});
 assert.ok(config);const campaign={...game,id,game_id:game.id,account_id:account.id,status:"approved",reason:"",creative_url:"",message:form.message,billing_email:account.email,requested_start:date,starts_at:date,ends_at:new Date(Date.parse(date)+30*86400000).toISOString().slice(0,10),payment_state:null};
 const render=async row=>await (await advertisingMember(fakeDb({ads:[row]}),account,req("/advertise/request"),config)).text();
 assert.match(await render(campaign),/Pay €9 securely with Stripe/);assert.match(await render({...campaign,payment_state:"open"}),/Resume Stripe Checkout/);
 for(const row of [{...campaign,status:"pending"},{...campaign,status:"active",payment_state:"paid"},{...campaign,payment_state:"review"}])assert.doesNotMatch(await render(row),/Pay €9 securely with Stripe/);
 });

test("final-sale policy is explicit before checkout and paid campaigns are locked in member and admin interfaces",async()=>{
 const {stripeAdConfig}=await import("../src/stripe-ads.ts");
 const config=stripeAdConfig({BGR_AD_STRIPE_MODE:"live",BGR_AD_STRIPE_KEY:"rk_live_fixture",BGR_AD_STRIPE_PRICE:"price_fixture",BGR_AD_STRIPE_WEBHOOK:"whsec_fixture"},"https://www.browsergameradar.com",async()=>{throw Error("Rendering or unaccepted terms must not contact Stripe");});
 const campaign={...game,id,game_id:game.id,account_id:account.id,status:"approved",reason:"",creative_url:"",message:form.message,billing_email:account.email,requested_start:date,starts_at:date,ends_at:new Date(Date.parse(date)+30*86400000).toISOString().slice(0,10),payment_state:null};
 const db=fakeDb({ads:[campaign]});
 const html=await (await advertisingMember(db,account,req("/advertise/request"),config)).text();
 assert.match(html,/Final sale — no voluntary refunds\.[\s\S]*name="terms"[\s\S]*final sale with no voluntary refunds[\s\S]*Pay €9 securely with Stripe/);
 assert.match(html,/Mandatory statutory rights remain unaffected/);
 const missing=await advertisingMember(db,account,req("/advertise/request",{action:"checkout",id}),config);
 assert.equal(missing.status,400);assert.match(await missing.text(),/final-sale policy/);
 const paidDb=fakeDb({ads:[{...campaign,status:"active",payment_state:"paid",payment_intent:"pi_fixture",live_mode:true}]});
 const member=await (await advertisingMember(paidDb,account,req("/advertise/request"),config)).text();
 assert.match(member,/Paid campaign locked/);assert.doesNotMatch(member,/Pay €9 securely with Stripe|Resume Stripe Checkout|Check payment status/);
 const admin=await (await advertisingAdmin(paidDb,req("/review-admin?section=ads"),config)).text();
 assert.match(admin,/Paid campaign locked/);assert.doesNotMatch(admin,/Cancel request|manage refunds|Activate paid promotion/);
 const denied=await advertisingAdmin(paidDb,req("/review-admin?section=ads",{id,action:"cancel",reason:"Change of mind"}),config);
 assert.equal(denied.status,409);assert.match(await denied.text(),/Paid campaigns cannot be cancelled/);
});

test("promotion message shows a live 300-character limit and rejects excessive text clearly",async()=>{
 const get=await advertisingMember(fakeDb(),account,req("/advertise/request"),null);
 const html=await get.text();
 assert.match(html,/Maximum 300 characters/);
 assert.match(html,/name="message" maxlength="300"[^>]*aria-describedby="ad-message-count"/);
 assert.match(html,/id="ad-message-count">0 \/ 300 characters/);
 const tooLong="x".repeat(301),db=fakeDb();
 const rejected=await advertisingMember(db,account,req("/advertise/request",{...form,message:tooLong}),null);
 assert.equal(rejected.status,400);
 const rejectedHtml=await rejected.text();
 assert.match(rejectedHtml,/Promotion message must be 300 characters or fewer/);
 assert.match(rejectedHtml,/301 \/ 300 characters/);
 assert.ok(rejectedHtml.includes(tooLong));
 assert.equal(db.calls.filter(x=>x.op==="run").length,0);
 const acceptedDb=fakeDb();
 const accepted=await advertisingMember(acceptedDb,account,req("/advertise/request",{...form,message:"x".repeat(298)+"\r\ny"}),null);
 assert.equal(accepted.status,303);
 assert.equal(acceptedDb.calls.find(x=>x.op==="run").args[4].length,300);
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../public/navigation.js",import.meta.url),"utf8");
 assert.match(source,/message\.addEventListener\("input",updateCount\)/);
 assert.match(source,/message\.setCustomValidity\(used>limit/);
});
