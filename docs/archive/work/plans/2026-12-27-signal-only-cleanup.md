---
id: signal-only-cleanup-2026-12-27
type: plan
status: done
date: 2026-12-27
completed: 2026-12-27
deployed: e65ef674-18f3-4f88-9107-696e0fef80a7
owner: team-lead
spec: null
adr: null
deployed: null
tags: [frontend, design, cleanup, signal, themes, ui2, legacy]
---

# План: Signal-only — полная чистка Studio, legacy-дизайнов и UI 2.0

> **HISTORICAL, NOT CURRENT** — план выполнен 2026-12-27: T-028…T-034 `done`; production deploy `e65ef674-18f3-4f88-9107-696e0fef80a7` (commit `f02273f`) SUCCESS, Playwright 43/43. Перенесён в архив; актуальное состояние — `docs/state/CURRENT.md`, журнал — `docs/journal/2026-12.md`.
> Цель владельца: оставить только **Signal (светлая)** и **Signal Dark**; Studio, классические темы, UI 2.0 и весь связанный мёртвый код/CSS удалить.
> Правила: `agents/PROTOCOL.md`, `docs/DOCS_SYSTEM.md`, `AGENTS.md`. Каждая фаза — отдельная задача с AC/проверками; без изменения бизнес-логики, API-данных, схемы БД и миграций.

## 1. Цель и результат

После выполнения плана в активном коде и runtime остаются ровно два оформления:

- `signal` — светлая тема по умолчанию (`data-design="signal"`, `data-theme="light"`);
- `signal-dark` (`data-design="signal"`, `data-theme="dark"`).

Удаляются:

- Studio-тема, её shell, legacy-страницы/компоненты и CSS;
- классические Light/Dark/Financial (если где-то остались следы);
- весь слой UI 2.0 как отдельная сущность: флаг `UI_V2_ENABLED`, поле контракта `uiV2Enabled`, `__NEXTER_UI_V2_ENABLED__`, `data-ui`, `data-ui-scope`, `Ui2ScopeProvider`/`useUi2Scope`, переключатель UI 2.0 в настройках;
- `DesignProvider`/`useSignalDesign`/`useStudioDesign` и ветвления Signal/Studio;
- legacy-CSS, Studio-селекторы, старые feature-CSS, мёртвые компоненты/файлы и тесты, проверяющие удалённые варианты.

Сохраняются без изменения поведения: сам Signal (визуал 1:1), Signal Dark, Signal-предпочтения (плотность/акцент/тикер/live/motion/reset), цвета positive/negative, Health, Sandbox V2, auth/app-lock, все пользовательские сценарии и API.

**Не цель этого плана:** универсальная дизайн-система/токены будущего (следующий этап после чистки), редизайн Signal, изменение финансовой/налоговой логики, удаление backend-эндпоинтов Sandbox/Health, деплой без явного одобрения владельца.

## 2. Baseline (факты на 2026-12-27, production `8816201`)

### 2.1. Темы и код

- `ThemePreference = 'signal' | 'signal-dark' | 'studio'`; `DesignSkin = 'signal' | 'studio'`; `UiVersion = 'legacy' | 'v2'`; `Ui2Scope = 'settings-workspace' | 'trading-finance' | null` (`apps/web/src/lib/ui-preferences.ts`, `design.tsx`, `ui-v2.tsx`).
- `theme.js` до отрисовки читает `nexter-theme`, `nexter-ui-version`, применяет `data-design`, `data-theme`, `data-ui="v2"`, `data-ui-scope`, `data-density/accent/ticker/motion`.
- `useSignalDesign`/`useStudioDesign`/`DesignProvider` используются в ~55 файлах (shell, auth, dashboard, finance, trading, watchlist, testing, sandbox, tasks, notes, vault, files, settings, trade drawer, workspace, UI-примитивы).
- `useUi2Scope`/`Ui2ScopeProvider` — 10 компонентов + `lib/ui-v2.tsx`/тест; `root-layout.tsx` выставляет `data-ui-scope` по пути.
- `interface-settings-page.tsx` содержит переключатель `Выключить/Включить UI 2.0`, выбор Studio и Signal-предпочтения; `readUiVersion`/`writeUiVersion` живут в `ui-preferences.ts`.
- `root-layout.tsx` содержит обе оболочки: `SignalShell` и legacy `studio-stage` (rail/header/mobile nav); `auth-layout.tsx` содержит legacy `AuthFrame` + `SignalAuthLayout`.

### 2.2. API / контракты / env

- `UI_V2_ENABLED` (`apps/api/src/shared/config/env.ts`, `.env.example`), `uiV2Enabled` в `Settings` (`packages/contracts/src/settings/settings.ts`), `settings.service.ts`, `renderUiConfigScript(uiV2Enabled, healthEnabled)` (`apps/api/src/shared/config/ui-config.ts`, `main.ts`), `__NEXTER_UI_V2_ENABLED__` в `theme.js`/e2e-моках.
- `/ui-config.js` и `/theme.js` отдаются с `Cache-Control: no-store`; `/ui-config.js` нужен также для `__NEXTER_HEALTH_ENABLED__`.
- `apps/web/public/ui-config.js` — статическая заглушка для dev/build; `apps/web/public/theme.js` — pre-paint скрипт.

### 2.3. CSS (38 579 строк в 14 файлах; 2 147 `!important`)

| Файл                                                                                                                                                    |  Строк | Особенности                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -----: | ---------------------------------------------------------------------------------------------- |
| `signal-mock.css`                                                                                                                                       | 12 279 | ядро Signal-страниц, 2 256 селекторов `html[data-design='signal']`, 75 `!important`            |
| `ui-v2.css`                                                                                                                                             |  7 601 | 864 упоминания `data-ui`, 1 132 `!important`; **Signal сейчас зависит от этих правил**         |
| `styles.css`                                                                                                                                            |  6 296 | Tailwind import/темы шрифтов + legacy/Studio-правила (156 упоминаний Studio, 541 `!important`) |
| `features/finance/finance.css`                                                                                                                          |  3 927 | 33 `data-ui`, 226 `!important`                                                                 |
| `features/sandbox/sandbox-v2.css`                                                                                                                       |  3 691 | 549 `data-ui`, 6 `!important`                                                                  |
| `features/health/health.css`                                                                                                                            |  2 756 | fallback-токены под Studio legacy, 33 `!important`                                             |
| `signal.css`                                                                                                                                            |    934 | remap UI 2.0 токенов + Signal shell, 63 `!important`                                           |
| `features/trade/signal-order-modal.css`                                                                                                                 |    591 | Signal order modal, 39 `!important`                                                            |
| `signal-preferences.css`                                                                                                                                |    163 | Signal-предпочтения, 4 `!important`                                                            |
| `features/trading/signal-trading-fixes.css`                                                                                                             |    125 | Signal-фиксы                                                                                   |
| `features/finance/signal-finance-extra.css`                                                                                                             |    101 | Signal-finance                                                                                 |
| `features/tasks/signal-tasks-fixes.css`                                                                                                                 |     71 | Signal-tasks                                                                                   |
| `signal-mock-overrides.css`                                                                                                                             |     44 | Signal-оверрайды                                                                               |
| `styles.css`/feature CSS импортируются из `main.tsx` и страниц (`finance-page`, `health-page`, `tasks-page`, `signal-trading-ui`, `token-trade-drawer`) |

**Критично:** `html[data-ui='v2']` и `data-ui-scope` используются не только legacy-кодом, но и активным Signal CSS (`ui-v2.css`, `sandbox-v2.css`, `finance.css`, `signal.css`, `signal-mock.css`, `signal-settings-frame.tsx`). Нельзя просто удалить `ui-v2.css` или атрибуты до миграции селекторов на Signal-scope.

### 2.4. Тесты

- Web unit-тесты с Studio/UI2/темами: `lib/design.test.tsx`, `lib/ui-v2.test.tsx`, `lib/ui-preferences.test.ts`, `features/settings/interface-settings-page.test.tsx`, `components/ui/segmented-control.test.tsx`, `features/files/file-groups.test.ts`.
- E2E (12 файлов): `auth-scene`, `studio-design`, `ui-v2`, `ui-v2-stage1`, `ui-v2-stage2`, `ui-v2-stage2b`, `ui-v2-remaining`, `ui-v2-trading-overview`, `health`, `phase5`, `sandbox-v2`, `signal-p0-order-tasks` — часть проверяет реальные Signal-сценарии и должна быть **переписана/переименована**, а не удалена целиком.
- Playwright всего 30 спеков / 44 теста; в CI — Chrome channel.

### 2.5. Кандидаты в мёртвый код (проверить dead-code-сканом перед удалением)

- `apps/web/src/features/reports/reports-page.tsx` — не импортируется после upstream-merge (orphan).
- `apps/web/src/components/robots-tab.tsx` — обёртка T-005, проверить отсутствие импортов.
- Legacy-компоненты/ветки: `dashboard-feed`, `dashboard-metrics`, `task-aquarium`, старые finance-компоненты (`finance-overview/journal/accounts/statistics`), legacy `TradingOverview`/`OrdersPage`/`JournalPage`, `SandboxPage` и `sandbox-replay-*`/`sandbox-strategies-tab`, legacy Settings-формы, `AuthFrame`/`AuthBackdrop`, старые ветки в `testing-page.tsx`/`token-trade-drawer.tsx` и т.п. Удалять только после удаления веток и подтверждения отсутствия импортов.

## 3. Целевая структура

- **Темы:** `ThemePreference = 'signal' | 'signal-dark'`; `data-design="signal"` всегда; `data-theme="light|dark"`; никаких `data-ui`/`data-ui-scope`/Studio-атрибутов.
- **Pre-paint:** `theme.js` читает только `nexter-theme` (`signal|signal-dark`, старые значения мигрируются), Signal-предпочтения и positive/negative; `nexter-ui-version` удаляется/игнорируется; flash-free.
- **Компоненты:** нет `useSignalDesign`/`useStudioDesign`/`DesignProvider`/`useUi2Scope`; Signal-разметка безусловна; UI-примитивы содержат только актуальные варианты.
- **CSS:** только Signal-слои: база (Tailwind + шрифты/reset) + Signal tokens/shell + Signal pages + Signal preferences + нужные feature CSS (health, sandbox-v2, order-modal, finance-extra, fixes). Ни одного Studio/`data-ui`/legacy-селектора. Ориентир после чистки: CSS ≤ ~20–22 тыс. строк (сокращение ~40–45%), `!important` кратно меньше; точные цифры — по итогам coverage-аудита.
- **API/contracts:** нет `UI_V2_ENABLED` и `Settings.uiV2Enabled`; `/ui-config.js` содержит только `window.__NEXTER_HEALTH_ENABLED__` (путь можно оставить техническим или переименовать отдельной задачей); схема БД/миграции не меняются.
- **Документы:** ADR 0116 (заменяет/дополняет ADR 0115 в части удаления Studio/UI2), актуализированы `CURRENT.md`, `reference/ARCHITECTURE.md`, `OPERATIONS.md`, `TROUBLESHOOTING.md`, `SECURITY.md`, `docs/runbooks/{operations,railway}.md`, `apps/web/AGENTS.md`, `AGENTS.md`, журнал/BOARD.

## 4. Фазы и предварительные задачи

> ID предварительные (T-028…T-034); карточки создаются Team Lead после утверждения плана. Параллелить можно только задачи без пересечения файлов.

### T-028 — Baseline, ADR 0116 и защитные проверки (без изменения продукта)

- Зафиксировать текущее поведение Signal Light/Dark: скриншоты ключевых страниц/состояний (dashboard, trading overview/tokens/orders/journal/statistics/robots/sandbox, finance все 4 вкладки + модалки, workspace tasks/notes/secrets/files, health все вкладки, settings, auth/login/setup/2FA/recovery/reset, app lock, mobile 390, drawers/modals/pickers, пустые/ошибочные состояния).
- Замерить CSS/JS coverage по маршрутам (Chrome DevTools Coverage через Playwright) и статический список используемых классов/селекторов; сохранить как артефакт/скрипт аудита (не коммитить временные скриншоты в git).
- Написать ADR 0116 `signal-only-themes-remove-ui2-legacy` (последствия: удаление UI2/Studio, контракт `Settings` без `uiV2Enabled`, localStorage-миграция, rollback = redeploy предыдущего образа; без миграции БД).
- Проверить dead-code кандидатов (grep/TS unused/knip или аналогичный read-only скан), составить итоговый список удаления.
- AC: ADR/план согласованы; baseline-скриншоты и coverage-отчёт есть; продукт не изменён; существующие тесты зелёные.

### T-029 — Убрать UI 2.0 из API/контрактов/env и перевести тему на 2 значения

- API/contracts: удалить `UI_V2_ENABLED` из `env.ts`, `.env.example`; `uiV2Enabled` из `Settings`/`settings.service.ts`; `renderUiConfigScript(healthEnabled)` — только Health-флаг (обновить `main.ts`, `ui-config.ts`/spec); обновить API e2e (`phase5`, health/e2e, где ждут `uiV2Enabled`), web `use-settings.ts`; `apps/web/public/ui-config.js` — только health placeholder.
- `ui-preferences.ts`: `ThemePreference = 'signal'|'signal-dark'`; удалить `UiVersion`, `Ui2Scope`, `readServerUiV2Enabled`, `read/writeUiVersion`, `resolveUi2Scope`, `isUi2Stage1Path`, UI2-поля `applyDocumentAppearance`; маппинг legacy: `light`/`financial`/`studio` → `signal`, `dark` → `signal-dark` (сохранить `signal-dark`); удалить `nexter-ui-version` из localStorage при первом чтении.
- `theme.js`: удалить `uiV2`/`data-ui`/`data-ui-scope`/`nexter-ui-version`; оставить `data-design="signal"` и `data-theme`; сохранить Signal-предпочтения, positive/negative, pre-paint миграцию; `public/ui-config.js` обновить.
- Удалить `lib/ui-v2.tsx`/тест, `lib/design.tsx`/тест — либо на этом шаге заменить `useSignalDesign` на безусловный Signal в следующей задаче; на время перехода допустимо оставить временный технический `data-ui="v2"` только если CSS ещё не мигрирован (он удаляется в T-030; в финале — 0 вхождений).
- Обновить `lib/ui-preferences.test.ts`, API specs; проверить `pnpm build:packages`, typecheck, тесты.
- AC: в API/контрактах/`theme.js`/localStorage нет UI 2.0; приложение работает в Signal/Signal Dark; старые значения темы безопасно мигрируют; БД/миграции не затронуты.

### T-030 — CSS: миграция на Signal-only и удаление legacy/Studio/UI2 стилей

- **Шаг A (без изменения внешнего вида):** заменить активные селекторы `html[data-ui='v2']`/`[data-ui-scope=...]` в `ui-v2.css`, `signal.css`, `signal-mock.css`, `sandbox-v2.css`, `finance.css`, `signal-settings-frame.tsx` на Signal-scope (`html[data-design='signal']` или эквивалент), не меняя каскад/специфичность без проверки скриншотами.
- **Шаг B (аудит и слияние):** по coverage-отчёту и использованию классов перенести реально нужные Signal-правила из `ui-v2.css` и `styles.css` в Signal-слой; сохранить `@import 'tailwindcss'` и `@theme` шрифты; удалить Studio-блоки, legacy-селекторы, неиспользуемые правила; убрать дубли/`!important` там, где безопасно.
- **Шаг C (удаление файлов):** удалить `ui-v2.css`; вычистить legacy-часть `styles.css`; переработать/сократить `finance.css` (оставить только нужное Signal или перенести в Signal-файл); упростить `health.css` (убрать Studio fallback-комментарии/переменные, оставить валидные fallback при необходимости); `sandbox-v2.css` — Signal-only селекторы; `signal-mock.css` оставить ядром Signal-страниц; при необходимости объединить `signal-*-fixes`/overrides без изменения вида.
- Сохранить порядок подключения CSS, достаточный для Signal; проверить desktop 1440/1920 + mobile 390, light/dark, все маршруты и оверлеи.
- AC: визуальный паритет Signal Light/Dark подтверждён скриншотами; в активном CSS нет Studio/`data-ui`/`data-ui-scope`; удалены legacy CSS-файлы/правила; CSS-размер и `!important` заметно снижены; сборка/тесты зелёные.

### T-031 — Удалить Studio/legacy из оболочки, auth, настроек и UI-примитивов

- `root-layout.tsx`: оставить только `SignalShell`; удалить Studio rail/header/mobile nav, `HeaderClock`/`HeaderGroup`/`WalletControls` (если используются только legacy), `DesignProvider`/`Ui2ScopeProvider`; `AuthLayout` оставить только `SignalAuthLayout` (удалить `AuthFrame`/`AuthBackdrop`/legacy decor, если не нужны Signal).
- `main.tsx`: импорт только Signal-базовых CSS + нужных feature CSS; `src/lib/design.tsx`, `ui-v2.tsx` удалить.
- `interface-settings-page.tsx`: убрать Studio из выбора темы и переключатель UI 2.0; оставить Signal / Signal Dark, плотность/акцент/тикер/live/motion/reset, positive/negative, idle lock; обновить `interface-settings-page.test.tsx`.
- UI-примитивы с `useStudioDesign` (`section-tabs`, `attachments-panel`, `confirm-dialog`, `dialog`, `drawer`, `filter-tabs`, `page-header`, `segmented-control`, `time-field`): удалить Studio-ветки/варианты и Studio CSS-классы; оставить только используемые Signal-варианты; обновить `segmented-control.test.tsx`.
- Auth-страницы: удалить legacy-ветки `useSignalDesign` и лишние импорты; сохранить текущий Signal auth/app-lock UI.
- AC: нет `useStudioDesign`/`useSignalDesign`/`DesignProvider`/`useUi2Scope`/`data-ui`/`data-ui-scope` в shell/auth/UI; переключение Signal ↔ Signal Dark и все Signal-предпочтения работают; e2e/unit обновлены.

### T-032 — Удалить legacy-страницы и ветки в фичах

Разбить на 2–3 параллельные задачи по непересекающимся каталогам (после T-031):

- **T-032A — Dashboard/Finance/Trading/Orders/Journal/Watchlist/Testing:** убрать `if (signal)`/legacy-разметку, оставить Signal-компоненты (`SignalDashboard`, `TradingOverview` Signal-ветка, `SignalOrdersPage`, `SignalJournalPage`, `WatchlistPage` Signal-путь, `TestingPage` Signal-путь); удалить legacy-компоненты/хелперы после проверки импортов; упростить `token-trade-drawer.tsx` (Signal-only) при необходимости.
- **T-032B — Workspace/Tasks/Notes/Vault/Files/Settings/Import/Health/Sandbox/Trade/Trades:** удалить legacy-ветки и `Signal*`-обёртки там, где ветвление исчезает; сохранить `SandboxV2Page` и legacy `SandboxPage`/`sandbox-replay-*` удалить, если на них нет ссылок; удалить orphan `reports/reports-page.tsx`, `components/robots-tab.tsx` после dead-code-подтверждения; обновить unit-тесты.
- Проверять удаление через `tsc --noEmit` + grep + dead-code-скан; не трогать backend API/контракты/БД.
- AC: в фичах нет legacy-веток/файлов Studio; TypeScript/тесты зелёные; функциональность Signal-сценариев не изменилась.

### T-033 — Переписать и почистить тесты (Signal-only)

- Web unit: удалить `design.test.tsx`, `ui-v2.test.tsx`; переписать `ui-preferences.test.ts` (2 темы, миграция старых значений, отсутствие `nexter-ui-version`, positive/negative/prefs), `interface-settings-page.test.tsx` (без Studio/UI2), `segmented-control.test.tsx` (без studio-вариантов); обновить остальные затронутые тесты.
- E2E: `studio-design.spec.ts` удалить/заменить проверкой Signal Light/Dark; `ui-v2.spec.ts` заменить на `themes.spec.ts` (только Signal/Signal Dark, миграция legacy значений, отсутствие legacy UI); `ui-v2-stage1/stage2/stage2b/remaining/trading-overview` переименовать/очистить от Studio/UI2-веток, сохранив все полезные Signal-проверки; `auth-scene` удалить Studio click-to-reveal кейс; `health`/`phase5`/`sandbox-v2`/`signal-p0-order-tasks` обновить моки `/ui-config.js` (без `__NEXTER_UI_V2_ENABLED__`) и ожидания тем; проверить отсутствие Studio-кнопок/тумблеров.
- Добавить guard-скрипт (например, `scripts/lint/signal-only-guard.mjs`, запускать в `pnpm lint`/CI): запрещать в активных `apps/web/src`, `apps/web/public`, `apps/api/src`, `packages/contracts/src` и `apps/e2e/tests` токены `UI_V2`, `uiV2`, `useStudioDesign`, `useSignalDesign`, `data-ui`, `data-ui-scope`, `nexter-ui-version`, `data-design="studio"`, `studio-` (кроме разрешённых исторических миграционных строк, если останутся).
- AC: все unit/e2e зелёные; guard проходит; удалённые тесты не скрывают регрессии — ключевые Signal-проверки сохранены; число e2e-спеков/тестов зафиксировано в отчёте.

### T-034 — Финальная проверка, документация, релиз

- Полный набор: `format:check`, `lint`, `typecheck`, `test`, `build`, полный Playwright (на свежей тестовой БД), `docs:check`, `team:check`; сравнение метрик до/после (CSS-строки/байты, `!important`, число legacy-файлов, bundle size).
- Документы: ADR 0116, `docs/state/CURRENT.md`, `docs/reference/{ARCHITECTURE,OPERATIONS,TROUBLESHOOTING,SECURITY,API,DATA_MODEL}.md`, `docs/runbooks/{operations,railway,restore}.md` (убрать `UI_V2_ENABLED`/Studio/UI2 из инструкций, обновить smoke-чеклист: `/ui-config.js` только `__NEXTER_HEALTH_ENABLED__`, `/theme.js` — Signal/Dark), `apps/web/AGENTS.md`, `AGENTS.md`, `docs/journal/2026-12.md`, `docs/state/BOARD.md`, handoff.
- Релиз — только после QA PASS и явного одобрения владельца: свежий шифрованный backup, rollback target (текущий deployment), push, Railway deploy, production smoke (health/ready/flags/bundle/deep links/401), запись deployment id/фактов.
- AC: все гейты зелёные; визуальный паритет Signal Light/Dark подтверждён; docs/guard не содержат UI2/Studio в активной зоне; production работает на Signal-only.

## 5. Риски и меры

| Риск                                                                                                | Мера                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Signal CSS зависит от `data-ui='v2'`/`data-ui-scope` и `ui-v2.css`                                  | Сначала T-030A миграция селекторов/scope с проверкой скриншотов, только потом удаление файлов                                                                                                                 |
| Случайно удалить CSS/компоненты, используемые Signal (общие примитивы, health, sandbox-v2, модалки) | CSS coverage + статический grep использованных классов, dead-code-скан, обязательные скриншоты всех маршрутов/состояний                                                                                       |
| Потеря визуала/поведения Signal при удалении legacy-веток                                           | Baseline-скриншоты до T-028 + визуальная проверка после каждой фазы; unit/e2e не ослаблять                                                                                                                    |
| Поломка контракта `Settings`/`phase5`/web из-за удаления `uiV2Enabled`                              | API+web менять в одной задаче/релизе, обновить тесты/моки; БД не меняется                                                                                                                                     |
| Старые значения localStorage (`studio`, `light`, `dark`, `financial`, `nexter-ui-version`)          | Явная миграция в `theme.js`/`ui-preferences`: `light/financial/studio → signal`, `dark/signal-dark → signal-dark`; удалить `nexter-ui-version`; проверить pre-paint без вспышки; тесты на все legacy-значения |
| Auth/app-lock/Health/Sandbox V2 сломаются из-за удаления legacy CSS/scope                           | Отдельные пункты чек-листа: login/setup/2FA/recovery/reset/app-lock, `/health/*`, `/trading/sandbox`, mobile 390                                                                                              |
| Слишком большой diff/невозможно ревьюить                                                            | Фазы T-028…T-034 отдельными задачами/коммитами, feature-группы T-032 раздельно; guard-скрипт фиксирует результат                                                                                              |
| В production останется `UI_V2_ENABLED` в Railway Variables                                          | Код игнорирует после T-029; переменную удалить вручную/отдельно после релиза (не требует миграции)                                                                                                            |

## 6. Проверки и Definition of Done

- Команды: `npx pnpm@10.20.0 format:check && npx pnpm@10.20.0 lint && npx pnpm@10.20.0 typecheck && npx pnpm@10.20.0 test && npx pnpm@10.20.0 build && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check`; полный Playwright на свежей одноразовой БД (68 миграций/87 таблиц).
- Guard: 0 вхождений запрещённых UI2/Studio-токенов в активном коде/CSS/тестах (исторические docs/ADR/archive — исключение).
- Метрики: CSS-строки/байты до/после, `!important` до/после, количество удалённых legacy-файлов, bundle size, число Playwright-тестов (все проходят).
- Визуально: Signal Light + Signal Dark, desktop 1440/1920 + mobile 390, все основные маршруты/модалки/пустые/ошибочные состояния, auth/app-lock/health/sandbox-v2.
- Никаких изменений DDL/миграций, бизнес-логики и API-данных; единственное изменение контракта — удаление вычисляемого `Settings.uiV2Enabled`.

## 7. Открытые решения для владельца (перед стартом)

1. Подтвердить маппинг старых тем: `light/financial/studio → signal`, `dark/signal-dark → signal-dark`. (Рекомендуется.)
2. Подтвердить удаление `UI_V2_ENABLED` и поля `Settings.uiV2Enabled` (рекомендуется; внешних клиентов кроме SPA нет).
3. Оставить `/ui-config.js` как технический эндпоинт только с `__NEXTER_HEALTH_ENABLED__` (рекомендуется для минимального риска) или переименовать его отдельной задачей.
4. Подтвердить удаление orphan-файлов (`reports/reports-page.tsx`, `components/robots-tab.tsx` и др.) после dead-code проверки.

## 8. Ориентировочная последовательность

`T-028 (baseline + ADR)` → `T-029 (API/contracts/theme model)` → `T-030 (CSS Signal-only)` → `T-031 (shell/auth/settings/UI primitives)` → `T-032A/B (legacy feature cleanup)` → `T-033 (tests + guard)` → `T-034 (финальные проверки/docs/релиз по одобрению)`.

Оценка порядка: несколько рабочих сессий (основная стоимость — визуальный аудит CSS и переписывание затронутых Playwright-спеков); после чистки любой будущий визуальный тюнинг Signal/Dark идёт через Signal-слой и не требует обхода Studio/UI2-условий.
