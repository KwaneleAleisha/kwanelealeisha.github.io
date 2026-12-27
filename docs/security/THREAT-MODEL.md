# Threat Model

## Assets

- Administrator sessions and OAuth credentials.
- Project content, including unpublished drafts.
- R2 image objects.
- D1 database contents.
- Worker secrets and configuration.
- Integrity and availability of the public portfolio.

## Trust boundaries

1. Public browser to GitHub Pages.
2. Browser to Worker API.
3. Worker to GitHub OAuth/API.
4. Worker to D1.
5. Worker to R2.
6. Administrator to admin interface.

The browser is untrusted, including a browser used by an authorized administrator.

## Threats and mitigations

| Threat | Potential impact | Mitigation |
|---|---|---|
| Forged client admin identity | Unauthorized content changes | Verify GitHub identity and allowlist on Worker |
| Stolen session cookie | Admin account takeover | HttpOnly/Secure cookie, short expiry, revocation, HTTPS |
| OAuth CSRF / login CSRF | Session confusion or unauthorized login | One-time OAuth state, expiry, validation |
| CSRF against admin API | Unauthorized mutations | Origin checks and session-bound CSRF token |
| XSS in project content | Script execution in visitor/admin browser | Escape output, no unsafe HTML, CSP |
| Malicious image upload | Stored script or resource abuse | Strict file validation, size limits, safe serving |
| Arbitrary iframe URL | Malicious embedded content | Provider allowlist and normalized URLs |
| SQL injection | Data disclosure or modification | Parameterized SQL and schema validation |
| CORS misconfiguration | Cross-origin credential abuse | Exact origin allowlist; no wildcard credentials |
| Brute-force or abuse | Resource exhaustion | Rate limits and bounded request sizes |
| Draft leakage | Private content becomes public | Public queries filter status at database/API layer |
| R2 orphaned objects | Storage waste | Compensating cleanup and periodic reconciliation |
| Secret leakage | OAuth or infrastructure compromise | Worker secrets, no frontend secrets, rotation |
| Account compromise | Unauthorized administration | Allowlist revocation and session invalidation |

## Abuse cases to test

- A non-allowlisted GitHub account completes OAuth.
- A user changes a browser request body to claim another GitHub username.
- A visitor calls admin endpoints without a cookie.
- An authenticated but non-allowlisted session calls an admin endpoint.
- A mutation omits or falsifies the CSRF token.
- A request originates from an unapproved Origin.
- A public listing request attempts to include drafts.
- An eighth image is uploaded to a project.
- A third video is added.
- An upload uses a misleading extension or MIME type.
- A video URL points to an unapproved host.
- A session is used after logout or expiration.
- An administrator is removed from the allowlist while a session is active.

## Residual risks

- GitHub account compromise can grant an attacker administrator access until the account is secured and access revoked.
- Google Drive sharing or availability can break video embeds.
- Free-tier quota exhaustion can make some features unavailable.
- External service behavior and terms can change.

Review this model before production and whenever architecture or providers change.
