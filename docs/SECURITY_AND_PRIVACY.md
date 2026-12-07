# Security and privacy

- Enforce role and object ownership in the Worker. Require administrator MFA and revocable sessions. Use secure, HttpOnly cookies where applicable, CSRF defenses, output escaping, parameterized SQL, restrictive security headers and request limits.
- Validate outbound destinations at approval and on each monitoring or callback redirect hop. Allow HTTPS only, block access to private and reserved networks and enforce timeouts and response size limits. Prove Worker-level protections against host changes and DNS rebinding before enabling outbound fetching. Do not fetch unchecked submissions automatically.
- Sign reward payloads with per-partner secrets, timestamp and stable event ID. Define expiry, constant-time verification, idempotent recipient processing, secret rotation and bounded retry behavior. Limit payloads to required opaque data.
- Minimize analytics to aggregate traffic. Assess pseudonymous voter keys as personal data, avoid persistent fingerprinting and minimize IP processing and log retention. Prevent credentials, identifiers and partner tokens from reaching reports or Git.
- Document controller and processor roles, processing purposes and bases, provider terms and transfers, retention, access and deletion procedures, incident response and data-subject request handling. Review whether a processing impact assessment is needed. [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- Prepare German Impressum and Datenschutzerklärung, confirm operator details, and review other applicable notices, content moderation duties and any consent requirements before launch. Confirm terminal storage and access rules for any tracking or vote mechanism. [DDG § 5](https://www.gesetze-im-internet.de/ddg/__5.html) · [TDDDG § 25](https://www.gesetze-im-internet.de/ttdsg/__25.html)

Package 015 requires owner approval of the legal and privacy release evidence.

## Local intake pilot
Only loopback preview with an explicit pilot flag accepts synthetic submissions; production entry always disables the flag. Contact data and unverified links stay in a private queue, not the public catalogue. There is no public queue read route. Links are not fetched. Before live activation implement verified contact, abuse throttling and challenge, retention/deletion policy, administrator authentication and audit, media validation/storage, and reviewed safe destination checks. Do not enable real contact intake until these are accepted.
