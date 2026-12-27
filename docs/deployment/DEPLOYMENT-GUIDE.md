# Deployment Guide

## Deployment model

- Frontend: existing GitHub Actions workflow builds the Vite app and deploys `dist` to GitHub Pages.
- Backend: Cloudflare Worker deployed independently.
- Database: D1 migrations applied as a controlled deployment step.
- Media: R2 bucket configured per environment.

## 1. Development deployment

1. Create isolated development Worker, D1, and R2 resources.
2. Configure local development variables and secrets.
3. Apply D1 migrations to the development database.
4. Run unit and integration tests.
5. Deploy the development Worker.
6. Verify health, database access, OAuth, CRUD, and media flows.
7. Configure the frontend development API base URL.
8. Test the frontend against the development API.

## 2. Production preparation

Before release:
- Verify the production frontend origin and API hostname.
- Confirm GitHub OAuth callback configuration.
- Confirm the two-account allowlist.
- Verify current Cloudflare free-tier terms and usage.
- Ensure production secrets are configured.
- Ensure production D1 and R2 resources are separate from development.
- Review migrations and backup/export plan.
- Run security and regression tests.

## 3. Production deployment sequence

1. Build and test the Worker artifact.
2. Apply backward-compatible D1 migrations.
3. Deploy the Worker.
4. Verify health and critical API routes.
5. Deploy the frontend with the production API URL.
6. Test public project listing and detail pages.
7. Test admin sign-in with each approved account.
8. Test create/edit/publish/unpublish and media operations.
9. Verify an unauthorized account is denied.
10. Verify drafts do not appear in public responses.

## 4. Environment variables

Frontend variables are public and bundled into the browser. Only non-secret values belong there, such as the API base URL.

Never put these in frontend variables:
- GitHub OAuth client secret.
- Session signing key.
- Database credentials.
- R2 credentials.
- Administrator allowlist if it is intended to remain private.

## 5. Rollback

- Keep the previous known-good Worker deployment available for rollback.
- Prefer additive database migrations.
- Do not roll back schema changes blindly if the newer Worker has written data in the new format.
- Keep a data export/backup process before destructive migrations.
- If a release exposes drafts or compromises auth, disable the affected endpoint or roll back immediately, then investigate.

## 6. Post-deployment checks

- Public pages load and render projects.
- API errors are handled gracefully.
- Admin login works for both allowlisted accounts.
- Non-admin login is rejected.
- Session cookies have expected security attributes.
- CSRF and CORS checks work.
- Upload restrictions are enforced.
- No secret appears in built frontend assets or logs.
