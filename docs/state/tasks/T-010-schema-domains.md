# T-010 — Разбить `packages/db/src/schema/index.ts` по доменам

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4d15de80ffe3BOLwa5fG6Z65k
- **Depends on:** —
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-010-schema-domains`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-010.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `packages/db/src/schema/index.ts` (2311 строк, 82 таблицы) по доменам: `schema/{auth,accounting,market,watchlist,swap,finance,tasks,notes,files,vault,bots,sandbox,settings,audit,notifications}.ts` + `schema/index.ts` (re-export), при необходимости `relations.ts`. Без изменения таблиц, колонок, индексов, Drizzle-типов и экспортов.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-010), §8
- `packages/db/README.md`, `packages/db/src/schema/index.ts`, `packages/db/drizzle.config.ts`
- `packages/db/drizzle/**` — только чтение; `docs/reference/DATA_MODEL.md`

## Scope (разрешённые пути)

- `packages/db/src/schema/**` — новые доменные файлы + `index.ts` (re-export), при необходимости `relations.ts`
- `docs/state/tasks/T-010-schema-domains.md` (свой прогресс), `docs/state/handoffs/2026-12-26-T-010.md`
- **Docs impact:** при изменении структуры — `packages/db/README.md`, `docs/reference/DATA_MODEL.md` / `docs/reference/ARCHITECTURE.md` (по факту), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Никаких изменений DDL, имён таблиц/колонок/индексов, SQL-миграций и `packages/db/drizzle/**`.
- Не менять спящие таблицы/колонки (`ai_*`, `bot_backtest_runs`, `backtestDefault*`, часть `automation_*`).
- Не менять поведение, API-контракты и production.

## Acceptance criteria

- [x] Схема разбита по доменам; `schema/index.ts` реэкспортирует все прежние имена (таблицы, типы, relations). (161/161 экспорт: 82 таблицы + 79 типов; relations в исходнике не было)
- [x] `pnpm --filter @nexter/db build` и `pnpm --filter @nexter/api typecheck` зелёные.
- [x] `pnpm db:generate` не создаёт новую миграцию: `git status --short packages/db/drizzle` пуст (diff отсутствует); отчёт с проверкой приложен к handoff. («82 tables», «No schema changes, nothing to migrate»; sha256 `drizzle/**` до/после совпадают)
- [x] `pnpm --filter @nexter/db test` и `pnpm test` зелёные (skipped без БД зафиксировать). — `@nexter/db` 2/2 PASS; `pnpm test`: все пакеты PASS (`contracts` 66, `sandbox-core` 294, `strategies` 54, `db` 2, `web` 369); `apps/api` 1 failed/343 passed/205 skipped — pre-existing date-sensitive `market-data.service.spec.ts` (как в T-003, не связан с T-010; см. handoff)
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. (QA PASS: `docs/state/handoffs/2026-12-26-T-010-review.md`; журнал/BOARD обновлены Team Lead; Low-наблюдения `PITFALLS.md`/`CURRENT.md` исправлены)

## Проверки (verification commands)

```bash
pnpm build:packages
pnpm --filter @nexter/db build
pnpm --filter @nexter/api typecheck
pnpm db:generate
git status --short packages/db/drizzle   # ожидается пусто
pnpm --filter @nexter/db test
pnpm test
```

Ожидается: сборка/typecheck зелёные; `db:generate` не добавляет миграций; тесты зелёные.

## Риски / заметки

- Циклы references между доменными файлами — решать через `relations.ts` и type-only импорты.
- `pnpm db:generate` требует собранный `@nexter/config` — root-скрипт делает это сам.
- Любое семантическое изменение схемы — стоп и эскалация Lead (в этом плане запрещено).

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                  |
| ---------- | ----------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                      |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена владельцем; волна 2                                                                                                                                                                           |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4d15de80ffe3BOLwa5fG6Z65k`)                                                                                                                                       |
| 2026-12-26 | in_review   | backend-engineer | handoff `docs/state/handoffs/2026-12-26-T-010.md`; схема разбита на 15 доменных файлов + re-export; build/api typecheck зелёные; `db:generate` без миграции; `@nexter/db` test 2/2 PASS; journal/BOARD — за Team Lead |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-010-review.md`); 161/161 экспорт, `db:generate` без миграций, 126/126 файлов drizzle идентичны; журнал/BOARD обновлены; Low по PITFALLS/CURRENT исправлены                 |
