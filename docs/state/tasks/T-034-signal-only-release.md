# T-034 — Финальная проверка, документация и релиз Signal-only

- **State:** done
- **Priority:** P1
- **Type:** docs · release
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead
- **Depends on:** T-028…T-033
- **SLA / deadline:** по готовности; релиз — после явного одобрения владельца
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-034.md`

## Цель

Финальная проверка, документация и релиз Signal-only (production deploy — только после QA PASS и явного одобрения владельца).

## Scope

- Полный набор проверок, метрики до/после, документация/ADR/CURRENT/журнал/BOARD.
- Релиз: после одобрения — свежий шифрованный backup, rollback target, push, Railway deploy, production smoke.

## Non-goals

- Редизайн Signal, изменение бизнес-логики/БД/миграций, production deploy без явного одобрения.

## Acceptance criteria

- [x] format/lint/typecheck/test/build/docs/team/Playwright PASS
- [x] метрики до/после и Signal-проверки зафиксированы (CSS 38 592→25 761 строк, dist CSS 829 394→528 995 байт, Playwright 43/43)
- [x] документация/ADR/CURRENT/журнал/BOARD обновлены
- [x] релиз только после явного одобрения владельца (бэкап + rollback target) — одобрение получено; backup `nexter-2026-12-27T12-30-23-099Z.dump.enc` проверен; deployment `e65ef674-18f3-4f88-9107-696e0fef80a7` SUCCESS; smoke PASS

## История статусов

| Дата       | Статус    | Кто       | Комментарий / ссылка                                                                                                    |
| ---------- | --------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| 2026-12-27 | in_review | team-lead | локальные гейты PASS, документация обновлена; production deploy ожидает одобрения владельца                             |
| 2026-12-27 | done      | team-lead | Owner одобрил релиз; backup/rollback зафиксированы; push `main` → deployment `e65ef674…` SUCCESS; production smoke PASS |
