// Read-only local QA. Fixed loopback origin; never visits game destinations,
// submits forms, changes consent or writes public metrics.
const origin="http://127.0.0.1:8787";
const userAgent="BGR-local-qa";
const period=5*60*1000;
const routes=[
 ["/health",'"ok"'],["/","Browser Game Radar"],["/games","Tennis Legacy"],["/rankings","Rankings"],
 ["/news","Submit News"],["/cross-promotion","Cross-Promotion Marketplace"],["/advertise","€9"],
 ["/awards","Game of the Year"],["/vote/tennis-legacy-rise-to-glory","Sign in to vote"],
 ["/games/tennis-legacy-rise-to-glory","Tennis Legacy"],["/login","Welcome back"],
 ["/register","Create your account"],["/brand/vote-for-us.svg","VOTE FOR US"]
];
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const allowed=(url,method)=>{
 try{const u=new URL(url);return u.origin===origin&&["GET","HEAD"].includes(method)&&!u.pathname.startsWith("/__")&&!u.pathname.startsWith("/internal/");}catch{return false;}
};
export async function runLocalChecks(signal=new AbortController().signal){
 const report={startedAt:new Date().toISOString(),finishedAt:null,checks:[]};
 const check=async(name,fn)=>{
  if(signal.aborted)return;
  const start=performance.now();
  try{const detail=await fn();report.checks.push({name,status:"pass",ms:Math.round(performance.now()-start),detail:detail??""});}
  catch(e){report.checks.push({name,status:"fail",ms:Math.round(performance.now()-start),detail:String(e?.message??"Check failed").slice(0,180)});}
 };
 // Limit each read to ten seconds and do not follow redirects.
 await Promise.all(routes.map(([path,needle])=>check("HTTP "+path,async()=>{
  const r=await fetch(origin+path,{redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),headers:{accept:"*/*","user-agent":userAgent}});
  if(r.status!==200)throw Error("HTTP "+r.status);
  if(!(await r.text()).includes(needle))throw Error("Expected content missing");
  return "HTTP 200";
 })));
 let browser;
 if(!signal.aborted){
  try{
   const {chromium}=await import("playwright");
   const opts={headless:true,timeout:15000,args:["--disable-background-networking"]};
   try{browser=await chromium.launch({...opts,channel:"msedge"});}catch{browser=await chromium.launch(opts);}
  }catch{report.checks.push({name:"Desktop and mobile browser checks",status:"unavailable",ms:0,detail:"Microsoft Edge or Playwright Chromium could not be launched."});}
 }
 if(browser){
  const close=()=>{void browser.close().catch(()=>{});};
  signal.addEventListener("abort",close,{once:true});
  try{
   for(const [name,viewport] of [["Desktop",{width:1366,height:900}],["Mobile",{width:390,height:844}]]){
    if(signal.aborted)break;
    await check(name+" browser",async()=>{
     const ctx=await browser.newContext({viewport,userAgent,serviceWorkers:"block"});
     try{
      await ctx.route("**/*",route=>allowed(route.request().url(),route.request().method())?route.continue():route.abort());
      // Block WebSockets too: no external communication from monitored pages.
      await ctx.routeWebSocket("**/*",ws=>ws.close());
      const page=await ctx.newPage(),errors=[];
      page.on("pageerror",()=>errors.push("Uncaught page script error"));
      for(const path of ["/","/games","/games/tennis-legacy-rise-to-glory","/vote/tennis-legacy-rise-to-glory"]){
       if(signal.aborted)throw Error("Monitor stopped");
       const r=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:10000});
       if(r?.status()!==200||!allowed(page.url(),"GET"))throw Error("Unexpected page response: "+path);
       if(await page.locator("body").count()!==1)throw Error("Page body missing: "+path);
       if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+4))throw Error("Horizontal overflow: "+path);
       if(path.startsWith("/vote/")&&!await page.getByRole("link",{name:"Sign in to vote"}).count())throw Error("Anonymous vote login gate missing");
      }
      // Audit actual catalogue link attributes, never request the external sites.
      await page.goto(origin+"/games",{waitUntil:"domcontentloaded",timeout:10000});
      const links=await page.locator("a[data-outbound-game]").evaluateAll(nodes=>nodes.map(a=>({href:a.getAttribute("href"),game:a.getAttribute("data-outbound-game")})));
      if(!links.some(l=>l.game==="tennis-legacy-rise-to-glory"))throw Error("Tennis Legacy outbound link missing");
      if(!links.every(l=>{try{const u=new URL(l.href);return u.protocol==="https:"&&!u.username&&!u.password&&/^[a-z0-9-]{1,80}$/.test(l.game??"");}catch{return false;}}))throw Error("Invalid official link");
      if(errors.length)throw Error(errors[0]);
      return "4 pages, login gate, responsive width and "+links.length+" directory links checked; no external requests";
     }finally{await ctx.close();}
    });
   }
  }finally{signal.removeEventListener("abort",close);await browser.close().catch(()=>{});}
 }
 report.finishedAt=new Date().toISOString();
 return report;
}
export function startLocalMonitor(){
 let report=null,timer,running=false,stopped=false,nextAt=null;
 const controller=new AbortController();
 async function tick(){
  if(stopped)return;running=true;nextAt=null;
  try{
   report=await runLocalChecks(controller.signal);
   const pass=report.checks.filter(c=>c.status==="pass").length;
   if(!stopped)console.log("Local monitor: "+pass+"/"+report.checks.length+" checks passed (no public metrics).");
  }catch{report={startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),checks:[{name:"Local monitoring",status:"fail",ms:0,detail:"Unexpected monitoring error"}]};}
  finally{running=false;if(!stopped){nextAt=new Date(Date.now()+period).toISOString();timer=setTimeout(()=>void tick(),period);}}
 }
 void tick();
 return {
  stop(){stopped=true;clearTimeout(timer);controller.abort();},
  render(){
   const heading='<p>Local-only checks run at startup and five minutes after the previous run finishes. '+(running?"Check in progress.":"Next check: "+escape(nextAt??"Stopped"))+'</p>';
   if(!report)return heading+"<p>First check has not finished yet. Refresh this page to see the result.</p>";
   const pass=report.checks.filter(c=>c.status==="pass").length;
   return heading+'<p><strong>'+pass+'/'+report.checks.length+' checks passed</strong> · Last completed: '+escape(report.finishedAt)+' UTC</p><div class="monitor-table-wrap"><table class="monitor-table"><thead><tr><th>Check</th><th>Status</th><th>Time (ms)</th><th>Result</th></tr></thead><tbody>'+report.checks.map(c=>'<tr><td>'+escape(c.name)+'</td><td class="'+(c.status==="pass"?"monitor-qa-pass":"monitor-qa-fail")+'">'+escape(c.status.toUpperCase())+'</td><td>'+c.ms+'</td><td>'+escape(c.detail)+'</td></tr>').join("")+'</tbody></table></div>';
  }
 };
}
