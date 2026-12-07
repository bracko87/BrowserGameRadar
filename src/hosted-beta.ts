import { submissionPage } from "./public-pages";
import { receiptDigest, receiveSubmission } from "./submissions";
import { hostedReviewAdmin, reviewMedia } from "./review-admin";

function protect(response:Response) {
 const headers=new Headers(response.headers);
 headers.set("Cache-Control","private, no-store");
 headers.set("Referrer-Policy","no-referrer");
 headers.set("X-Content-Type-Options","nosniff");
 headers.set("X-Frame-Options","DENY");
 headers.set("X-Robots-Tag","noindex, nofollow");
 return new Response(response.body,{status:response.status,headers});
}
async function authenticate(request:Request,key:string){
 const header=request.headers.get("Authorization")??"";
 if(!header.startsWith("Basic ")||header.length>1024)return false;
 try{
  const value=atob(header.slice(6));
  const split=value.indexOf(":");
  if(split<0||value.slice(0,split)!=="owner")return false;
  const [a,b]=await Promise.all([receiptDigest(value.slice(split+1)),receiptDigest(key)]);
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
 }catch{return false;}
}
// This handler is called only by the production wrapper after canonical HTTPS redirect.
export async function hostedBeta(request:Request,db:D1Database,key:string|undefined):Promise<Response|null>{
 const url=new URL(request.url);
 if(url.origin!=="https://www.browsergameradar.com")return null;
 const media=/^\/review-media\/([a-f0-9-]{36})$/.exec(url.pathname);
 if(media&&request.method==="GET")return protect(await reviewMedia(db,media[1],true));
 if(url.pathname!=="/submit"&&url.pathname!=="/review-admin")return null;
 if(!key||key.length<32||key.length>256)return null;
 if(!await authenticate(request,key))return protect(new Response("Private owner beta. Authentication required.",{status:401,headers:{"WWW-Authenticate":'Basic realm="BrowserGameRadar private beta", charset="UTF-8"'}}));
 if(url.pathname==="/review-admin")return protect(await hostedReviewAdmin(request,db));
 if(request.method==="GET")return protect(submissionPage(true,false,true));
 if(request.method==="POST")return protect(await receiveSubmission(request,db,undefined,true));
 return protect(new Response("Method not allowed",{status:405,headers:{Allow:"GET, POST"}}));
}
