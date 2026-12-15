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

## Stripe configuration preflight — 14.12.2026

Read-only inspection of connected Next Quest Studio live Stripe account: Tax Settings active, German head office, default tax behavior exclusive, no tax registrations returned. Existing Tennis and ProPeloton webhooks are enabled; no Radar webhook or dedicated advertising product found. Do not copy the default tax code or infer the business's VAT status. The Radar checkout currently does not enable automatic_tax, so an inclusive Price alone does not calculate VAT. Owner must confirm whether this business collects VAT (and whether Stripe Tax should be used) before creating the dedicated product or finalizing tax collection. Preserve EUR 9.00 total for the stated offer. No changes were made to Stripe.

Sandbox setup after tax decision: switch to a separate Stripe sandbox in Dashboard, create the dedicated one-time EUR 9 inclusive test Price, use a test secret key and Stripe CLI webhook signing secret, and forward the five advertising event types to http://127.0.0.1:8787/stripe-advertising-webhook. Set BGR_AD_STRIPE_MODE=test, BGR_AD_STRIPE_KEY, BGR_AD_STRIPE_PRICE and BGR_AD_STRIPE_WEBHOOK locally only (never commit secrets), then run npm run dev:neon using Neon development. Verify approved unpaid campaign shows checkout, successful sandbox checkout triggers signed reconciliation, cancelled/expired checkout does not activate, and refund stops the test campaign. The current connector exposes live mode only, not a sandbox. Live product and live webhook remain pending owner tax confirmation and credential setup; do not activate real payments during preparation.

## Successful Stripe sandbox acceptance — 15.12.2026

Owner confirmed end-to-end advertising payment and automatic scheduling. Read-only Neon development verification: Airlinerra paid, active, 15.12.2026–13.01.2027 inclusive (manual recovery); Tractopia paid, scheduled, 16.12.2026–14.01.2027 inclusive (manual recovery); ProPeloton Manager paid, scheduled, 16.12.2026–14.01.2027 inclusive (one genuine recorded webhook event; paid_at 2026-12-15T09:13:44.342Z). All three payments are sandbox only (live_mode=false), EUR 9 each. Stripe CLI synthetic event received HTTP 204 before the successful genuine campaign test. Corrected sandbox inclusive price: price_1UmgXh2LKtQXbhYtR2GXEyUJ. No secrets recorded.

Sandbox fixes validated by owner: clipboard credential setup, real-price preflight, hosted URL verification bound to exact session, read-only payment recovery. Previous sandbox checkout problems were incorrect price tax_behavior, overly restrictive checkout URL path validation, and listener not running at payment time. Do not copy sandbox keys or sandbox price to production. Outstanding: live tax treatment confirmation, dedicated live price and webhook, secret configuration in Netlify, full regression/build output, Google hosted acceptance, release authorization. Cancel/expiry and refund end-to-end tests not yet evidenced. No production deployment or activation authorized by sandbox acceptance.

## Production staging — 15.12.2026

Live product prod_VoV4D5EOMlSOyt created inactive; live price price_1Ums4kRssJyCX9btmxnC48xf independently verified active, EUR 900 cents, one-time, inclusive. Owner reports limited production key created (Checkout Sessions write, Prices/Products/Charges and Refunds read) and Netlify production Functions variables BGR_AD_STRIPE_KEY, BGR_AD_STRIPE_PRICE and BGR_AD_STRIPE_MODE=disabled saved; runtime permission checks remain pending. Dedicated live webhook we_1Umt4LRssJyCX9bt6RmQV3cO created at canonical /stripe-advertising-webhook with tested API version 2026-02-25.clover, five supported events, then explicitly disabled. No signing secret stored here. Owner must securely copy endpoint signing secret to Netlify BGR_AD_STRIPE_WEBHOOK (Functions, Production, secret). Do not enable endpoint, product or payment mode before release gates. Existing game webhooks untouched. Successful isolated CI run 49507205549 at b9f07687104cf2ad166e691db00a4bb66ddb3f68. Owner believes §19 UStG applies but not yet formally verified; confirm domestic/international treatment before payments. Sandbox cancellation, expiry and refund end-to-end acceptance outstanding; refund and signature regression tests already pass. Netlify remains manual; no merge or deployment performed in this staging step.

## Release audit and final-sale policy — 15.12.2026

Owner confirmed all four production Netlify variables saved (secrets not independently inspected), mode disabled. Owner explicitly rejects voluntary refunds and any sandbox refund issuance at this stage. Final sale is stated before payment, in campaign views and Terms; mandatory legal rights remain unaffected. Paid campaign cancellation is blocked by bgr_ad_cancel in both database branches. No routine admin refund action or write permission; exceptional signed reversal reconciliation retained. The final-sale and expiration regression tests passed in CI 49521406831: 89 hosted tests plus one isolated homepage test, zero failures or skips. Production read-only audit: 51 tables, 14 enabled triggers and all Netlify build-guard schema requirements passed. Production advertising_payments has zero rows; dev has exactly three paid sandbox rows. Live advertising product inactive and its webhook disabled; the two existing game webhooks remain enabled. No deployment, merge or production database write performed.

Remaining real sandbox acceptance (no payment or refund): use a NEW approved test reservation in isolated Neon development, start Checkout, return without paying, confirm it remains unpaid and can resume the same session. With the local Stripe CLI listener forwarding events, use the test session ID and run node scripts/stripe-sandbox-session-check.mjs cs_test_... --expire-unpaid. The operator supplies a sandbox key via clipboard, then explicitly types EXPIRE. It refuses live session IDs/keys, unrelated products, non-EUR9 sessions and anything other than an open unpaid session without a PaymentIntent. Confirm the provider reports expired/unpaid, webhook is received, the reservation is cancelled and it cannot activate or charge. This diagnostic is not a refund and never issues one. Do not waive this test or claim hosted Google acceptance; the connector exposes live Stripe only. Keep the product, webhook and mode disabled until approved. Once verified, merge and prepare the exact SHA for the owner's manual Netlify publication, then perform hosted Google acceptance before enabling Stripe. Confirm tax and applicable consumer rights before opening live checkout.
