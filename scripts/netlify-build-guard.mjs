// Prevent an independent hosted production build from publishing only the gateway.
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
export function assertNoHostedProduction(env){
 if(env.NETLIFY==="true"&&env.CONTEXT==="production")throw Error("Browser Game Radar production must be published through npm run release:production in CMD. No backend changes were attempted.");
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)assertNoHostedProduction(process.env);
