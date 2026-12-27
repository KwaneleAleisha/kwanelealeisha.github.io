# Authentication and Session Design

**Status:** Partially implemented. GitHub OAuth authorization, callback validation, administrator allowlist checks, single-use login-ticket issuance, secure login-ticket exchange, session-cookie issuance, session validation, reusable CSRF enforcement middleware, and secure logout/session revocation are implemented. CHIPS compatibility verification remains pending. The cross-site session implementation must pass a browser proof of concept before production adoption.

## 1. Identity provider

GitHub OAuth authenticates administrators.

GitHub establishes identity. The application independently determines authorization using a server-side allowlist containing the exact numeric GitHub user IDs of the two approved administrators (never GitHub usernames, which can change):

| Administrator | GitHub User ID |
|---|---|
| Kwanele Aleisha | `202992844` |
| Katiso Ntseare | `110722193` |

Both administrators have identical permissions.

The frontend must never determine administrator privileges using client-supplied usernames, IDs, roles, or flags.

## 2. Environment configuration

The Cloudflare Worker must receive the following protected configuration:

- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `ADMIN_GITHUB_USER_IDS`
- `SESSION_SECRET`
- `GITHUB_OAUTH_CALLBACK_URL`
- `FRONTEND_ORIGIN`

Approved allowlist configuration:

```text
ADMIN_GITHUB_USER_IDS=202992844,110722193
```

The callback URL is environment-specific and must be configured explicitly in `GITHUB_OAUTH_CALLBACK_URL`:

```text
https://kwanele-portfolio-api.kwanele-portfolio.workers.dev/api/v1/auth/github/callback
```

Production must use the exact HTTPS callback URL registered on the production GitHub OAuth application. The Worker fails closed when this value is missing or invalid.

For local development, keep secrets and local overrides in `workers/api/.dev.vars` (gitignored); `workers/api/.dev.vars.example` keeps all authentication values empty. Secrets must never be committed to source control or exposed through frontend environment variables.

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

### Current session strategy (pending browser verification)

The implementation uses CHIPS (Cookies Having Independent Partitioned State) attributes on a partitioned, HttpOnly session cookie.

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

**OAuth scope:** `read:user` (minimum scope required to retrieve the authenticated user's numeric GitHub ID and profile identity; do not request repository access).

**Registered development callback URL:**

`https://kwanele-portfolio-api.kwanele-portfolio.workers.dev/api/v1/auth/github/callback`

Current flow and pending stages:

1. Administrator selects Sign in with GitHub (`GET /api/v1/auth/github`).
2. Worker generates a cryptographically random OAuth state value.
3. Worker stores only a hash of the state in D1 (`oauth_states`) with a short expiry and single-use enforcement.
4. Worker redirects to GitHub requesting only the `read:user` scope.
5. GitHub redirects to the registered Worker callback (`GET /api/v1/auth/github/callback`).
6. Worker validates and atomically consumes the OAuth state.
7. Worker exchanges the authorization code server-side using `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
8. Worker requests the authenticated GitHub user profile from GitHub's API.
9. Worker verifies the authenticated user's numeric GitHub ID against `ADMIN_GITHUB_USER_IDS` (never by username/login).
10. Unauthorized accounts are denied without receiving a login ticket or administrator session.
11. Authorized accounts receive a short-lived, single-use login ticket whose hash is stored in D1 (`login_tickets`). **Implemented.**
12. The frontend exchanges the ticket atomically through `POST /api/v1/auth/session/exchange`, consuming the ticket on first use. The endpoint returns a session-bound CSRF token and never returns the raw session identifier. **Implemented.**
13. Worker issues a secure, partitioned HttpOnly session cookie with `Secure`, `SameSite=None`, `Partitioned`, `Path=/api/v1`, and a 30-minute lifetime. **Implemented; browser compatibility remains unverified.**
14. The frontend validates the active session through `GET /api/v1/auth/session`; the Worker verifies the hashed cookie identifier, expiry, revocation state, and current numeric administrator allowlist. **Implemented.**
15. Authenticated state-changing admin routes use reusable CSRF middleware to verify the active session, exact allowed origin, and the session-bound `X-CSRF-Token`. **Implemented for admin project mutations.**
16. The frontend calls `POST /api/v1/auth/logout`; the Worker applies CSRF enforcement, revokes the session by hash, and clears the authentication cookie. **Implemented.**
17. If a new tab has the session cookie but no tab-scoped CSRF token, the frontend calls `POST /api/v1/auth/session/csrf` with the exact allowed `Origin`. The Worker requires the active session, returns a new cryptographically random token, and stores only its SHA-256 hash. Recovered tokens are additive, so another active tab's token remains valid. **Implemented.**

Do not request repository access or any additional OAuth scopes unless a future feature explicitly requires them.

## 5. Session requirements

- Generate cryptographically random session tokens.
- Store only a secure hash of each session token in D1 (`admin_sessions`).
- Store only a secure hash of the session-bound CSRF token in D1 (`csrf_token_hash`).
- Store recovered session-bound CSRF token hashes in `admin_session_csrf_tokens`, each with the parent session's expiry; never store raw CSRF tokens. Expired rows are removed during recovery requests. Recovery is intentionally origin-protected and does not bypass CSRF validation for subsequent mutations.
- Use `HttpOnly`, `Secure`, `SameSite=None`, and `Partitioned` cookie attributes where validated by the CHIPS browser proof of concept.
- Set a narrow cookie path and explicit expiry.
- Rotate sessions after authentication.
- Enforce idle and absolute expiration.
- Revoke server-side sessions on logout (`revoked_at`).
- Never expose session tokens to JavaScript, localStorage, URLs, or logs.
- Revalidate the session's numeric `github_user_id` against `ADMIN_GITHUB_USER_IDS` on every protected request.
- Provide a process for revoking all sessions belonging to a compromised account.

## 6. CSRF protection

The reusable CSRF middleware protects authenticated `POST`, `PUT`, `PATCH`, and `DELETE` routes. It resolves the active session from the approved cookie, rejects missing or disallowed origins, validates the 43-character URL-safe `X-CSRF-Token`, hashes it with SHA-256, and compares it with the stored hash using a fixed-length constant-time comparison. Public `GET` routes are not wrapped by this middleware. The login-ticket exchange is intentionally excluded because it bootstraps the session before an authenticated cookie exists.

All cookie-authenticated mutations must:

- Validate the exact expected `Origin`.
- Require a session-bound CSRF token in a custom request header.
- Reject missing or invalid CSRF tokens.
- Validate content types and request methods.
- Avoid treating `SameSite` as the only CSRF defense.

`POST /api/v1/auth/session/csrf` is a bootstrap-only exception: it requires an active session cookie and an exact allowed `Origin` so a tab can recover a CSRF token after refresh or when opened separately. It does not mutate application data, and the returned token is required for all later state-changing requests.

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

Returns the current authenticated administrator identity (numeric GitHub user ID and login metadata) and session expiry. It does not return the raw session identifier, session hash, or CSRF token.

It must return HTTP `401` when unauthenticated and must never expose raw session tokens or OAuth credentials.

## 9. Logout and session revocation

`POST /api/v1/auth/logout`

The Worker requires an active session and valid CSRF proof, updates `admin_sessions.revoked_at` using the stored session hash, and returns success only when D1 reports that one active session was revoked. It clears the same `__Secure-kwanele_admin_session` cookie using `Max-Age=0`, an expired date, `Path=/api/v1`, `Secure`, `HttpOnly`, `SameSite=None`, and `Partitioned`.

Logout must be protected against CSRF using exact `Origin` validation and the session-bound `X-CSRF-Token` header.

## 10. Failure handling

- Return generic authentication errors.
- Do not reveal whether arbitrary GitHub accounts or numeric user IDs are allowlisted.
- Reject expired, reused, or invalid OAuth states and login tickets.
- Never create a session for an unauthorized GitHub account.
- Log security events without recording credentials, OAuth codes, login tickets, or session tokens.

## 11. Production release requirements

Production authentication is blocked until:

- The cross-site session (CHIPS) browser proof of concept passes.
- Both approved administrator IDs (`202992844` and `110722193`) can authenticate.
- Unauthorized accounts are denied.
- Session expiry and revocation work.
- CSRF and CORS tests pass.
- Browser compatibility is verified.
- No sensitive credentials are exposed to the frontend.

## 12. Current implementation status

- **Implemented:** D1 schema tables for `admin_sessions`, `oauth_states`, `login_tickets`, `admin_audit_events`, and additive recovered CSRF token hashes (`0003_authentication.sql`, `0004_audit_events.sql`, `0006_session_csrf_tokens.sql`); explicit environment-specific OAuth callback validation; exact-origin CORS and preflight middleware (`workers/api/src/middleware/cors.ts`); reusable CSRF enforcement middleware for authenticated state-changing routes; `GET /api/v1/auth/github`; `GET /api/v1/auth/github/callback`; `POST /api/v1/auth/session/exchange`; `GET /api/v1/auth/session`; `POST /api/v1/auth/session/csrf`; `POST /api/v1/auth/logout`; cryptographic OAuth state generation, hashing, expiry, atomic one-time consumption, and cleanup; server-side GitHub code exchange and identity lookup; numeric GitHub administrator allowlist enforcement; short-lived hashed login-ticket issuance; hashed session and CSRF-token storage; secure partitioned session-cookie issuance with a documented 30-minute lifetime; active-session validation using the hashed cookie identifier, expiry, revocation, and current administrator allowlist; CSRF-protected session revocation and cookie clearing.
- **Implemented:** authenticated admin project CRUD routes, publication transitions, soft deletion, deleted-project administrator listing/detail access, CSRF-protected restoration through `POST /api/v1/admin/projects/:id/restore`, and append-only `project.created`, `project.updated`, `project.published`, `project.unpublished`, `project.deleted`, and `project.restored` audit events. **Not yet implemented:** the CHIPS browser proof of concept.
