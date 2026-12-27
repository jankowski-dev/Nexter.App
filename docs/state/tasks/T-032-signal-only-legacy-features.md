# T-032 — Удалить legacy-ветки и компоненты в фичах (Dashboard/Finance/Trading/Workspace/Sandbox/Testing и др.)

- **State:** done
- **Priority:** P1
- **Type:** refactor · frontend
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead (субагенты general: trading/finance/dashboard, workspace/tasks/files)
- **Depends on:** T-031
- **SLA / deadline:** по готовности; heartbeat по этапам
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-032.md`

## Цель

Удалить legacy-ветки, компоненты и orphan-файлы в фичах, оставив Signal-сценарии.

## Scope

- `features/{dashboard,finance,trading,orders,journal,statistics,watchlist,testing,sandbox,trade,trades,portfolio,workspace,tasks,notes,vault,files,import,health,notifications,settings,auth}/**`.
- Удалены orphan `features/reports/` и `components/robots-tab.tsx`, мёртвые `trades-panel`/`TokenBlock` (оставлен `tokenNetworkLabel`); `orders-query` вынесен в `lib/orders-query.ts`.
- Без изменения бизнес-логики/БД/миграций.

## Non-goals

- Редизайн Signal, универсальная дизайн-система, production без явного одобрения.

## Acceptance criteria

- [x] нет `useSignalDesign`/`useStudioDesign`/`useUi2Scope` в фичах
- [x] legacy-компоненты и orphan-файлы удалены после проверки
- [x] Signal-сценарии сохранены; typecheck и unit-тесты зелёные

## История статусов

| Дата       | Статус | Кто       | Комментарий / ссылка                                       |
| ---------- | ------ | --------- | ---------------------------------------------------------- |
| 2026-12-27 | done   | team-lead | legacy-фичи и orphan-файлы удалены; Playwright Signal PASS |
