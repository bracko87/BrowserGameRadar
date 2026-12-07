// Isolated integration test wrapper. No production bindings or real secrets.
import { backendFetch } from "../../src/netlify-backend";
export default {
 async fetch(request:Request,env:Env){
  const u=new URL(request.url);
  const target=new URL("https://api.browsergameradar.com");
  target.pathname=u.pathname;target.search=u.search;
  return backendFetch(new Request(target.href,request),{DB:env.DB,BGR_GATEWAY_KEY:"a".repeat(64)});
 }
};
