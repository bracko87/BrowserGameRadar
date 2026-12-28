import { productionNeonPool } from "../../server/netlify-neon.mjs";
import { createPostgresDatabase } from "../../server/postgres-d1.mjs";
import { postgresApplicationSql } from "../../server/postgres-application-sql.mjs";
import { buildControlCenterSnapshots } from "../../src/control-center-telemetry.ts";
import { sendControlCenterTelemetry } from "../../src/control-center-transport.ts";

export async function syncControlCenter(env=process.env, dependencies={}) {
  if (env.BGR_CONTROL_CENTER_SYNC !== "enabled" || env.BGR_CONTROL_CENTER_ENV !== "production") {
    console.info("Control Centre skipped", { syncEnabled: env.BGR_CONTROL_CENTER_SYNC === "enabled", productionContext: env.BGR_CONTROL_CENTER_ENV === "production", contextPresent: Boolean(env.BGR_CONTROL_CENTER_ENV) });
    return "disabled";
  }
  if (!env.BGR_CONTROL_CENTER_TOKEN || env.BGR_CONTROL_CENTER_TOKEN.length < 32) {
    console.warn("Control Centre token missing or invalid length");
    return "unconfigured";
  }
  try {
    const healthChecks = [];
    const metrics = [];
    let modules = [];
    let start = Date.now();
    try {
      const db = dependencies.db ?? createPostgresDatabase(productionNeonPool(env), {translateSql:postgresApplicationSql});
      modules = await buildControlCenterSnapshots(db,true);
      healthChecks.push({key:"neon-admin-read",label:"Neon administrative reads",status:"healthy",durationMs:Date.now()-start});
      try {
        const rows = await db.prepare("SELECT visit_day, visits FROM homepage_visit_daily ORDER BY visit_day DESC LIMIT 30").all();
        const daily = rows.results.map(row=>({date:String(row.visit_day).slice(0,10),homepage_visits:Number(row.visits)}));
        modules.push({moduleKey:"analytics",status:"healthy",payload:{daily,total_homepage_visits:daily.reduce((sum,row)=>sum+row.homepage_visits,0),scope:"latest 30 recorded days"}});
      } catch {
        healthChecks.push({key:"analytics-read",label:"Visitor analytics",status:"warning",message:"Analytics collection unavailable"});
      }
      try {
        const size = await db.prepare("SELECT pg_database_size(current_database()) AS bytes").first();
        const bytes = Number(size.bytes);
        if (!Number.isFinite(bytes) || bytes < 0 || size.bytes == null) throw new Error("Invalid database size");
        healthChecks.push({key:"neon-database-size",label:"PostgreSQL database size",status:"healthy",value:bytes,unit:"bytes"});
        metrics.push({key:"database_size",label:"Neon database size",used:bytes,unit:"bytes",status:"healthy"});
      } catch {
        healthChecks.push({key:"neon-database-size",label:"PostgreSQL database size",status:"pending",message:"Size measurement unavailable"});
      }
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
    console.info("Control Centre collection", { modules: modules.length, checks: healthChecks.map(({key,status})=>({key,status})) });
    const send = dependencies.send ?? sendControlCenterTelemetry;
    return await send({
      endpoint:"https://ucfnpprswwdsirvwoqzk.supabase.co/functions/v1/ingest-game-telemetry",
      token:env.BGR_CONTROL_CENTER_TOKEN,
      apiKey:env.BGR_CONTROL_CENTER_API_KEY,
      healthChecks,metrics,projectStatus:healthChecks.some(check=>check.status === 'critical')?'critical':healthChecks.some(check=>check.status === 'warning')?'warning':'healthy'
    },modules) ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
export default async function handler() {
  const status = await syncControlCenter();
  console.info("Control Centre synchronization result", status);
  if(status === "failed") console.warn("Control Centre synchronization failed");
  return new Response(null,{status:status === "failed" ? 503 : 204});
}
export const config = { schedule: "*/15 * * * *" };
