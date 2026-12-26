# T-025 — Синхронизировать `apps/e2e/tests/finance.spec.ts` с актуальным UI

- **State:** done
- **Priority:** P2
- **Type:** fix
- **Requester:** Owner (решение «1+2+3»)
- **Owner (роль / agent id):** frontend-engineer (сессия фиксируется ниже)
- **Session ID:** ses_d4bac5f4dffeFyAtkqXz7AyD2j
- **Depends on:** — (T-015/T-020 `done`)
- **SLA / deadline:** оценка 0.5–1 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/file-structure-rework` (текущее рабочее дерево)
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-025.md`
- **Journal entry:** `docs/journal/2026-12.md` (вносит Lead)

## Цель

Синхронизировать acceptance-спеку `apps/e2e/tests/finance.spec.ts` с фактической информационной архитектурой раздела Finance: обзор на `/finance` («Счета» + «Последние операции»), а показатели/периоды/график — на `/finance/statistics`. UI и продуктовый код не меняются; покрытие сценария не ослабляется.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/frontend-engineer.md`
- `apps/e2e/AGENTS.md`, `apps/e2e/playwright.config.ts`, `apps/e2e/global-setup.ts`
- `apps/e2e/tests/finance.spec.ts`
- `apps/web/src/features/finance/finance-page.tsx`, `finance-overview.tsx`, `finance-statistics.tsx`, `finance-tabs.ts`, `finance-visuals.tsx`, `finance-period.ts`
- `docs/state/handoffs/2026-12-26-T-015.md`, `docs/state/handoffs/2026-12-26-T-020-review.md` (известное pre-existing падение 15/16)
- `docs/state/CURRENT.md` §5 («Тесты»)

## Scope (разрешённые пути)

- `apps/e2e/tests/finance.spec.ts` — только синхронизация ожиданий/навигации с текущим UI (перенос проверок статистики на `/finance/statistics`, добавление проверок обзора `/finance`), без изменения API-фикстур и бизнес-сценария
- `docs/state/tasks/T-025-sync-finance-e2e-spec.md` (свой прогресс/статус)
- `docs/state/handoffs/2026-12-27-T-025.md` (handoff)
- **Docs impact:** `docs/journal/2026-12.md` и `docs/state/CURRENT.md` §5 — обновляет Lead; `docs/reference/*` не меняются.

## Non-goals

- Не менять UI/продуктовый код, API-контракты, схему БД, миграции, production.
- Не ослаблять сценарий и не удалять содержательные проверки: «Чистый капитал»/периоды/тултип графика должны проверяться там, где они фактически отрисованы; на обзоре добавить фактические проверки «Счета»/«Последние операции»/балансов.
- Не менять другие e2e-спеки; не трогать `docs/state/BOARD.md` и `docs/journal/2026-12.md` (зона Lead); без `git add`/commit.

## Acceptance criteria

- [x] `finance.spec.ts` отражает текущую IA: на `/finance` проверяются заголовок `Finance`, вкладка `Обзор` (`aria-selected`), обзор (`Счета`, `Последние операции`, балансы карты `750,00 BYN` и наличных `100,00 BYN` в строках счетов, операция `Зарплата`); переход на вкладку `Статистика` (`/finance/statistics`) и там — `Чистый капитал`, отсутствие `Net worth`, `850,00 BYN`, пресеты периода (`Текущий месяц`, `Прошлый месяц`, `Выбрать месяц`, `За год`, `За всё время`) в группе `Период статистики`, выбор месяца, график `Доходы и расходы по месяцам` с тултипом.
- [x] Остальные шаги сценария (категории/цвет/редактирование, операции, счета, кредит, отсутствие вкладки «Импорт») сохранены без ослабления.
- [x] `npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/finance.spec.ts` на одноразовой тестовой БД — PASS (1/1, 22.0s); полный `playwright test` (16 спек) — 16/16 PASS (5.6m).
- [x] `npx pnpm@10.20.0 typecheck` PASS; `npx prettier --check apps/e2e/tests/finance.spec.ts` PASS; `npx eslint apps/e2e/tests/finance.spec.ts` PASS; продуктовый код/схема/миграции не изменены (diff этого шага: только `apps/e2e/tests/finance.spec.ts` + карточка/handoff).
- [x] Handoff и карточка обновлены; `team:check` PASS; `docs:check` после `pnpm docs:index` Lead — PASS. QA PASS (`docs/state/handoffs/2026-12-27-T-025-review.md`).

## Проверки (verification commands)

```bash
source "C:/Users/user/AppData/Local/Temp/opencode/nexter-test-env.sh"
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/finance.spec.ts
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test
npx pnpm@10.20.0 typecheck
npx prettier --check apps/e2e/tests/finance.spec.ts
```

Окружение: локальный PostgreSQL `127.0.0.1:5432`, одноразовая БД `nexter_test_pw_rework` (миграции применены); Playwright использует Chromium из кэша (без `PLAYWRIGHT_CHANNEL`). Тестовые env-переменные — во временном файле вне репозитория (не коммитить).

## Риски / заметки

- Известное pre-existing падение `finance.spec.ts:127`: тест ожидал «Чистый капитал» на `/finance`, но после разбиения финансов (`14d842e`, 2026-12-05) показатель находится на `/finance/statistics`; UI и тест в плане T-003…T-024 не менялись.
- На `/finance/statistics` два SegmentedControl: переключатель «Финансы/Крипта» (`role=tablist`) и периоды (`role=group`, кнопки с `aria-pressed`); на странице одновременно только один набор period-кнопок.
- Тест destructive для тестовой БД (truncate auth/finance-related таблиц) — только одноразовая `nexter_test_pw_rework`.
- Пароли/ключи — только временные тестовые (вне репозитория); production не затрагивается.
- Факт синхронизации (2026-12-27): проверки обзора `/finance` перенесены на фактическую IA (`FinanceOverview`), проверки `Чистый капитал`/`850,00 BYN`/пресетов/графика — на `/finance/statistics` (`FinanceStatistics`); период-кнопки скоупированы в `group` `Период статистики` (на странице два `SegmentedControl`). Все прежние шаги сценария сохранены без изменений; полный прогон Playwright 16/16 PASS (включая ранее падавший `finance.spec.ts:127`).

## История статусов

| Дата       | Статус    | Кто               | Комментарий / ссылка                                                                                                                                                                                                        |
| ---------- | --------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-27 | backlog   | team-lead         | создана по решению владельца «1+2+3»                                                                                                                                                                                        |
| 2026-12-27 | ready     | team-lead         | scope/AC/проверки зафиксированы; передаётся frontend-engineer                                                                                                                                                               |
| 2026-12-27 | in_review | frontend-engineer | finance.spec.ts синхронизирован с IA; finance 1/1, полный Playwright 16/16, typecheck/prettier/eslint PASS; handoff `2026-12-27-T-025.md`                                                                                   |
| 2026-12-27 | done      | team-lead         | QA PASS (`docs/state/handoffs/2026-12-27-T-025-review.md`): diff +34/−12 только обзор/статистика, остальные шаги без изменений; Playwright 16/16 (QA), typecheck/lint/format/team/docs PASS; журнал/CURRENT/BOARD обновлены |
