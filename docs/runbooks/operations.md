---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-31
sources:
  - docs/archive/legacy/runbooks/operations.md
verifyWith:
  - .github/workflows/ci.yml
  - railway.json
  - docs/reference/OPERATIONS.md
---

# Operations Runbook

## Daily

- `GET /health` (JSON; браузерный HTML → 302 `/health/nutrition`) и `GET /ready` → 200; Railway deployment `SUCCESS`, без crash loop.
- `/ui-config.js` и `/theme.js` — 200 `no-store`; `/ui-config.js` содержит только `__NEXTER_HEALTH_ENABLED__`, `theme.js` выставляет Signal/Signal Dark до отрисовки.
- Sentry: новые 5xx/auth-аномалии; логи API: `auth.rate_limited`, `HEALTH_*`, ошибки импорта, 5xx.
- Подтвердить свежий ежедневный шифрованный бэкап в R2 (размер/дата правдоподобны).
- `/settings/data-quality`: без всплесков `negative_balances`, `unverified_assets`, `missing_gas`.
- Свопы: нет `CONFIRMED` без `accounting_transaction_id` и `SWAP_ACCOUNTING_*` старше 10 минут.
- Если `SANDBOX_ENABLED=true`: нет зависших `running` replay; отчёт `Q_#1` читается, хеши не изменились.

## Weekly

- Проверить `/settings/audit` на неожиданные мутации/сессии.
- `pnpm audit --prod --audit-level=high`; проверить headroom Postgres (диск/соединения).
- Убедиться, что запись restore-drill актуальна (минимум ежеквартально).

## Deploy checklist

1. Merge в `main` только после зелёного CI.
2. Railway деплоит `@nexter/api`; pre-deploy запускает `node packages/db/dist/migrate.js` под owner-ролью
   (ветка T-041 `in_review`: 69 миграций, последняя `0068_files_v2`; production T-040 — 68 миграций, последняя
   `0067_health_section`). Для T-041: свежий encrypted backup → restore-check → миграция `0068` до деплоя образа →
   проверить `file_folders`/колонки/`NULLS NOT DISTINCT`/гранты `nexter_app` → env `FILES_QUOTA_BYTES` при необходимости.
3. Проверить `/ready`, `/health`, `/ui-config.js` (флаги), ключевые страницы (`/dashboard`, `/trading`, `/finance`, `/tasks`, `/notes`, `/secrets`, `/files`, `/settings`,
   `/health/nutrition` при `HEALTH_ENABLED=true`) и вход с 2FA. Для T-041: `/files` в Signal (старый UI) и Signal Lab (новый UI),
   `GET /api/v1/files/stats`, inline PDF-заголовки (`Content-Type`/`Content-Disposition`/CSP sandbox/`private, no-store`/`nosniff`/CORP),
   upload/download, 415 на html/svg, 413 при квоте.
4. Записать deployment id, миграцию, проверки и rollback в `docs/journal/YYYY-MM.md`; обновить `docs/state/CURRENT.md`
   (историю в `AGENTS.md` не писать).

## Rollback

- Сначала аварийные рычаги: `SWAP_KILL_SWITCH=true`, `SWAP_EXECUTION_ENABLED=false`, `SWAP_ETHEREUM_EXECUTION_ENABLED=false`;
  дождаться завершения/учёта активных ордеров BSC и Ethereum.
- БД: при аддитивной миграции — forward fix; restore/PITR только при destructive-инциденте (`docs/runbooks/restore.md`).
  Для T-041 (`in_review`) откат образа на T-040 оставляет схему `0068` «спящей»; оговорка — старый список не фильтрует
  `deleted_at` (файлы корзины видны как активные), его `DELETE` жёсткий; UI fallback — `?nexter-design=signal`. Destructive drop не делать.
- После отката: `/ready`, вход, проверить ключевые данные; сохранить логи и SHA неудачного деплоя.

## Monitoring

- Health: `/health` (liveness; HTML → 302 `/health/nutrition`), `/ready` (readiness + DB); `/ui-config.js`/`/theme.js` — `no-store`.
- Логи pino JSON; query-строки/секреты редактируются. Sentry опционален, события чистятся `@nexter/contracts`.
- Внутренние экраны: `/settings/audit`, `/settings/data-quality`, `/settings/system-status`.
- Сторонняя аналитика/трекеры запрещены. Метрик/алертов на 5xx и свежесть данных пока нет — residual в `CURRENT.md`.

## Rate limits and locks

- In-memory edge limiter: auth 10/мин, mutations 60/мин, reads 300/мин на IP (в тестах auth 100/мин).
- DB-backed auth throttle: login 10/15мин на IP+email; 2FA/recovery 5/5мин; смена пароля 5/15мин; setup 5/15мин.
- 429 ожидаем при брутфорсе; проверить `auth.rate_limited` в `audit_log`; не чистить `rate_limits` без записи причины.
- При нескольких репликах edge-лимит не распределён (нужен общий стор).

## Performance budgets

- Dashboard summary/allocation/P&L/equity: < 1000 ms; trade-group/transaction списки: < 500 ms;
  import preview 431 ордер: < 5000 ms; export trade-groups CSV: < 5000 ms.

## Dependency and secret hygiene

- CI: gitleaks по истории, `pnpm audit --prod --audit-level=high`, format/lint/typecheck/tests/build, restore-drill, smoke бэкапа.
- Новые зависимости — с проверкой лицензии, поддержки и транзитивного следа; секреты — только в env/Railway.
