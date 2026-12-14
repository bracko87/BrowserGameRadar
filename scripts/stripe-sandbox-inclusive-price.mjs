// One-time local helper. Only sandbox prices on the existing Radar product.
import {spawnSync} from "node:child_process";
import {createInterface} from "node:readline/promises";
const oldPriceId=process.argv[2]??"";
const fail=code=>{throw Error(code);};
async function main(){
 if(process.platform!=="win32"||!process.stdin.isTTY)fail("WINDOWS_INTERACTIVE_CMD_REQUIRED");
 if(!/^price_[A-Za-z0-9_]+$/.test(oldPriceId))fail("EXISTING_PRICE_ID_REQUIRED");
 const rl=createInterface({input:process.stdin,output:process.stdout});
 let key;
 try{
  await rl.question("Copy the Stripe SANDBOX secret key, return here, and press Enter ONLY: ");
  const r=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Clipboard -Raw"],{encoding:"utf8",windowsHide:true,timeout:10000,maxBuffer:16384});
  key=r.status===0&&!r.error?String(r.stdout??"").replace(/^\uFEFF/,"").trim():"";
 }finally{rl.close();}
 if(!/^(?:sk_test_|rk_test_)[A-Za-z0-9_]+$/.test(key))fail("SANDBOX_SECRET_KEY_REQUIRED");
 async function request(path,body,idem){
  const headers={Authorization:"Bearer "+key};
  if(body)headers["Content-Type"]="application/x-www-form-urlencoded";
  if(idem)headers["Idempotency-Key"]=idem;
  let r;try{r=await fetch("https://api.stripe.com/v1/"+path,{method:body?"POST":"GET",headers,body,redirect:"error",signal:AbortSignal.timeout(15000)});}catch{fail("STRIPE_CONNECTION_FAILED");}
  if(!r.ok)fail("STRIPE_HTTP_"+r.status);
  return r.json();
 }
 const old=await request("prices/"+oldPriceId);
 if(old.id!==oldPriceId||old.livemode!==false||old.currency!=="eur"||old.unit_amount!==900||old.type!=="one_time"||typeof old.product!=="string"||!/^prod_[A-Za-z0-9_]+$/.test(old.product))fail("EXISTING_PRICE_MISMATCH");
 const product=await request("products/"+old.product);
 if(product.livemode!==false||!product.active||!/^Browser Game Radar\s*[-–—]\s*Advertising$/i.test(product.name))fail("RADAR_SANDBOX_PRODUCT_MISMATCH");
 const list=await request("prices?"+new URLSearchParams({product:old.product,active:"true",limit:"100"}));
 const valid=p=>p.livemode===false&&p.product===old.product&&p.active===true&&p.currency==="eur"&&p.unit_amount===900&&p.type==="one_time"&&p.tax_behavior==="inclusive";
 let price=list.data.find(valid);
 if(!price){
  price=await request("prices",new URLSearchParams({product:old.product,currency:"eur",unit_amount:"900",tax_behavior:"inclusive",nickname:"BGR 30-day advertising (sandbox)"}),"bgr-sandbox-inclusive-"+oldPriceId);
 }
 if(!valid(price)||!/^price_[A-Za-z0-9_]+$/.test(price.id))fail("NEW_PRICE_VERIFICATION_FAILED");
 console.log("Stripe sandbox price verified: EUR 9.00, one-off, inclusive, active, test mode.");
 console.log("Corrected Price ID: "+price.id);
 console.log('set "BGR_AD_STRIPE_PRICE='+price.id+'"');
 console.log("No charge created. Existing prices and account-wide tax settings unchanged.");
}
main().catch(e=>{const code=String(e?.message??"");console.error("Sandbox price setup failed: "+(/^[A-Z0-9_]+$/.test(code)?code:"UNCLASSIFIED_ERROR")+". No secret printed.");process.exitCode=1;});
