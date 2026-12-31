# apps/api — локальная инструкция для агентов

NestJS 11 + Fastify API. Единственная точка записи в PostgreSQL; в production также раздаёт собранный SPA из `apps/web/dist`. Контракты — `@nexter/contracts` (Zod), БД — Drizzle (`@nexter/db`).

## Карта

```text
src/main.ts              bootstrap: Sentry, Fastify, helmet/CSP, rate-limit, body limits, Swagger (dev/test), /ui-config.js + /theme.js (no-store), статика SPA
src/app.module.ts        подключение доменных модулей (23 напрямую; market-data — через watchlist) + глобальный NoStoreInterceptor
src/modules/             доменные модули (24 каталога: контроллеры + сервисы + фоновые сервисы; health — /health,/ready; health-data — /api/v1/health/*; files — Files V2)
src/shared/              audit, db, config/env, errors, http, logging, security
test/                    DB-backed e2e (*.e2e.spec.ts; 36 файлов, включая files-v2*.e2e.spec.ts), защищены NEXTER_TEST_DB=1 и проверкой локальной test-БД
```

Ключевые модули (`src/modules/`): `accounting` (ledger, FIFO, портфель, дашборд, отчёты/статистика, capital alerts, dust-policy), `auth`, `swap` (Kyber-клиент, calldata/allowlist-валидация, tracker, reconciler, repair, gas-limit), `reconciliation` (indexer), `market-data`, `watchlist`, `pending-orders`, `trading-bots`, `sandbox` (Sandbox V2 API), `finance` (счета/капитал-аккаунты/статистика), `tasks`, `notes`, `habits`, `vault`, `files` (Files V2, ADR 0118, T-041 production `8ad2230`/`feb5231c`: папки `/api/v1/file-folders`, список/статистика/корзина/избранное/квота/inline, strict-аудит; старые API совместимы; миграция `0068` применена — 69/88), `imports`, `notifications`, `audio-notes`, `ai`, `settings`, `system`, `audit`, `health` (liveness/readiness), `health-data` (Health-раздел, ADR 0114: статус, профиль, привычки, замеры, питание, тренировки, статистика; `HealthEnabledGuard` → 404 `HEALTH_DISABLED` при `HEALTH_ENABLED=false`).

После merge 2026-12-27 сохранены фасады + доменные подмодули (публичные API/DI/контракты 1:1): `swap/swap-service/*` + `swap/swap-tracking/*`, `imports/notion-import.*`, `accounting/ledger.*` + `ledger.dust.ts` + `dust-policy.ts`, `finance/finance.*` + `finance-statistics.ts`, `trading-bots/trading-bots.*`, `watchlist/watchlist.*`, `auth/auth.*`; `reports.controller`/`statistics.service` — `/reports` и `/reports/statistics`; `finance.controller` — `/finance/statistics`, `/dashboard-accounts`, `/credits/drawdown`; `trade-groups.controller` — `PATCH /trade-groups/visibility`; `portfolio.controller` — `/portfolio/token-summaries` (`data` + `hidden`). Фактическая раскладка — `docs/reference/ARCHITECTURE.md` §2.1.

## Правила слоёв

- Controller только валидирует вход Zod-схемами из `@nexter/contracts` и вызывает сервис; бизнес-логика/транзакции — в сервисах; Drizzle используется напрямую (без репозиториев).
- Мутации пишут аудит через `AuditService` в той же транзакции; критические пути — `strict: true` (включая Health `health.*`). `audit_log` append-only (триггер).
- Деньги — только `numeric`/decimal-строки; не используй JS float. Доменные инварианты — `AGENTS.md`, `docs/agent/PITFALLS.md`, `docs/reference/ARCHITECTURE.md`.
- Схема/миграции — `packages/db` (16 доменных файлов, 88 таблиц, 69 миграций — production T-042 `c43381c` и исходники; последняя `0068_files_v2`); изменения схемы требуют ADR; помни про гранты `nexter_app` для новых таблиц/колонок (Health: `health_profiles`/`health_meal_plan_entries`/`health_workout_days` без DELETE, `health_habit_logs` без UPDATE, `habits` без DELETE; Files V2: `file_folders` — SELECT/INSERT/UPDATE/DELETE, `files` — DELETE/INSERT/SELECT/UPDATE, `NULLS NOT DISTINCT` в `file_folders_unique_name` дописан в SQL вручную; в production подтверждено read-only SQL). Health-объекты не дропать без ADR/бэкапа; `0068_files_v2` additive, destructive drop не делать.
- Фоновые задачи — интервальные сервисы в процессе API под `pg_try_advisory_lock` (котировки, индексер, swap tracker/reconciler/repair, pending-orders, боты, capital alerts, снапшоты, sandbox replay worker thread). Отдельного worker-процесса нет — не создавай его без ADR.
- Секреты только из env; логирование через pino с redaction; не логируй тела заметок, ciphertext vault, OTP, ключи, персональные данные.
- Security-гейты свопов (allowlist, calldata, minOut, price impact, gas, step-up TOTP, kill switch, per-chain flags) обязательны и повторяются на сервере; изменения — только с ревью `platform-security`. `KyberSwapClient.buildRoute` — `enableGasEstimation: false` (ADR 0112), первый ERC-20 sell → `APPROVAL_REQUIRED`.
- Health: только owner-scoped данные, strict audit, привычки soft-archive; `GET /api/v1/health/status` доступен при любом флаге (auth), data-роуты — под `HealthEnabledGuard`; демо-данных/контент-таблиц нет (каталог — `health-data/health-content.ts`). `HEALTH_ENABLED` (default false) отдаётся через `/ui-config.js` (`no-store`, только `__NEXTER_HEALTH_ENABLED__`); `/theme.js` — `no-store`.
- Files V2 (ADR 0118, T-041; сейчас T-042 `c43381c`/`b2d57cbf`): `FILES_QUOTA_BYTES` (env, int 1 МиБ–10 ГиБ, default 512 МиБ, пустое → default); `totalBytes`/квота включают корзину, проверка+вставка в транзакции под `pg_advisory_xact_lock(hashtext('files_quota:'||user_id))`, `413 FILES_QUOTA_EXCEEDED` с `details {usedBytes, quotaBytes, fileBytes}`; лимит файла 10 MiB (body 15 MiB); inline `GET /files/:id/content?disposition=inline` только по allowlist MIME+расширение (канонический `Content-Type`, `nosniff`, `private, no-store`, `CSP default-src 'none'; sandbox`, `CORP same-origin`), html/svg/xml/js/css → `415 FILE_INLINE_FORBIDDEN`; без `disposition` — прежний attachment. Папки: глубина ≤10, циклы/self запрещены, удаление переносит прямые файлы/подпапки в корень (`{movedFiles, movedFolders}`), корзины у папок нет. Все мутации — `db.transaction` + `audit.log(..., { executor: tx, strict: true })`, без `data_url`; owner scope/CSRF сохраняются. Не ослаблять allowlist/заголовки/квоту.
- `GET /health` вне `/api/v1` — liveness JSON, для `Accept: text/html` → `302 /health/nutrition`; `GET /ready` — БД.

## Проверки и тесты

```bash
npx pnpm@10.20.0 --filter @nexter/api test          # unit + e2e (e2e пропускаются без NEXTER_TEST_DB=1)
npx pnpm@10.20.0 --filter @nexter/api typecheck
npx pnpm@10.20.0 lint
```

- Unit-тесты — `src/**/*.spec.ts` (85 файлов; QA полный прогон T-041 — 90 файлов / 517 тестов passed, 32 skipped); e2e — `test/*.e2e.spec.ts` (36 файлов, включая `health-data.e2e.spec.ts`, `health-disabled.e2e.spec.ts`, `tasks-list.e2e.spec.ts`, `files.e2e.spec.ts`, `files-v2.e2e.spec.ts`, `files-v2-storage.e2e.spec.ts`, `files-v2-prod-headers.e2e.spec.ts`). Для DB-тестов нужны `NEXTER_TEST_DB=1`, `DATABASE_URL` (localhost, имя БД содержит `test`), `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`. Файловые e2e используют `test/helpers/files-v2.ts`; при truncate добавляй `file_folders`.
- Глобальный setup отказывается работать с не-тестовой БД; никогда не запускай destructive-тесты на базе с реальными данными.
- После изменения `packages/contracts` собери пакет (`pnpm build:packages` или `--filter @nexter/contracts build`) перед typecheck.
- Полный `swap.e2e.spec.ts` имеет pre-existing upstream-падение (`links a swap to selected close groups`, порядок `closeGroupIds`); targeted-тесты проходят — не ослаблять acceptance-тесты.
- T-041 QA (production `8ad2230`): contracts 13/88, db 3/4, API unit files 6/66, полный API unit 90/517 (+32 skipped), API e2e files 4 файла/15 тестов + migration 19, `typecheck`/`build` PASS; production deploy `feb5231c…` SUCCESS, миграция `0068` (69/88) подтверждена read-only SQL, smoke PASS. Полный root `typecheck`/`build`/`test` не перезапускался — requires verification; перед релизом — зелёные `test`/`lint`/`typecheck`.

## Границы для агентов

- `backend-engineer`: `apps/api/**`, `packages/**`, плюс `docs/state/**`, `docs/journal/**`.
- `platform-security`: CI/скрипты/эксплуатационные доки; обязательное ревью для swap/auth/vault/import/bot/sandbox/health.
- Документы: актуальное состояние — `docs/state/CURRENT.md`; история — `docs/journal/YYYY-MM.md`; ADR — `docs/adr/`; правила команды — `agents/PROTOCOL.md`.

## Границы модулей (ESLint, T-019)

- Межмодульные импорты (`apps/api/src/modules/<a>` → `modules/<b>`) — только через публичную поверхность другого модуля: `*.module.ts` (DI-модули), `*.service.ts` (публичные сервисы), `*.types.ts` (типы/контракты), плюс публичные auth-декораторы/типы (`auth/current-auth.decorator.ts`, `auth/public.decorator.ts`, `auth/auth.types.ts`).
- Импорт внутренних файлов другого модуля (`swap-allowlists`, `token-registry`, `report-period`, `*.client`, `auth.constants` и т.п.) — ошибка lint; существующие 11 рёбер — baseline `API_INTERNAL_CROSS_IMPORT_BASELINE` в `eslint.config.mjs` (новые запрещены). Общий код — `apps/api/src/shared/`; контракты — `@nexter/contracts`.
- `packages/sandbox-core` изолирован: не импортирует `apps/*`, AI, `trading-bots` (правило lint + `sandbox-isolation.spec.ts`).
- Импорт удалённых/запрещённых модулей (`ai-trading`, `trading-bots/backtest`, `bot-backtest`, legacy `backtest-panel`/`backtest-chart`) — ошибка lint (ADR 0090/0098).
- Файлы >600 строк — предупреждение `max-lines`; существующие крупные файлы зафиксированы в `FILE_SIZE_BASELINE` (69 записей; не расти; при превышении — разбивать).
- Проверка: `npx pnpm@10.20.0 lint` (запускает `eslint .` и self-test `scripts/lint/boundaries-selftest.mjs`, 20 проверок; baseline `90/14/1/69`). Описание — `docs/reference/ARCHITECTURE.md` §14.
