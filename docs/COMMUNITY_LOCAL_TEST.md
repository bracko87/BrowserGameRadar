# Local community expansion acceptance
Use Windows CMD in the repository. Stop the previous local server (Ctrl+C).
    git pull origin main
    npm run build
    npm run build:netlify
    npm test
    npm run dev
Local migrations 0017 and 0018 are applied automatically by npm run dev. The server is http://127.0.0.1:8787. In another CMD window, npm run qa:local performs read-only local smoke checks, never follows external links or casts votes.
Local admin: /owner-login (credentials printed by launcher). Demo developer accounts demo-developer (Tennis Legacy), demo-partner (Airlinerra), demo-player; initial demo password printed by launcher. Local email inbox /__dev-mail. Real accounts and data are not used. Synthetic example rankings remain separated from production.

Manual scenarios:
- News: submit an article as demo-player; confirm it is absent from public news, homepage and profile. Approve at /review-admin?section=news, verify published and notification email in local inbox. Try revision and quota; reject one and confirm it is private.
- Cross-promotion: as demo-developer submit an offer for Tennis Legacy, choose offered/requested types and verified email. Approve in admin Cross-promotion. As demo-partner apply for the offer using Airlinerra, consent to share reply contact, verify email and private received application. Pause/close and verify hidden. Rules default collapsed.
- Advertising: request a promotion as a game owner. Approve, then activate after manual payment confirmation for today. Check Sponsored section on homepage, Games, Rankings and News, separate from organic rankings. Cancel it and confirm disappearance. No money or live email is involved.
- Vote link: /vote/tennis-legacy-rise-to-glory. Open it signed out and verify no vote. Log in and confirm one vote; a second ballot on the same UTC day is rejected including on a different eligible game. To manually test a second eligible game, use administrator editor to mark a local verified game Released with an approved official destination. No fake production activity. Copy banner HTML from My games. 
- Awards: review four provisional categories, Hall of Fame and 2026 close date. No 2026 award may be finalized before 2027; test finalization separately with an isolated historical fixture after a complete award period. Synthetic test awards are not finalized into genuine records.
- Visitor preferences: decline, verify no visitor cookie; allow, reload and verify deduplicated local count; withdraw and confirm identifier expiration. Prior local test counters may remain from previous versions. Production remains opt-in feature-gated until privacy review. Local QA visits are not genuine statistics.

Do not deploy if a test fails. For manual production release once approved: build:netlify + npm test, private fresh D1 export, apply pending migrations, deploy Cloudflare backend with --keep-vars, publish same GitHub main in Netlify and verify. No automated publishing, recurring charges or production test automation.
