> **ARCHIVED (2026-12-27): HISTORICAL, NOT CURRENT.** Документ перенесён из `docs/context/` (upstream-срез 2026-12-26) для истории; актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Runbook — commands, tests, backups, deploy, rollback

## 1. Local development

Use `npx pnpm@10.20.0` if pnpm is not global.

```bash
npx pnpm@10.20.0 install
npx pnpm@10.20.0 build                 # workspace packages + API + web
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 typecheck             # builds workspace packages first
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 build --filter @nexter/contracts   # after editing contracts, before API/web typecheck
```

Changed-path lint/format (root commands hit untracked `design-preview/`):

```bash
npx prettier --check $(git diff --name-only -- '*.ts' '*.tsx' '*.css' '*.js')
npx eslint $(git diff --name-only -- '*.ts' '*.tsx')
```

## 2. Playwright acceptance tests (local DB-backed)

Playwright tests skip unless `NEXTER_TEST_DB=1`; they truncate auth tables, so use the dedicated local `nexter_test` database. **Web assets are served from the production build — rebuild `@nexter/web` after any web/CSS change before running tests.**

```bash
NEXTER_TEST_DB=1 \
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/nexter_test \
SETUP_TOKEN=setup-token-0123456789abcdef0123456789abcdef \
AUTH_ENCRYPTION_KEY=000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f \
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/ui-v2-trading-overview.spec.ts
```

Useful specs: `ui-v2-trading-overview`, `ui-v2-stage1` (run standalone), `ui-v2-stage2`, `ui-v2-stage2b`, `ui-v2-remaining`, `ui-v2`, `phase5`, `mobile`, `manual-flows`, `studio-design`, `token-groups`, `dashboard-aquarium`. Optional `UI2_SHOTS_DIR=C:/path` makes UI specs save full-page screenshots for visual review.

## 3. Pre-deploy encrypted backup (production)

Requires owner approval for the production operation. Railway CLI must be linked to `@nexter/api` / `production`; SSH aliases `railway-postgres`, `nexter-api` in `~/.ssh/config`.

1. Take a consistent custom-format dump + xz inside the Postgres container over Railway SSH (avoids slow public tunnel):

```bash
ssh -i ~/.ssh/id_ed25519 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null railway-postgres \
  'set -e; rm -f /tmp/nexter.dump.xz /tmp/nexter-chunk-*; /usr/bin/pg_dump --format=custom --no-owner --no-privileges --compress=0 | /usr/bin/xz -9 > /tmp/nexter.dump.xz; /usr/bin/sha256sum /tmp/nexter.dump.xz; stat -c %s /tmp/nexter.dump.xz; /usr/bin/split -b 40000000 -d -a 2 /tmp/nexter.dump.xz /tmp/nexter-chunk-; stat -c "%s %n" /tmp/nexter-chunk-*'
```

2. Fetch chunk(s) with `ssh ... 'cat /tmp/nexter-chunk-XX' > local/chunk-XX`, verify each chunk/joined xz SHA-256, decompress `xz -dc dump.xz > nexter.dump`, verify dump SHA-256. In the 2026-12-19 run the xz was 29,422,716 bytes (single chunk), dump 119,503,538 bytes.
3. Verify structure with local `pg_restore`:

```bash
"/c/Program Files/PostgreSQL/18/bin/pg_restore.exe" --list nexter.dump > list.txt
wc -l list.txt; grep -c ' TABLE DATA ' list.txt
# 2026-12-19: 646 lines (631 objects), 94 TABLE DATA
```

4. Encrypt into `C:\Users\user\nexter-backups\nexter-<UTC timestamp>.dump.enc` via `node encrypt_backup.mjs <dump> <timestamp>` (writes AES-256-GCM `NEXTER1` payload using `BACKUP_ENCRYPTION_KEY` fetched from Railway variables; prints dump/encrypted SHA-256 and byte sizes).
5. Round-trip verify: `node verify_backup.mjs <enc> <dumpSha256> <tmpdir>` → `roundTrip: true`. Clean remote `/tmp/nexter-*` and delete plaintext local dump/chunks afterwards.
6. Record file name, sizes, hashes, `pg_restore` counts in `docs/context/changelog.md`, `docs/context/current-state.md`, `docs/decisions.md`, the relevant spec, and `AGENTS.md` current state.

## 4. Deploy to production (code commit → Railway)

1. Ensure branch is clean of untracked/unwanted files (never commit `design-preview/`). Commit code + pre-deploy docs to the worktree branch, push to `origin main` (`git push origin HEAD:main`); Railway auto-builds/deploys `@nexter/api` (Dockerfile builds API + web).
2. Monitor with Railway CLI (`npx --yes @railway/cli@5.89.2 status`, `list`, `logs` or `deployment` commands as needed); wait for deployment `SUCCESS`.
3. Verify production:
   - `curl -s https://nexter.up.railway.app/health` → `{"status":"ok"...}` and `/ready` → `{"status":"ready","database":"ok"...}`.
   - `/ui-config.js` → 200, `Cache-Control: no-store`, `window.__NEXTER_UI_V2_ENABLED__ = true;`.
   - Parse served bundle names from `GET /login` HTML (`assets/index-*.js` / `assets/index-*.css`), fetch both assets (200, immutable) and grep for new markers (e.g. `trading-section-layout`/`data-trading-content`, `ui2-token-buy`, `om-journal-modal`, `jop-tabs`, `ui2-remaining` markers, scope path tokens; CSS contains `--nx-primary`, `trading-finance`, `border-color:transparent`/`.ui2-token-buy`).
   - Check deep links return 200 with the SPA shell: `/login`, `/dashboard`, `/trading`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/import`, `/finance`, `/workspace/tasks`, `/settings/interface`.
   - Unauthenticated `GET /api/v1/settings` and `/api/v1/dashboard/summary` return 401.
   - Migration count remains unchanged (67 at 2026-12-20; verify via API/DB when a migration batch is involved).
4. Record deployment ID, commit, served bundle names, backup evidence and verification in docs (`changelog`, `current-state`, `decisions`, spec, `AGENTS.md`) and push a docs-only commit (Railway build usually `SKIPPED`).

## 5. Rollback

- **Instant UI rollback:** in `Настройки → Интерфейс` switch UI 2.0 off or pick any legacy theme (`Светлая`, `Тёмная`, `Студия`, `Финансовый`).
- **Server kill switch:** set `UI_V2_ENABLED=false` in Railway variables and restart/redeploy; forces legacy for everyone, keeps local choice. No rebuild needed for restart? (flag read at startup, so restart/redeploy required).
- **Full image rollback:** redeploy the previous Railway deployment ID recorded in `changelog.md` (current deployment 2026-12-20: `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48`, commit `959b9ac`; previous: `141be0c3-90cd-4fa2-8b64-3cf29b221137`, commit `09f1f22`; earlier `bc446939-a61a-4fec-800f-e35901dff9a6`, commit `73f5e8a`; `48cae2d7-c6ab-4751-bad0-b00d51ae113a`, commit `c19a299`). No schema/data rollback required (code-only batch, 67 migrations unchanged).
- **Database restore:** only for an unrelated DB incident; follow `docs/runbooks/restore.md` with the latest encrypted dump and `BACKUP_ENCRYPTION_KEY`.

## 6. Railway CLI quick reference

```bash
npx --yes @railway/cli@5.89.2 status
npx --yes @railway/cli@5.89.2 variable list --service @nexter/api --environment production --json
ssh -i ~/.ssh/id_ed25519 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null railway-postgres '<cmd>'
```

Do not print `BACKUP_ENCRYPTION_KEY` or other secrets to logs/output; helper scripts read variables directly.
