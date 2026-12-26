# apps/e2e — локальная инструкция

Playwright acceptance-тесты Nexter.

- Конфигурация: `playwright.config.ts`; тесты — `tests/*.spec.ts` (auth, phase5, phase11, mobile, files, bots, sandbox-factory, swap, token-groups, studio-design, dashboard-aquarium, finance, imports, task-copy, manual-flows, token-settings).
- Легитимность тестов: не меняй acceptance-тесты, чтобы скрыть регрессию; обновляй ожидания только при осознанном изменении продукта (и фиксируй это в handoff/журнале).
- В CI используется Chrome channel (`PLAYWRIGHT_CHANNEL=chrome`) и поднятый API/БД; часть тестов требует тестовых данных/фикстур — смотри `global-setup.ts` и существующие спеки.
- Команда: `npx pnpm@10.20.0 test:e2e` (или точечно `--filter @nexter/e2e exec playwright test tests/<spec>.ts`).
- Не запускай destructive-сценарии против production-БД. Секреты/креды не коммить.
- Изменения кода — в `apps/e2e/**`; документация — по общим правилам (`docs/state/`, `docs/journal/`).
