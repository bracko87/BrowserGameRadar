import {productionNeonPool} from "../../server/netlify-neon.mjs";
import {recoverPublicMediaPurges} from "../../server/public-media-purge.mjs";
import {purgeCache} from "@netlify/cache";
export default async function(_request,context){
 if(context?.deploy?.published!==true||process.env.BGR_PUBLIC_MEDIA_RECOVERY!=="enabled")return new Response(null,{status:204});
 const result=await recoverPublicMediaPurges(productionNeonPool(process.env),tags=>purgeCache({tags}));
 return new Response(JSON.stringify(result),{status:result.failed?503:200,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
}
// Allow idle database compute to suspend between recovery polls.
// Keep public image TTL at five minutes until live invalidation is verified.
export const config={schedule:"7,22,37,52 * * * *"};
