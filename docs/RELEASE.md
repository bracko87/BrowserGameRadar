# Browser Game Radar — single owner-initiated CMD release

GitHub main is the source of truth. The existing Netlify site and Cloudflare Worker/D1 remain on their existing plans. No new paid service, new project, build hooks or Cloudflare token in Netlify.

## One-time configuration
On the existing Netlify project, if a Git repository is linked, stop automatic builds (Project configuration > Developer settings > Continuous deployment > Build settings > Stopped builds), or unlink the repository; leave the published deploy unlocked. Independent hosted production builds are rejected by the committed configuration. Keep existing function environment variables and Cloudflare secrets. Keep independent Cloudflare Workers Builds auto-deploy disabled. If CLI authentication expires, use npm run release:setup for Netlify, npx wrangler login for Cloudflare. Do not share credentials.

## Normal workflow
After changes are committed to main, test locally with:
    git pull --ff-only origin main
    npm run dev

To publish the entire application, stop local dev in that checkout, then:
    git pull --ff-only origin main
    npm run release:production

The command validates the current clean main checkout, confirms the exact existing production targets, builds and tests locally, exports a private database backup, applies migrations, deploys the Cloudflare backend, bundles the matching commit into the Netlify gateway, and deploys via Netlify CLI with --no-build. It verifies both commit identifiers and live pages. No manual Netlify dashboard deployment is needed. The release is sequential rather than an atomic two-provider transaction. If a provider deployment was attempted and failed, inspect both versions; never automatically restore a database over newer live data.

Optional Windows shortcut: Publish Browser Game Radar.cmd invokes the same coordinated CMD release in a separate checkout. Do not run that shortcut and the direct CMD release at the same time.

## Interrupted release
If .wrangler/release-production.lock exists, a release may still be running. Do not remove it until all earlier release commands have finished and no release is running. Then remove only that file with:
    del ".wrangler\release-production.lock"
It is a local concurrency marker, not a database. New locks contain a PID and timestamp to aid diagnosis. An empty old lock may remain after closing a terminal abruptly. The launcher also has its own lock; do not remove an active lock.
