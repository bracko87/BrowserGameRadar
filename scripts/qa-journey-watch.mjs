// Explicitly owner-started, local-only repeating synthetic test.
// Fixed test file and interval; no remote targets, proxy options or account lists.
import {spawn} from "node:child_process";
import {resolve} from "node:path";
const root=resolve(import.meta.dirname,"..");
const interval=5*60*1000;
let child,timer,stopping=false;
function stop(){
 stopping=true;clearTimeout(timer);
 // Ctrl+C normally reaches the child in the same Windows console; do not
 // launch another run. If it is still running, allow its test cleanup to finish.
 if(child)console.log("Stopping after the current isolated run exits.");
 else console.log("User journey stopped.");
}
process.on("SIGINT",stop);process.on("SIGTERM",stop);
function run(){
 if(stopping)return;
 console.log("\n"+new Date().toISOString()+" — starting isolated user journey");
 child=spawn(process.execPath,["--test","test/user-journey.test.mjs"],{cwd:root,stdio:"inherit",shell:false});
 child.on("error",()=>{console.error("Could not start the local test runner.");});
 child.once("close",(code,signal)=>{
  child=null;
  console.log("Isolated journey: "+(code===0?"PASS":"FAIL ("+(signal??code)+")"));
  if(!stopping){console.log("Next isolated run in five minutes. Ctrl+C stops.");timer=setTimeout(run,interval);}
 });
}
console.log("LOCAL QA ONLY — no IP rotation, no external traffic, no real votes. Ctrl+C stops.");
run();
