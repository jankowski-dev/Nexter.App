# T-021 — Починить date-sensitive тест `market-data.service.spec.ts` (pre-existing)

- **State:** done
- **Priority:** P2
- **Type:** fix
- **Requester:** Team Lead (выявлено при T-003)
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4cfbcb64ffeX8S5flI1TdN0Mt
- **Depends on:** —
- **SLA / deadline:** оценка 0.5–1 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `fix/T-021-market-data-date-test`; на время исполнения — текущее рабочее дерево (baseline-доки не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-021.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Устранить pre-existing date-sensitive падение теста `apps/api/src/modules/market-data/market-data.service.spec.ts` («prefers GeckoTerminal candles and falls back to CoinGecko when they are shorter»: захардкожены даты `2026-11-12/13` при cutoff `Date.now() − 30d`), не меняя поведение продукта и production-код.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `apps/api/src/modules/market-data/market-data.service.spec.ts`, `apps/api/src/modules/market-data/market-data.service.ts` (только чтение)
- `docs/state/handoffs/2026-12-26-T-003.md` (разделы «Проверки», «Риски»)

## Scope (разрешённые пути)

- `apps/api/src/modules/market-data/market-data.service.spec.ts` — сделать тест детерминированным (например, `vi.useFakeTimers()` + `vi.setSystemTime(...)` с восстановлением, либо относительные даты от текущего момента)
- `docs/state/tasks/T-021-fix-market-data-date-test.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-021.md`
- **Docs impact:** `docs/journal/2026-12.md` (запись; вносит Lead/docs-curator), при необходимости `docs/agent/PITFALLS.md` (заметка о date-sensitive тестах — только по согласованию с Lead).

## Non-goals

- Не менять production-код `market-data.service.ts` и других сервисов, поведение, API-контракты, схему БД и production.
- Не ослаблять и не удалять проверки: тест должен проверять то же поведение, став детерминированным.
- Не трогать общие файлы (`docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/INDEX.generated.md`) — их обновляет Lead; не делать git commit/add всего дерева.

## Acceptance criteria

- [x] Тест детерминированно проходит при текущем `Date.now()`: `pnpm --filter @nexter/api exec vitest run src/modules/market-data/market-data.service.spec.ts` — PASS (9/9).
- [x] `pnpm --filter @nexter/api test` — PASS (66 passed / 26 skipped files; 344 passed / 205 skipped tests; 0 failed; 205 skipped — DB e2e без `NEXTER_TEST_DB=1`, зафиксировано в handoff).
- [x] `pnpm --filter @nexter/api typecheck` и `pnpm lint` — зелёные (typecheck exit 0; lint 0 errors, 1 pre-existing warning `scripts/team/sync-agents.mjs`, вне scope).
- [x] Production-код не изменён (`git diff -- apps/api/src/modules/market-data/market-data.service.ts` пуст); тест проверяет ту же логику (cutoff 30 дней / fallback).
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-021-review.md`); журнал/BOARD обновлены Team Lead.

## Проверки (verification commands)

```bash
pnpm --filter @nexter/api exec vitest run src/modules/market-data/market-data.service.spec.ts
pnpm --filter @nexter/api test
pnpm --filter @nexter/api typecheck
pnpm lint
```

Ожидается: все проверки зелёные; skipped-тесты без БД зафиксированы в handoff.

## Риски / заметки

- Выявлено при T-003: тест падал из-за захардкоженных дат `2026-11-12/13` при cutoff `Date.now() − 30 дней`; файл не менялся с `ddd8f3e` (2026-12-12).
- Чинить только тест (фикстура/время), не менять логику сервиса; после фикса полный `pnpm test` должен быть зелёным (нужно для T-020).

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                                    |
| ---------- | ----------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по итогам T-003 (pre-existing date-sensitive test); ожидает запуска                                                                                                                                                             |
| 2026-12-26 | ready       | team-lead        | запуск в волне 2 (4-й исполнитель, WIP 4/4)                                                                                                                                                                                             |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4cfbcb64ffeX8S5flI1TdN0Mt`)                                                                                                                                                         |
| 2026-12-26 | in_review   | backend-engineer | тест детерминирован (`vi.useFakeTimers()` + `vi.setSystemTime('2026-11-14')` + `afterEach` restore; свеча `2026-10-01` вне cutoff для явной проверки 30 дней); production-код не менялся; см. `docs/state/handoffs/2026-12-26-T-021.md` |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-021-review.md`); diff только `market-data.service.spec.ts` (+12/−1), production не изменён; журнал/BOARD обновлены                                                                           |
