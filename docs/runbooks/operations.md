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
   (production T-042 `c43381c`: 69 миграций, последняя `0068_files_v2`; T-042 frontend-only — миграций не
   добавляет; до T-041/T-040 — 68 миграций, последняя `0067_health_section`). T-042 (выполнено 2026-12-31):
   свежий encrypted backup `Backups/prod/dumps/nexter-2026-12-31T04-15-08-956Z.dump.enc` → restore-check PASS
   (88 таблиц/69 миграций, users=1, files=3, transactions=987, audit_log=14374, file_folders=0, orphans=0) →
   rollback target T-041 (`9548afe3-7f97-49ab-abc9-a59d6617991c`/`c192475` и `feb5231c-36f8-437f-a55c-d0e1b36647b3`/
   `8ad2230`, `sha256:3bdf…`/`sha256:594c…`) → fast-forward `c192475 → c43381c` → deploy `b2d57cbf-035e-4734-97a6-c74e0217236c`
   `SUCCESS` (commit `c43381c`, image `sha256:f40795fe…`, `Migrations applied` без новых миграций, app start
   `04:23:11Z`, `/ready` succeeded) → smoke PASS. Production schema без изменений: migrations 69, public tables 88,
   `files` v2 cols 3, `file_folders_unique_name` есть, files=3. Для T-042 smoke/rollback — см. Rollback ниже;
   production-логин/2FA/recovery/app-lock — только при отдельном окне владельца (покрыто локальным e2e).
3. Проверить `/ready`, `/health`, `/ui-config.js` (флаги), ключевые страницы (`/dashboard`, `/trading`, `/finance`, `/tasks`, `/notes`, `/secrets`, `/files`, `/settings`,
   `/health/nutrition` при `HEALTH_ENABLED=true`) и вход с 2FA. Для T-042 (production `c43381c`/`b2d57cbf`, 2026-12-31):
   `/login?nexter-design=signal-lab` → 200 `data-design=signal-lab`, `.sl-auth` (`.fa-auth` нет), «Шаг 1 из 2», lazy
   signal-lab CSS/JS 200, 0 pageErrors/failed requests; `/login?nexter-design=signal` → 200 `signal`, `.fa-auth=1`/
   `.sl-auth=0`, lazy не грузятся; invalid → signal; deep links `/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`,
   `/reset-password`, `/files`, `/settings/*` → 200 SPA; неавторизованные `/api/v1/settings`, `/api/v1/files`,
   `/files/stats`, `/file-folders`, `/dashboard/summary`, `/health/status`, `/auth/me` → 401 `AUTH_REQUIRED`; маркеры
   `sl-auth` (137 JS/334 CSS), `sl-auth--lock`, `sl-auth-logo`, `Вход в Nexter`, `С возвращением`, `Nexter · заблокировано`
   в lazy бандле; ассеты byte-equal (`index-DSnyO0ay.js` 2 045 009 Б, `index-CRUF1Z6Y.css` 529 254 Б, lazy
   `index-BOm69giY.js` 220 625 Б, `index-CI5HK2Z9.css` 524 167 Б), `/login` body 575 Б, `/theme.js` 4 889 Б,
   `/ui-config.js` 41 Б `__NEXTER_HEALTH_ENABLED__=true`; `/ui-config.js`/`/theme.js` no-store без утечек. Smoke PASS
   2026-12-31 (Playwright 3/3); авторизованный production auth-flow (вход/2FA/recovery/app-lock) на production не
   проверялся без кредов (QA локально: `auth-v2*` 16/16, web 113/564, e2e 38/68). T-041 (`8ad2230`/`feb5231c`) —
   предыдущий релиз/rollback-цель, Railway `REMOVED`; его smoke (Files V2, 35/58, ассеты `index-Cp_iI7zZ.js`/
   `index-DExjgb8B.js`/`index-AXuTf1p7.css`) — история в `docs/journal/2026-12.md`.
4. Записать deployment id, миграцию, проверки и rollback в `docs/journal/YYYY-MM.md`; обновить `docs/state/CURRENT.md`
   (историю в `AGENTS.md` не писать).

## Rollback

- Сначала аварийные рычаги: `SWAP_KILL_SWITCH=true`, `SWAP_EXECUTION_ENABLED=false`, `SWAP_ETHEREUM_EXECUTION_ENABLED=false`;
  дождаться завершения/учёта активных ордеров BSC и Ethereum.
- БД: при аддитивной миграции — forward fix; restore/PITR только при destructive-инциденте (`docs/runbooks/restore.md`).
  Для T-042 (production `c43381c`/`b2d57cbf`): откат — redeploy образа T-041 (`9548afe3-7f97-49ab-abc9-a59d6617991c`/
  `c192475`, `sha256:3bdf3f5f…` или `feb5231c-36f8-437f-a55c-d0e1b36647b3`/`8ad2230`, `sha256:594cd6a0…`; оба
  Railway `REMOVED`) или `git revert` коммитов T-042; схема не меняется (69/88), немедленный UI-fallback — Signal /
  `?nexter-design=signal` (Signal не тронут).
  Для T-041 (если откатывать с T-042 на T-040, `8ad2230`) откат — redeploy образа T-040
  (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`, `sha256:c3aa3157…`, Railway `REMOVED`) или `git revert 8ad2230`;
  схема `0068` остаётся «спящей»; оговорка — старый список не фильтрует `deleted_at` (файлы корзины видны как
  активные), его `DELETE` жёсткий; UI fallback — Signal / `?nexter-design=signal`. Destructive drop не делать.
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
