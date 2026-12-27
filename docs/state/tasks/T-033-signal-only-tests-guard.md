# T-033 — Переписать unit/e2e тесты под Signal-only и добавить guard

- **State:** done
- **Priority:** P1
- **Type:** tests
- **Requester:** Owner (план `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`)
- **Owner (роль / agent id):** team-lead
- **Depends on:** T-029…T-032
- **SLA / deadline:** по готовности; heartbeat по этапам
- **Branch / worktree:** `refactor/signal-only-cleanup`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-033.md`

## Цель

Переписать unit/e2e тесты под Signal-only и добавить guard против возврата UI2/Studio-токенов.

## Scope

- Web unit-тесты: `ui-preferences.test.ts`, `interface-settings-page.test.tsx`, `segmented-control.test.tsx` и тесты затронутых фич; удалены `design.test.tsx`, `ui-v2.test.tsx` и тесты удалённого legacy.
- E2E: `themes.spec.ts` (2 теста: Signal Light/Dark + миграция legacy), `studio-design.spec.ts`/`ui-v2.spec.ts` удалены; `ui-v2-*` переименованы в `signal-*` и очищены; `auth-scene`, `health`, `phase5`, `sandbox-v2`, `signal-p0-order-tasks` обновлены.
- Guard: `scripts/lint/signal-only-guard.mjs` подключён в `pnpm lint` (CI использует `pnpm lint`).

## Non-goals

- Редизайн Signal, ослабление acceptance-тестов, production без явного одобрения.

## Acceptance criteria

- [x] Studio/UI2-тесты удалены или переписаны на Signal/Signal Dark
- [x] все полезные Signal-проверки сохранены; Playwright 43/43 PASS
- [x] guard запрещает возврат UI2/Studio-токенов; lint/CI зелёные

## История статусов

| Дата       | Статус | Кто       | Комментарий / ссылка                                    |
| ---------- | ------ | --------- | ------------------------------------------------------- |
| 2026-12-27 | done   | team-lead | тесты и guard готовы; Playwright 43/43 PASS (29 спеков) |
