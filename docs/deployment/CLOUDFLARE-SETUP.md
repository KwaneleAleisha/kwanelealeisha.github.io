# Cloudflare Setup Guide

**Project:** Kwanele Aleisha Portfolio  
**Status:** Planned infrastructure  
**Hosting strategy:** Free-tier-first

## 1. Overview

Cloudflare will provide the backend infrastructure for the portfolio administration system.

The planned services are:

| Service | Responsibility |
|---|---|
| Cloudflare Workers | Backend API |
| Cloudflare D1 | Project and application data |
| Cloudflare R2 | Project image storage |
| GitHub Pages | Public frontend hosting |
| GitHub OAuth | Administrator identity |

The frontend remains hosted on GitHub Pages.

No custom domain is required for the initial implementation.

## 2. Hosting Architecture

### Frontend

```text
https://kwanelealeisha.github.io
```

The frontend continues deploying through the existing GitHub Actions workflow.

### Backend

The backend will initially use a Cloudflare-provided `workers.dev` hostname.

Example:

```text
https://<worker-name>.<account-subdomain>.workers.dev
```

The actual URL will be configured after the Worker has been created.

### Database

A Cloudflare D1 database will store project records, administrator sessions, OAuth state, and related application data.

### Media

A private Cloudflare R2 bucket will store uploaded project images.

The Worker will control media uploads and public access.

Google Drive will be used for external project video embeds.

## 3. Free-Tier Requirements

The implementation must prioritize Cloudflare's genuinely free options.

Before creating infrastructure, verify the current Cloudflare plan, quotas, restrictions, and pricing.

Check:

- Workers request limits.
- Worker execution limits.
- D1 storage and query limits.
- R2 storage and operation limits.
- R2 data transfer conditions.
- Any account or service eligibility requirements.
- Any paid-plan requirements.
- Any potential overage charges.

Pricing and free-tier allowances can change. Do not rely on old pricing figures.

### Cost restrictions

The following rules apply:

1. Do not enable a paid Cloudflare plan without explicit approval.
2. Do not provision paid infrastructure.
3. Do not enable optional paid services without approval.
4. Do not assume a service is free because it offers a free trial.
5. Do not create resources that can unexpectedly generate charges without first explaining the billing implications.
6. Prefer free alternatives when they meet the security and reliability requirements.

No infrastructure should be provisioned until the current pricing and limits have been reviewed.

## 4. Cloudflare Account Preparation

Before development:

1. Create or access the Cloudflare account.
2. Confirm account access.
3. Review the current Workers, D1, and R2 plans.
4. Confirm free-tier eligibility.
5. Review billing settings.
6. Confirm whether the required services can operate without a paid upgrade.

No custom domain purchase is part of this project.

## 5. Worker Configuration

The Worker will contain the backend API.

Suggested Worker name:

```text
kwanele-portfolio-api
```

The Worker should be configured with:

- A D1 database binding.
- An R2 bucket binding.
- Environment-specific configuration.
- Protected secrets.
- Explicit CORS settings.
- Request validation.
- Rate limiting.
- Error handling.

The Worker must not expose database or storage credentials to the frontend.

## 6. Environment Variables

Example non-secret configuration:

```text
ENVIRONMENT=development
FRONTEND_ORIGIN=https://kwanelealeisha.github.io
GITHUB_CLIENT_ID=<github-oauth-client-id>
ADMIN_GITHUB_USERS=<authorized-account-one>,<authorized-account-two>
```

The actual GitHub usernames must be confirmed before configuration.

Secrets must be configured separately through Cloudflare's protected secret-management facilities.

Expected secrets:

```text
GITHUB_CLIENT_SECRET
SESSION_SECRET
```

Additional secrets must be added only when required by the final implementation.

Never commit secret values to the repository.

## 7. GitHub OAuth Configuration

Create a GitHub OAuth application for the portfolio backend.

Configure:

**Application name:** Kwanele Aleisha Portfolio

**Homepage URL:**

```text
https://kwanelealeisha.github.io
```

**Authorization callback URL:**

```text
https://<worker-name>.<account-subdomain>.workers.dev/api/v1/auth/github/callback
```

Replace the placeholder with the actual Worker URL.

The callback must point to the backend, not the frontend.

The Worker must verify the GitHub identity and enforce the administrator allowlist.

Do not expose the OAuth client secret in the frontend.

## 8. D1 Database

Suggested database name:

```text
kwanele-portfolio-db
```

D1 will store:

- Projects.
- Project technology associations.
- Project media metadata.
- Administrator sessions.
- OAuth state.
- Login tickets.
- Audit events.

Database migrations must be stored in the repository and applied in a controlled order.

Suggested migration directory:

```text
workers/
└── migrations/
    ├── 0001_initial_schema.sql
    ├── 0002_project_media.sql
    ├── 0003_authentication.sql
    └── 0004_audit_events.sql
```

Migration filenames are proposed examples. The actual migration sequence must reflect the implemented schema.

Development and production databases must be separate.

## 9. R2 Storage

Suggested bucket names:

```text
kwanele-portfolio-media-dev
kwanele-portfolio-media-prod
```

The buckets should remain private.

The Worker should:

- Validate uploaded files.
- Generate storage keys.
- Store objects through its R2 binding.
- Track media metadata in D1.
- Prevent unauthorized deletion.
- Serve approved public media through a controlled endpoint.

Do not expose R2 credentials or administrative storage access to the browser.

## 10. Frontend Configuration

The frontend will communicate with the Worker through an environment variable.

Example:

```text
VITE_API_BASE_URL=https://<worker-name>.<account-subdomain>.workers.dev/api/v1
```

The production value must be configured through the GitHub Actions deployment environment.

The value is public configuration, not a secret.

Do not put GitHub OAuth client secrets, session secrets, or storage credentials in frontend variables.

## 11. CORS Configuration

The production frontend origin is:

```text
https://kwanelealeisha.github.io
```

The Worker must explicitly allow this origin.

Credentialed requests must use the appropriate fetch credentials configuration.

Wildcard origins must not be used for authenticated requests.

Development origins must be configured separately.

## 12. Authentication Deployment Dependency

The frontend and Worker use different sites.

The authentication implementation must therefore pass a browser proof of concept before production deployment.

The proof of concept must verify:

- GitHub OAuth redirect.
- Callback validation.
- Administrator allowlist.
- Single-use login ticket.
- Embedded session establishment.
- Partitioned HttpOnly cookie behavior.
- Credentialed API requests.
- Session expiration.
- Logout and revocation.
- Browser compatibility.

Do not assume that configuring `SameSite=None` alone solves cross-site authentication.

Do not deploy production administrator functionality until the chosen authentication architecture passes the required tests.

## 13. Development and Production Separation

Use separate resources and configuration for each environment.

| Resource | Development | Production |
|---|---|---|
| Worker | Development Worker | Production Worker |
| D1 | Development database | Production database |
| R2 | Development bucket | Production bucket |
| OAuth | Development configuration | Production configuration |
| Secrets | Development secrets | Production secrets |
| Frontend origin | Explicit development origin | GitHub Pages origin |

Development deployments must not accidentally access or modify production data.

## 14. Deployment Sequence

The planned deployment sequence is:

1. Verify free-tier pricing and service eligibility.
2. Confirm Cloudflare account access.
3. Prepare the Worker project.
4. Configure the development Worker.
5. Create the development D1 database.
6. Apply the initial database migrations.
7. Create the development R2 bucket.
8. Configure Worker bindings.
9. Configure GitHub OAuth.
10. Implement and test the authentication proof of concept.
11. Implement project management endpoints.
12. Implement media handling.
13. Connect the React frontend.
14. Run integration and security tests.
15. Prepare production resources only after development passes.
16. Deploy the production API.
17. Configure the GitHub Pages frontend.
18. Verify the complete production workflow.

Do not skip authentication and security validation to accelerate deployment.

## 15. Monitoring and Operations

Monitor:

- Worker request failures.
- API response errors.
- Database failures.
- Storage failures.
- Authentication failures.
- Unauthorized access attempts.
- Upload failures.
- Rate-limit events.

Logs must not contain secrets, session credentials, OAuth codes, or login tickets.

A documented database export and recovery process must be established before production use.

## 16. Deployment Status

This document describes the planned Cloudflare infrastructure.

It does not indicate that any Cloudflare resources have already been provisioned.

Resource creation is pending free-tier and pricing verification.

No paid resources may be enabled without explicit approval.