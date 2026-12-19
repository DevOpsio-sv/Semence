# Migrations

## Application migrations
Wrangler discovers top-level SQL files here. `0001_catalogue.sql` adds the
P02A catalogue and inventory schema without adding product data. Use
`npm run db:migrate:local` for the local binding, or pass `-- --persist-to <dir>`
to use an isolated local state directory. Remote DEV migrations use
`npm run db:migrate:remote-dev` against `semence-dev` only.

## Probe migrations (test-only)
`migrations/probe/` contains isolated D1 capability-probe schema used by integration tests.
It is intentionally NOT applied by the application migration command and is NOT a production schema.
