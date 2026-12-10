# Browser Game Radar — single production release from Netlify

The source of truth is GitHub main. A local checkout or build must never deploy production. The existing Netlify site and Cloudflare Worker/D1 remain on their existing plans. No new paid service or project.

## One-time setup for the existing Netlify site
1. Link the EXISTING browsergameradar project to bracko87/BrowserGameRadar, production branch main, repository root. Enable builds; do not lock publishing. Do not create another Netlify site. The committed ignore command skips ordinary Git pushes; a build hook bypasses it. Keep independent Cloudflare auto-deploy disabled.
2. In Cloudflare, create a scoped API token for the existing account/Worker, with Workers edit, D1 edit, and zone route permissions as required by Wrangler for the existing custom domain. Use the existing Cloudflare account ID. Never commit or share the token. In Netlify environment variables for PRODUCTION builds, set CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, BGR_NETLIFY_RELEASE=enabled. Make the already configured BGR_GATEWAY_KEY available to Builds as well as Functions, with the same value; do not replace the runtime gateway key. Preserve existing function variables and Cloudflare secrets. Keep the token build-only if available.
3. Create a Netlify build hook for main named Publish Browser Game Radar. Save its URL privately; this URL authorizes a build. Use a manual trigger through the hook (POST with curl or a private desktop shortcut), not Netlify Drop or a published-deploy retry with an old commit. Ordinary Git pushes are ignored. Only the named build hook is permitted to update the backend; an ordinary dashboard retry is not the coordinated publishing action.

## Every release
Commit changes and paired migrations to main. To test locally, use git pull and npm run dev; no cloud actions. To publish, trigger the production Netlify build hook once. Netlify checks the current commit, runs typecheck, gateway tests and the full local integration suite, stamps the function bundle, and then the onPostBuild plugin checks the existing backend, records a D1 Time Travel bookmark if migrations are pending, applies those migrations, deploys and verifies the matching Cloudflare backend. Only then can Netlify publish. The onSuccess plugin checks the live canonical site's gateway and backend commit headers and pages; look for RELEASE SUCCESS in the log. If this final verification fails, Netlify may already have published; check both providers before retrying. Do not run multiple builds concurrently. Never restore an old database automatically.

Netlify Drop and CLI upload can bypass the hosted build, so are not the release method. A published upload alone is not proof of a coordinated release. The prior local coordinated release script is retained as a fallback only; do not mix it with an active hosted build.

## Local development
    git pull --ff-only origin main
    npm run dev

## Fallback (owner authenticated, disable hosted builds first)
    git pull --ff-only origin main
    npm run release:production

The fallback exports a private local SQL backup. Hosted builds use native D1 Time Travel rather than uploading database contents to build artifacts. Existing production data, secrets, domains, and daily point cron are retained. The hosted release is sequential, not an atomic two-provider transaction. Migrations must remain compatible with the previous backend. No production action was performed merely by committing this configuration.
