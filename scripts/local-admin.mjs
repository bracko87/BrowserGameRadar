// Local credentials only: ignored .wrangler storage, never production configuration.
import {readFile,mkdir,writeFile,rename,unlink} from "node:fs/promises";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
export function validateLocalAdmin(email,password){
 email=String(email??"").trim().toLowerCase();
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Enter a valid email address.");
 if(typeof password!=="string"||password.length<16||password.length>256||password!==password.trim()||[...password].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))throw Error("Choose a local test passphrase of 16–256 characters with no surrounding whitespace or control characters.");
 return {email,password};
}
export async function readLocalAdmin(root){
 const file=join(root,".wrangler","local-admin.json");
 let raw;
 try{raw=await readFile(file,"utf8");}catch(e){if(e.code==="ENOENT")return null;throw e;}
 try{const v=JSON.parse(raw);return validateLocalAdmin(v.email,v.password);}catch{throw Error("Local administrator configuration is invalid. Run npm run admin:reset.");}
}
export async function saveLocalAdmin(root,email,password){
 const config=validateLocalAdmin(email,password);
 const dir=join(root,".wrangler"),file=join(dir,"local-admin.json"),temp=join(dir,"local-admin-"+randomBytes(8).toString("hex")+".tmp");
 await mkdir(dir,{recursive:true});
 try{await writeFile(temp,JSON.stringify(config)+"\n",{mode:0o600,flag:"wx"});await rename(temp,file);}finally{await unlink(temp).catch(()=>{});}
 return config.email;
}
