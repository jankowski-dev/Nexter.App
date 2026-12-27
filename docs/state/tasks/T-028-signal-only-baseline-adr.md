# T-028 — Baseline, ADR 0116 и план чистки Signal-only

- **State:** done
- **Priority:** P2
- **Type:** infra · docs
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead (субагенты: general; QA/ревью — team-lead)
- **Depends on:** —
- **SLA / deadline:** по готовности; heartbeat по этапам
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-028.md`

## Цель

См. `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md` (Baseline, ADR 0116 и план чистки Signal-only).

## Scope

- Baseline метрики CSS/файлов, ADR 0116, dead-code кандидаты, план T-028…T-034.
- Без изменения бизнес-логики/БД/миграций; единственное изменение контракта — удаление вычисляемого `Settings.uiV2Enabled` (T-029).

## Non-goals

- Редизайн Signal, универсальная дизайн-система, изменение backend-логики/БД, production без явного одобрения.

## Acceptance criteria

- [x] ADR 0116 создан; baseline метрики CSS/файлов зафиксированы в плане
- [x] dead-code кандидаты проверены grep/списком
- [x] существующие проверки до чистки зелёные (main `afbebbf`)

## История статусов

| Дата       | Статус | Кто       | Комментарий / ссылка                                                  |
| ---------- | ------ | --------- | --------------------------------------------------------------------- |
| 2026-12-27 | done   | team-lead | ADR 0116, план и карточки T-028…T-034 созданы; baseline снят; QA PASS |
