# Security Requirements

## Authentication and authorization
- Verify GitHub identity server-side.
- Enforce the two-account allowlist on every protected API request.
- Do not trust client-supplied usernames, roles, or admin flags.
- Use short-lived, revocable sessions.
- Validate OAuth state and prevent callback replay.
- Protect cookie-authenticated mutations against CSRF.

## Secrets
- Store OAuth secrets and signing keys in Worker secrets.
- Never place secrets in `VITE_*` variables, frontend bundles, Git history, screenshots, or logs.
- Rotate credentials after suspected exposure.
- Use separate secrets per environment.

## API and input validation
- Validate request schemas and maximum lengths.
- Use parameterized SQL.
- Validate URL schemes and allowed hosts.
- Apply request size limits and rate limits.
- Return generic errors; do not expose stack traces.
- Use strict CORS origins.
- Apply appropriate security headers to API responses.

## File uploads
- Enforce a maximum image count of seven per project.
- Enforce a documented maximum file size.
- Allow only explicitly supported image formats.
- Verify file signatures/content where feasible.
- Generate object keys server-side.
- Reject SVG unless it is safely sanitized and the serving strategy prevents script execution.
- Do not trust filenames or MIME headers from the browser.
- Prevent path traversal and overwrite collisions.
- Clean up objects when metadata writes fail.

## Content and browser security
- Render user-entered text as text, not raw HTML.
- Do not accept arbitrary iframe markup.
- Restrict video embeds to validated Google Drive URLs.
- Add a Content Security Policy appropriate to the final frontend and embed providers.
- Use HTTPS for all production traffic.

## Data protection
- Store only necessary administrator and session data.
- Never store OAuth access tokens unless strictly required; if stored, protect and expire them.
- Avoid sensitive data in audit logs.
- Restrict D1 and R2 access to the Worker bindings and authorized operators.
- Keep development and production data isolated.

## Operational security
- Keep dependencies updated.
- Run automated tests and dependency/security checks.
- Review Worker logs for errors without logging secrets.
- Monitor quota usage.
- Document incident response and credential rotation.
- Test backup/export and recovery procedures.

## Release gate

Production release is blocked until authentication, authorization, CSRF, CORS, upload validation, public draft isolation, and secret-handling tests pass.
