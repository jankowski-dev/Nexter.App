# T-027 — Интегрировать `origin/main` (120 коммитов), проверить merged-состояние и задеплоить в production

- **State:** done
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

- [x] Merge `origin/main` разрешён без потери upstream-функций; маркеров конфликтов нет; `main` fast-forward/merge-ready. — merge-коммит `8816201` (родители `5d4e835` + `918e692`), `main` запушен.
- [x] `format:check`, `lint`, `typecheck`, `test`, `build` — PASS. — `format:check` PASS; `lint` PASS (0 errors / 3 pre-existing warnings `public/theme.js`, selftest 20/20); `typecheck` PASS; `test` PASS (API 84/453/223 skipped, web 112/590, contracts 11/76, db 2/2, strategies 3/54, sandbox-core 27/294); `build` PASS.
- [x] Полный Playwright (30 спеков / 44 теста) на свежей одноразовой БД — PASS; критические API e2e — PASS (или зафиксировано). — Playwright 44/44 PASS (15.0m) на `nexter_test_deploy` (68 миграций/87 таблиц); полный DB-backed API e2e локально после merge не перезапускался (CI workflow на push; зафиксировано в handoff/CURRENT).
- [x] Документация (`AGENTS.md`, `CURRENT.md`, справочники/гайды, BOARD, журнал) актуализирована. — docs-curator + Lead; `docs:check`/`team:check` PASS.
- [x] Свежий шифрованный backup production снят и round-trip проверен; rollback target зафиксирован (`05896471-00b5-4bae-90cd-c19b51ee7eff`, `918e692`). — backup `nexter-2026-12-27T00-12-35-925Z.dump.enc` (39 104 703 байт; enc SHA-256 `4d7384aa…`; plaintext SHA-256 `cb4f9bd0…`; `pg_restore --list` 674/99).
- [x] `origin/main` запушен; Railway deployment `SUCCESS`; production smoke (`/health`, `/ready`, `/ui-config.js`, bundle, deep links, 401, миграции 68) PASS; факты записаны в журнал/CURRENT. — deployment `17aa729a-cf55-4ad6-ba34-063613444e40` (`SUCCESS`, commit `8816201`), smoke PASS, 68 миграций подтверждены по SSH.

## История статусов

| Дата       | Статус      | Кто       | Комментарий / ссылка                                                                                                                                |
| ---------- | ----------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-27 | in_progress | team-lead | merge origin/main в ветку; конфликты кода разрешены, typecheck/lint/test/build PASS, Playwright выполняется                                         |
| 2026-12-27 | in_review   | team-lead | merge-коммит `8816201`; `format:check`/`lint`/`typecheck`/`test`/`build`/Playwright 44/44 PASS; docs обновлены; pre-deploy backup снят и проверен   |
| 2026-12-27 | done        | team-lead | push `main` → Railway deployment `17aa729a-cf55-4ad6-ba34-063613444e40` SUCCESS; production smoke PASS (68 миграций); handoff `2026-12-27-T-027.md` |
