// Hosted builds are now supported by the integrated Netlify + Neon architecture.
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {writeFileSync} from "node:fs";
import pg from "pg";
import {neonConnectionConfig} from "../server/neon-runtime.mjs";

export function assertHostedProduction(env){
 if(env.NETLIFY!=="true"||env.CONTEXT!=="production")return null;
 if(env.BGR_NEON_CUTOVER!=="approved")throw Error("Neon production cutover is not approved.");
 if(!/^[a-f0-9]{40}$/.test(env.COMMIT_REF??""))throw Error("Netlify commit identity is missing.");
 // The operator approves one exact commit in the Netlify build environment before publishing.
 if(env.BGR_MANUAL_RELEASE_COMMIT!==env.COMMIT_REF)throw Error("Manual publication approval missing for this commit. Set BGR_MANUAL_RELEASE_COMMIT in Netlify, then trigger the approved deploy.");
 for(const key of ["BGR_PUBLIC_INTAKE","BGR_ACCOUNTS_LIVE","BGR_GUEST_VOTING","BGR_NEON_DAILY_POINTS"]){
  if(env[key]!=="enabled")throw Error("Production flag not enabled: "+key);
 }
 return neonConnectionConfig(env.BGR_NEON_DATABASE_URL,"production");
}

export async function verifyHostedTarget(client){
 await client.query("BEGIN READ ONLY");
 try{
  const {rows:[r]}=await client.query(`SELECT
   (SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE')::int AS tables,
   (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O')::int AS triggers,
   EXISTS(SELECT 1 FROM games) AS games,
   EXISTS(SELECT 1 FROM public_game_details) AS details,
   to_regclass('public.guest_vote_events') IS NOT NULL AS guests,
   to_regclass('public.guest_vote_daily_keys') IS NOT NULL AS keys,
   to_regclass('public.bgr_public_vote_totals') IS NOT NULL AS totals,
   to_regclass('public.bgr_public_vote_events') IS NOT NULL AS events,
   to_regprocedure('public.bgr_cast_guest_vote(text,text,text,text)') IS NOT NULL AS ballot,
   to_regclass('public.advertising_payments') IS NOT NULL AS adpayments,
   to_regclass('public.advertising_creative_media') IS NOT NULL AS adcreative,
   to_regclass('public.advertising_payment_events') IS NOT NULL AS adevents,
   to_regprocedure('public.bgr_ad_expire_unpaid()') IS NOT NULL AS adexpiry,
   to_regclass('public.platform_news') IS NOT NULL AS platformnews,
   to_regclass('public.homepage_visit_daily') IS NOT NULL AS homevisits,
   (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='public_game_details' AND column_name IN ('auto_release_eligible','auto_release_date','auto_released_on'))=3 AS autoreleases,
   to_regprocedure('public.bgr_cast_account_vote(text,text,text,text)') IS NOT NULL AS accountballot`);
  if(!r||r.tables<51||r.triggers<14||!r.games||!r.details||!r.guests||!r.keys||!r.totals||!r.events||!r.ballot||!r.adpayments||!r.adcreative||!r.adevents||!r.adexpiry||!r.platformnews||!r.homevisits||!r.autoreleases||!r.accountballot)throw Error("Neon production schema or imported catalogue is incomplete.");
  await client.query("COMMIT");
 }catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}
}
export async function prepareHostedBuild(env){
 const config=assertHostedProduction(env);
 if(!config)return;
 const client=new pg.Client({...config,statement_timeout:15000});
 let connected=false;
 try{
  await client.connect();connected=true;
  await verifyHostedTarget(client);
 }catch(e){throw Error("Neon production readiness check failed ("+String(e.code??"schema-or-connection").replace(/[^a-zA-Z0-9_-]/g,"")+")");}
 finally{if(connected)await client.end();}
 // Only the public commit SHA is embedded; no environment secrets are copied.
 writeFileSync(new URL("../netlify/release-stamp.mjs",import.meta.url),"export const buildRelease = "+JSON.stringify(env.COMMIT_REF)+";\n");
 console.log("NEON HOSTED BUILD READY – production schema verified read-only, commit "+env.COMMIT_REF);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await prepareHostedBuild(process.env);
