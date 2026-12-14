# Nexus — hosted acceptance fixes (14.12.2026)

Owner-reported findings after deployment of ad74a8a. Keep this release on its own branch until local build, homepage and responsive checks pass. No automatic deployment or production database modifications.

## NX-F01 / F02 — Google authentication

Chromium blocked the POST -> Google 303 redirect under form-action 'self'. The gateway now validates the exact Google authorization origin and path, preserves the OAuth state cookie, and returns a same-origin HTML document. A local external script navigates to the validated Google account chooser; a link works without JavaScript. No arbitrary redirect, no external form destination, no weakened CSRF rules. PKCE, verified-email checks, callback state, and session handling are unchanged. Only the canonical HTTPS origin enables real Google auth.

Check both login and registration using Google after deployment, including existing-account sign-in, a new eligible test account, cancellation, logout and normal password login. Use a second approved Google test user for new-account registration if necessary. Leave Google testing status unchanged until successful hosted acceptance.

## NX-F03 — Google branding

Use the full-color Google G and white bordered button, with separate sign-in/sign-up wording and connected-account control. The local disabled state previews branding without contacting real Google.

## NX-F04 / F05 — Our Partners

Public /partners page. Exactly one linked card with Next Quest Studio name and owner-supplied transparent logo (cropped transparent margins, resized and optimized for web). Destination: https://www.nextqueststudio.net/. No additional marketing copy or changes to legal operator identity.

## NX-F06 — Reddit

Official https://www.reddit.com/r/BrowserGameRadar/ link visible as a distinct button in desktop and mobile main navigation. Existing footer link retained. Verify both directions separately; no Reddit account automation, posts, or outreach are part of this release.

## NX-F07 — Advertising checkout

The approval and date display already work. The payment button is intentionally rendered only for approved unpaid reservations when Stripe configuration is valid. The connected live Stripe catalogue was checked read-only: no dedicated Browser Game Radar advertising product was found. Do not reuse Tennis or cycling prices. Create the advertising product/price only after the owner confirms the correct tax treatment for this business. Price must be EUR 9.00, one-time, tax_behavior inclusive (customer total), active, correct Stripe mode. Do not turn on actual charging without the owner's approval. Local Stripe tests use sandbox credentials and the isolated Neon development database; no test-mode payment may activate a production campaign.

Production Netlify Functions environment variables (Production context):
- BGR_AD_STRIPE_MODE=live (only when owner explicitly approves live acceptance)
- BGR_AD_STRIPE_KEY: live secret/restricted key (sk_live_ or rk_live_), authorized for Price read, Checkout Session read/create, and Charge read for refund reconciliation
- BGR_AD_STRIPE_PRICE: dedicated live price_ ID
- BGR_AD_STRIPE_WEBHOOK: signing secret whsec_ for the specific live endpoint

Live webhook: https://www.browsergameradar.com/stripe-advertising-webhook
Events: checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, charge.refunded.
Never commit API keys, webhook signing secrets, or Google client secret; do not share them in chat. Verify the webhook only on the published deploy. Existing test-mode guard rejects hosted production test keys.

If the current unpaid reservation passes the approved start date, request/approve fresh dates instead of retroactively activating it. Verify payment with signed Stripe events and backend reconciliation; don't manually set paid or activate.
 
## NX-F08 — Acceptance gates

Run npm run build:netlify, node --test test/homepage.test.mjs, and npm run dev:neon on this branch. Confirm desktop/mobile nav, partner card and Google button design. Stop on failure. Run Stripe sandbox checkout with test credentials in local development (existing local environment); confirm webhook and reservation state. The Google account chooser has a mocked gateway regression; actual Google OAuth must be tested on canonical HTTPS. Prepare a single merge after tests pass, verify the merged source, set BGR_MANUAL_RELEASE_COMMIT to the new exact merged SHA only after release approval and publish manually. Do not use the obsolete D1 migration release command. Keep live Stripe disabled until configuration/tax and sandbox checks pass; production real-payment acceptance needs explicit owner approval.

## Local visual feedback — 14.12.2026

Owner confirmed the Reddit main navigation link, the initial Partners page and the presence of the Google login/registration buttons in localhost. Real Google login could not be tested because the canonical HTTPS origin is required. Owner requested a more professional Partners page, retaining only the single linked logo and name card. Updated the layout with a larger logo panel, a restrained navy caption, accessible external-link cue, responsive spacing and keyboard/hover styling. Final visual review of this revision and automated build output remain pending. Stripe configuration remains pending; no deployment approved.

Owner reviewed the improved Partners card and requested a short subtitle under the page heading. Added: "Meet the partners who support Browser Game Radar and the independent gaming community." Existing card, logo, link and navigation remain unchanged. Proceed with Stripe checkout preparation; live charging remains gated by tax confirmation, credentials and testing.
