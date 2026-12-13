# Administrator platform news

The new “No game – Platform news” option is shown only when the gateway has validated its administrator session. Sign in through /owner-login?next=/news/submit, then open /news/submit. If also signed in as a member, the existing owned-game choices remain available. Administrators can publish independent articles directly, and edit them through /review-admin?section=news. Game-specific news remains subject to existing ownership checks, limits, and review.

Platform news is stored separately without a dummy game, shown alongside game news on the homepage and news list, and has a standalone article page. It never creates game notifications.

## Manual rollout (no automatic deployment)

Apply the matching additive migration before deploying the updated application: migrations-neon/07-platform-news.sql for the current PostgreSQL/Neon runtime, or 0027_platform_news.sql for D1 local/legacy databases. Verify the actual target first and take a backup. Do not rerun the old D1-to-Neon import or cutover scripts: they intentionally expect the historical baseline table counts. Local verification: npm run build:netlify; npm run dev:neon. Test the Neon application using a development database with migrations 06 (advertising) and 07 (platform news) applied. Only publish via the owner's approved manual Netlify procedure after verification. No live data should be modified by tests.
