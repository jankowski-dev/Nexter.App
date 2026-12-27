# apps/e2e — локальная инструкция

Playwright acceptance-тесты Nexter (30 спеков / 44 теста в `tests/*.spec.ts`).

- Конфигурация: `playwright.config.ts`; поднимает `apps/api/dist/main.js` + локальный mock BSC RPC (`scripts/mock-bsc-rpc.mjs`) на `127.0.0.1:3100` и раздаёт собранный `apps/web/dist` — **пересобирай `@nexter/web` и `@nexter/api` после правок**, прежде чем запускать Playwright.
- Спеки: `auth-scene`, `auth`, `bots`, `dashboard-aquarium`, `files`, `finance`, `health`, `imports`, `logo`, `manual-flows`, `mobile`, `owner-batch`, `phase11`, `phase5`, `sandbox-factory`, `sandbox-v2`, `signal-p0-order-tasks`, `statistics`, `studio-design`, `swap`, `task-copy`, `token-groups`, `token-settings`, `trading-navigation-performance`, `ui-v2-remaining`, `ui-v2-stage1`, `ui-v2-stage2`, `ui-v2-stage2b`, `ui-v2-trading-overview`, `ui-v2`.
- Легитимность тестов: не меняй acceptance-тесты, чтобы скрыть регрессию; обновляй ожидания только при осознанном изменении продукта (и фиксируй это в handoff/журнале).
- В CI используется Chrome channel (`PLAYWRIGHT_CHANNEL=chrome`) и поднятый API/PostgreSQL; часть тестов требует тестовых данных/фикстур — смотри `global-setup.ts` и существующие спеки. `ui-v2-stage1.spec.ts` может флейкать в общем прогоне — запускай отдельно при необходимости.
- Health-спека (`health.spec.ts`) учитывает флаг `HEALTH_ENABLED` и route-mock `/api/v1/health/status`; не хардкодь браузерную дату. `signal-p0-order-tasks.spec.ts` использует loopback-only wallet stub (`window.__NEXTER_E2E_WALLET__`, только `127.0.0.1`/`localhost`).
- Команда: `npx pnpm@10.20.0 test:e2e` (или точечно `--filter @nexter/e2e exec playwright test tests/<spec>.ts`). Для DB-backed сценариев нужны `NEXTER_TEST_DB=1` и отдельная тестовая БД (имя содержит `test`, host localhost).
- Не запускай destructive-сценарии против production-БД. Секреты/креды не коммить.
- Изменения кода — в `apps/e2e/**`; документация — по общим правилам (`docs/state/`, `docs/journal/`). Срез состояния — `docs/state/CURRENT.md`.
