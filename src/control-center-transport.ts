type TelemetryConfig = { endpoint: string; token: string; apiKey?: string; healthChecks?: unknown[]; metrics?: unknown[]; projectStatus?: string };
export async function sendControlCenterTelemetry(config: TelemetryConfig, adminModules: unknown[], fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const endpoint = new URL(config.endpoint);
    if (endpoint.origin !== "https://ucfnpprswwdsirvwoqzk.supabase.co" ||
        endpoint.pathname !== "/functions/v1/ingest-game-telemetry" ||
        endpoint.search || endpoint.hash || endpoint.username || endpoint.password ||
        config.token.length < 32 || config.token.length > 512) return false;
    const headers: Record<string,string> = {
      authorization: "Bearer " + config.token,
      "content-type": "application/json"
    };
    if (config.apiKey) headers.apikey = config.apiKey;
    const response = await fetcher(endpoint.href, {
      method: "POST", headers, redirect: "error",
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({sourceProjectRef:"browser-game-radar",adminModules,healthChecks:config.healthChecks,metrics:config.metrics,projectStatus:config.projectStatus})
    });
    console.info("Control Centre receiver HTTP status", response.status);
    return response.ok;
  } catch {
    console.warn("Control Centre transport exception");
    // A telemetry outage must not break public requests or expose credentials.
    return false;
  }
}
