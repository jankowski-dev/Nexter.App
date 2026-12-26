# T-022 — Убрать compatibility-шимы `packages/contracts/src` и обновить `sandbox-isolation.spec.ts`

- **State:** done
- **Priority:** P3
- **Type:** infra
- **Requester:** Team Lead (QA T-009, Low-наблюдение)
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4ccee1eeffeVUO9B4PV03jh4r
- **Depends on:** T-009
- **SLA / deadline:** оценка 0.5–1 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-022-remove-contracts-shims`; на время исполнения — текущее рабочее дерево (baseline-доки не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-022.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Убрать 3 временных compatibility-шима `packages/contracts/src/{sandbox,trading-bots,settings}.ts`, оставшихся после T-009, обновив `apps/api/src/modules/sandbox/sandbox-isolation.spec.ts` на новые доменные пути и актуализировав `packages/contracts/README.md`. Без изменения семантики контрактов и поведения.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- `packages/contracts/README.md`, `packages/contracts/src/{sandbox,trading-bots,settings}.ts`, `packages/contracts/src/{sandbox,trading-bots,settings}/`
- `apps/api/src/modules/sandbox/sandbox-isolation.spec.ts`
- `docs/state/handoffs/2026-12-26-T-009-review.md` (Low-наблюдения), `docs/state/handoffs/2026-12-26-T-009.md`

## Scope (разрешённые пути)

- `packages/contracts/src/sandbox.ts`, `packages/contracts/src/trading-bots.ts`, `packages/contracts/src/settings.ts` — удалить шимы
- `packages/contracts/README.md` — упомянуть фактическую структуру (без шимов)
- `apps/api/src/modules/sandbox/sandbox-isolation.spec.ts` — только пути чтения файлов (`src/sandbox/sandbox.ts`, `src/trading-bots/trading-bots.ts`, `src/settings/settings.ts`)
- `docs/state/tasks/T-022-remove-contracts-shims.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-022.md`
- **Docs impact:** `docs/journal/2026-12.md` (вносит Lead/docs-curator), при необходимости `docs/reference/ARCHITECTURE.md` (если упоминает шимы); `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять семантику/экспорты контрактов, API-контракты, поведение, схему БД, миграции и production.
- Не переписывать `sandbox-isolation.spec.ts` по смыслу — только пути к файлам.
- Не трогать исторические ADR (например, `docs/adr/0052-read-only-system-status.md` со ссылкой на старый плоский путь) — это история.
- Не трогать `docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/INDEX.generated.md` — обновляет Lead; без git commit/add всего дерева.

## Acceptance criteria

- [x] 3 шима удалены; их содержимое не используется в сборке/экспортах (`src/index.ts` не реэкспортирует их).
- [x] `sandbox-isolation.spec.ts` читает новые доменные пути и проходит 14/14.
- [x] `pnpm --filter @nexter/contracts test` — 66/66 PASS; `pnpm --filter @nexter/contracts build` PASS; `pnpm --filter @nexter/api typecheck` PASS.
- [x] `README` пакета актуален; grep старых путей по активному коду пуст (кроме исторических ADR/архива).
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-022-review.md`); журнал/BOARD обновлены Team Lead; security-ревью не требовалось (только удаление re-export-шимов и 3 путей в тесте).

> Примечание к последнему AC: handoff `docs/state/handoffs/2026-12-26-T-022.md` и карточка обновлены исполнителем; журнал, BOARD и `pnpm docs:index` (`docs/INDEX.generated.md`) — за Lead/docs-curator.

## Проверки (verification commands)

```bash
npx pnpm@10.20.0 --filter @nexter/contracts test
npx pnpm@10.20.0 --filter @nexter/contracts build
npx pnpm@10.20.0 --filter @nexter/api typecheck
npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/sandbox/sandbox-isolation.spec.ts
npx prettier --check packages/contracts/README.md apps/api/src/modules/sandbox/sandbox-isolation.spec.ts
```

Ожидается: все проверки зелёные.

## Риски / заметки

- Выявлено QA T-009 (Low): шимы — чистый `export *`, не входят в `src/index.ts`/`dist`, нужны только для raw-path проверок `sandbox-isolation.spec.ts`; приемлемы как временная мера до этого follow-up.
- После удаления шимов спек должен проверять `packages/contracts/src/<domain>/<domain>.ts`; содержимое проверок не ослаблять.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                              |
| ---------- | ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по Low-наблюдению QA T-009; ожидает запуска                                                                                                                                               |
| 2026-12-26 | ready       | team-lead        | T-009 (`done`) сняла зависимость; волна 4                                                                                                                                                         |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4ccee1eeffeVUO9B4PV03jh4r`)                                                                                                                   |
| 2026-12-26 | in_review   | backend-engineer | 3 шима удалены; `sandbox-isolation.spec.ts` читает `src/<domain>/<domain>.ts` (14/14); contracts 66/66, build, api typecheck, prettier/eslint PASS; см. `docs/state/handoffs/2026-12-26-T-022.md` |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-022-review.md`); шимы удалены, 421 runtime-экспорт сохранён, spec 14/14; журнал/BOARD обновлены                                                        |
