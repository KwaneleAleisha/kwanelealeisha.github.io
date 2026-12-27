# Kwanele Aleisha Portfolio API (`workers/api`)

Cloudflare Workers + D1 + R2 backend foundation for the portfolio. The project supports local development and has provisioned remote development resources. The Worker has not yet been deployed.

## Development Resources

| Resource | Name | Status |
|---|---|---|
| Cloudflare Worker | `kwanele-portfolio-api` | Not deployed |
| D1 database | `kwanele-portfolio-db-dev` | Created; migrations applied |
| R2 bucket | `kwanele-portfolio-media-dev` | Created |
| Production D1 | `kwanele-portfolio-db-prod` | Not provisioned |
| Production Worker | `kwanele-portfolio-api-prod` | Not deployed |

The development D1 migrations are:

- `0001_initial_schema.sql`
- `0002_project_media.sql`
- `0003_authentication.sql`
- `0004_audit_events.sql`
- `0005_project_soft_delete.sql`
- `0006_session_csrf_tokens.sql`

## Scripts

Run from `workers/api/`:

- `npm run dev` — Start the local Wrangler development server.
- `npm run test` — Run Vitest tests using `@cloudflare/vitest-plugin`.
- `npm run test:watch` — Run Vitest in watch mode.
- `npm run lint` — Run ESLint.
- `npm run typecheck` — Run strict TypeScript type checking.
- `npm run db:migrate:local` — Apply pending D1 migrations locally.
- `npm run db:migrate:list:local` — List pending local D1 migrations.
- `npm run build` — Validate and bundle using Wrangler dry-run; does not deploy.
- `npm run validate` — Run lint, typecheck, tests, and dry-run build.

## Endpoints

- `GET /api/v1/health` — Returns API status, environment, API version, and UTC timestamp.
- `GET /api/v1/health/database` — Executes a lightweight D1 query (`SELECT 1 AS ok`) and returns safe connectivity status. Returns `503` without exposing internal error details when the database query fails.

## Local Configuration

- Copy `.dev.vars.example` to `.dev.vars` for local environment overrides.
- `.dev.vars` is gitignored and must never be committed.
- Never put secrets in `wrangler.jsonc`.
- The default development configuration uses the development D1 and R2 bindings.
- Production configuration is not ready for deployment. Do not deploy using the production environment until its resources and secrets have been configured and reviewed.

## Windows Note (`MAX_PATH`)

If the repository is in a deeply nested Windows directory, local D1 SQLite WAL paths under `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/` may exceed the 260-character `MAX_PATH` limit.

Use a shorter persistence path:

```powershell
npx wrangler d1 migrations apply kwanele-portfolio-db-dev --local --persist-to C:\Temp\kwanele-d1-local
npx wrangler dev --local --persist-to C:\Temp\kwanele-d1-local
```

## Project Constraints

- Projects have no application-level image or video count limits. The single-thumbnail database constraint remains enforced.
- GitHub OAuth, session validation, CSRF protection, logout, and protected admin project operations are implemented and tested.
- Production infrastructure is intentionally not provisioned or deployable until the checklist is completed.
- The existing GitHub Pages frontend deployment remains independent of the Worker backend.
