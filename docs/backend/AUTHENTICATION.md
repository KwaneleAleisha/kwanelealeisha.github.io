# Authentication and Session Design

## Identity provider

GitHub OAuth is used to authenticate administrators. GitHub proves the account identity; the application allowlist determines whether that identity can administer the portfolio.

## Required configuration

Keep the following values in Worker secrets or protected environment configuration, never in frontend source:

- GitHub OAuth client secret.
- GitHub OAuth client ID where operationally appropriate.
- Session signing/encryption secret if required by the chosen implementation.
- `ADMIN_GITHUB_USERS` allowlist.
- Any other server-only credentials.

Example allowlist format:

```text
ADMIN_GITHUB_USERS=github-login-one,github-login-two
```

Replace the example values with the two confirmed account logins. Do not commit actual secrets.

## OAuth flow

1. User selects “Sign in with GitHub”.
2. Worker creates a cryptographically random, one-time `state` value.
3. Worker stores state securely with a short expiry, or uses a securely signed state mechanism.
4. Worker redirects to GitHub with the minimum required scopes.
5. GitHub redirects to the registered callback URL with an authorization code and state.
6. Worker compares the returned state with the stored value using a timing-safe comparison where applicable, rejects expired/reused values, and consumes it.
7. Worker exchanges the code for an access token server-side.
8. Worker calls GitHub's authenticated-user endpoint.
9. Worker checks the returned account against the server-side allowlist.
10. If allowed, Worker creates a session and sets a secure cookie.
11. If not allowed, Worker denies access and does not create an admin session.

Use the least privilege OAuth scope possible. If only public profile identity is needed, avoid requesting repository access.

## Session requirements

- Use a cryptographically random session token.
- Prefer storing only a hash of the token in D1.
- Cookie flags: `HttpOnly`, `Secure` in production, and an appropriate `SameSite` policy.
- Set a narrow cookie path and sensible expiry.
- Rotate the session after successful authentication.
- Enforce idle and absolute expiration.
- Revoke sessions on logout.
- Re-check allowlist authorization during session validation, or provide an effective revocation strategy when the allowlist changes.
- Never place session tokens in localStorage, URLs, logs, or frontend JavaScript.

## CSRF protection

For cookie-authenticated mutations:
- Validate the request Origin against the exact allowed frontend origin.
- Use a CSRF token bound to the session.
- Require the token in a custom request header.
- Reject missing or invalid tokens.
- Do not rely on SameSite cookies alone as the only CSRF defense.

## CORS

- Allow only the known production frontend origin and explicit development origins.
- Do not use wildcard origins with credentials.
- Set `Access-Control-Allow-Credentials` only where needed.
- Handle preflight requests correctly.
- Keep the allowed methods and headers minimal.

## Logout and revocation

Logout must revoke the server-side session and expire the cookie. Removing an account from the allowlist must also prevent future privileged API access. Have a documented process for revoking all active sessions if an account is compromised.

## Failure handling

Return generic authentication errors to the browser. Never reveal whether an arbitrary GitHub username is on the allowlist through a public enumeration endpoint.
