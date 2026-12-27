# apps/api — локальная инструкция для агентов

NestJS 11 + Fastify API. Единственная точка записи в PostgreSQL; в production также раздаёт собранный SPA из `apps/web/dist`. Контракты — `@nexter/contracts` (Zod), БД — Drizzle (`@nexter/db`).

## Карта

```text
src/main.ts              bootstrap: Sentry, Fastify, helmet/CSP, rate-limit, body limits, Swagger (dev/test), /ui-config.js + /theme.js (no-store), статика SPA
src/app.module.ts        подключение доменных модулей (23 напрямую; market-data — через watchlist) + глобальный NoStoreInterceptor
src/modules/             доменные модули (24 каталога: контроллеры + сервисы + фоновые сервисы; health — /health,/ready; health-data — /api/v1/health/*)
src/shared/              audit, db, config/env, errors, http, logging, security
test/                    DB-backed e2e (*.e2e.spec.ts; 33 файла), защищены NEXTER_TEST_DB=1 и проверкой локальной test-БД
```

Ключевые модули (`src/modules/`): `accounting` (ledger, FIFO, портфель, дашборд, отчёты/статистика, capital alerts, dust-policy), `auth`, `swap` (Kyber-клиент, calldata/allowlist-валидация, tracker, reconciler, repair, gas-limit), `reconciliation` (indexer), `market-data`, `watchlist`, `pending-orders`, `trading-bots`, `sandbox` (Sandbox V2 API), `finance` (счета/капитал-аккаунты/статистика), `tasks`, `notes`, `habits`, `vault`, `files`, `imports`, `notifications`, `audio-notes`, `ai`, `settings`, `system`, `audit`, `health` (liveness/readiness), `health-data` (Health-раздел, ADR 0114: статус, профиль, привычки, замеры, питание, тренировки, статистика; `HealthEnabledGuard` → 404 `HEALTH_DISABLED` при `HEALTH_ENABLED=false`).

После merge 2026-12-27 сохранены фасады + доменные подмодули (публичные API/DI/контракты 1:1): `swap/swap-service/*` + `swap/swap-tracking/*`, `imports/notion-import.*`, `accounting/ledger.*` + `ledger.dust.ts` + `dust-policy.ts`, `finance/finance.*` + `finance-statistics.ts`, `trading-bots/trading-bots.*`, `watchlist/watchlist.*`, `auth/auth.*`; `reports.controller`/`statistics.service` — `/reports` и `/reports/statistics`; `finance.controller` — `/finance/statistics`, `/dashboard-accounts`, `/credits/drawdown`; `trade-groups.controller` — `PATCH /trade-groups/visibility`; `portfolio.controller` — `/portfolio/token-summaries` (`data` + `hidden`). Фактическая раскладка — `docs/reference/ARCHITECTURE.md` §2.1.

## Правила слоёв

- Controller только валидирует вход Zod-схемами из `@nexter/contracts` и вызывает сервис; бизнес-логика/транзакции — в сервисах; Drizzle используется напрямую (без репозиториев).
- Мутации пишут аудит через `AuditService` в той же транзакции; критические пути — `strict: true` (включая Health `health.*`). `audit_log` append-only (триггер).
- Деньги — только `numeric`/decimal-строки; не используй JS float. Доменные инварианты — `AGENTS.md`, `docs/agent/PITFALLS.md`, `docs/reference/ARCHITECTURE.md`.
- Схема/миграции — `packages/db` (16 доменных файлов, 87 таблиц, 68 миграций; последняя `0067_health_section`); изменения схемы требуют ADR; помни про гранты `nexter_app` для новых таблиц/колонок (Health: `health_profiles`/`health_meal_plan_entries`/`health_workout_days` без DELETE, `health_habit_logs` без UPDATE, `habits` без DELETE). Health-объекты не дропать без ADR/бэкапа.
- Фоновые задачи — интервальные сервисы в процессе API под `pg_try_advisory_lock` (котировки, индексер, swap tracker/reconciler/repair, pending-orders, боты, capital alerts, снапшоты, sandbox replay worker thread). Отдельного worker-процесса нет — не создавай его без ADR.
- Секреты только из env; логирование через pino с redaction; не логируй тела заметок, ciphertext vault, OTP, ключи, персональные данные.
- Security-гейты свопов (allowlist, calldata, minOut, price impact, gas, step-up TOTP, kill switch, per-chain flags) обязательны и повторяются на сервере; изменения — только с ревью `platform-security`. `KyberSwapClient.buildRoute` — `enableGasEstimation: false` (ADR 0112), первый ERC-20 sell → `APPROVAL_REQUIRED`.
- Health: только owner-scoped данные, strict audit, привычки soft-archive; `GET /api/v1/health/status` доступен при любом флаге (auth), data-роуты — под `HealthEnabledGuard`; демо-данных/контент-таблиц нет (каталог — `health-data/health-content.ts`). `UI_V2_ENABLED` (default true, kill switch Studio) и `HEALTH_ENABLED` (default false) отдаются через `/ui-config.js` (`no-store`); `/theme.js` — `no-store`.
- `GET /health` вне `/api/v1` — liveness JSON, для `Accept: text/html` → `302 /health/nutrition`; `GET /ready` — БД.

## Проверки и тесты

```bash
npx pnpm@10.20.0 --filter @nexter/api test          # unit + e2e (e2e пропускаются без NEXTER_TEST_DB=1)
npx pnpm@10.20.0 --filter @nexter/api typecheck
npx pnpm@10.20.0 lint
```

- Unit-тесты — `src/**/*.spec.ts` (79 файлов); e2e — `test/*.e2e.spec.ts` (33 файла, включая `health-data.e2e.spec.ts`, `health-disabled.e2e.spec.ts`, `tasks-list.e2e.spec.ts`). Для DB-тестов нужны `NEXTER_TEST_DB=1`, `DATABASE_URL` (localhost, имя БД содержит `test`), `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`.
- Глобальный setup отказывается работать с не-тестовой БД; никогда не запускай destructive-тесты на базе с реальными данными.
- После изменения `packages/contracts` собери пакет (`pnpm build:packages` или `--filter @nexter/contracts build`) перед typecheck.
- Полный `swap.e2e.spec.ts` имеет pre-existing upstream-падение (`links a swap to selected close groups`, порядок `closeGroupIds`); targeted-тесты проходят — не ослаблять acceptance-тесты.
- После merge 2026-12-27 полный прогон на ветке — requires verification; перед релизом — зелёные `test`/`lint`/`typecheck`.

## Границы для агентов

- `backend-engineer`: `apps/api/**`, `packages/**`, плюс `docs/state/**`, `docs/journal/**`.
- `platform-security`: CI/скрипты/эксплуатационные доки; обязательное ревью для swap/auth/vault/import/bot/sandbox/health.
- Документы: актуальное состояние — `docs/state/CURRENT.md`; история — `docs/journal/YYYY-MM.md`; ADR — `docs/adr/`; правила команды — `agents/PROTOCOL.md`.

## Границы модулей (ESLint, T-019)

- Межмодульные импорты (`apps/api/src/modules/<a>` → `modules/<b>`) — только через публичную поверхность другого модуля: `*.module.ts` (DI-модули), `*.service.ts` (публичные сервисы), `*.types.ts` (типы/контракты), плюс публичные auth-декораторы/типы (`auth/current-auth.decorator.ts`, `auth/public.decorator.ts`, `auth/auth.types.ts`).
- Импорт внутренних файлов другого модуля (`swap-allowlists`, `token-registry`, `report-period`, `*.client`, `auth.constants` и т.п.) — ошибка lint; существующие 11 рёбер — baseline `API_INTERNAL_CROSS_IMPORT_BASELINE` в `eslint.config.mjs` (новые запрещены). Общий код — `apps/api/src/shared/`; контракты — `@nexter/contracts`.
- `packages/sandbox-core` изолирован: не импортирует `apps/*`, AI, `trading-bots` (правило lint + `sandbox-isolation.spec.ts`).
- Импорт удалённых/запрещённых модулей (`ai-trading`, `trading-bots/backtest`, `bot-backtest`, legacy `backtest-panel`/`backtest-chart`) — ошибка lint (ADR 0090/0098).
- Файлы >600 строк — предупреждение `max-lines`; существующие крупные файлы зафиксированы в `FILE_SIZE_BASELINE` (42 записи; не расти; при превышении — разбивать).
- Проверка: `npx pnpm@10.20.0 lint` (запускает `eslint .` и self-test `scripts/lint/boundaries-selftest.mjs`, 20 проверок; baseline `51/11/1/42`). Описание — `docs/reference/ARCHITECTURE.md` §14.
