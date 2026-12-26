# T-016 — `trading-bots.service.ts` → подмодули

- **State:** done
- **Priority:** P2
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Reviewer (обязательно):** platform-security
- **Session ID:** ses_d4c772592ffe8ubzYkjjGRz4gq
- **Depends on:** — (рекомендуемый порядок Phase 3: после T-015)
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-016-split-trading-bots-service`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-016.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/trading-bots/trading-bots.service.ts` (~1486 строк) на подмодули `bots`, `trades`, `stats`, `telemetry` (раннер уже отдельно) в пределах `apps/api/src/modules/trading-bots/`, сохранив контракты, события, границы paper-режима и поведение.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`, `agents/roles/platform-security.md` (ревью)
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-016)
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/TRADING_BOTS.md`, `docs/reference/ARCHITECTURE.md`
- `apps/api/src/modules/trading-bots/**`

## Scope (разрешённые пути)

- `apps/api/src/modules/trading-bots/trading-bots.service.ts` → новые файлы в `apps/api/src/modules/trading-bots/` (bots-зона)
- связанные spec-файлы модуля `trading-bots/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-016-split-trading-bots-service.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-016.md`
- **Docs impact:** `docs/reference/TRADING_BOTS.md` / `docs/reference/ARCHITECTURE.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять стратегии, раннер, paper-исполнение, статусы, статистику, телеметрию и контракты.
- Не смешивать с AI/бэктестом (модули удалены, ADR 0090/0098) и не трогать спящие таблицы.
- Не менять схему БД, миграции и production.

## Acceptance criteria

- [x] Публичные методы/DI/контракты `TradingBotsService` сохранены; поведение не изменено. (`trading-bots.service.ts` 1486 → 156 строк: `@Injectable()`, конструктор 6 зависимостей (`@Inject(DB)`, `@Inject(DB_POOL)` + 4 сервиса), все 17 публичных методов с прежними сигнатурами; контроллер/module/раннер/телеметрия не менялись; строковые/шаблонные литералы 168/168, AST-сверка тел 30 методов/функций — 0 содержательных отличий.)
- [x] Подмодули bots / trades / stats / telemetry выделены; циклов импортов нет. (`trading-bots.bots.ts` 352, `trading-bots.bots-write.ts` 296, `trading-bots.positions.ts` 183 — зона bots; `trading-bots.trades.ts` 64; `trading-bots.stats.ts` 245; `trading-bots.telemetry.ts` 121; `trading-bots.shared.ts` 379; все <600 строк; граф относительных импортов — `NO CYCLES`; baseline-ребро `../accounting/report-period` осталось в фасаде, новых кросс-модульных внутренних импортов нет.)
- [x] Unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса. (Targeted `vitest run src/modules/trading-bots` — 2 файла / 8 тестов PASS, включая новый `trading-bots.shared.spec.ts` 4 теста на инварианты валидаторов; API `test` — 71 passed / 26 skipped файлов, 372 passed / 205 skipped тестов (skipped — DB e2e без `NEXTER_TEST_DB=1`); API/root `typecheck`, root `lint`, `build`, targeted eslint/prettier PASS.)
- [x] Security review `platform-security` (bots) подтверждает неизменность границ paper-ботов и аудита; замечания закрыты. — PASS (`docs/state/handoffs/2026-12-26-T-016-security-review.md`); 39/39 тел функций, 17/17 публичных методов, 7/7 `audit strict: true`, замечаний нет (Low: неиспользуемый экспорт `listStrategies()`).
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-016-review.md`) + security PASS; журнал/BOARD обновлены Team Lead; Low по baseline `trading-bots.service.ts` — follow-up T-024.

## Проверки (verification commands)

```bash
pnpm build:packages
pnpm --filter @nexter/api typecheck
pnpm --filter @nexter/api test
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

Ожидается: все команды зелёные; security review зафиксирован в handoff.

## Риски / заметки

- Paper-боты изолированы от реального ledger — не нарушить границы при переносе.
- Запускать в рекомендуемом порядке Phase 3 (после T-015); формально файлы не пересекаются.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                                                                                                                                               |
| ---------- | ----------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                                                                                                                                                   |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена; Phase 3; волна 8                                                                                                                                                                                                                                                                                                          |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4c772592ffe8ubzYkjjGRz4gq`)                                                                                                                                                                                                                                                                    |
| 2026-12-26 | in_review   | backend-engineer | handoff `docs/state/handoffs/2026-12-26-T-016.md`; `trading-bots.service.ts` 1486 → фасад 156 + подмодули bots/bots-write/positions/trades/stats/telemetry/shared (64–379, все <600); публичный API/DI/аудит/paper-границы 1:1, циклов нет; targeted 2/8 PASS, API 71/26 (372/205) PASS, typecheck/lint/build PASS; ожидает platform-security + QA |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-016-review.md`) + security PASS (`docs/state/handoffs/2026-12-26-T-016-security-review.md`); 39/39 тел, 18/18 сигнатур, 7/7 audit strict; журнал/BOARD обновлены                                                                                                                                        |
