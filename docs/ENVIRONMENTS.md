# SEMENCE — Environments & operational notes

## Active environments

- **Local:** `npm run dev` on the developer machine. Default mode keeps the unpublished storefront shell. Catalogue preview uses `--mode catalogue-preview` and loopback-only media from `.wrangler/semence-p02b`.
- **Remote DEV:** Worker `semence` at https://semence.vasileva-silvena.workers.dev/, D1 `semence-dev`, private R2 `semence-media-dev`. Draft catalogue preview is enabled on this host.
- **Production:** not provisioned. Production visibility continues to require published products and merchant-approved media.

## Resource identity

| Binding | DEV resource |
| --- | --- |
| Worker | `semence` |
| `DB` | D1 `semence-dev` (`921dfc88-6dd7-40bb-a075-45b3fe9204a6`) |
| `MEDIA` | R2 `semence-media-dev` |

`wrangler.jsonc` targets these DEV resources. Production IDs are not present.

## Secrets

Runtime secrets are stored as Cloudflare Worker secrets, not in Git:

- `ADMIN_SESSION_SECRET` (minimum 32 characters; required for administrator sessions)

Worker vars used by remote DEV administration, defined in `wrangler.jsonc`:

- `ADMIN_AUTH_ENABLED=true`
- `SEMENCE_RUNTIME=dev`
- `SEMENCE_DEV_HOST=semence.vasileva-silvena.workers.dev`

Local development secrets stay in gitignored `.dev.vars`. See `.dev.vars.example`. Local loopback administration also requires `ADMIN_LOCAL_AUTH_ENABLED=true` and `ADMIN_SESSION_SECRET`.

Remote DEV administrator login: https://semence.vasileva-silvena.workers.dev/admin/login

Create an administrator with an interactive password prompt. The command inserts a new account and refuses to replace an existing administrator:

```powershell
npm run admin:bootstrap -- --target remote-dev --email <email> --name "SEMENCE Administrator"
```

## Database

- Binding: `DB`
- Local migrations: `npm run db:migrate:local`
- Remote DEV migrations: `npm run db:migrate:remote-dev`
- Probe migrations in `migrations/probe/` remain test-only and are not applied remotely.

Catalogue import and media sync are explicit operator commands. Pushes to `dev` do not reimport catalogue data or overwrite inventory.

## Deploy

GitHub Actions runs lint, typecheck, tests, build and Playwright. Cloudflare Workers Builds deploys the `dev` branch to the existing Worker. Do not add a second deployment pipeline.

## Noindex / privacy

- HTML and dynamic endpoints emit `X-Robots-Tag: noindex, nofollow, noarchive`.
- `robots.txt` disallows crawling.
- Remote DEV remains `noindex`. Packaging images with unresolved merchant rights stay unpublished.
- Packaging images with `requires_merchant_confirmation` are not published to remote DEV.

## Health endpoint

- `GET /healthz` returns `ok` for process liveness only.
