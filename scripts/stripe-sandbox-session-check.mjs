// Read-only by default; optional explicit expiration of an unpaid advertising sandbox session. Never print secrets or checkout URLs.
import {spawnSync} from "node:child_process";
import {createInterface} from "node:readline/promises";
const id=process.argv[2]??"";
const expire=process.argv[3]==="--expire-unpaid";
if(process.argv.length>(expire?4:3))throw Error("UNEXPECTED_ARGUMENT");
const fail=code=>{throw Error(code);};
async function main(){
 if(process.platform!=="win32"||!process.stdin.isTTY)fail("WINDOWS_INTERACTIVE_CMD_REQUIRED");
 if(!/^cs_test_[A-Za-z0-9_]+$/.test(id))fail("SANDBOX_SESSION_REQUIRED");
 const rl=createInterface({input:process.stdin,output:process.stdout});
 let key;
 try{
  await rl.question("Copy the Stripe SANDBOX secret key, return here, and press Enter ONLY: ");
  const r=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Clipboard -Raw"],{encoding:"utf8",windowsHide:true,timeout:10000,maxBuffer:16384});
  key=r.status===0&&!r.error?String(r.stdout??"").replace(/^\uFEFF/,"").trim():"";
 }finally{rl.close();}
 if(!/^(?:sk_test_|rk_test_)[A-Za-z0-9_]+$/.test(key))fail("SANDBOX_SECRET_KEY_REQUIRED");
 const r=await fetch("https://api.stripe.com/v1/checkout/sessions/"+id,{headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!r.ok)fail("STRIPE_HTTP_"+r.status);
 let s=await r.json();
 if(s.id!==id||s.livemode!==false||s.object!=="checkout.session"||s.metadata?.bgr_product!=="advertising-30d"||s.mode!=="payment"||s.currency!=="eur"||s.amount_total!==900)fail("SESSION_MISMATCH");
 if(expire){
  if(s.status!=="open"||s.payment_status!=="unpaid"||s.payment_intent!==null)fail("ONLY_OPEN_UNPAID_WITHOUT_PAYMENT_INTENT");
  const confirm=createInterface({input:process.stdin,output:process.stdout});
  let answer;
  try{answer=await confirm.question("Type EXPIRE to close this unpaid SANDBOX advertising session without any charge or refund: ");}finally{confirm.close();}
  if(answer!=="EXPIRE")fail("EXPIRATION_NOT_CONFIRMED");
  const e=await fetch("https://api.stripe.com/v1/checkout/sessions/"+id+"/expire",{method:"POST",headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!e.ok)fail("STRIPE_EXPIRE_HTTP_"+e.status);
  s=await e.json();
  if(s.id!==id||s.livemode!==false||s.status!=="expired"||s.payment_status!=="unpaid"||s.metadata?.bgr_product!=="advertising-30d")fail("EXPIRATION_NOT_VERIFIED");
  console.log("Sandbox expiration verified. No charge or refund requested. Check the local webhook and campaign status.");
 }
 const safeEnum=(value,allowed)=>allowed.includes(value)?value:"unknown";
 console.log("Session status: "+safeEnum(s.status,["open","complete","expired"]));
 console.log("Payment status: "+safeEnum(s.payment_status,["unpaid","paid","no_payment_required"]));
 console.log("Checkout UI mode: "+safeEnum(s.ui_mode,["hosted","embedded","custom","embedded_page","elements"]));
 if(typeof s.url!=="string"||!s.url){console.log("Checkout URL: absent");return;}
 let u;try{u=new URL(s.url);}catch{console.log("Checkout URL: malformed");return;}
 console.log("Checkout HTTPS: "+(u.protocol==="https:"?"yes":"no"));
 console.log("Checkout host: "+(u.hostname.length<=253&&/^[a-z0-9.-]+$/.test(u.hostname)?u.hostname:"unrecognized"));
 console.log("Default Stripe origin: "+(u.origin==="https://checkout.stripe.com"?"yes":"no"));
 console.log("Checkout path type: "+(u.pathname.startsWith("/c/pay/")?"/c/pay/":u.pathname.startsWith("/pay/")?"/pay/":u.pathname.startsWith("/checkout/")?"/checkout/":"other"));
 console.log("Checkout path contains session ID: "+(u.pathname.includes(id)?"yes":"no"));
 console.log("URL contains userinfo: "+(u.username||u.password?"yes":"no"));
 console.log("Existing website URL check: "+(u.origin==="https://checkout.stripe.com"&&!u.username&&!u.password&&u.pathname.split(/[^A-Za-z0-9_]+/).includes(id)?"accepted":"rejected"));
 console.log("Read-only check complete. No session or payment created, modified, or disclosed.");
}
main().catch(e=>{const code=String(e?.message??"");console.error("Session check failed: "+(/^[A-Z0-9_]+$/.test(code)?code:"UNCLASSIFIED_ERROR")+". No secret printed.");process.exitCode=1;});
