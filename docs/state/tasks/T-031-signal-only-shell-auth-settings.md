# T-031 — Удалить Studio/legacy из shell, auth, настроек и UI-примитивов

- **State:** done
- **Priority:** P1
- **Type:** refactor · frontend
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead (субагент general: components/auth/settings)
- **Depends on:** T-028, T-029
- **SLA / deadline:** по готовности; heartbeat по этапам
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-031.md`

## Цель

Удалить Studio/legacy из оболочки, auth, настроек и UI-примитивов.

## Scope

- `app/root-layout.tsx`, `app/auth-layout.tsx`, `app/app-lock-visual.tsx`, `features/auth/**`, `features/settings/**`, `components/**`.
- Удалены `lib/design.tsx`, `lib/ui-v2.tsx` и их тесты; `/settings` редиректит на `/settings/interface`, legacy `settings-page.tsx` удалён.
- Без изменения бизнес-логики/БД/миграций.

## Non-goals

- Редизайн Signal, универсальная дизайн-система, production без явного одобрения.

## Acceptance criteria

- [x] root-layout только SignalShell; design.tsx/ui-v2.tsx удалены
- [x] auth-layout только SignalAuthLayout; визуал app-lock сохранён (`app-lock-visual.tsx`)
- [x] interface-settings — только Signal/Signal Dark + предпочтения; нет UI2/Studio
- [x] UI-примитивы без Studio-веток; unit-тесты обновлены

## История статусов

| Дата       | Статус | Кто       | Комментарий / ссылка                                     |
| ---------- | ------ | --------- | -------------------------------------------------------- |
| 2026-12-27 | done   | team-lead | shell/auth/settings/UI-примитивы очищены; web tests PASS |
