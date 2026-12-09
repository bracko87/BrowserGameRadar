import {createInterface} from "node:readline/promises";
import {Writable} from "node:stream";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {saveLocalAdmin} from "./local-admin.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
if(!process.stdin.isTTY||!process.stdout.isTTY){console.error("Run npm run admin:reset directly in your CMD window.");process.exit(1);}
let muted=false;
const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
const rl=createInterface({input:process.stdin,output,terminal:true});
rl.on("SIGINT",()=>{rl.close();process.stdout.write("\nCancelled.\n");process.exit(1);});
try{
 console.log("Set your LOCAL administrator login. Production is not affected.");
 console.log("Choose a separate local test password, not your live password.");
 const email=await rl.question("Administrator email: ");
 muted=true;process.stdout.write("New local password (at least 16 characters, input hidden): ");
 const password=await rl.question("");
 process.stdout.write("\nRepeat local password (input hidden): ");
 const repeat=await rl.question("");
 muted=false;process.stdout.write("\n");
 if(password!==repeat)throw Error("Passwords do not match. Nothing was changed.");
 const saved=await saveLocalAdmin(root,email,password);
 console.log("Local administrator saved: "+saved);
 console.log("Restart npm run dev, then visit http://127.0.0.1:8787/owner-login");
}catch(e){console.error("\nReset failed: "+e.message);process.exitCode=1;}finally{rl.close();}
