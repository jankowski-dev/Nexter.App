---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-29
sources:
  - docs/archive/legacy/runbooks/clean-cutover.md
verifyWith:
  - docs/adr/0014-clean-cutover.md
  - docs/runbooks/reconciliation.md
---

# Clean cutover runbook (ADR 0014)

> Специальная, редко выполняемая процедура перехода на чистый ledger с реальными custody-остатками.
> Только по явному решению и одобрению владельца; не автоматизируется агентом против production.

## Goal

Начать go-forward приложение с пустым ledger, явным custody и opening balances по фактическим остаткам.

## Preconditions

- Текущий production здоров (`/ready`), есть свежий encrypted backup и PASS restore-check на целевой версии PostgreSQL.
- Владелец передал cutover timestamp (UTC), список реальных custody-адресов по сетям и opening quantity/market value
  по каждому активу/кошельку.
- `BACKUP_ENCRYPTION_KEY` вне репозитория; PITR/ежедневный cron настроены (residual проверять до go-live).
- Legacy import UI остаётся доступным, но для нового ledger не используется.

## 1. Freeze and record timestamp

1. `SWAP_KILL_SWITCH=true`, дождаться терминального статуса in-flight свопов.
2. Остановить API или включить maintenance, чтобы исключить новые записи ledger.
3. Зафиксировать cutover timestamp UTC в release-записи и в reason каждого opening-balance adjustment.

## 2. Backup and verify legacy DB

1. Снять custom-format dump owner/migration-ролью; зашифровать `packages/db/scripts/backup.mjs`,
   записать plaintext/encrypted SHA-256.
2. Восстановить в scratch-БД, сверить counts/sums/orphan checks из `docs/runbooks/restore.md`.
3. Удалить scratch только после PASS; encrypted dump хранить вне репозитория, старую БД не удалять.

## 3. Create go-forward database

1. Создать пустую БД (например, `nexter_go_live`).
2. Применить миграции под owner/migration ролью (`node packages/db/dist/migrate.js`).
3. Provision `nexter_app` (`pnpm db:provision-app`).
4. Переключить API: `DATABASE_URL` — `nexter_app` на новой БД, `MIGRATION_DATABASE_URL` — owner URL.
5. Задеплоить API, проверить `/health` и `/ready`.

## 4. Bootstrap owner

1. Открыть `/setup` с production `SETUP_TOKEN`.
2. Создать владельца, сохранить recovery-коды, включить TOTP.
3. Legacy Notion-данные не импортировать; проверить `/api/v1/auth/me`, вход и 2FA.

## 5. Custody and opening balances

1. Добавить реальные custody-адреса по сетям через `POST /api/v1/reconciliation/addresses` (BSC/Ethereum);
   exchange/custody адреса — только если реально watched.
2. По каждому активу/кошельку ввести одну `adjustment`-транзакцию (opening quantity по рынку на cutover timestamp);
   reason содержит timestamp/кошелёк/источник.
3. Cash equivalents можно провести `deposit` вместо `adjustment` — только если владелец предпочитает такой вид;
   итоговый баланс должен совпасть с custody quantity.
4. Не выдумывать исторический cost basis/налоговую базу/USD газ: opening market value = новая база.
5. Нет надёжной цены — остановиться и спросить владельца; не угадывать.

## 6. Reconcile

1. `POST /api/v1/reconciliation/run` для `bsc` и `ethereum`; изучить `GET /api/v1/reconciliation/runs/:id`.
2. Каждый non-zero balance должен быть `MATCH` или документированным исключением владельца
   (exchange, другая сеть, неподдерживаемый токен). Zero-balance unsupported активы несущественны.
3. Записать run ID, timestamp и исключения в release-запись.
4. Расхождение — исправить адреса/opening balances и перезапустить; ledger вслепую не править.

## 7. Verify application

- `/health`, `/ready` 200 (`database: "ok"`); dashboard показывает ожидаемые cash/positions/equity и пустой месячный P&L.
- Проверить Dashboard, Trading (Обзор/Токены/Ордера/Журнал/Роботы/Песочница), Finance, Tasks/Notes/Secrets/Files, Settings
  без ошибок консоли.
- Проверить тестовый quote (без исполнения) и состояние kill switch.
- Зафиксировать итог в `docs/journal/YYYY-MM.md` и `docs/state/CURRENT.md`.
