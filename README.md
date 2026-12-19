# SEMENCE (P00 foundation)

Local-first Cloudflare-native foundation for the SEMENCE Bulgarian gardening platform.
This milestone delivers a runnable SSR baseline, design tokens/shell, local D1 capability probe, and CI — **no production deployment**.

## What P00 includes
- React Router v7 framework-mode SSR app (Cloudflare Workers runtime via Vite plugin)
- Bulgarian mobile-first shell: `/`, `/shop`, `/journal`, `/garden-planner`, `/healthz`, `robots.txt`, proper 404
- Noindex + no-store headers on all HTML/dynamic responses; safe `robots.txt` disallow-all
- Local D1 binding (placeholder ID only) + isolated D1 transaction capability probe tests
- Vitest unit/integration tests, Playwright smoke tests, GitHub Actions CI

## What P00 does NOT include
- No remote Cloudflare resources, no deploy, no DNS/domain changes
- No real catalog/prices/images/customer data
- No checkout, payments, customer accounts, admin, Speedy/myPOS integration
- No production database/schema

## Prerequisites
- Windows PowerShell (commands below are PowerShell)
- Node.js LTS (verified with Node v24.15.0 / npm 11.12.1 during P00)
- npm (lockfile: `package-lock.json`)

## Install (clean)
```powershell
npm ci
```

## Run locally (dev SSR)
```powershell
npm run dev -- --port 4173 --strictPort --host 127.0.0.1
```
Expected local URL: `http://127.0.0.1:4173/`

## Build
```powershell
npm run build
```

## Typecheck
```powershell
npm run typecheck
```

## Lint
```powershell
npm run lint
```

## Tests
```powershell
# Unit tests
npm run test:unit

# Integration tests (local D1 capability probe, Miniflare-backed local binding)
npm run test:integration

# All Vitest tests
npm run test
```

## Playwright e2e smoke (first run)
```powershell
npm run test:e2e:install
npm run test:e2e
```
The Playwright config starts the dev server automatically on `http://127.0.0.1:4173` unless one is already running.

## D1 local migration / probe notes
- `wrangler.jsonc` configures a local-only D1 binding (`DB`, `semence-db`) with nil UUID placeholder `00000000-0000-0000-0000-000000000000`. **Not a real Cloudflare resource.**
- Application migrations directory: `migrations/`. P02A adds a local catalogue schema without product data.
- Test-only probe schema: `migrations/probe/0001_probe_schema.sql` (NOT production schema).
- Integration tests apply the probe schema against an isolated local Miniflare D1 database created via `getPlatformProxy()`.
- Apply application migrations to local D1:
```powershell
npm run db:migrate:local
```

## Catalogue dry run (SEM-P02A)

The [versioned CSV contract](docs/CATALOGUE_IMPORT_V1.md), blank `data/templates/`,
and [implementation record](docs/SEMENCE_P02A_IMPLEMENTATION.md) cover validation,
stock semantics and the required P02B merchant handoff. To validate the labelled
synthetic fixture without connecting to a database:

```powershell
npm run catalogue:dry-run -- tests/fixtures/catalogue-v1 synthetic-tests
```

## Health endpoint
- `GET /healthz` returns `200` plain text `ok`.
- Liveness only; does **not** prove DB connectivity, migrations, provider health, or commerce correctness.

## Security / privacy notes
- All responses include `X-Robots-Tag: noindex, nofollow, noarchive` and no-store cache headers (P00).
- `robots.txt` disallows all crawling.
- Noindex is not a substitute for staging authentication.
- No secrets committed; see `.gitignore`.

## Repo / docs
- Existing docs preserved under `docs/`.
- New ADR: `docs/ADR-0003.md`.
- Environment/status: `docs/ENVIRONMENTS.md`, `docs/IMPLEMENTATION_STATUS.md`.

## Known P00 limitation
- No git repository was initialized by this task (repo contained no `.git`). If you want git history, initialize explicitly after review.
- No remote Cloudflare deployment was performed.

