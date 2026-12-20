# SEMENCE

**Cloudflare-native gardening and e-commerce platform for the Bulgarian market.**

SEMENCE brings together a plant and seed catalogue, gardening content, and interactive garden-planning tools in a Bulgarian-language, mobile-first application. The platform is designed around server-side rendering, a maintainable design system, and a serverless data layer.

## Technology stack

| Layer | Technology |
| --- | --- |
| Application framework | React Router v7, framework mode with SSR |
| Runtime | Cloudflare Workers |
| Build and local development | Vite, Cloudflare Vite plugin |
| Database | Cloudflare D1 (SQLite-compatible) |
| Package management | npm |
| Unit and integration testing | Vitest, Miniflare |
| Browser testing | Playwright |
| Continuous integration | GitHub Actions |

## Getting started

### Prerequisites

- Git
- Node.js LTS (Node.js 24.15.0 was verified during P00)
- npm (11.12.1 was verified during P00)
- PowerShell on Windows

### Clone and install

```powershell
git clone --branch dev https://github.com/DevOpsio-sv/Semence.git
cd Semence
npm ci
```

### Run the application

```powershell
npm run dev -- --port 4173 --strictPort --host 127.0.0.1
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173/).

## Application routes

The foundation establishes the following public routes.

| Route | Purpose |
| --- | --- |
| `/` | Home page |
| `/shop` | Product catalogue |
| `/journal` | Gardening articles and editorial content |
| `/garden-planner` | Garden planning tools |
| `/healthz` | Application liveness endpoint |
| `/robots.txt` | Crawler directives |

Unknown paths return an HTTP 404 response.

## Database and catalogue

D1 is accessed through the `DB` binding defined in `wrangler.jsonc`. Local development and remote DEV share the database name `semence-dev`. Remote DEV uses database ID `921dfc88-6dd7-40bb-a075-45b3fe9204a6`. Catalogue media on remote DEV is stored in the private R2 bucket `semence-media-dev`.

### Apply local application migrations

```powershell
npm run db:migrate:local
```

### Apply remote DEV migrations

```powershell
npm run db:migrate:remote-dev
```

Application migrations are stored in `migrations/`. The isolated transaction capability probe uses `migrations/probe/0001_probe_schema.sql` and is executed against a dedicated Miniflare-backed test database through `getPlatformProxy()`.

### Validate a catalogue import

The catalogue import uses a versioned CSV contract covering validation, stock semantics, and merchant data handoff. Blank templates are located in `data/templates/`.

Run the dry run against the labelled synthetic fixture to validate the input without connecting to a database.

```powershell
npm run catalogue:dry-run -- tests/fixtures/catalogue-v1 synthetic-tests
```

See [Catalogue import contract](docs/CATALOGUE_IMPORT_V1.md) and [P02A implementation record](docs/SEMENCE_P02A_IMPLEMENTATION.md) for the complete specification.

## Build and verification

Run the following checks before merging application changes.

| Check | Command |
| --- | --- |
| Production build | `npm run build` |
| Type checking | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests | `npm run test:unit` |
| Integration tests | `npm run test:integration` |
| All Vitest tests | `npm run test` |
| End-to-end smoke tests | `npm run test:e2e` |

On the first run, install Playwright browser dependencies using the project script.

```powershell
npm run test:e2e:install
npm run test:e2e
```

Playwright starts the development server at `http://127.0.0.1:4173` when a server is not already running. GitHub Actions provides continuous integration checks for the repository.

## Cloudflare environments

The remote development environment is the existing Worker `semence`, deployed from the `dev` branch.

| Resource | Development target |
| --- | --- |
| Git branch | `dev` |
| Cloudflare Worker | `semence` |
| D1 database | `semence-dev` |
| Database binding | `DB` |
| R2 bucket | `semence-media-dev` |
| Media binding | `MEDIA` |
| Hosting | https://semence.vasileva-silvena.workers.dev/ |
| Build command | Workers Builds validation, then `npm run build` |
| Deploy command | `npx wrangler deploy` |

Remote DEV shows the draft catalogue preview on the workers.dev host. Local catalogue preview remains a loopback `--mode catalogue-preview` workflow.

Administrator login on remote DEV is [https://semence.vasileva-silvena.workers.dev/admin/login](https://semence.vasileva-silvena.workers.dev/admin/login). Session signing requires the Cloudflare secret `ADMIN_SESSION_SECRET`. Create the first administrator with `npm run admin:bootstrap`; the script prompts for the password and will not replace an existing account.

Production deployment and domain routing are separate milestones. See [Environment configuration](docs/ENVIRONMENTS.md) and [Implementation status](docs/IMPLEMENTATION_STATUS.md) for the maintained environment and release records.

## Security and operational behavior

- The documented foundation applies `X-Robots-Tag: noindex, nofollow, noarchive` and no-store headers to HTML and dynamic responses.
- `robots.txt` disallows crawling during development.
- Restrict access to remote development environments independently of crawler directives.
- Keep credentials, API tokens, local environment files, and local database state out of version control. Refer to `.gitignore`.
- Keep local, development, and production database resources isolated.
- `GET /healthz` returns HTTP `200` with the plain-text body `ok`. It measures application liveness only. Database connectivity, migration readiness, external provider health, and commerce functionality require separate verification.

## Project documentation

| Document | Description |
| --- | --- |
| [Implementation status](docs/IMPLEMENTATION_STATUS.md) | Milestone progress and implementation evidence |
| [Environments](docs/ENVIRONMENTS.md) | Environment topology and deployment configuration |
| [Architecture decision record](docs/ADR-0003.md) | Recorded architectural decision |
| [Catalogue import contract](docs/CATALOGUE_IMPORT_V1.md) | Versioned CSV format and validation rules |
| [P02A implementation record](docs/SEMENCE_P02A_IMPLEMENTATION.md) | Catalogue schema and import foundation |
| [SEM-DEV-02 implementation record](docs/SEMENCE_DEV_02_IMPLEMENTATION.md) | Remote DEV database, media, storefront and administration |

---

SEMENCE is under active development. Consult the implementation status document for current feature completion and release readiness.
