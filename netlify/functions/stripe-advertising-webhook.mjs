// Separate signed Stripe endpoint; never route provider webhooks through the browser CSRF gateway.
import {productionNeonPool} from "../../server/netlify-neon.mjs";
import {createPostgresDatabase} from "../../server/postgres-d1.mjs";
import {postgresApplicationSql} from "../../server/postgres-application-sql.mjs";
import {advertisingWebhook,stripeAdConfig} from "../../src/stripe-ads.ts";
export default async function(request,context){
 if(new URL(request.url).origin!=="https://www.browsergameradar.com"||context?.deploy?.published!==true)return new Response(null,{status:404});
 if(process.env.BGR_NEON_CUTOVER!=="approved")return new Response(null,{status:503});
 const c=stripeAdConfig(process.env,"https://www.browsergameradar.com");
 if(!c||!c.live)return new Response(null,{status:503});
 try{
  return await advertisingWebhook(request,createPostgresDatabase(productionNeonPool(process.env),{translateSql:postgresApplicationSql}),c);
 }catch{return new Response("Advertising webhook temporarily unavailable",{status:503});}
}
export const config={path:"/stripe-advertising-webhook"};
