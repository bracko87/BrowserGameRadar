# Owner-approved production release

Normal development: commit changes to main, including numbered database migrations for both environments when required. Local testing does not touch production.

Local CMD:
    git pull origin main
    npm run build
    npm run dev

One-time setup on the existing Free Netlify project browsergameradar: stop automatic builds (Project configuration > Developer settings > Continuous deployment > Build settings > Stopped builds); if the current deploy is locked, unlock it after builds are stopped. Keep existing project, domain and runtime environment variables. Do not create another project or enable paid services. In CMD run npm run release:setup and authorize Netlify in the browser. Existing Wrangler login must have access to the existing backend and EU D1 database. Disable any independent Cloudflare Workers Builds auto-deploy for this Worker. No tokens in Git.

## Normal release (Windows)

After the one-time setup above, double-click `Publish Browser Game Radar.cmd` in the development folder or create a desktop shortcut to it. The launcher fetches the latest `main` into a separate private local checkout under `%LOCALAPPDATA%\BrowserGameRadar\production-release`, installs locked dependencies on first use or dependency changes, and runs the existing coordinated release. No manual pull or local server shutdown is needed for routine releases; only committed changes on GitHub are published. Never put credentials or production SQL backups in Git. The launcher serializes its own invocations and refuses a dirty or unexpected release checkout. If credentials expire, use the existing Netlify and Wrangler login procedures again.

Manual fallback (stop local server first):
    git pull --ff-only origin main
    npm run release:production

The command checks a clean checkout of current main and the existing canonical Netlify site, performs typecheck, gateway and backend tests, creates a timestamped production D1 export in Desktop/Nexus-Backups, applies pending migrations, deploys the dedicated Cloudflare Worker preserving dashboard variables, publishes the same checkout to the existing Netlify project with its server function, and verifies matching release commit headers on health and public pages. It never deploys demo records. Store SQL backups privately. The CLI is pinned via npm exec rather than installed globally. The first run may download it.

This is a coordinated sequential release, not an atomic two-provider transaction. Future migrations must remain compatible with the previous backend during the release window. If either provider fails, the command stops and reports the phase; inspect provider versions and repair/retry. Do not automatically restore the database (new live records could be lost). Do not use the Netlify-only publish button to release application changes. No provider actions were performed by adding this script; first live run requires owner authentication and verification. Production visitor analytics remains disabled.

If a stale .wrangler/release-production.lock remains after an interrupted process, remove it only after confirming no release is running. Clean up unrelated untracked files before release; never delete private data blindly.
