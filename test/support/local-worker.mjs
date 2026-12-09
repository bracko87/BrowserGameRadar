import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

export async function localWorker(test) {
  const stateRoot = resolve(".wrangler");
  await mkdir(stateRoot, { recursive: true });
  const runRoot = await mkdtemp(join(stateRoot, "catalog-test-"));
  test.after(() => rm(runRoot, { recursive: true, force: true }));
  const persistTo = join(runRoot, "state");
  const config = resolve("wrangler.jsonc");

  for (const name of Object.keys(process.env)) {
    if (/^(CLOUDFLARE_|CF_|WRANGLER_)/i.test(name)) delete process.env[name];
  }
  process.env.XDG_CONFIG_HOME = join(runRoot, "config");
  process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = "false";
  process.env.WRANGLER_SEND_METRICS = "false";

  const { getPlatformProxy, unstable_dev } = await import("wrangler");

  function d1(...args) {
    return execFileSync(process.execPath, [
      resolve("node_modules/wrangler/bin/wrangler.js"), "d1", ...args,
      "--config", config, "--local", "--persist-to", persistTo,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 120_000 });
  }

  return {
    migrate: () => d1("migrations", "apply", "DB"),
    seedPreview: () => d1("execute", "DB", "--file", "fixtures/catalog-preview.sql"),
    importCatalogue: () => d1("execute", "DB", "--file", "imports/nexus-005-authorized-catalogue.sql"),
    startWorker: (preview = false, intake = false, accounts = false, reviewKey = "disabled", entry = "src/worker.ts", betaKey = "") => unstable_dev(entry, {
      config,
      ip: "127.0.0.1",
      port: 0,
      local: true,
      persistTo,
      inspect: false,
      envFiles: [],
      vars: { PUBLIC_PREVIEW: preview ? "enabled" : "disabled", SUBMISSIONS_PILOT: intake ? "enabled" : "disabled", ACCOUNTS_PILOT: accounts ? "enabled" : "disabled", LOCAL_REVIEW_ADMIN_KEY: reviewKey, TEST_HOSTED_BETA_KEY: betaKey },
      experimental: {
        disableDevRegistry: true,
        disableExperimentalWarning: true,
        watch: false,
      },
    }),
    async withDatabase(check) {
      const proxy = await getPlatformProxy({
        configPath: config,
        // Wrangler dev and the CLI append v3. The platform proxy takes that path directly.
        persist: { path: join(persistTo, "v3") },
        remoteBindings: false,
        envFiles: [],
      });
      try {
        await check(proxy.env.DB);
      } finally {
        await proxy.dispose();
      }
    },
  };
}
