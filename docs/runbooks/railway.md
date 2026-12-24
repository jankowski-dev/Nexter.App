# Railway Deployment Runbook

## Services

Create these Railway services in one project:

1. **Postgres** — Railway PostgreSQL 17, private networking, PITR/backups enabled.
2. **api** — repository root, Dockerfile builder, start command `node apps/api/dist/main.js`.

Do **not** create a separate `@nexter/web` service. The API serves the built SPA from `WEB_DIST_PATH=/app/apps/api/public`. The old `@nexter/worker` service was removed because it registered no jobs; background work runs in the API process.

Set **Root Directory** to the repository root for `api`. If Railway created services with a root directory of `apps/api`, `apps/web`, or the removed `apps/worker`, delete/recreate them or change the root to `/`; otherwise the root `Dockerfile` and `railway.json` are ignored and Railway falls back to Nixpacks.

The API image also serves the built SPA (`apps/web/dist` → `/app/apps/api/public`). Its `watchPatterns` in `railway.json` should include `apps/web/**` and `packages/**`; otherwise a frontend-only merge reports “No deployment needed” and production keeps the old bundle.

Railway dashboard watch paths can override config-as-code. If a UI-only merge reports “No deployment needed”, open the API service in Railway → Settings → Source → Watch Paths and add:

```text
apps/api/**
apps/web/**
packages/**
Dockerfile
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
tsconfig.base.json
```

Then redeploy the API once. Until this is set, frontend-only merges require an API-path change to trigger the image build.

## Railway service settings

### api

- Builder: **Dockerfile**
- Dockerfile path: `Dockerfile`
- Config-as-code path: `railway.json` (or leave default)
- Start command: `node apps/api/dist/main.js`
- Healthcheck path: `/ready`
- Public networking: generate a domain on **api**
- Variables:
  - `NODE_ENV=production`
  - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
  - `SENTRY_DSN` (optional)
  - `APP_URL=https://<api-domain>`
  - `SETUP_TOKEN` (required before first setup)
  - `AUTH_ENCRYPTION_KEY` (32-byte base64 or 64-char hex)
  - `ENABLE_DOCS=false`
  - `TRUST_PROXY` — `1` for Railway's single edge hop (the app parses it as a hop count), or the exact Railway/Cloudflare proxy CIDR. `true` is rejected in production because it trusts client-supplied `X-Forwarded-For`; `false` behind Railway makes every client share the edge IP, so IP lockouts become global. Default `false` for local development.

`WEB_DIST_PATH` is already set in the Dockerfile (`/app/apps/api/public`); do not set it manually. On Git Bash/Windows, setting Unix paths through `railway variable set` can be mangled by MSYS path conversion — use the Railway dashboard or `--stdin` if you must set one.

## Troubleshooting: `The executable pnpm could not be found`

This error means the service start command is still `pnpm ...` while the runtime image contains only Node. It is not an application build failure.

1. Confirm the service **Root Directory** is `/`, not `apps/api` or `apps/web`.
2. Set the service start command to `node apps/api/dist/main.js`.
3. Use the root `Dockerfile` as the builder.
4. Delete the separate `@nexter/web` service; the API serves the SPA.
5. Redeploy the API.

## Migrations

Run migrations as a separate Railway release/deploy step before starting the new API version:

```bash
node packages/db/dist/migrate.js
```

The command requires `MIGRATION_DATABASE_URL` (preferred) or `DATABASE_URL`. It resolves migrations from `packages/db/drizzle`.

Do not run migrations automatically on every API boot.

### Database roles and least privilege

Production should use two roles:

- **Migration/owner role** — owns the schema and runs `node packages/db/dist/migrate.js`. Set it as `MIGRATION_DATABASE_URL`.
- **Application role** — used by the API as `DATABASE_URL`. It must not own tables and must not have `CREATE` on schema `public`.

Run the provisioning script as the owner/migration role:

```bash
APP_DB_USER=nexter_app APP_DB_PASSWORD='<strong-password>' DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm db:provision-app
```

Then set the API `DATABASE_URL` to the `nexter_app` URL and keep `MIGRATION_DATABASE_URL` on the owner role for the pre-deploy migration. The script refuses to run without a password of at least 16 characters, grants only DML on `public`, and verifies the role is not superuser/createdb/createrole. Use `--dry-run` to review the SQL with the password redacted.

Equivalent SQL (run as the database owner, replace the password and database name):

```sql
create role nexter_app login password '<strong-password>';
grant connect on database nexter to nexter_app;
grant usage on schema public to nexter_app;
grant select, insert, update, delete on all tables in schema public to nexter_app;
grant usage, select on all sequences in schema public to nexter_app;
alter default privileges in schema public
  grant select, insert, update, delete on tables to nexter_app;
alter default privileges in schema public
  grant usage, select on sequences to nexter_app;
```

The app does not need DDL, `TRUNCATE`, or role-management privileges. Test the app role on a restored copy before switching production. If the roles are not separated yet, keep `DATABASE_URL` on the owner role and record the gap; do not grant `SUPERUSER` to the app role.

### Backups

- Enable Railway Postgres PITR and confirm the retention window covers the 1-hour RPO.
- Create a daily cron service that runs `node packages/db/scripts/backup.mjs` with `DATABASE_URL` (owner/migration role is acceptable for dumps), `BACKUP_ENCRYPTION_KEY`, and `BACKUP_OUTPUT_DIR`.
- Upload the encrypted `.dump.enc` to Cloudflare R2 with a write-only token. Keep 30 daily and 12 monthly copies; configure lifecycle rules.
- Store `BACKUP_ENCRYPTION_KEY` in Railway secrets and the owner password manager.
- Test decryption and restore quarterly with `docs/runbooks/restore.md`.

### Health section rollout (migration `0067_health_section`)

The «Здоровье» section API is gated by `HEALTH_ENABLED` (default `false`). Migration `0067_health_section` is additive: it creates `health_profiles`, `health_measurements`, `health_habit_logs`, `health_meal_plan_entries`, `health_workout_days`, adds five defaulted/nullable columns to `habits`, indexes/checks and conditional `nexter_app` grants; no existing rows are rewritten or deleted. See ADR 0114 and `docs/project/data-model.md` §8.1.

Before deploying:

1. Take and restore-verify an encrypted pre-deploy backup (`docs/runbooks/restore.md`).
2. Confirm the previous image is healthy and deploy with `HEALTH_ENABLED=false` (or unset). Pre-deploy runs `node packages/db/dist/migrate.js`; if `nexter_app` was provisioned earlier, verify grants or re-run `db:provision-app` so `health_profiles`, `health_meal_plan_entries` and `health_workout_days` have no `DELETE`, and `health_habit_logs` has no `UPDATE`.
3. Verify `GET /ready` returns 200, authenticated `GET /api/v1/health/status` returns `{ "enabled": false, "version": "health-v1" }`, and `/ui-config.js` (`no-store`) returns `window.__NEXTER_HEALTH_ENABLED__ = false;`. Data routes return `404 HEALTH_DISABLED` while off.
4. When the SPA is ready, set `HEALTH_ENABLED=true` in Railway and redeploy/restart the API. Confirm `/ui-config.js` reports `true` and `GET /api/v1/health/status` reports `enabled: true`. Health data starts empty/default (no demo fixtures are seeded); legacy Dashboard habits remain readable.

Rollback: set `HEALTH_ENABLED=false` (or unset) and restart/redeploy — data routes return `404 HEALTH_DISABLED`, `/ui-config.js` reports `false`, and the UI hides the section. Redeploying the previous API image is also safe: migration `0067` only adds objects and old code ignores them; no data restore is needed. Do not drop the Health tables/columns without a separate approved destructive migration and backup.

### Phase 4 migration 0007 preflight

Migration `0007_wild_leper_queen.sql` is additive: it creates `imports`/`import_rows` and adds nullable `import_id`/`source_id` columns plus JSONB data-quality defaults. It does not delete or rewrite existing ledger data.

Before deploying:

1. Take a PostgreSQL backup.
2. Confirm the previous API deployment is healthy.
3. Run the pre-deploy migration command `node packages/db/dist/migrate.js`.
4. Deploy the Phase 4 API and the rebuilt SPA.
5. Verify `/ready`, then import through `/import` per `docs/runbooks/notion-import.md`.

The import endpoint accepts up to 10 MiB because the raw Notion `orders.json` is about 1.7 MiB. If a reverse proxy or edge is added later, raise its body limit to at least 10 MiB for `/api/v1/imports/notion/preview`.

### Phase 8 migrations 0011/0012 preflight

Migration `0011_closed_namor.sql` is additive (executed amounts/unique indexes). Migration `0012_dizzy_sphinx.sql` is additive (`executed_amount_in/out`). No ledger data is rewritten.

Migration `0012_dizzy_sphinx.sql` is additive: it adds `swap_orders.executed_amount_in` and `executed_amount_out` (numeric, nullable). No ledger data is rewritten.

### Phase 8 migration 0010 preflight

Migration `0010_careless_pet_avengers.sql` is additive: it adds `sessions.step_up_until`, `token_approvals`, and execution fields on `swap_orders`. It does not rewrite ledger data.

Before enabling execution, take a backup, run the pre-deploy migration, and verify `/ready`. Execution endpoints remain behind the existing kill switch and allowlists; WalletConnect/Tangem, execution, tracking, and accounting are enabled; `SWAP_EXECUTION_ENABLED` and the kill switch are the rollback controls.

### Phase 7 migration 0009 preflight

Migration `0009_daily_champions.sql` is additive: it creates `swap_orders`, `swap_events`, and `external_api_calls`. It does not rewrite ledger data.

Before enabling quotes:

1. Take a PostgreSQL backup.
2. Run the pre-deploy migration command.
3. Configure `SWAP_ENABLED=false` first and deploy the API and SPA.
4. Set `KYBERSWAP_API_KEY` (Railway-only; leave `KYBERSWAP_BASE_URL` unset or set it to `https://api.kyberswap.com/swap`) or use the public fallback without the key, plus `BSC_RPC_URL`, `ETHEREUM_RPC_URL`, `SWAP_WALLET_ALLOWLIST`, and `SWAP_SELECTOR_ALLOWLIST` only after review. Do not commit the key or put it in a repository env file.
5. Set `SWAP_ENABLED=true` and verify `GET /swap/config` reports `providerMode: "gateway"` when the key is set, plus a quote, and the kill switch. Set `SWAP_KILL_SWITCH=true` to stop new quotes/builds; set it back to `false` only after the provider/RPC check.

Builds remain disabled until a selector allowlist is configured. Phase 9 has an execution UI; the server never signs or broadcasts. The tracker uses a Postgres advisory lock, so multiple API replicas are safe.

### Phase 5 migration 0008 preflight

Migration `0008_common_the_spike.sql` is additive: it creates `watchlist` and adds nullable `trade_groups.notes`. It does not rewrite ledger data.

Before deploying:

1. Take a PostgreSQL backup.
2. Run the pre-deploy migration command.
3. Deploy Phase 5 API and the rebuilt SPA.
4. Verify `/ready`, then open `/dashboard`, `/portfolio`, `/trades`, `/watchlist`, and `/settings`.
5. Check that the production watchlist backfills from the latest committed Notion import on first read.

### Phase 2 migration 0003 preflight

Migration `0003` creates `users_singleton_unique` and aborts with a clear error if more than one owner exists (possible only if an old deployment hit the pre-fix setup race).

```sql
SELECT id, email, created_at FROM users ORDER BY created_at;
```

If the query returns more than one row:

1. Take a fresh backup and stop the API.
2. Decide which row is the canonical owner. Do not delete rows blindly.
3. In a transaction, move or merge `settings`, `sessions`, and `audit_log` references to the canonical user, record the decision in `audit_log`, and remove only the duplicate owner rows.
4. Re-run migrations and verify `GET /ready`.
5. Record the incident and the owner used.

If the history is ambiguous, restore the pre-migration backup and resolve the duplicate owners manually before retrying.

## Rollback

- Keep the previous deployment image available.
- Restore the database from PITR/backup if a migration is destructive.
- Re-deploy the previous image.
- See `docs/runbooks/restore.md`.

## Post-deploy checks

- `GET /health` returns 200.
- `GET /ready` returns 200 and `database: "ok"`.
- No secret values appear in Railway logs.
- `pnpm smoke:static` passes locally against the built image before deploy.

### Phase 6 hardening release

Phase 6 is code/ops hardening with no schema migration. Before deploying:

1. Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, and `pnpm restore:drill`.
2. Confirm `pnpm audit --prod --audit-level=high` is clean.
3. Merge only after CI is green; Railway applies no new migration.
4. After deploy, verify `/health`, `/ready`, login/2FA, `/dashboard`, `/trades`, `/settings/audit`, and one export.
5. Confirm the encrypted backup cron produced an object in R2 and that its timestamp is within 24 hours.

## Phase 9 — Ethereum rollout

1. Add `ETHEREUM_RPC_URL` (private/MEV-preferred) and confirm `KYBERSWAP_API_KEY` works for Ethereum.
2. Run `node scripts/swap-live-check.mjs ethereum`; verify chain id 1 and router bytecode.
3. Prefer per-chain `SWAP_BSC_*`/`SWAP_ETHEREUM_*` router/executor allowlists; the legacy global lists remain BSC-only. Empty lists use the chain-specific defaults.
4. Deploy with `SWAP_ETHEREUM_EXECUTION_ENABLED=false` for initial verification; enable it only for acceptance/rollout.
5. For acceptance, enable `SWAP_ETHEREUM_EXECUTION_ENABLED=true`, perform a small Tangem swap, verify tracking/accounting, then keep it enabled only if accepted. Acceptance completed 2026-11-05.
6. Rollback: set `SWAP_ETHEREUM_EXECUTION_ENABLED=false` (or the global kill switch) and keep the tracker running for in-flight orders.

## Phase 10 — reconciliation rollout

1. Take a backup and run `node packages/db/dist/migrate.js`; migrations `0014`/`0015` are additive (`watched_addresses`, `indexed_transfers`, `reconciliation_runs`, `reconciliation_items`, plus seeded asset contract-address backfill).
2. Re-run `provision-app-role` (or verify default privileges) so the app role has DML on the new tables and no DELETE on reconciliation evidence.
3. Deploy with `RECONCILIATION_ENABLED=false`; verify `/ready`.
4. Enable `RECONCILIATION_ENABLED=true`, add watch-only addresses via `POST /api/v1/reconciliation/addresses`, and run `POST /api/v1/reconciliation/run` for BSC/Ethereum.
5. Inspect `GET /api/v1/reconciliation/runs/:id`; all non-zero assets must be `MATCH` or a documented owner-approved exception.
6. Rollback: set `RECONCILIATION_ENABLED=false`; do not delete reconciliation rows.

## Phase 11 — vault, tasks, notes rollout

1. Take a backup and run `node packages/db/dist/migrate.js`; migration `0019` is additive (`vault_configs`, `vault_items`, `tasks`, `notes`).
2. Re-run `provision-app-role` (or verify default privileges) so the app role has DML on the new tables, no `DELETE` on vault/task/note rows, and no `UPDATE` on `vault_configs`.
3. Deploy and verify `/ready` and the new `/vault`, `/tasks`, `/notes` routes.
4. Vault encryption is entirely client-side. Do not add server-side key material, recovery keys, or plaintext storage.
5. Rollback: remove the routes or deploy the previous image. The database tables are additive; do not drop them.

## Finance module rollout (`0023`–`0025`)

The personal-finance module creates six tables. The migration conditionally grants `SELECT, INSERT, UPDATE, DELETE` on them to `nexter_app` when that role exists, because import rollback needs scoped deletes. After the first finance deployment:

1. Confirm the pre-deploy migration applied `0023`–`0025` (`Migrations applied` in the API logs).
2. If `nexter_app` was provisioned before this migration, re-run `db:provision-app` or verify the finance tables are accessible to the app role.
3. Smoke-check `GET /api/v1/finance/accounts` and `GET /api/v1/finance/summary` as the owner.
4. Do not run the Notion finance import until the owner has reviewed the preview counts and totals.

## UI-14 market quotes rollout (`0028`)

1. Take a verified encrypted backup and run `node packages/db/dist/migrate.js`; migration `0028` is additive (`market_quotes` one row per asset).
2. Re-run `db:provision-app` (or verify default privileges) so `nexter_app` has `SELECT/INSERT/UPDATE` on `market_quotes` and no `DELETE`. The migration also revokes DELETE, but the provisioning script is the authoritative check.
3. Deploy with `MARKET_QUOTES_ENABLED=true`. `MarketQuoteRefreshService` starts 3 seconds after boot and refreshes DEX quotes every 60 seconds; CoinGecko fallback refreshes every 10 minutes.
4. Verify `GET /ready`, then check the portfolio/dashboard prices and `market_quotes` rows (`source`, `fetched_at`, `changed_at`). XNY should be near the DexScreener price, not the old manual price.
5. Verify `nexter_app` cannot delete from `market_quotes`:
   `select has_table_privilege('nexter_app', 'market_quotes', 'DELETE');` must return `false`.
6. Rollback: redeploy the previous image. Setting `MARKET_QUOTES_ENABLED=false` only stops the refresher; `PricingService` still reads existing `market_quotes` rows. For a true manual-price fallback, take a backup and clear `market_quotes` (or revert the previous image). The table is additive and may remain.

## UI-16 multi-period quotes rollout (`0029`)

1. Take and restore-verify an encrypted backup; migration `0029` only adds nullable columns to `market_quotes`.
2. Deploy `main`; pre-deploy runs `node packages/db/dist/migrate.js`. Confirm the four columns exist and `nexter_app` still has SELECT/INSERT/UPDATE and no DELETE (table-level grants cover new columns).
3. Wait for two refresher ticks, then verify `GET /api/v1/portfolio/positions`, the token base, and `market_quotes` show non-null 7d/30d/1y/cap for CoinGecko-covered assets. DexScreener-only tokens may keep `—` for periods.
4. Verify the icon proxy returns `Cache-Control: public, max-age=86400, immutable` and a repeated browser request is served from cache.
5. Rollback: redeploy the previous image. The nullable columns are additive and may remain; no data rewrite is needed.

## UI-20 native chains and watchlist contracts (`0030`, `0031`)

1. Take and restore-verify an encrypted backup. `0030` adds nullable BSC/ETH contract metadata to `watchlist`; `0031` inserts `tron`/`solana` chains and native TRX/SOL assets if absent.
2. Deploy `main`; pre-deploy migrations run automatically. `AccountingBootstrapService` then creates `TRON wallet` and `Solana wallet` for existing users; if the chains are missing it skips these optional seeds.
3. Verify `/ready`, the new chains/assets, the wallet accounts, and CoinGecko quotes for TRX/SOL.
4. Record native holdings through `Операции → Новая операция → Корректировка` after selecting the matching wallet account.
5. Rollback: redeploy the previous image. Both migrations are additive; the new chains/assets/accounts may remain unused.

## UI-52 token charts and watchlist social links rollout (`0039`)

1. Take a targeted JSON backup of `watchlist` (all rows) and record its SHA-256. The migration is additive; the JSON backup is the rollback for the enrichment update.
2. Deploy `main`; pre-deploy runs `node packages/db/dist/migrate.js` and adds nullable `watchlist.telegram_url`/`discord_url`. Confirm `nexter_app` retains SELECT/INSERT/UPDATE and no DELETE (table-level grants cover new columns).
3. Run `node scripts/enrich-main-watchlist.mjs` (or the same file in the API container) with the owner `DATABASE_URL`. It matches by BSC contract address, updates only `thesis`/links/investors, and audits each row as `watchlist.enriched`. Use `--dry-run` first.
4. Verify `/ready`, the token-base chart, the main-list modal, and the green `Купить` state for the new allowlist entries. Charts depend on GeckoTerminal/CoinGecko and may be empty immediately after a token launch.
5. Rollback: redeploy the previous image and restore the watchlist rows from the JSON backup. The two nullable columns may remain; dropping them is optional and requires a maintenance window.
