import worker from "./worker";
import { hostedBeta } from "./hosted-beta";

const apexHost = "browsergameradar.com";
const canonicalHost = "www.browsergameradar.com";
const indexingDirective = "noindex, nofollow";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === apexHost || (url.hostname === canonicalHost && url.protocol === "http:")) {
      url.hostname = canonicalHost;
      url.protocol = "https:";
      url.port = "";
      return new Response(null, {
        status: 308,
        headers: { Location: url.href, "X-Robots-Tag": indexingDirective },
      });
    }

    const beta=await hostedBeta(request,env.DB,(env as Cloudflare.ProductionEnv & {HOSTED_BETA_KEY?:string}).HOSTED_BETA_KEY);
    if(beta)return beta;

    // Worker-first routing makes the canonical redirect apply to assets as well as pages.
    if (request.method === "GET" || request.method === "HEAD") {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }

    const response = await worker.fetch(request, { DB: env.DB, PUBLIC_PREVIEW: "disabled", SUBMISSIONS_PILOT: "disabled", ACCOUNTS_PILOT: "disabled", LOCAL_REVIEW_ADMIN_KEY: "disabled" });
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", indexingDirective);
    const preview = new Response(response.body, { status: response.status, headers });

    if (!headers.get("Content-Type")?.startsWith("text/html")) return preview;

    return new HTMLRewriter().on("main", {
      element(main) {
        main.prepend('<p class="preview-notice"><span class="wrap">Technical preview. The game directory is being prepared for launch.</span></p>', { html: true });
      },
    }).transform(preview);
  },
} satisfies ExportedHandler<Cloudflare.ProductionEnv>;
