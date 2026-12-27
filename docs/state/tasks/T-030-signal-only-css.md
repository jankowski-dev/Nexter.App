# T-030 — CSS: миграция селекторов на Signal-only и удаление legacy/Studio/UI2 CSS

- **State:** done
- **Priority:** P1
- **Type:** refactor · frontend
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead
- **Depends on:** T-028, T-029
- **SLA / deadline:** по готовности; heartbeat по этапам
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-030.md`

## Цель

Мигрировать активные селекторы на `data-design='signal'`/`data-page-scope`, удалить Studio/UI2/legacy CSS и мёртвые правила, сохранив визуал Signal Light/Dark.

## Scope

- `apps/web/src/*.css`, `apps/web/src/features/**/*.css`, импорт CSS в `main.tsx`/фичах.
- `ui-v2.css` переименован в `signal-shared.css`; `ui2-*` классы переименованы в `sig-*`.
- Без изменения бизнес-логики/БД/миграций.

## Non-goals

- Редизайн Signal, универсальная дизайн-система, production без явного одобрения.

## Acceptance criteria

- [x] активные Signal-селекторы не зависят от data-ui/data-ui-scope
- [x] `ui-v2.css`/legacy-блоки `styles.css`/Studio/legacy CSS удалены; Signal Light/Dark покрыт Signal-проверками
- [x] нет Studio/data-ui/UI2-селекторов в активном CSS; метрики CSS/!important снижены (38 592→25 761 строк, 2147→1325 `!important`)

## История статусов

| Дата       | Статус | Кто       | Комментарий / ссылка                                  |
| ---------- | ------ | --------- | ----------------------------------------------------- |
| 2026-12-27 | done   | team-lead | CSS миграция и dead-rule аудит; Signal style e2e PASS |
