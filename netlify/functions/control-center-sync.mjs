import { productionNeonPool } from "../../server/netlify-neon.mjs";
import { createPostgresDatabase } from "../../server/postgres-d1.mjs";
import { postgresApplicationSql } from "../../server/postgres-application-sql.mjs";
import { buildControlCenterSnapshots } from "../../src/control-center-telemetry.ts";
import { sendControlCenterTelemetry } from "../../src/control-center-transport.ts";

export async function syncControlCenter(env=process.env, dependencies={}) {
  if (env.BGR_CONTROL_CENTER_SYNC !== "enabled" || env.CONTEXT !== "production") return "disabled";
  if (!env.BGR_CONTROL_CENTER_TOKEN || env.BGR_CONTROL_CENTER_TOKEN.length < 32) return "unconfigured";
  try {
    const healthChecks = [];
    let modules = [];
    let start = Date.now();
    try {
      const db = dependencies.db ?? createPostgresDatabase(productionNeonPool(env), {translateSql:postgresApplicationSql});
      modules = await buildControlCenterSnapshots(db,true);
      healthChecks.push({key:"neon-admin-read",label:"Neon administrative reads",status:"healthy",durationMs:Date.now()-start});
    } catch {
      healthChecks.push({key:"neon-admin-read",label:"Neon administrative reads",status:"critical",message:"Administrative snapshot collection failed"});
    }
    start = Date.now();
    try {
      const response = await (dependencies.fetch ?? fetch)("https://www.browsergameradar.com/health",{redirect:"error",signal:AbortSignal.timeout(5000),cache:"no-store"});
      healthChecks.push({key:"website-health",label:"Website health endpoint",status:response.ok?"healthy":"critical",durationMs:Date.now()-start});
    } catch {
      healthChecks.push({key:"website-health",label:"Website health endpoint",status:"critical",message:"Health endpoint unavailable"});
    }
    const send = dependencies.send ?? sendControlCenterTelemetry;
    return await send({
      endpoint:"https://ucfnpprswwdsirvwoqzk.supabase.co/functions/v1/ingest-game-telemetry",
      token:env.BGR_CONTROL_CENTER_TOKEN,
      apiKey:env.BGR_CONTROL_CENTER_API_KEY,
      healthChecks,projectStatus:healthChecks.every(check=>check.status === 'healthy')?'healthy':'critical'
    },modules) ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
export default async function handler() {
  const status = await syncControlCenter();
  if(status === "failed") console.warn("Control Centre synchronization failed");
  return new Response(null,{status:status === "failed" ? 503 : 204});
}
export const config = { schedule: "*/15 * * * *" };
