import { chromium } from "playwright";

// Browser assertions are kept separate from browser/Worker teardown. A dedicated
// BrowserServer gives the test ownership of exactly the browser it launched.
function deadline(promise, ms, description) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(description + " exceeded " + ms + "ms")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function launchTestBrowser(t) {
  const channel = process.env.BROWSER_CHANNEL || "msedge";
  const server = await chromium.launchServer({ channel: channel === "chromium" ? undefined : channel, host: "127.0.0.1", timeout: 30000 });
  let browser;
  try {
    browser = await chromium.connect(server.wsEndpoint(), { timeout: 15000 });
  } catch (error) {
    await deadline(server.kill(), 15000, "Browser cleanup after connection failure");
    throw error;
  }
  return {
    browser,
    async close() {
      t.diagnostic("Browser assertions finished; closing dedicated browser process.");
      try {
        await deadline(server.close(), 12000, "Graceful browser shutdown");
        t.diagnostic("Browser shutdown completed.");
      } catch (error) {
        t.diagnostic("Graceful browser shutdown did not finish; terminating only the test-owned browser: " + error.message);
        // A successful forced exit is acceptable test infrastructure cleanup,
        // not a substitute for any application assertion.
        await deadline(server.kill(), 15000, "Forced browser shutdown");
        t.diagnostic("Test-owned browser terminated.");
      }
    },
  };
}

export async function stopTestWorker(t, worker) {
  t.diagnostic("Stopping isolated Wrangler Worker.");
  await deadline(worker.stop(), 30000, "Wrangler shutdown");
  t.diagnostic("Wrangler shutdown completed.");
}
