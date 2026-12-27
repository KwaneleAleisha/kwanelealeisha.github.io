# Cloudflare Setup Guide

**Planning guide only. Do not provision resources until current pricing, free eligibility, quotas, and billing behavior have been checked.**

## 1. Prerequisites

- Cloudflare account with Workers, D1, and R2 availability.
- Access to the portfolio GitHub repository.
- Two confirmed GitHub administrator usernames.
- Production frontend URL.
- A decision on the API hostname.
- Local Node.js/npm and Wrangler tooling compatible with the selected Worker template.

## 2. Resource plan

Create separate development and production resources.

| Resource | Development example | Production example |
|---|---|---|
| Worker | `portfolio-api-dev` | `portfolio-api` |
| D1 database | `portfolio-dev-db` | `portfolio-prod-db` |
| R2 bucket | `portfolio-dev-media` | `portfolio-prod-media` |
| Environment | `development` | `production` |

Names are examples and must be checked for availability.

## 3. Cost safeguards

Before creating resources:
1. Review current Cloudflare Workers pricing and free-plan limits.
2. Review current D1 storage/read/write limits.
3. Review current R2 storage and operation limits.
4. Verify whether overages are blocked, throttled, or billed for the selected plan.
5. Confirm that no paid plan or add-on is being enabled.
6. Record the date and source of the pricing/limit review.
7. Configure usage alerts where available.

Do not rely on historical quota figures in old planning notes.

## 4. Worker configuration

Configure:
- D1 binding for the correct environment database.
- R2 binding for the correct environment bucket.
- Allowed frontend origin.
- GitHub OAuth client ID.
- GitHub OAuth client secret as a Worker secret.
- `ADMIN_GITHUB_USERS` as protected configuration.
- Session signing/encryption secret if required.

Use Wrangler configuration with environment-specific bindings. Keep actual secrets out of `wrangler.toml` and source control.

## 5. D1 setup

- Create the development database.
- Create the production database separately.
- Add migration files to the repository.
- Apply migrations to development first.
- Verify schema and indexes.
- Apply reviewed migrations to production during release.

## 6. R2 setup

- Create separate development and production buckets.
- Decide whether images are delivered through a public custom domain or a Worker route.
- Do not expose bucket credentials to the browser.
- Configure safe content types and cache behavior.
- Document deletion and orphan cleanup.

## 7. GitHub OAuth application

Register the Worker callback URL exactly. Use separate OAuth app configuration for development and production where practical. Request only the minimum scopes required to identify the account. Store the client secret only as a Worker secret.

## 8. Domains and CORS

Configure the API hostname and TLS. Allow only the exact frontend origins. If the frontend is served from a custom domain and GitHub Pages domain, explicitly decide which origins are supported.

## 9. Verification checklist

- [ ] Development and production resources are isolated.
- [ ] Current free-tier terms have been verified.
- [ ] No paid plan or add-on was enabled.
- [ ] Worker bindings point to the intended resources.
- [ ] Secrets are stored outside the repository.
- [ ] OAuth callback URL matches exactly.
- [ ] Allowlist contains only the two approved accounts.
- [ ] D1 migrations apply successfully.
- [ ] R2 upload and deletion work.
- [ ] CORS permits only intended origins.
