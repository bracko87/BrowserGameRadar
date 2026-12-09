// Read-only smoke checks for the running loopback development website.
// No votes, no emails, no external links, no production or configurable host.
const base="http://127.0.0.1:8787";
const checks=[["/health",'"ok"'],["/","Browser Game Radar"],["/games","Tennis Legacy"],["/rankings","Rankings"],["/news","Submit News"],["/cross-promotion","Cross-Promotion Marketplace"],["/advertise","€9"],["/awards","Game of the Year"],["/vote/tennis-legacy-rise-to-glory","Sign in to vote"],["/login","Welcome back"],["/register","Create your account"],["/brand/vote-for-us.svg","VOTE FOR US"]];
let failures=0;
for(const [path,needle] of checks){
 try{
  const response=await fetch(base+path,{redirect:"error",signal:AbortSignal.timeout(15000),headers:{accept:"*/*","user-agent":"BGR-local-qa"}});
  if(response.status!==200||!(await response.text()).includes(needle))throw Error("HTTP "+response.status+" or unexpected content");
  console.log("PASS "+path);
 }catch(e){failures++;console.error("FAIL "+path+": "+e.message);}
}
console.log((checks.length-failures)+"/"+checks.length+" local read-only checks passed");
if(failures)process.exitCode=1;
