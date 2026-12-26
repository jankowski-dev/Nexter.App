# T-005 — Развязать кросс-фичевые импорты (композиция вместо прямых связей)

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** frontend-engineer
- **Session ID:** ses_d4d15de92ffeNdFi4QMItX7fJl
- **Depends on:** T-004
- **SLA / deadline:** оценка 1–2 ч; дедлайн — 2026-12-28 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-005-cross-feature-imports`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-005.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Убрать прямую зависимость `features/trading/trading-page.tsx` → `../testing/testing-page` и развязать выявленный T-004 цикл `testing ↔ sandbox` (и аналогичные связи этого кластера): вынести общий код/обёртки в общий слой (`components/` или `lib/`), сохранив поведение, UI и маршруты.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/frontend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-005), §6
- `apps/web/AGENTS.md`, `docs/agent/PITFALLS.md`
- `apps/web/src/features/trading/trading-page.tsx`, `apps/web/src/features/testing/**`, `apps/web/src/features/sandbox/**`, `apps/web/src/components/**`, `apps/web/src/lib/**`
- Результат T-004: `docs/state/handoffs/2026-12-26-T-004.md` (карта импортов 22 фич), `docs/state/handoffs/2026-12-26-T-004-review.md`

## Scope (разрешённые пути)

- `apps/web/src/features/trading/trading-page.tsx`
- `apps/web/src/features/testing/**`, `apps/web/src/features/sandbox/**` (минимальный вынос общего кода/обёрток)
- `apps/web/src/components/**`, `apps/web/src/lib/**` (новые общие файлы)
- `apps/web/src/features/settings/strategies-settings-page.tsx` — только импорты (2 строки); расширение scope одобрено Lead post-factum для переноса общих модулей и снятия `settings → testing`
- связанные тесты в `apps/web/src/**`
- `docs/state/tasks/T-005-cross-feature-imports.md` (свой прогресс), `docs/state/handoffs/2026-12-26-T-005.md`
- **Docs impact:** при изменении структуры фич — `docs/state/CURRENT.md` / `docs/reference/ARCHITECTURE.md` (по факту), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять поведение, UI, тексты, маршруты и API.
- Не рефакторить `testing-page.tsx` целиком (это T-008).
- Не менять backend, contracts, db и production.

## Acceptance criteria

- [x] `trading-page.tsx` (и другие затронутые фичи) не импортируют внутренности другой фичи напрямую; общий код живёт в `components/` или `lib/`; проверка вручную или правилом T-019 не нарушается. (testing/sandbox/settings больше не импортируют `features/testing`; `testing` не импортирует `sandbox`; `trading-page` использует обёртку `@/components/robots-tab`; регрессионный тест `features/testing/testing-boundaries.test.ts`; остальные кросс-фичевые рёбра — baseline для T-019 в handoff.)
- [x] Поведение и маршруты не изменились; публичные экспорты страницы сохранены. (перенесённые файлы byte-identical; `app/router.tsx` не изменён; `TradingPage`, `TestingPage`, `SandboxPage` и реэкспорт `fetchSandboxPresets` в `sandbox-api.ts` на месте; wrapper не добавляет DOM.)
- [x] `pnpm --filter @nexter/web typecheck`, `pnpm --filter @nexter/web test`, `pnpm --filter @nexter/web build` зелёные. (PASS: typecheck 0 ошибок; test 81 файл / 369 тестов; build 2097 modules; также targeted eslint/prettier и root `pnpm lint` — 0 ошибок.)
- [x] Playwright `phase5` / `studio-design` прогнаны при доступном окружении (иначе зафиксировать NOT RUN с причиной). (NOT RUN: в окружении нет `NEXTER_TEST_DB`, `DATABASE_URL`, `AUTH_ENCRYPTION_KEY`, `SETUP_TOKEN`; спеки skip без `NEXTER_TEST_DB=1` и требуют одноразовую БД; UI/DOM/тексты не менялись.)
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. (QA PASS: `docs/state/handoffs/2026-12-26-T-005-review.md`; журнал и BOARD обновлены Team Lead; Low-наблюдения не блокируют)

## Проверки (verification commands)

```bash
pnpm --filter @nexter/web typecheck
pnpm --filter @nexter/web test
pnpm --filter @nexter/web build
pnpm --filter @nexter/e2e test:e2e -- tests/phase5.spec.ts tests/studio-design.spec.ts   # если окружение доступно
```

Ожидается: веб-проверки зелёные; Playwright PASS или зафиксирован NOT RUN с причиной.

## Риски / заметки

- Скрытые зависимости через relative imports — искать все импорты `testing` из других фич.
- Вынос не должен менять DOM/классы/тексты (визуальная проверка ключевых состояний).
- Не параллелить с T-006/T-007/T-008: frontend lane — один writer на область.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                          |
| ---------- | ----------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                              |
| 2026-12-26 | ready       | team-lead         | декомпозиция утверждена; T-004 (`done`) разблокировала задачу; контекст дополнен картой импортов/циклами T-004                                                                                |
| 2026-12-26 | in_progress | team-lead         | исполнитель frontend-engineer запущен (session `ses_d4d15de92ffeNdFi4QMItX7fJl`)                                                                                                              |
| 2026-12-26 | in_review   | frontend-engineer | handoff `docs/state/handoffs/2026-12-26-T-005.md`; развязаны `testing ↔ sandbox` и `trading-page → testing`; web typecheck/test/build зелёные; журнал/BOARD/INDEX — за Team Lead/docs-curator |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-005-review.md`); Low-наблюдения не блокируют; security-ревью не требуется (только импорты/переносы 1:1); журнал/BOARD обновлены                    |
