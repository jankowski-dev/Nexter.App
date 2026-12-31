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
   (production T-041 `8ad2230`: 69 миграций, последняя `0068_files_v2`; до неё T-040 — 68 миграций, последняя
   `0067_health_section`). Для T-041 (выполнено 2026-12-31): свежий encrypted backup → restore-check → миграция
   `0068` до деплоя образа → проверить `file_folders`/колонки/`NULLS NOT DISTINCT`/гранты `nexter_app` → env
   `FILES_QUOTA_BYTES` при необходимости. Последний backup: `nexter-2026-12-31T00-41-05-774Z.dump.enc` (реальный
   restore в disposable БД PASS — 87 таблиц/68 миграций, orphans=0, dry-run миграции 0068 PASS: 69/88).
   Для T-042 (`in_review`, ветка `feat/T-042-auth-feather`, не production): deploy **фронтенд-only**, миграций/env
   нет (схема остаётся 69/88); перед merge — свежий encrypted backup, rollback target — текущий production T-041
   (`feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230`, `sha256:594cd6a0…`); после deploy smoke: Signal Lab `/login`
   (`.sl-auth*`, lazy signal-lab CSS/JS, `data-design=signal-lab`), Signal `/login` (`.fa-auth`, без `.sl-auth`),
   invalid design → Signal, deep links `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password` → 200 SPA,
   неавторизованные `/api/v1/auth/me` → 401; production-логин/2FA/lock — только при отдельном окне владельца.
3. Проверить `/ready`, `/health`, `/ui-config.js` (флаги), ключевые страницы (`/dashboard`, `/trading`, `/finance`, `/tasks`, `/notes`, `/secrets`, `/files`, `/settings`,
   `/health/nutrition` при `HEALTH_ENABLED=true`) и вход с 2FA. Для T-041 (production `8ad2230`/`feb5231c`): `/files` в Signal (старый UI) и Signal Lab (новый UI),
   `GET /api/v1/files/stats`, inline PDF-заголовки (`Content-Type`/`Content-Disposition`/CSP sandbox/`private, no-store`/`nosniff`/CORP),
   upload/download, 415 на html/svg, 413 при квоте; production smoke 2026-12-31 подтвердил `/health` 200, `/ready` 200,
   `/health` html → 302 `/health/nutrition`, маркеры Files V2 в бандле, `/login` signal-lab/signal/invalid, deep links
   `/files`/`/settings/*` → 200 SPA, неавторизованные files/file-folders/settings/dashboard/health/files-content → 401
   `AUTH_REQUIRED`, ассеты byte-equal локальной сборке HEAD (`index-Cp_iI7zZ.js` 2 044 338 Б, `index-CRUF1Z6Y.css`
   529 254 Б, lazy `index-DExjgb8B.js` 191 135 Б, `index-AXuTf1p7.css` 500 884 Б); авторизованный UI Files V2 и
   inline-заголовки под авторизацией на production не проверялись без кредов (QA локально 5/5 Playwright, API e2e 15 +
   migration 19).
4. Записать deployment id, миграцию, проверки и rollback в `docs/journal/YYYY-MM.md`; обновить `docs/state/CURRENT.md`
   (историю в `AGENTS.md` не писать).

## Rollback

- Сначала аварийные рычаги: `SWAP_KILL_SWITCH=true`, `SWAP_EXECUTION_ENABLED=false`, `SWAP_ETHEREUM_EXECUTION_ENABLED=false`;
  дождаться завершения/учёта активных ордеров BSC и Ethereum.
- БД: при аддитивной миграции — forward fix; restore/PITR только при destructive-инциденте (`docs/runbooks/restore.md`).
  Для T-041 (production `8ad2230`) откат — redeploy образа T-040 (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`,
  `sha256:c3aa3157…`, Railway `REMOVED`) или `git revert 8ad2230`; схема `0068` остаётся «спящей»; оговорка — старый
  список не фильтрует `deleted_at` (файлы корзины видны как активные), его `DELETE` жёсткий; UI fallback — Signal /
  `?nexter-design=signal`. Destructive drop не делать.
- Для T-042 (когда будет задеплоена, `in_review` на 2026-12-31): откат — redeploy образа T-041
  (`feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230`, `sha256:594cd6a0…`) или `git revert` коммитов T-042; схема не
  меняется (69/88), немедленный UI-fallback — Signal / `?nexter-design=signal` (Signal не тронут).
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
