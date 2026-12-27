# Security Requirements

**Project:** Kwanele Aleisha Portfolio  
**Status:** Required security controls

## 1. Purpose

This document defines the minimum security requirements for the portfolio backend, administrator dashboard, authentication system, database, and media storage.

Security controls must be implemented on the backend. Frontend-only restrictions are insufficient.

## 2. Administrator Authorization

Exactly two GitHub accounts are authorized to administer the portfolio.

The authorized usernames must be configured through a server-side allowlist.

Example configuration:

```text
ADMIN_GITHUB_USERS=account-one,account-two
```

The example values must be replaced with the two approved GitHub usernames before deployment.

Requirements:

- The Worker must retrieve the authenticated GitHub identity from GitHub.
- The Worker must compare the verified username against the allowlist.
- Frontend-supplied usernames must never determine authorization.
- Both authorized accounts receive identical permissions.
- All other accounts must be denied administrative access.
- Authorization must be checked on every protected request.
- Removing an account from the allowlist must prevent future access.
- Existing sessions must not remain authorized indefinitely after access is revoked.

## 3. GitHub OAuth

GitHub OAuth must be implemented entirely through the backend.

Required controls:

- Generate cryptographically secure OAuth state values.
- Associate state values with short expiration times.
- Validate state during the callback.
- Reject missing, expired, or previously consumed state.
- Exchange authorization codes server-side.
- Keep the GitHub client secret in Worker secrets.
- Verify the GitHub identity using the GitHub API.
- Request only the minimum permissions necessary.
- Never trust a username supplied by the frontend.
- Never expose OAuth access tokens or client secrets to frontend JavaScript.

Authorization codes and login tickets must not be stored in application logs.

## 4. Cross-Site Session Security

The frontend and API use different sites:

```text
https://kwanelealeisha.github.io
https://<worker-name>.<account-subdomain>.workers.dev
```

This introduces browser cross-site restrictions.

The implementation must not assume that a conventional cookie automatically works across these origins.

### Proposed authentication proof of concept

The proposed design investigates:

- Short-lived, single-use login tickets.
- A Worker-controlled embedded session-establishment context.
- Partitioned HttpOnly cookies using CHIPS.
- Credentialed API requests from the portfolio frontend.

The proof of concept must demonstrate:

1. Successful OAuth authentication.
2. Correct administrator identity verification.
3. Correct login-ticket validation.
4. Single-use ticket enforcement.
5. Session establishment in the intended browser partition.
6. Authenticated API requests.
7. Session expiration.
8. Logout and server-side revocation.
9. Behavior under browser privacy restrictions.
10. Compatibility with the supported browsers.

A cookie set during a top-level OAuth callback must not be assumed to be available in the frontend's embedded partition.

If the proposed approach fails, reassess the architecture. Do not disable security controls or introduce long-lived credentials in browser storage as a workaround.

## 5. Session Management

Sessions must be server-managed.

Requirements:

- Generate cryptographically random session credentials.
- Store only a hash of the session credential in the database.
- Never store raw session credentials in D1.
- Set an appropriate expiration time.
- Revoke sessions on logout.
- Support server-side session revocation.
- Revalidate administrator authorization.
- Rotate sessions where appropriate.
- Reject expired or revoked sessions.
- Never expose the raw session credential through API responses.

For the proposed partitioned-cookie approach, evaluate the following attributes:

```text
HttpOnly
Secure
SameSite=None
Partitioned
```

These attributes must be used only when appropriate for the validated browser flow. Their presence alone does not guarantee successful authentication.

## 6. CSRF Protection

All state-changing administrative requests require CSRF protection.

Required controls:

- Validate the request Origin against the exact approved frontend origin.
- Use a session-bound CSRF token.
- Require the CSRF token in a custom request header.
- Reject invalid or missing tokens.
- Protect project creation, editing, deletion, publishing, unpublishing, uploads, and logout.
- Do not rely on CORS as the only CSRF defense.

The CSRF token must not be treated as an authentication credential.

## 7. CORS

Only approved frontend origins may access credentialed API operations.

Production origin:

```text
https://kwanelealeisha.github.io
```

Requirements:

- Use an explicit origin allowlist.
- Never use `Access-Control-Allow-Origin: *` with credentials.
- Set `Access-Control-Allow-Credentials` only where required.
- Restrict allowed HTTP methods.
- Restrict allowed request headers.
- Handle preflight requests correctly.
- Reject unexpected origins on protected operations.

Development origins must be explicitly configured and must not be accepted automatically in production.

## 8. API Security

The Worker must:

- Validate all request bodies.
- Validate URL parameters and query parameters.
- Enforce authentication on protected routes.
- Enforce authorization on every protected operation.
- Rate-limit sensitive endpoints.
- Return generic errors where appropriate.
- Avoid exposing stack traces.
- Avoid logging secrets or session credentials.
- Apply sensible request-size limits.
- Reject unexpected content types.
- Use parameterized database queries.
- Prevent unauthorized access to drafts and administrative records.

## 9. Media Security

Image uploads are an attack surface and must be validated.

Required controls:

- Allow only explicitly supported image formats.
- Validate MIME type and file signature.
- Enforce file-size limits.
- Enforce the seven-image gallery limit.
- Generate unique storage keys.
- Do not trust uploaded filenames.
- Do not accept executable or arbitrary document uploads.
- Reject SVG unless a safe processing strategy is explicitly implemented.
- Prevent unauthorized media deletion.
- Verify media references before publishing.
- Prevent private draft media from becoming publicly accessible.
- Avoid exposing R2 credentials to the frontend.

Videos are externally hosted through Google Drive.

Only validated, supported embed references should be accepted. Arbitrary iframe HTML supplied by administrators must not be rendered.

## 10. Database Security

D1 must not be directly accessible from the public frontend.

Requirements:

- All database access must pass through the Worker.
- Use parameterized queries.
- Validate all database inputs.
- Restrict access to administrative records.
- Store session hashes rather than raw credentials.
- Store OAuth state and login tickets with expiration information.
- Apply appropriate constraints and indexes.
- Use version-controlled migrations.
- Avoid storing unnecessary personal information.
- Back up or export important data using an established recovery process.

## 11. Secrets Management

The following values must be stored as Worker secrets or equivalent protected configuration:

- `GITHUB_CLIENT_SECRET`
- `SESSION_SECRET`
- Any additional secret required by the validated authentication implementation.

Non-secret configuration may include:

- `GITHUB_CLIENT_ID`
- `ADMIN_GITHUB_USERS`
- `FRONTEND_ORIGIN`
- Environment identifiers.

No secrets may be committed to Git or included in frontend `VITE_` environment variables.

Secrets must not appear in build output, browser requests, error responses, or logs.

## 12. Rate Limiting

Rate limiting must be applied to:

- OAuth initiation.
- OAuth callbacks where appropriate.
- Session exchange.
- Login attempts.
- Media uploads.
- Administrative write operations.
- Public API endpoints where abuse is possible.

Limits must be configurable and tested.

Repeated failures should not expose whether a particular GitHub account is authorized.

## 13. Audit Logging

Administrative actions should generate audit events.

Events should include:

- Administrator identity.
- Action performed.
- Affected project or media identifier.
- Timestamp.
- Outcome.

Audit logs must not contain:

- Session credentials.
- OAuth access tokens.
- GitHub client secrets.
- Raw login tickets.
- Unnecessary personal information.

Audit records should be protected against unauthorized modification.

## 14. Frontend Security

The frontend must:

- Avoid storing long-lived authentication credentials in localStorage.
- Avoid embedding secrets in client-side code.
- Avoid rendering untrusted HTML.
- Validate external links.
- Use safe iframe embedding rules.
- Apply a suitable Content Security Policy where hosting configuration allows.
- Avoid exposing draft project data publicly.
- Handle authentication failures without exposing sensitive details.

The `/admin` route is a user-interface boundary, not a backend authorization mechanism.

## 15. Deployment Security

Before production deployment:

- Confirm that production secrets are configured securely.
- Confirm that development credentials are not reused unintentionally.
- Verify the exact CORS origin.
- Verify OAuth callback configuration.
- Verify administrator allowlist entries.
- Verify session expiration and revocation.
- Verify media access restrictions.
- Verify that draft endpoints are inaccessible to visitors.
- Review Worker logs for sensitive information.
- Run security tests against protected endpoints.

## 16. Production Release Gate

Production administrator access must not be enabled until:

- GitHub OAuth identity verification works.
- The two-account allowlist is enforced.
- The cross-site session proof of concept passes.
- CSRF protection is verified.
- CORS is restricted.
- Session revocation works.
- Media validation works.
- Draft data is protected.
- Administrative endpoints reject unauthorized requests.

A successful frontend login screen is not sufficient evidence of a secure authentication implementation.

