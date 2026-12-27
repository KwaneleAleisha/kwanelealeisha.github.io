# Kwanele Aleisha Portfolio API (`workers/api`)

Isolated Cloudflare Workers + D1 backend foundation for the portfolio. Local development only—no remote Cloudflare resources, R2 buckets, authentication flows, or deployments are provisioned in this phase.

## Scripts

Run from `workers/api/`:

- `npm run dev` — Start local Wrangler dev server (`wrangler dev --local`).
- `npm run test` — Run Vitest suite inside `workerd` via `@cloudflare/vitest-plugin`.
- `npm run test:watch` — Run Vitest in watch mode.
- `npm run lint` — Run strict ESLint (`typescript-eslint`).
- `npm run typecheck` — Run strict TypeScript type checking (`tsc --noEmit`).
- `npm run db:migrate:local` — Apply pending D1 SQL migrations locally.
- `npm run db:migrate:list:local` — List pending local D1 migrations.
- `npm run build` — Validate and bundle with `wrangler deploy --dry-run --outdir dist`.
- `npm run validate` — Run lint, typecheck, test, and dry-run build.

## Endpoints

- `GET /api/v1/health` — Returns API status, environment, API version, and UTC timestamp.
- `GET /api/v1/health/database` — Runs a lightweight D1 query (`SELECT 1 AS ok`) and returns safe connectivity status (`503` without internal error details on failure).

## Windows Note (`MAX_PATH`)

If the repository lives in a deeply nested directory on Windows, local D1 SQLite WAL file paths under `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/` can exceed the 260-character `MAX_PATH` limit and cause local D1 queries to fail with `internal error`. Pass a short persistence path when running local Wrangler commands:

```powershell
npx wrangler d1 migrations apply kwanele-portfolio-db-dev --local --persist-to C:\Temp\kwanele-d1-local
npx wrangler dev --local --persist-to C:\Temp\kwanele-d1-local
```

## Notes

- No secrets belong in `wrangler.jsonc`. Copy `.dev.vars.example` to `.dev.vars` (gitignored) for local overrides only.
- Placeholder `database_id` values (`00000000-0000-0000-0000-000000000000`) are for local development and dry-run validation only.
- The 7-image and 2-video per-project limits are intentionally exported as application constants (`MAX_PROJECT_IMAGES`, `MAX_PROJECT_VIDEOS` in `src/config/constants.ts`) and will be enforced in application logic.
