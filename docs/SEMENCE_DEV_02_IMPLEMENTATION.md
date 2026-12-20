# SEM-DEV-02 — Cloudflare DEV runtime integration

Date: 2026-12-20
Status: implemented for the dedicated DEV Worker, D1 database and R2 bucket.

## Target

| Resource | Value |
| --- | --- |
| Worker | `semence` |
| DEV URL | https://semence.vasileva-silvena.workers.dev/ |
| D1 | `semence-dev` / `921dfc88-6dd7-40bb-a075-45b3fe9204a6` |
| Binding | `DB` |
| R2 | `semence-media-dev` (private) |
| Binding | `MEDIA` |

No production database, bucket, DNS or custom domain was created.

## Database

Application migrations `0001`–`0008` were applied to remote `semence-dev`. Probe migrations were not applied.

Verified remotely:

- 231 calendar tasks, including 17 March tasks
- 173 draft products, 17 categories, 7 brands
- Photography metadata for 80 Commons assets mapped to all 173 products

## Catalogue import

The existing public snapshot importer now requires an explicit target:

```powershell
npm run catalogue:public -- dry-run docs/SEMENCE_P02_PUBLIC_CATALOGUE
npm run catalogue:public -- apply --target local docs/SEMENCE_P02_PUBLIC_CATALOGUE <dry-run.json>
npm run catalogue:public -- apply --target remote-dev docs/SEMENCE_P02_PUBLIC_CATALOGUE <dry-run.json>
```

Remote writes validate the Cloudflare account, database name and database ID before applying. Synthetic fixtures are rejected. Re-running the same fingerprint returns `already-applied`.

## Media

Authorized Wikimedia Commons cultivar photographs were uploaded to the private DEV bucket with deterministic keys such as `il-tomato-roma-480.webp`. The Worker serves them at `/__p02b-media/...`.

Original packaging images remain `requires_merchant_confirmation` and were not uploaded. Product cards use the authorized cultivar photographs.

```powershell
npm run catalogue:media-sync -- --target remote-dev
```

## Storefront and access

Remote DEV shows the same draft catalogue preview as local `catalogue-preview` mode. Production visibility rules are unchanged: without the DEV host and preview flag, `/shop` still shows the unpublished empty state.

The workers.dev DEV host serves the storefront, calendar and draft catalogue preview directly.

Local default `npm run dev` continues to use the unpublished storefront shell. Local catalogue preview remains:

```powershell
npm run dev -- --mode catalogue-preview --host 127.0.0.1 --port 4173
```

## Administration

Remote DEV administrator authentication uses PBKDF2-SHA256, HttpOnly cookies, Secure cookies on HTTPS, CSRF checks, login rate limiting and audit logging. Local loopback authentication remains available through `.dev.vars`.

Administrator login on remote DEV: https://semence.vasileva-silvena.workers.dev/admin/login

Required Worker configuration:

- Var `ADMIN_AUTH_ENABLED=true`
- Var `SEMENCE_RUNTIME=dev`
- Var `SEMENCE_DEV_HOST=semence.vasileva-silvena.workers.dev`
- Secret `ADMIN_SESSION_SECRET` (at least 32 characters)

Create a remote administrator without committing credentials. The command prompts for a hidden password and refuses to replace an existing administrator:

```powershell
npx wrangler secret put ADMIN_SESSION_SECRET
npm run admin:bootstrap -- --target remote-dev --email admin@semence.dev --name "SEMENCE DEV Admin"
```

Do not copy local sessions or local administrator passwords to the remote database.

## Deployment

GitHub Actions continues to run lint, typecheck, tests, build and Playwright. Cloudflare Workers Builds remains the automatic deploy path for `dev`. Catalogue import and media sync are explicit operator actions and are not run on each push.
