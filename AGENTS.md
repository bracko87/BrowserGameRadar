# BrowserGameRadar repository instructions

- Use BrowserGameRadar publicly and Project Nexus internally. The former commercial name is retired.
- Follow the package boundaries and prerequisite gates in [Master project plan](docs/MASTER_PROJECT_PLAN.md) and [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md). Update [Project status](docs/PROJECT_STATUS.md) with evidence as work advances.
- Keep additional monthly cost at zero. Use Netlify Free for website hosting, Cloudflare Workers Free for the dedicated D1 backend, and D1 Free for persistence (NEXUS-024; keep existing hosting until cutover acceptance). Paid Supabase, subscriptions and automatic upgrades are prohibited. Obtain explicit owner approval for paid infrastructure. The owner registered browsergameradar.com. Additional domain purchases require explicit owner approval.
- Protect credentials and production data. Use isolated synthetic environments and fixtures for tests. Keep synthetic activity out of public rankings and genuine analytics.
- Verify official destinations before publication. BrowserGameRadar lists and links to games on their official websites.
- Package 002 is documentation only. Begin future implementation, provisioning, deployment or remote Git operations when authorized by the owner.
