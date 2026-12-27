# T-029 — Убрать UI 2.0 из API/контрактов/env и перевести тему на Signal + Signal Dark

- **State:** done
- **Priority:** P1
- **Type:** infra · refactor
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead (backend/frontend части — team-lead)
- **Depends on:** T-028
- **SLA / deadline:** по готовности; heartbeat по этапам
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-029.md`

## Цель

Убрать UI 2.0 из API/контрактов/env и оставить ровно две темы: Signal (light) и Signal Dark.

## Scope

- `apps/api/src/shared/config/{env,ui-config}.ts` + specs, `apps/api/src/main.ts`, `settings.service.ts`, `packages/contracts/src/settings/settings.ts`, `.env.example`, `apps/api/test/phase5.e2e.spec.ts`.
- `apps/web/public/{theme.js,ui-config.js}`, `apps/web/src/lib/ui-preferences.ts` + test.
- Без изменения бизнес-логики/БД/миграций.

## Non-goals

- Редизайн Signal, универсальная дизайн-система, изменение backend-логики/БД, production без явного одобрения.

## Acceptance criteria

- [x] `UI_V2_ENABLED` удалён из env/.env.example; `Settings.uiV2Enabled` удалён из contracts/API
- [x] `/ui-config.js` содержит только `__NEXTER_HEALTH_ENABLED__`; `theme.js`/`ui-preferences` поддерживают только `signal`/`signal-dark`
- [x] legacy localStorage мигрирует (`light/financial/studio → signal`, `dark → signal-dark`); `nexter-ui-version` удаляется
- [x] API typecheck 0 ошибок; env/ui-config specs, web `ui-preferences` tests и API tests PASS

## История статусов

| Дата       | Статус | Кто       | Комментарий / ссылка                                                  |
| ---------- | ------ | --------- | --------------------------------------------------------------------- |
| 2026-12-27 | done   | team-lead | env/contracts/API/theme.js/ui-preferences очищены; API typecheck PASS |
