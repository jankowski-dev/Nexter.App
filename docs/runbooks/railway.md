---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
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
  опционально `SENTRY_DSN`.
- `WEB_DIST_PATH` уже задан в Dockerfile — не переопределять вручную.
- Watch patterns (railway.json): `apps/api/**`, `apps/web/**`, `packages/**`, `Dockerfile`, lock/workspace-файлы,
  `railway.json`. Frontend-only изменения требуют пересборки образа API (шаблоны отслеживают `apps/web/**`).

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

## Backups

- Railway Postgres PITR (retention ≥ 1 час RPO).
- Ежедневный cron: `node packages/db/scripts/backup.mjs` (+ `BACKUP_ENCRYPTION_KEY`, `BACKUP_OUTPUT_DIR`),
  загрузка `.dump.enc` в Cloudflare R2 write-only токеном (30 daily / 12 monthly, lifecycle).
- `BACKUP_ENCRYPTION_KEY` хранится в Railway secrets и менеджере паролей владельца.
- Ежеквартально — restore drill по `docs/runbooks/restore.md`; CI выполняет drill и smoke бэкапа.
- Residual: фактическое расписание cron/PITR нужно подтверждать в Railway (см. `docs/state/CURRENT.md`).

## Secret hygiene

- Секреты только в Railway Variables; не коммитить `.env`, токены, ключи, R2-креды.
- Ротация и инциденты — `docs/runbooks/security-incident.md`.
