# Advertising and Stripe rollout (Netlify + Neon)

The public website is not updated until the feature branch is reviewed and merged. Do not enable live payments before the isolated checkout test passes.

## Development

- Apply `migrations-neon/06-advertising-stripe.sql` once to the development Neon branch only. It adds two payment tables and six lifecycle functions without altering existing game or vote records. Development has already been migrated.
- Run `npm run build:netlify` (typecheck and targeted tests including Stripe mocks), then `npm run dev:neon` using the development connection URI.
- Default local mode has no Stripe key and cannot charge. A signed-in game owner can submit a request; the local administrator can approve and reserve dates, but cannot manually mark a campaign paid.
- For real sandbox checkout, use the Next Quest Studio Stripe sandbox/test mode, create a separate one-time EUR 9.00 inclusive-tax price for Browser Game Radar – 30-Day Advertising Campaign, and provide TEST credentials locally only:
  - BGR_AD_STRIPE_MODE=test
  - BGR_AD_STRIPE_KEY=sk_test_... or restricted rk_test_...
  - BGR_AD_STRIPE_PRICE=price_... (sandbox)
  - BGR_AD_STRIPE_WEBHOOK=whsec_... (local Stripe CLI listener secret)
- Configure Stripe CLI to forward checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed and charge.refunded to http://127.0.0.1:8787/stripe-advertising-webhook. Do not use a live Stripe CLI session locally. No real emails are sent by local runtime.
- Test using Stripe's documented test cards and synthetic customer details. Complete a checkout, repeat the webhook, verify the booked dates and status, test expiry/refund and verify that no real charges or production records were created. For banner visual QA, use a test campaign in development with active dates.

## Production prerequisites

- Confirm the €9 final price and the business's VAT/tax handling with the operator. Stripe Tax is not silently enabled. Configure the dedicated live product and one-time EUR 9 price with inclusive tax behavior after confirmation. The checkout verifies the exact amount, currency, one-time price and mode before allowing payment.
- Add a dedicated restricted API key for the BGR integration (read price, create/read checkout session, read charges); do not change existing tennis/cycling Stripe keys or webhooks.
- Add a separate live Stripe webhook to https://www.browsergameradar.com/stripe-advertising-webhook, subscribing only to the five events above. Keep the existing games' endpoints unchanged.
- Apply migration 06 once to production only after successful sandbox and local review, while the feature branch is still unpublished. Hosted builds now fail closed if the advertising schema is absent.
- Set BGR_AD_STRIPE_MODE=disabled until the release is verified. Set the three secret/price variables in Netlify production Functions configuration (not chat, not repository). Do not expose keys in previews. Enable live mode only after an approved production publish and endpoint verification.
- Keep automatic publishing locked when the PR is merged. Publish the tested deployment manually.
- Do not use an actual paid campaign as a synthetic test. Check production health and normal routes without charges.

## Lifecycle and operator notes

The administrator reserves a start date at least one UTC day in the future. Up to five overlapping paid campaigns can be reserved, each for 30 days. The combined displayed pool is capped at five unique games, with Grepolis and ProPeloton Manager filling unused slots as complimentary promotions. Paid reservations displace complimentary spots as needed. The owner checks the approved dates and terms before checkout. The reservation is held while a Stripe payment attempt is open or its outcome is uncertain. A checkout attempt expires after one hour; a new request is needed after expiration. Unpaid reservations with no payment attempt expire automatically on the start date. Payment is confirmed by a fresh Stripe session lookup and a signature-verified webhook, not browser redirects or a manual paid checkbox. The campaign appears only within its scheduled 30-day window. Full confirmed refunds cancel it; partial refunds are recorded. An uncertain payment is retained for operator reconciliation rather than silently reselling the space. Stripe refund actions are made in the Stripe dashboard, not automatically.

Each eligible page render freshly shuffles the active pool. The homepage banner below Game of the Day and Top Games and the popup use distinct games when possible; a random draw across page reloads can repeat. Browse, rankings, new and coming-soon pages have full-width compact banners, news and cross-promotion use an approximately 80/20 sidebar on desktop; the homepage dialog can be closed immediately. The user's explicit close preference is stored on the browser for 24 hours, without a visitor ID or tracking request. No advertising purchase changes voting, platform points or awards. Review the revised terms/privacy text and local storage preference before enabling paid advertising.
