# Production provisioning checklist

The Worker production environment is intentionally fail-safe in source control. `workers/api/wrangler.jsonc` does not contain a fake D1 ID, an unprovisioned R2 binding, or production secrets.

Before deploying `kwanele-portfolio-api-prod`, provision and review:

- A production D1 database, then add its real `database_id` to the production `d1_databases` binding.
- A private production R2 bucket, then add its real binding and bucket name to the production `r2_buckets` configuration when media serving is enabled.
- Worker secrets: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, and `ADMIN_GITHUB_USER_IDS`.
- Production variables: `ENVIRONMENT=production`, `API_VERSION=v1`, and the exact HTTPS `FRONTEND_ORIGIN=https://kwanelealeisha.github.io`.
- Production OAuth variable: `GITHUB_OAUTH_CALLBACK_URL`, set to the exact HTTPS callback registered with the production GitHub OAuth application.
- GitHub Pages repository variable: `VITE_API_BASE_URL`, set to the reviewed production Worker origin. The Pages workflow passes this explicitly; if it is missing, the production frontend build fails closed.
- Register the exact configured `GITHUB_OAUTH_CALLBACK_URL` with the matching GitHub OAuth application; development and production callbacks must not be conflated.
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
