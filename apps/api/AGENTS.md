# apps/api — локальная инструкция для агентов

NestJS 11 + Fastify API. Единственная точка записи в PostgreSQL; в production также раздаёт собранный SPA из `apps/web/dist`. Контракты — `@nexter/contracts` (Zod), БД — Drizzle (`@nexter/db`).

## Карта

```text
src/main.ts              bootstrap: Sentry, Fastify adapter, helmet/CSP, rate-limit, body limits, Swagger (dev/test), статика SPA
src/app.module.ts        подключение доменных модулей (22 напрямую; market-data — через watchlist) + глобальный NoStoreInterceptor
src/modules/             доменные модули (23 каталога: контроллеры + сервисы + фоновые сервисы)
src/shared/              audit, db, config/env, errors, http, logging, security
test/                    DB-backed e2e (*.e2e.spec.ts), защищены NEXTER_TEST_DB=1 и проверкой локальной test-БД
```

Ключевые модули (`src/modules/`): `accounting` (ledger, FIFO, портфель, дашборд, отчёты, capital alerts), `auth`, `swap` (Kyber-клиент, calldata/allowlist-валидация, tracker, reconciler, repair, gas-limit), `reconciliation` (indexer), `market-data`, `watchlist`, `pending-orders`, `trading-bots`, `sandbox`, `finance`, `tasks`, `notes`, `habits`, `vault`, `files`, `imports`, `notifications`, `audio-notes`, `ai`, `settings`, `system`, `audit`, `health`.

Крупные сервисы — фасад `*.service.ts` + доменные подмодули: `swap/swap-service/*` и `swap/swap-tracking/*`, `imports/notion-import.*`, `accounting/ledger.*`, `finance/finance.*`, `trading-bots/trading-bots.*`, `watchlist/watchlist.*`, `auth/auth.*`; публичные методы/DI/контракты — на фасаде (фактическая раскладка — `docs/reference/ARCHITECTURE.md` §2.1).

## Правила слоёв

- Controller только валидирует вход Zod-схемами из `@nexter/contracts` и вызывает сервис; бизнес-логика/транзакции — в сервисах; Drizzle используется напрямую (без репозиториев).
- Мутации пишут аудит через `AuditService` в той же транзакции; критические пути — `strict: true`. `audit_log` append-only (триггер).
- Деньги — только `numeric`/decimal-строки; не используй JS float. Доменные инварианты — `AGENTS.md`, `docs/agent/PITFALLS.md`, `docs/reference/ARCHITECTURE.md`.
- Схема/миграции — `packages/db`; изменения схемы требуют ADR; помни про гранты `nexter_app` для новых таблиц/колонок.
- Фоновые задачи — интервальные сервисы в процессе API под `pg_try_advisory_lock` (котировки, индексер, swap tracker/reconciler/repair, pending-orders, боты, capital alerts, снапшоты, sandbox replay worker thread). Отдельного worker-процесса нет — не создавай его без ADR.
- Секреты только из env; логирование через pino с redaction; не логируй тела заметок, ciphertext vault, OTP, ключи, персональные данные.
- Security-гейты свопов (allowlist, calldata, minOut, price impact, gas, step-up TOTP, kill switch, per-chain flags) обязательны и повторяются на сервере; изменения — только с ревью `platform-security`.

## Проверки и тесты

```bash
npx pnpm@10.20.0 --filter @nexter/api test          # unit + e2e (e2e пропускаются без NEXTER_TEST_DB=1)
npx pnpm@10.20.0 --filter @nexter/api typecheck
npx pnpm@10.20.0 lint
```

- Unit-тесты — `src/**/*.spec.ts`; e2e — `test/*.e2e.spec.ts`. Для DB-тестов нужны `NEXTER_TEST_DB=1`, `DATABASE_URL` (localhost, имя БД содержит `test`), `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`.
- Глобальный setup отказывается работать с не-тестовой БД; никогда не запускай destructive-тесты на базе с реальными данными.
- После изменения `packages/contracts` собери пакет (`pnpm build:packages` или `--filter @nexter/contracts build`) перед typecheck.

## Границы для агентов

- `backend-engineer`: `apps/api/**`, `packages/**`, плюс `docs/state/**`, `docs/journal/**`.
- `platform-security`: CI/скрипты/эксплуатационные доки; обязательное ревью для swap/auth/vault/import/bot/sandbox.
- Документы: актуальное состояние — `docs/state/CURRENT.md`; история — `docs/journal/YYYY-MM.md`; ADR — `docs/adr/`; правила команды — `agents/PROTOCOL.md`.

## Границы модулей (ESLint, T-019)

- Межмодульные импорты (`apps/api/src/modules/<a>` → `modules/<b>`) — только через публичную поверхность другого модуля: `*.module.ts` (DI-модули), `*.service.ts` (публичные сервисы), `*.types.ts` (типы/контракты), плюс публичные auth-декораторы/типы (`auth/current-auth.decorator.ts`, `auth/public.decorator.ts`, `auth/auth.types.ts`).
- Импорт внутренних файлов другого модуля (`swap-allowlists`, `token-registry`, `report-period`, `*.client`, `auth.constants` и т.п.) — ошибка lint; существующие 11 рёбер — baseline `API_INTERNAL_CROSS_IMPORT_BASELINE` в `eslint.config.mjs` (новые запрещены). Общий код — `apps/api/src/shared/`; контракты — `@nexter/contracts`.
- `packages/sandbox-core` изолирован: не импортирует `apps/*`, AI, `trading-bots` (правило lint + `sandbox-isolation.spec.ts`).
- Импорт удалённых/запрещённых модулей (`ai-trading`, `trading-bots/backtest`, `bot-backtest`, legacy `backtest-panel`/`backtest-chart`) — ошибка lint (ADR 0090/0098).
- Файлы >600 строк — предупреждение `max-lines`; существующие крупные файлы зафиксированы в `FILE_SIZE_BASELINE` (42 записи; не расти; при превышении — разбивать).
- Проверка: `npx pnpm@10.20.0 lint` (запускает `eslint .` и self-test `scripts/lint/boundaries-selftest.mjs`, 20 проверок). Описание — `docs/reference/ARCHITECTURE.md` §14.
