# Production provisioning checklist

The Worker production environment is intentionally fail-safe in source control. `workers/api/wrangler.jsonc` does not contain a fake D1 ID, an unprovisioned R2 binding, or production secrets.

Before deploying `kwanele-portfolio-api-prod`, provision and review:

- A production D1 database, then add its real `database_id` to the production `d1_databases` binding.
- A private production R2 bucket, then add its real binding and bucket name to the production `r2_buckets` configuration when media serving is enabled.
- Worker secrets: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, and `ADMIN_GITHUB_USER_IDS`.
- Production variables: `ENVIRONMENT=production`, `API_VERSION=v1`, and the exact HTTPS `FRONTEND_ORIGIN=https://kwanelealeisha.github.io`.
- GitHub OAuth's registered callback URL:
  `https://kwanele-portfolio-api.kwanele-portfolio.workers.dev/api/v1/auth/github/callback`
- The production D1 migrations applied through an approved, separately reviewed release procedure.

Validation gates before deployment:

1. Confirm the D1 ID is not a placeholder and is the intended production database.
2. Confirm development and production bindings are different resources.
3. Confirm no secret values are committed to `wrangler.jsonc`, frontend `.env` files, or Git history.
4. Run `npm run validate` from `workers/api`.
5. Run the root frontend lint and production build.
6. Complete the browser proof of concept for OAuth, credentialed requests, the `Secure; HttpOnly; SameSite=None; Partitioned` cookie, CSRF, and logout.
7. Apply remote migrations only through the approved production change process.

No production resource is created or deployed by local validation.
