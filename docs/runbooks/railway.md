---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-31
sources:
  - docs/archive/legacy/runbooks/railway.md
verifyWith:
  - railway.json
  - Dockerfile
  - packages/db/scripts/provision-app-role.mjs
---

# Railway deployment runbook

## Services

1. **Postgres** — Railway PostgreSQL 17, приватная сеть; включить PITR/бэкапы.
2. **api** — корень репозитория `/`, builder Dockerfile (`Dockerfile`), start `node apps/api/dist/main.js`,
   healthcheck `/ready`, config-as-code `railway.json`.
   API раздаёт SPA из `apps/web/dist`; отдельного web-сервиса и отдельного worker-сервиса нет.

## Service settings (api)

- Variables: `NODE_ENV=production`, `DATABASE_URL` (роль `nexter_app`), `MIGRATION_DATABASE_URL` (owner/DDL),
  `APP_URL=https://<domain>`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY` (32 байта base64 или 64 hex),
  `ENABLE_DOCS=false`, `TRUST_PROXY` (для Railway — `1` или точный CIDR; `true` в production запрещён),
  опционально `SENTRY_DSN`; feature flags/env по `docs/reference/OPERATIONS.md` (`HEALTH_ENABLED`, `FILES_QUOTA_BYTES` — int 1 MiB–10 GiB, default 512 MiB, T-041 production; swap/reconciler и т.д.).
- `WEB_DIST_PATH` уже задан в Dockerfile — не переопределять вручную.
- Watch patterns (railway.json): `apps/api/**`, `apps/web/**`, `packages/**`, `Dockerfile`, lock/workspace-файлы,
  `railway.json`. Frontend-only изменения требуют пересборки образа API (шаблоны отслеживают `apps/web/**`).
  Если dashboard watch paths переопределяют config-as-code, добавить те же пути в Railway → API → Settings → Source → Watch Paths.

## Production deployment (code → Railway)

1. Merge в `main` только после зелёного CI/QA; рабочее дерево чистое, без `design-preview/` и локальных артефактов.
2. Сделать и проверить restore-совместимость свежего шифрованного backup (см. ниже и `docs/runbooks/restore.md`).
3. Push в `origin/main` (`git push origin main`); Railway auto-build/deploy `@nexter/api` (Dockerfile собирает API + SPA).
4. Мониторить деплой: `npx --yes @railway/cli@5.89.2 status` / deployment list/logs; дождаться `SUCCESS` без crash loop.
5. Проверить production (read-only):
   - `GET /health` → 200 `status: ok` (для браузерного HTML `Accept: text/html` — 302 на `/health/nutrition`);
   - `GET /ready` → 200 `database: ok`;
   - `GET /ui-config.js` и `/theme.js` → 200 `Cache-Control: no-store`; `/ui-config.js` содержит только `__NEXTER_HEALTH_ENABLED__`
     (`HEALTH_ENABLED=false` → data-API 404 `HEALTH_DISABLED`), `/theme.js` — Signal/Signal Dark pre-paint;
   - `/login` содержит актуальные `assets/index-*.js|css`; ассеты отдаются 200 `immutable`;
   - deep links (`/login`, `/dashboard`, `/trading`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/import`, `/finance`, `/tasks`, `/notes`, `/secrets`, `/files`, `/settings/interface`, `/health/nutrition`) → 200 SPA (старые `/workspace*` отдают SPA-оболочку, но клиентский `RouteNotFound` → 404);
   - неавторизованные `/api/v1/settings`, `/api/v1/dashboard/summary` (и др. приватные) → 401;
   - при миграциях — подтвердить число применённых миграций/новые объекты и гранты `nexter_app`;
     для T-042 (production `c43381c`/`b2d57cbf`, 2026-12-31): `/login?nexter-design=signal-lab` → 200
     `data-design=signal-lab`, `.sl-auth` (`.fa-auth` нет), lazy signal-lab CSS/JS 200, маркеры `sl-auth`/`sl-auth--lock`/
     `sl-auth-logo`/`Шаг 1 из 2`/`Вход в Nexter`/`С возвращением`; `/login?nexter-design=signal` → `.fa-auth=1`/`.sl-auth=0`,
     lazy не грузятся; invalid → signal; deep links `/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`,
     `/files`, `/settings/*` → 200 SPA; неавторизованные `/api/v1/settings`, `/api/v1/files`, `/files/stats`,
     `/file-folders`, `/dashboard/summary`, `/health/status`, `/auth/me` → 401 `AUTH_REQUIRED`; ассеты byte-equal
     (`index-DSnyO0ay.js`/`index-CRUF1Z6Y.css`/lazy `index-BOm69giY.js`/`index-CI5HK2Z9.css`), `/login` body 575 Б;
     схема 69/88 без изменений (T-042 frontend-only); авторизованный production auth-flow (вход/2FA/recovery/app-lock)
     не проверялся без кредов (QA локально 16/16, web 113/564, e2e 38/68). T-041 (`8ad2230`/`feb5231c` + `9548afe3…`/`c192475`)
     — предыдущий релиз/rollback-цель, Railway `REMOVED`; `/api/v1/files`/`/api/v1/file-folders`/`/api/v1/files/stats` →
     401, `file_folders`, `files` v2 cols, `file_folders_unique_name`, гранты `nexter_app` — подтверждены ранее.
6. Записать deployment id, commit, bundle/хэши, backup evidence, проверки и rollback target в `docs/journal/2026-12.md` и `docs/state/CURRENT.md`.

## Encrypted pre-deploy backup (production)

Требует явного одобрения владельца на production-операцию. Railway CLI авторизован в `~/.railway/config.json`; SSH-алиасы `railway-postgres`/`nexter-api` — в `~/.ssh/config`.

1. Снять консистентный custom-format dump внутри Postgres-контейнера через Railway SSH (избегая медленного публичного туннеля) и сжать `xz`:
   `pg_dump --format=custom --no-owner --no-privileges --compress=0 | xz -9` → `/tmp/nexter.dump.xz`; зафиксировать SHA-256/размер.
2. Забрать chunks по SSH, проверить SHA-256, распаковать, проверить `pg_restore --list` (число объектов/TABLE DATA).
3. Зашифровать дамп AES-256-GCM (`NEXTER1 | IV | tag | ciphertext`) в `C:\Users\user\nexter-backups\nexter-<UTC>.dump.enc` с `BACKUP_ENCRYPTION_KEY` из Railway variables (ключ не печатать).
4. Проверить round-trip расшифровки/`pg_restore --list`; удалить plaintext-дамп и chunks локально/на сервере, оставить только `.enc`.
5. Записать имя файла, размеры, dump/encrypted SHA-256 и результат проверки в журнал/CURRENT.

## Troubleshooting деплоя

`The executable pnpm could not be found` — в образе только Node, а start command всё ещё `pnpm ...`:

1. Root Directory = `/` (не `apps/api`/`apps/web`).
2. Start command = `node apps/api/dist/main.js`.
3. Builder = корневой `Dockerfile`; отдельный `@nexter/web` сервис удалить.
4. Redeploy.

## Migrations and DB roles

- Pre-deploy: `node packages/db/dist/migrate.js` (требует `MIGRATION_DATABASE_URL` или `DATABASE_URL`;
  миграции из `packages/db/drizzle`). Не запускать миграции автоматически на каждом старте API.
- Две роли: **owner/migration** (владеет схемой, `MIGRATION_DATABASE_URL`) и **app** `nexter_app`
  (`DATABASE_URL`): без владения таблицами и без `CREATE` на `public`.
- Provisioning: `APP_DB_USER=nexter_app APP_DB_PASSWORD='<16+ chars>' DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm db:provision-app`
  (`--dry-run` показывает SQL с скрытым паролем). Скрипт выдаёт только DML/sequence grants и проверяет,
  что роль не superuser/createdb/createrole.
- Перед миграцией: encrypted backup → restore-проверка → миграция → `/ready`, схема, гранты → запись в журнал/state.
- Аддитивные миграции `0066_owner_ui_finance` (`trade_groups.hidden_at`, `finance_accounts.include_in_capital`),
  `0067_health_section` (5 health-таблиц + 5 колонок `habits`) и `0068_files_v2` (T-041 production `8ad2230`: `file_folders`,
  `files.folder_id/favorite/deleted_at`, гранты `nexter_app`, `NULLS NOT DISTINCT`) не переписывают существующие данные;
  откат кода не требует удаления новых объектов. `0068` применена в production 2026-12-31 pre-deploy (`Migrations applied`
  `00:49:42.021Z`; окно низкой нагрузки — `CREATE INDEX`/FK берут кратковременные блокировки), проверка `NULLS NOT DISTINCT`,
  колонок и грантов `nexter_app` выполнена read-only SQL (69 миграций/88 таблиц). Destructive-изменения — только с отдельным ADR,
  бэкапом и одобрением владельца.

## Backups

- Railway Postgres PITR (retention ≥ 1 час RPO).
- Ежедневный cron: `node packages/db/scripts/backup.mjs` (+ `BACKUP_ENCRYPTION_KEY`, `BACKUP_OUTPUT_DIR`),
  загрузка `.dump.enc` в Cloudflare R2 write-only токеном (30 daily / 12 monthly, lifecycle).
- `BACKUP_ENCRYPTION_KEY` хранится в Railway secrets и менеджере паролей владельца.
- Ежеквартально — restore drill по `docs/runbooks/restore.md`; CI выполняет drill и smoke бэкапа.
- Residual: фактическое расписание cron/PITR нужно подтверждать в Railway (см. `docs/state/CURRENT.md`).

## Rollback

- Аварийные рычаги: `SWAP_KILL_SWITCH=true`, `SWAP_EXECUTION_ENABLED=false`, `SWAP_ETHEREUM_EXECUTION_ENABLED=false`;
  дождаться завершения/учёта активных ордеров.
- UI: Signal-темы code-only (rollback = предыдущий deployment); для Health — `HEALTH_ENABLED=false`; для T-042
  немедленный fallback UI — Signal / `?nexter-design=signal` (Signal не тронут), схема 69/88 без изменений. Откат
  T-042 — redeploy образа T-041 / deployment `9548afe3-7f97-49ab-abc9-a59d6617991c` (`c192475`, `sha256:3bdf3f5f…`,
  Railway `REMOVED`) или `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`8ad2230`, `sha256:594cd6a0…`, `REMOVED`), либо
  `git revert` коммитов T-042. Для T-041 (если откатывать с T-042 на T-040) — redeploy образа T-040 / deployment
  `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e` (`9a732ba`, `sha256:c3aa3157…`, Railway `REMOVED`) или `git revert 8ad2230`;
  оговорка T-041: старый код показывает файлы корзины как активные, его `DELETE` — жёсткий; destructive drop не делать.
- Полный откат образа: redeploy предыдущего Railway deployment id (зафиксирован в `docs/state/CURRENT.md`/журнале).
- БД: при аддитивной миграции — forward fix/оставить новые объекты; restore/PITR — только при destructive-инциденте
  (`docs/runbooks/restore.md`). После отката: `/ready`, вход/2FA, ключевые страницы; сохранить логи и SHA неудачного деплоя.

## Railway CLI quick reference

```bash
npx --yes @railway/cli@5.89.2 status
npx --yes @railway/cli@5.89.2 list
npx --yes @railway/cli@5.89.2 logs
npx --yes @railway/cli@5.89.2 variable list --service @nexter/api --environment production --json
ssh -i ~/.ssh/id_ed25519 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null railway-postgres '<cmd>'
```

Не печатать `BACKUP_ENCRYPTION_KEY`, `DATABASE_URL` и другие секреты в логи/вывод/документы.

## Secret hygiene

- Секреты только в Railway Variables; не коммитить `.env`, токены, ключи, R2-креды.
- Ротация и инциденты — `docs/runbooks/security-incident.md`.
