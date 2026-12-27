# T-027 — Интегрировать `origin/main` (120 коммитов), проверить merged-состояние и задеплоить в production

- **State:** in_progress
- **Priority:** P1
- **Type:** infra · release
- **Requester:** Owner (решение «объединить и выкатить в прод, чтобы понимать что всё ок»)
- **Owner (роль / agent id):** team-lead (координация; subagents: backend/frontend/docs/qa)
- **Session ID:** текущая сессия Lead (`ses_d4d4ad1b6ffdxMvvgnYgdnh2tD` / новый каталог `D:\Работа\AI-Development\Projects\Nexter-App`)
- **Depends on:** T-001…T-026 (done)
- **SLA / deadline:** 2026-12-27 (одна сессия); heartbeat по этапам merge/tests/deploy
- **Branch / worktree:** `refactor/file-structure-rework` (merge `origin/main` `918e692` в `5d4e835`); целевая ветка `main`
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-027.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Безопасно объединить накопленный рефакторинг с актуальным `origin/main` (120 коммитов: Signal/UI 2.0, Health, Sandbox V2, finance/trading redesign, 68 миграций), проверить merged-состояние полным набором гейтов и выкатить в production с предварительным шифрованным бэкапом, зафиксированным rollback target и post-deploy проверками.

## Scope

- Разрешение конфликтов merge в `apps/**`, `packages/**`, `docs/**`, `AGENTS.md`, конфигах.
- Интеграционные baseline-обновления (`eslint.config.mjs`, `scripts/lint/boundaries-selftest.mjs`) с тикетом T-027.
- Прогон `format:check`, `lint`, `typecheck`, `test`, `build`, полного Playwright на одноразовой БД; целевые API e2e при возможности.
- Шифрованный pre-deploy backup, push в `origin/main`, мониторинг Railway deploy, production smoke, документы/журнал/BOARD.

## Non-goals

- Новые продуктовые фичи, изменение бизнес-логики/security-гейтов/схемы БД/миграций сверх уже вошедших в `origin/main`.
- Деплой в production без бэкапа/rollback-плана; destructive-операции с БД; push чужих веток.
- Возврат разбиений `token-trade-drawer`/`testing-page` (отложено отдельной задачей после релиза).

## Acceptance criteria

- [ ] Merge `origin/main` разрешён без потери upstream-функций; маркеров конфликтов нет; `main` fast-forward/merge-ready.
- [ ] `format:check`, `lint`, `typecheck`, `test`, `build` — PASS (или явно зафиксированные pre-existing отличия).
- [ ] Полный Playwright (30 спеков / 44 теста) на свежей одноразовой БД — PASS; критические API e2e — PASS (или зафиксировано).
- [ ] Документация (`AGENTS.md`, `CURRENT.md`, справочники/гайды, BOARD, журнал) актуализирована.
- [ ] Свежий шифрованный backup production снят и round-trip проверен; rollback target зафиксирован (`05896471-00b5-4bae-90cd-c19b51ee7eff`, `918e692`).
- [ ] `origin/main` запушен; Railway deployment `SUCCESS`; production smoke (`/health`, `/ready`, `/ui-config.js`, bundle, deep links, 401, миграции 68) PASS; факты записаны в журнал/CURRENT.

## История статусов

| Дата       | Статус      | Кто       | Комментарий / ссылка                                                                                        |
| ---------- | ----------- | --------- | ----------------------------------------------------------------------------------------------------------- |
| 2026-12-27 | in_progress | team-lead | merge origin/main в ветку; конфликты кода разрешены, typecheck/lint/test/build PASS, Playwright выполняется |
