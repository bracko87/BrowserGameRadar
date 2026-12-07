// Isolated test entry only, never referenced by production Wrangler configuration.
import { hostedBeta } from "../../src/hosted-beta";
import worker from "../../src/worker";
export default {
 async fetch(request:Request,env:Env){
  const u=new URL(request.url);
  const canonical=new Request("https://www.browsergameradar.com"+u.pathname+u.search,request);
  return await hostedBeta(canonical,env.DB,"synthetic-owner-beta-test-key-only-123456") ?? worker.fetch(request,env);
 }
};
