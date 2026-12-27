# T-035 — Фундамент платформы переключаемых дизайнов (ADR 0117)

- **State:** done
- **Priority:** P1
- **Type:** feature · refactor · frontend
- **Requester:** Owner (решение 2026-12-27: опциональные дизайны, меняющие структуру/навигацию; быстрый цикл разработки и установки)
- **Owner (роль / agent id):** team-lead
- **Session ID:** текущая сессия Lead
- **Depends on:** T-028…T-034 (done; Signal-only база)
- **SLA / deadline:** по готовности
- **Branch / commit:** `feat/design-platform` (от `main` `3d70e84`) → fast-forward `main` `1bd2960`; production deployment `001626ea-0c1f-47d6-8405-fc28b8be851c` (SUCCESS)
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-035.md`

## Цель

Заложить фундамент платформы, позволяющей разрабатывать и устанавливать новые дизайны как отдельные пакеты с собственными оболочкой, навигацией и экранами, переключать их опционально (Signal всегда доступен как default/fallback) и быстро проверять через инструменты и dev-галерею — без изменения бизнес-логики, API, БД и production.

## Scope

- `apps/web/src/designs/**`: контракт, экранные ID, реестр, предпочтения, bootstrap, провайдер, `DesignScreen`, `DesignPicker`, dev-галерея, встроенный пакет `signal`.
- `apps/web/src/main.tsx`, `app/{root-layout,auth-layout,router}.tsx`, `features/settings/interface-settings-page.tsx`, `lib/ui-preferences.ts`, `public/theme.js`.
- `scripts/design/{new,check}.mjs`, `package.json` (`design:new`, `design:check`, `lint`), `eslint.config.mjs` (router baseline T-035).
- Docs: spec/plan/ADR 0117, `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md`, `CURRENT.md`, `BOARD.md`, журнал, карточка/handoff.

## Non-goals

- Реализация конкретного нового дизайна (ждёт референсы владельца).
- Изменение API/контрактов/БД/миграций/security-гейтов; production-деплой.
- Полный вынос Signal CSS в пакет и семантические хуки (Phase 2).

## Acceptance criteria

- [x] Контракт/реестр/предпочтения: `DesignManifest`, `DesignModule`, `DesignShellProps`, `DesignScreenId`, lazy registry, `nexter-design`, fallback Signal.
- [x] Runtime: `DesignProvider`/bootstrap, `theme.js` читает `nexter-design`, `data-design` не сбрасывается; переключение без перезагрузки, fallback при ошибке/unknown.
- [x] Signal как пакет: `designs/signal/{manifest.json,index.tsx,shell.tsx,auth-layout.tsx}`; `root-layout`/`auth-layout` рендерят активный дизайн; визуал Signal 1:1.
- [x] `DesignScreen` подменяет экран по `resolveDesignScreenId(pathname)`, иначе Signal-представление; `DesignPicker` в `Настройки → Интерфейс`; `?nexter-design=<id>` escape hatch.
- [x] `pnpm design:new <slug>` и `pnpm design:check` (в `pnpm lint`); dev-галерея `/_design` только в dev; CSS нового дизайна scoped.
- [x] Unit/e2e/format/lint/typecheck/build/docs/team PASS (Playwright 44/44); временный второй дизайн проверен в браузере (переключение/перезагрузка/возврат) и удалён.
- [x] Production deploy после явного одобрения владельца: deployment `001626ea-0c1f-47d6-8405-fc28b8be851c` (`1bd2960`) SUCCESS, smoke PASS; backup `nexter-2026-12-27T17-58-05-020Z.dump.enc` проверен; rollback target `e65ef674…` (`f02273f`).

## История статусов

| Дата       | Статус      | Кто       | Комментарий / ссылка                                                                                                         |
| ---------- | ----------- | --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-27 | in_progress | team-lead | spec/ADR 0117/план утверждены; ветка `feat/design-platform`; реализация фундамента                                           |
| 2026-12-27 | done        | team-lead | все гейты PASS; временный второй дизайн проверен и удалён; production не затронут                                            |
| 2026-12-27 | done        | team-lead | Owner одобрил merge/deploy; `main` `1bd2960` → Railway `001626ea-0c1f-47d6-8405-fc28b8be851c` SUCCESS; production smoke PASS |
