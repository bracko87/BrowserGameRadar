// Manual execution of the same read-only local monitor; no production requests.
import {runLocalChecks} from "./local-monitor.mjs";
const report=await runLocalChecks();
for(const c of report.checks)console.log(c.status.toUpperCase()+" "+c.name+" ("+c.ms+" ms) "+c.detail);
const passes=report.checks.filter(c=>c.status==="pass").length;
console.log(passes+"/"+report.checks.length+" local checks passed");
if(passes!==report.checks.length)process.exitCode=1;
