import { productionNeonPool } from "../../server/netlify-neon.mjs";
import { createPostgresDatabase } from "../../server/postgres-d1.mjs";
import { postgresApplicationSql } from "../../server/postgres-application-sql.mjs";
import { buildControlCenterSnapshots } from "../../src/control-center-telemetry.ts";
import { sendControlCenterTelemetry } from "../../src/control-center-transport.ts";

export async function syncControlCenter(env=process.env, dependencies={}) {
  if (env.BGR_CONTROL_CENTER_SYNC !== "enabled" || env.CONTEXT !== "production") return "disabled";
  if (!env.BGR_CONTROL_CENTER_TOKEN || env.BGR_CONTROL_CENTER_TOKEN.length < 32) return "unconfigured";
  try {
    const db = dependencies.db ?? createPostgresDatabase(productionNeonPool(env), {translateSql:postgresApplicationSql});
    const modules = await buildControlCenterSnapshots(db,true);
    const send = dependencies.send ?? sendControlCenterTelemetry;
    return await send({
      endpoint:"https://ucfnpprswwdsirvwoqzk.supabase.co/functions/v1/ingest-game-telemetry",
      token:env.BGR_CONTROL_CENTER_TOKEN,
      apiKey:env.BGR_CONTROL_CENTER_API_KEY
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
