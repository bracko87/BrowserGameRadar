# Isolated automated user journey

Run from the repository in Windows CMD:
    npm run qa:journey
or start repeated execution:
    npm run qa:journey:watch

The second command runs immediately, then two minutes after the previous run completes. Ctrl+C stops scheduling. No localhost development server is required; the test creates its own temporary D1 database and loopback HTTP server on an ephemeral port. Microsoft Edge or installed Playwright Chromium is required. Each run uses one fictional verified account and a fictional game. It uses the real directory, login, vote form and profile link, opens an intercepted .invalid mock game for two seconds, then closes the session and deletes the temporary state through the existing test fixture cleanup. It checks that a second vote is unavailable and that zero genuine vote events, visitors or outbound click records exist. A failed assertion is reported as a failure, never counted as a user or vote.

There is no IP rotation, proxy configuration, real game URL target, production database or real account access. Browser requests are restricted to the test-owned loopback server and exact mocked destination; external network requests are blocked. Results appear in CMD, separate from the Monitoring & Statistics page. This is not a hosted or 24/7 service, and it does not operate after the terminal closes. No added costs, database migration or production deployment.

The journey now verifies direct same-page voting: a signed-out user receives a sign-in notice without navigation, returns to the profile after signing in, votes from the homepage without leaving it, sees the ranking refresh without public aggregate activity counters, and receives the duplicate-vote notice on the profile. The redundant Top Games and top profile vote controls are absent.
