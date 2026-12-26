# T-014 — `ledger.service.ts` → подмодули

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4ca96f9dffe1MmDchA2BWOzSv
- **Depends on:** — (рекомендуемый порядок Phase 3: после T-013)
- **SLA / deadline:** оценка 3–4 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-014-split-ledger-service`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-014.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/accounting/ledger.service.ts` (~1405 строк) на подмодули `postings`, `fifo`, `trade-groups`, `reporting` с сохранением экспортов и DI-провайдеров. Append-only ledger, двойная запись, FIFO и аудит не меняются.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-014)
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/ARCHITECTURE.md` §4, `docs/reference/DATA_MODEL.md`
- `apps/api/src/modules/accounting/**` (`ledger.service.ts`, `fifo.*`, `trade-groups.*`, `reporting.ts`, `transactions.controller.ts`)

## Scope (разрешённые пути)

- `apps/api/src/modules/accounting/ledger.service.ts` → новые файлы в `apps/api/src/modules/accounting/` (ledger-зона)
- связанные spec-файлы модуля `accounting/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-014-split-ledger-service.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-014.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` / `docs/reference/DATA_MODEL.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять правила учёта/FIFO, Decimal-арифметику, транзакции, аудит, SQL-семантику и контракты.
- Не менять схему БД, миграции и production.
- Не трогать другие сервисы accounting, кроме необходимых импортов.

## Acceptance criteria

- [x] Публичные методы/типы (`LedgerService`, `LedgerMeta`, экспорты для `equity-series.spec.ts` и др.) сохранены; DI неизменен: `accounting.module.ts` не менялся; `shouldNotifyClosedGroups` и `LedgerSourceOverride` реэкспортированы из `ledger.service.ts`.
- [x] Подмодули postings / fifo / trade-groups / reporting выделены (`ledger.postings.ts` 571, `ledger.fifo.ts` 406, `ledger.trade-groups.ts` 234, `ledger.reporting.ts` 172, общие типы `ledger.types.ts` 46; фасад `ledger.service.ts` 1405 → 268 строк); циклов импортов нет (проверено графом относительных импортов).
- [x] Unit/typecheck зелёные; добавлен характеризующий `ledger.postings.spec.ts` (6 тестов): targeted `vitest run src/modules/accounting` — 8 файлов / 28 тестов PASS; `--filter @nexter/api test` — 68 passed | 26 skipped (94), 354 passed | 205 skipped (559) (skipped — DB e2e без `NEXTER_TEST_DB=1`); API/root `typecheck` PASS; root `lint` PASS (0 errors, 1 pre-existing warning вне scope); root `build` PASS. Детали — в handoff.
- [x] Handoff + обновление карточки/доски выполнены. — QA PASS (`docs/state/handoffs/2026-12-26-T-014-review.md`); журнал/BOARD обновлены Team Lead; Low по устаревшему baseline `ledger.service.ts` — follow-up T-024; security review не требовался (механический перенос, DoD для accounting/ledger).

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

Ожидается: все команды зелёные; `git diff` не меняет формулы/Decimal-логику.

## Риски / заметки

- Ledger append-only и FIFO — критичная финансовая логика: только механический перенос, без «улучшений».
- При сомнениях в идентичности расчётов — остановиться и эскалировать Lead.
- Запускать в рекомендуемом порядке Phase 3 (после T-013); формально файлы не пересекаются с другими задачами.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                           |
| ---------- | ----------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                               |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена; Phase 3; волна 5                                                                                                                                                                      |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4ca96f9dffe1MmDchA2BWOzSv`)                                                                                                                                |
| 2026-12-26 | in_review   | backend-engineer | `ledger.service.ts` 1405 → фасад 268 + `ledger.{postings,fifo,trade-groups,reporting,types}.ts` (571/406/234/172/46); экспорты/DI/поведение 1:1, циклов нет; handoff `docs/state/handoffs/2026-12-26-T-014.md` |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-014-review.md`); 8/28 targeted PASS, API 68/26 (354/205) PASS, typecheck/lint/build PASS; журнал/BOARD обновлены                                                    |
