# Authentication and Session Design

**Status:** Proposed design. The cross-site session implementation must pass a browser proof of concept before production adoption.

## 1. Identity provider

GitHub OAuth authenticates administrators.

GitHub establishes identity. The application independently determines authorization using a server-side allowlist containing exactly two approved GitHub usernames.

Both administrators have identical permissions.

The frontend must never determine administrator privileges using client-supplied usernames, roles, or flags.

## 2. Environment configuration

The Cloudflare Worker must receive the following protected configuration:

- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `ADMIN_GITHUB_USERS`
- `SESSION_SECRET`
- `FRONTEND_ORIGIN`

Example allowlist:

```text
ADMIN_GITHUB_USERS=github-login-one,github-login-two
```

The example usernames must be replaced with the two confirmed administrator accounts.

Secrets must never be committed to source control or exposed through frontend environment variables.

## 3. Hosting and browser constraints

The production frontend remains:

`https://kwanelealeisha.github.io`

The API will initially use its Cloudflare Worker `workers.dev` hostname.

These hosts are cross-site. Therefore, ordinary first-party cookie assumptions do not apply.

The authentication implementation must account for:

- Cross-origin requests.
- Cross-site cookie restrictions.
- Browser third-party cookie policies.
- Credentialed CORS.
- CSRF protection.
- Browser compatibility.

### Proposed session strategy

Evaluate CHIPS (Cookies Having Independent Partitioned State) using a partitioned, HttpOnly session cookie.

The cookie must be established in the correct embedded browser context, with the GitHub Pages site as the top-level partition key.

Do not assume that setting a cookie during the top-level OAuth callback establishes the correct partition.

The proof of concept must verify:

1. OAuth login and callback.
2. Secure transfer of a short-lived, single-use login ticket.
3. Session establishment in the embedded Worker context.
4. Authenticated credentialed API requests.
5. Logout and session revocation.
6. Browser compatibility and third-party cookie restrictions.

If CHIPS is unreliable in supported browsers, evaluate a different architecture before production implementation. Do not weaken cookie security to force compatibility.

## 4. OAuth flow

1. Administrator selects Sign in with GitHub.
2. Worker generates a cryptographically random OAuth state value.
3. Worker stores state with a short expiry and single-use enforcement.
4. Worker redirects to GitHub.
5. GitHub redirects to the registered Worker callback.
6. Worker validates and consumes the OAuth state.
7. Worker exchanges the authorization code server-side.
8. Worker requests the authenticated GitHub user profile.
9. Worker checks the account against `ADMIN_GITHUB_USERS`.
10. Unauthorized accounts are denied without receiving an administrator session.
11. Authorized accounts receive a short-lived, single-use login ticket.
12. The frontend exchanges the ticket through the tested embedded session-establishment flow.
13. Worker issues a secure session cookie.

Use the minimum OAuth scopes necessary to identify the account. Do not request repository access unless a future feature explicitly requires it.

## 5. Session requirements

- Generate cryptographically random session tokens.
- Store only a secure hash of each session token in D1.
- Use `HttpOnly`, `Secure`, and `Partitioned` cookie attributes where supported by the selected CHIPS implementation.
- Use an appropriate `SameSite` policy for the embedded request context.
- Set a narrow cookie path and explicit expiry.
- Rotate sessions after authentication.
- Enforce idle and absolute expiration.
- Revoke server-side sessions on logout.
- Never expose session tokens to JavaScript, localStorage, URLs, or logs.
- Revalidate administrator authorization on protected requests.
- Provide a process for revoking all sessions belonging to a compromised account.

## 6. CSRF protection

All cookie-authenticated mutations must:

- Validate the exact expected `Origin`.
- Require a session-bound CSRF token in a custom request header.
- Reject missing or invalid CSRF tokens.
- Validate content types and request methods.
- Avoid treating `SameSite` as the only CSRF defense.

## 7. CORS

The Worker must:

- Allow only `https://kwanelealeisha.github.io` in production.
- Allow explicitly configured development origins only.
- Never combine wildcard origins with credentialed requests.
- Return `Access-Control-Allow-Credentials: true` only where required.
- Handle preflight requests correctly.
- Restrict allowed methods and headers.
- Reject unexpected origins.

## 8. Session validation endpoint

`GET /api/v1/auth/session`

Returns the current authenticated administrator identity and session status.

It must not expose session tokens or OAuth credentials.

## 9. Logout

`POST /api/v1/auth/logout`

The Worker must revoke the current server-side session and expire the corresponding cookie.

Logout must be protected against CSRF.

## 10. Failure handling

- Return generic authentication errors.
- Do not reveal whether arbitrary GitHub usernames are allowlisted.
- Reject expired, reused, or invalid login tickets.
- Never create a session for an unauthorized GitHub account.
- Log security events without recording credentials, OAuth codes, or session tokens.

## 11. Production release requirements

Production authentication is blocked until:

- The cross-site session proof of concept passes.
- Both authorized accounts can authenticate.
- Unauthorized accounts are denied.
- Session expiry and revocation work.
- CSRF and CORS tests pass.
- Browser compatibility is verified.
- No sensitive credentials are exposed to the frontend.