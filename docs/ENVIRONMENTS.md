# SEMENCE — Environments & operational notes (P00)

## Environment isolation (P00 state)
- **Local (only active environment):** runs on developer machine via `npm run dev` / `wrangler dev` local mode. Uses local D1 simulation (Miniflare-backed SQLite) managed by Wrangler. No real merchant data, no real credentials, no remote Cloudflare resources.
- **Staging:** NOT created in P00. Future staging must use separate Worker, D1 database, R2 bucket, secrets, payment/courier accounts or test credentials, and queue namespace. Must be private (Cloudflare Access + app auth) and `noindex`.
- **Production:** NOT created in P00. Production remains disabled and requires explicit separate provisioning/approval.

## Resource/credential rules
- No production resource IDs in local config. `wrangler.jsonc` uses nil UUID `00000000-0000-0000-0000-000000000000` as an unambiguously non-deployable placeholder for local D1 binding.
- No secrets in Git. `.env`, `.dev.vars`, and Wrangler state are gitignored.
- No Cloudflare API tokens, no `wrangler login`, no deploy in P00.
- Future secrets: Worker secrets / approved CI secret store only, least privilege, MFA for operators.

## D1 local configuration (P00)
- Binding: `DB` (D1Database), database name `semence-db`, migrations dir `migrations/`.
- Local simulation: Wrangler/Miniflare local D1 (SQLite-backed) via `wrangler dev` and `getPlatformProxy()` for integration tests.
- Application migrations: none in P00 (`migrations/` reserved; empty of production schema).
- Probe migrations (test-only): `migrations/probe/0001_probe_schema.sql` — isolated capability probe, NOT production schema, NOT applied by app migration command.

## Deploy procedure (future, NOT executed)
1. Owner approves Cloudflare account/project ownership and billing plan/cost alerts.
2. Create separate staging/production Workers + D1 (EU jurisdiction selected at creation) + R2 resources with explicit names/IDs.
3. Store IDs/secrets outside git (CI secret store / Wrangler secrets). Never commit real IDs.
4. Run migration rehearsal on staging D1 backup/restore-capable setup.
5. Run full gate suite (including remote D1 transaction/idempotency proof) on staging.
6. Owner go-live approval required before any production deploy or DNS change.

## Noindex / privacy
- All local/preview HTML and dynamic endpoints emit `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store`.
- `robots.txt` disallows all crawling.
- Noindex is NOT a substitute for private staging authentication; staging auth (Cloudflare Access + app auth) is not configured in P00 and must be added before any non-local deployment.

## Health endpoint
- `GET /healthz` returns minimal `ok` (200) for process liveness only.
- It does NOT guarantee: database connectivity/migrations, external provider health, queue health, correctness of commerce invariants, or deployment readiness.
