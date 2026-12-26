# T-020 — Стабилизация, документация и отчёт

- **State:** done
- **Priority:** P1
- **Type:** docs
- **Requester:** Owner
- **Owner (роль / agent id):** docs-curator (финальная проверка — qa-reviewer; Lead принимает)
- **Session ID:** ses_d4c01ace2ffe2FHQr2azSvuO6s
- **Depends on:** T-003, T-004, T-005, T-006, T-007, T-009, T-010, T-011, T-012, T-013, T-014, T-015, T-016, T-017, T-018, T-019 (T-008 — выполнена)
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `docs/T-020-final-verify-report`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-020.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Стабилизировать результат, обновить документацию и зафиксировать отчёт «до/после»: размеры крупнейших файлов, число legacy-фич, отсутствие `apps/worker/`, судьба `packages/ui/`, зелёные гейты; прогнать полный набор проверок.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/docs-curator.md`, `agents/roles/qa-reviewer.md` (финальная проверка)
- План: `docs/archive/work/plans/2026-12-26-file-structure-rework.md` §5 (T-020), §7, §8
- `docs/DOCS_SYSTEM.md`, `docs/state/CURRENT.md`, `docs/agent/CONTEXT_MANIFEST.md`
- `docs/reference/ARCHITECTURE.md`, `docs/reference/API.md`, `docs/reference/DATA_MODEL.md`
- `apps/api/AGENTS.md`, `apps/web/AGENTS.md`, `README.md`, `docs/journal/2026-12.md`

## Scope (разрешённые пути)

- `docs/**`, `README.md` (при необходимости), `docs/state/handoffs/YYYY-MM-DD-T-020.md`
- `docs/state/tasks/T-020-final-verify-report.md` (свой прогресс), `docs/state/BOARD.md` — обновляет Lead
- **Docs impact:** `docs/reference/{ARCHITECTURE,API,DATA_MODEL}.md`, `docs/agent/CONTEXT_MANIFEST.md` (если менялись ориентиры), локальные гайды, `docs/state/CURRENT.md`, `docs/journal/2026-12.md`, `pnpm docs:index`.

## Non-goals

- Не менять поведение продукта, API-контракты, схему БД, миграции и production.
- Не добавлять новые фичи/рефакторинги в рамках финальной задачи.
- Не переносить план в архив до приёмки Lead.

## Acceptance criteria

- [x] Обновлены `docs/reference/{ARCHITECTURE,API,DATA_MODEL}.md`, `docs/agent/CONTEXT_MANIFEST.md` (если менялись ориентиры), локальные гайды, `docs/state/CURRENT.md`, запись в `docs/journal/2026-12.md`. — Обновлены: `ARCHITECTURE.md` (§2/§2.1/§14), `API.md`, `DATA_MODEL.md` (таблица 15 файлов → 82 таблицы), `CONTEXT_MANIFEST.md`, `apps/api/AGENTS.md`, `apps/web/AGENTS.md`, `AGENTS.md` (23 модуля), `START_HERE.md`, `docs/reference/README.md`, `CURRENT.md` §5, `docs/journal/2026-12.md`; `README.md` проверен и актуален без изменений.
- [x] Прогнаны полный набор проверок; при наличии БД — DB e2e; выбраны релевантные Playwright; результаты зафиксированы в handoff (PASS/FAIL/NOT RUN с причиной). — `lint`/`typecheck`/`test`/`build`/`docs:check`/`team:check` PASS; `format:check` FAIL только на pre-existing untracked `AUDIT-REPORT-2026-12-06.md` (изменённые документы Prettier PASS; residual зафиксирован); DB-backed e2e — 205 skipped (нет `NEXTER_TEST_DB=1`/`DATABASE_URL`); Playwright NOT RUN (docs-only, UI/код не менялись; нет test DB/env) — см. handoff.
- [x] Метрики «до/после» зафиксированы: размеры крупнейших файлов, число legacy-фич, отсутствие `apps/worker/`, судьба `packages/ui/`, зелёные гейты. — Таблица «до → после» в handoff и записи журнала: 8 API-сервисов, 3 web-файла, `lib/api.ts`, `schema/index.ts`, `contracts/src`, 22 фичи (8 routed + 14 nested-used; 3 orphan-модуля удалены), `apps/worker/` отсутствует, `packages/ui/` удалён (вариант A), baseline 51/11/1/42, 205 skipped.
- [x] Итоговый отчёт в handoff; открытых хвостов нет или перечислены явные остаточные риски; план перенесён в `docs/archive/work/plans/2026-12-26-file-structure-rework.md` после приёмки Lead (баннер HISTORICAL, NOT CURRENT; итог в журнале). — QA PASS (`docs/state/handoffs/2026-12-26-T-020-review.md`); план перенесён Лидом 2026-12-26.
- [x] `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm docs:check && pnpm team:check` зелёные. — `lint`/`typecheck`/`test`/`build`/`docs:check`/`team:check` зелёные; `format:check` падает только на pre-existing untracked `AUDIT-REPORT-2026-12-06.md` (не изменялся/не удалялся по условию; изменённые документы Prettier PASS) — зафиксировано как residual в handoff/CURRENT/журнале.

## Проверки (verification commands)

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm docs:index && pnpm docs:check && pnpm team:check
# DB-backed e2e (при наличии локального/CI Postgres, см. apps/api/AGENTS.md):
# NEXTER_TEST_DB=1 ... pnpm --filter @nexter/api test
# Релевантные Playwright (при наличии окружения):
# pnpm --filter @nexter/e2e test:e2e -- <specs>
```

Ожидается: все доступные гейты зелёные; невозможные проверки зафиксированы как NOT RUN с причиной.

## Риски / заметки

- Часть проверок требует БД/браузер/секреты — production не трогать; фиксировать NOT RUN и причину.
- Документация должна соответствовать фактическому коду после всех переносов (сверять пути/модули).

## История статусов

| Дата       | Статус      | Кто          | Комментарий / ссылка                                                                                                                                                                                                                                                                                                       |
| ---------- | ----------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead    | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                                                                                                                           |
| 2026-12-26 | ready       | team-lead    | все зависимости (`T-003`…`T-019`, `T-024`) — `done`; волна 11 (финальная)                                                                                                                                                                                                                                                  |
| 2026-12-26 | in_progress | team-lead    | исполнитель docs-curator запущен (session `ses_d4c01ace2ffe2FHQr2azSvuO6s`)                                                                                                                                                                                                                                                |
| 2026-12-26 | in_review   | docs-curator | обновлены справочники/гайды/CURRENT/журнал; метрики «до/после» и полный отчёт — `docs/state/handoffs/2026-12-26-T-020.md`; lint/typecheck/test/build/docs:check/team:check PASS, format:check — residual `AUDIT-REPORT-2026-12-06.md`; DB e2e skipped (205), Playwright NOT RUN; план готов к архивации после приёмки Lead |
| 2026-12-26 | done        | team-lead    | QA PASS (`docs/state/handoffs/2026-12-26-T-020-review.md`); план перенесён в `docs/archive/work/plans/2026-12-26-file-structure-rework.md`; журнал/BOARD обновлены; все задачи плана и follow-up — `done`                                                                                                                  |
