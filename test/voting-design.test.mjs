import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { chromium } from "playwright";

// Load the actual server-rendered TypeScript template using Node 24.
const hooks=registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith(".")&&!/\.[a-z]+$/i.test(specifier)?specifier+".ts":specifier,context);
}});
const {voteLanding}=await import("../src/annual-awards.ts");
hooks.deregister();
const slug="tennis-legacy-rise-to-glory";
const title="Tennis Legacy: Rise to Glory";
const path="/vote/"+slug;
const origin="https://www.browsergameradar.com";
const ballot={browser:"a".repeat(64),network:"b".repeat(64),day:"2026-12-16"};
const game={id:"synthetic-game",slug,title,artwork:"tennis",short_description:"Create your own professional tennis player, compete in tournaments, develop your skills and climb the world rankings.",development_status:"Released",website_verification_status:"verified"};
function database({used=false,network=false,account=false,unavailable=false}={}){
  return {prepare(sql){return {bind(){return this},async first(){
    if(sql.includes("WHERE g.slug = ?"))return {...game,development_status:unavailable?"Coming Soon":"Released"};
    if(sql.includes("FROM scores WHERE game_id"))return {total_votes:2,platform_points:20,ranking_score:22};
    if(sql.includes("browser_key"))return used?{1:1}:null;
    if(sql.includes("network_key"))return network?{1:1}:null;
    if(sql.includes("v.account_id"))return account&&used?{title}:null;
    throw Error("Unexpected query: "+sql);
  }}}};
}
const states=[
  {name:"ready",status:"Ready to vote",submit:"/game/guest-vote"},
  {name:"accepted",status:"Vote counted",query:"?vote=accepted",used:true,feedback:"Thank you for voting!"},
  {name:"already",status:"Daily vote used",used:true,feedback:"Today’s vote has already been used."},
  {name:"network",status:"Daily vote used",network:true,feedback:"This network has reached today’s guest vote limit."},
  {name:"retry",status:"Ready to vote",query:"?vote=retry",submit:"/game/guest-vote",feedback:"Your vote could not be confirmed."},
  {name:"unavailable",status:"Voting unavailable",unavailable:true},
  {name:"account",status:"Ready to vote",account:true,submit:"/game/vote"},
  {name:"guest disabled",status:"Ready to vote",noGuest:true}
];
const style=await readFile(new URL("../public/styles.css",import.meta.url),"utf8");
test("voting design uses no decorative accent lines",()=>{
  assert.doesNotMatch(style,/\.partners-heading::after/);
  assert.doesNotMatch(style,/border-(?:top|left|bottom|right)\s*:\s*[2-9]px\s+solid/);
  assert.doesNotMatch(style,/\.hero-activity-stats div\{[^}]*border-left/);
  assert.doesNotMatch(style,/\.ballot-rules\{[^}]*border-top/);
});
for(const state of states)test("voting template: "+state.name,async()=>{
  const response=await voteLanding(database(state),new Request(origin+path+(state.query||"")),state.account?{id:"synthetic-account"}:null,false,state.noGuest?undefined:ballot);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes('<h1>Vote for '+title+'</h1>'));
  assert.ok(html.includes('<div class="ballot-status"><span>'+state.status+'</span>'));
  assert.ok(html.includes('22 points'));
  assert.ok(html.includes('<h2>About the game</h2>'));
  assert.ok(html.includes('class="vote-kit"'));
  if(state.feedback)assert.ok(html.includes(state.feedback));
  const actionable=html.match(/<form[^>]+action="(\/game\/(?:guest-vote|vote))"/g)||[];
  assert.equal(actionable.length,state.submit?1:0);
  if(state.submit)assert.ok(actionable[0].includes('action="'+state.submit+'"'));
});
test("responsive voting design in browser",{timeout:90000},async()=>{
  const browser=await chromium.launch(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:process.env.BROWSER_CHANNEL||"msedge"});
  try {
    const page=await browser.newPage();
    let html="";
    await page.route(origin+"/**",async route=>{
      const url=new URL(route.request().url());
      if(url.pathname==="/styles.css")return route.fulfill({contentType:"text/css",body:style});
      if(url.pathname===path)return route.fulfill({contentType:"text/html",body:html});
      return route.fulfill({status:404,body:""});
    });
    for(const state of states){
      const response=await voteLanding(database(state),new Request(origin+path+(state.query||"")),state.account?{id:"synthetic-account"}:null,false,state.noGuest?undefined:ballot);
      assert.equal(response.status,200,state.name);
      html=await response.text();
      for(const width of [1727,390,320]){
        await page.setViewportSize({width,height:1000});
        await page.goto(origin+path);
        const panel=page.locator(".ballot-panel");
        assert.equal(await panel.locator(".ballot-status span").first().innerText(),state.status);
        assert.equal(await panel.locator(".ballot-score").innerText(),"22 points");
        assert.equal(await panel.locator("form").count(),state.submit?1:0);
        if(state.submit)assert.equal(await panel.locator("form").getAttribute("action"),state.submit);
        if(state.feedback)assert.match(await panel.locator(".ballot-feedback").innerText(),new RegExp(state.feedback.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
        assert.equal(await page.locator("h1").innerText(),"Vote for "+title);
        assert.equal(await page.locator(".ballot-game-body h2").innerText(),"About the game");
        assert.equal(await panel.evaluate(el=>getComputedStyle(el).borderTopWidth),"1px");
        assert.equal(await page.locator(".ballot-rules").evaluate(el=>getComputedStyle(el).borderTopWidth),"0px");
        assert.equal(await page.locator(".ballot-page h1").evaluate(el=>getComputedStyle(el).fontWeight),"600");
        assert.equal(await page.locator(".ballot-status span").first().evaluate(el=>getComputedStyle(el).fontWeight),"500");
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),state.name+" overflow "+width);
        assert.ok(await page.locator(".vote-kit summary").isVisible());
        await page.locator(".vote-kit summary").click();
        assert.equal(await page.locator(".vote-kit").getAttribute("open"),"");
      }
    }
  }finally{await browser.close()}
});
