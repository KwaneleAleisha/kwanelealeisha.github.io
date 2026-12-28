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
- `0007_media_and_archive.sql`
- `0008_project_video_links.sql`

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
- The default development configuration uses the development D1 and R2 bindings, Vite's `http://localhost:5173` origin, and the local OAuth callback at `http://localhost:8787/api/v1/auth/github/callback`.
- The npm scripts use one consistent local persistence directory for D1/R2 and `wrangler dev`. On Windows they use the short system temp path `%TEMP%\kwanele-portfolio-api-local` to avoid SQLite path/open failures in deeply nested repositories; on macOS/Linux they use the project-relative `workers/api/.wrangler/local` directory. Set `KWANELE_LOCAL_PERSIST_TO` to choose another shared directory.
- Use the npm scripts for both migrations and `wrangler dev`; otherwise the Worker and CLI can open different local databases.
- Production configuration is not ready for deployment. Do not deploy using the production environment until its resources and secrets have been configured and reviewed.

### Normal local workflow

From the repository root, start the Worker in one terminal:

```bash
cd workers/api
npm install
copy .dev.vars.example .dev.vars # PowerShell: Copy-Item .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

In a second terminal, start the frontend from the repository root:

```bash
npm install
copy .env.example .env.local # PowerShell: Copy-Item .env.example .env.local
npm run dev
```

The frontend uses `http://localhost:8787` as its local API origin and Vite runs at `http://localhost:5173`. If port `8787` is already in use, stop the existing local Worker before running `npm run dev`; the script intentionally fails instead of silently changing the OAuth callback port.

To inspect local migration state:

```bash
cd workers/api
npm run db:migrate:list:local
```

If you need to choose a short Windows persistence path explicitly, set it once for both commands:

```powershell
$env:KWANELE_LOCAL_PERSIST_TO = 'C:\Temp\kwanele-d1-local'
npm run db:migrate:local
npm run dev
```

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
