# apps/web — локальная инструкция для агентов

React 19 + Vite + TanStack Router/Query + Tailwind CSS 4 SPA. Данные — только из API `/api/v1` через типизированный клиент и Zod-контракты `@nexter/contracts`.

## Карта

```text
src/main.tsx               вход
src/app/router.tsx          все маршруты TanStack Router + auth guard (appLayoutRoute -> /api/v1/auth/me); Health — lazy chunk
src/app/root-layout.tsx     app shell: рендерит Shell активного дизайна (по умолчанию SignalShell), data-page-scope по маршруту
src/app/navigation.ts       первичная навигация: Dashboard, Trading, Finance, Tasks, Notes, Secrets, Files, Здоровье (если HEALTH_ENABLED), Settings (9/8 пунктов)
src/designs/                дизайн-платформа: contract/screens/registry/preferences/provider/bootstrap, встроенный пакет signal/, пакет signal-lab/ (Settings V3 override: settings/*; Files V2 override: files/*), ui/DesignPicker, dev-галерея
src/features/               23 feature-каталога (12 routed + 11 nested-used; health — lazy); settings/settings-v3-data.ts — core-адаптер данных Settings V3; files/files-v2-data.ts — core-адаптер Files V2
src/components/             общие компоненты, ui-примитивы (components/ui/*, включая SelectMenu/TimePicker с T-040), charts
src/lib/api/                API-клиент: core.ts (fetch/CSRF/ошибки/Zod + apiUploadJson XHR-прогресс, 265) + 18 доменных модулей + index.ts + boundaries.test.ts
src/lib/                    утилиты (форматирование, темы, ui-preferences, strategy-params, auth-events и т.п.)
src/styles.css / signal-shared.css / signal.css / signal-mock.css / <feature>.css — слои стилей (см. ниже)
```

Структура после merge 2026-12-27: `features/import/import-page.tsx` (219) + `import-page/*` (10), `lib/api/*`,
`lib/strategy-params.ts` сохранены. `features/trade/token-trade-drawer.tsx` (3907) и `features/testing/testing-page.tsx`
(1114) временно возвращены к upstream-монолитам из-за 120-коммитного дрейфа — наш split (`token-trade-drawer/*` 13,
`testing-page/*` 6) отложен; проверяй фактический файл и не создавай дубли подпапок. Каталоги фич:
`auth`, `dashboard`, `files`, `finance`, `health`, `import`, `journal`, `notes`, `notifications`, `operations`, `orders`,
`portfolio`, `sandbox`, `settings`, `statistics`, `tasks`, `testing`, `trade`, `trades`, `trading`, `vault`,
`watchlist`, `workspace`; orphan `reports/reports-page.tsx` и `components/robots-tab.tsx` удалены в чистке Signal-only
(crypto-статистика использует `/reports` через API-клиент).

Текущая IA (T-039, production T-041 `8ad2230`/`feb5231c`): **9 пунктов навигации** (8 без Health) — `/dashboard`, `/trading/*` (`Обзор`, `Токены`, `Ордера`, `Журнал`, `Статистика`, `Роботы`, `Песочница`), `/finance/*` (`Обзор`, `Журнал`, `Счета` [внутри `Счета / Категории`], `Статистика`), `/tasks` (`Задачи`), `/notes` (`Заметки`), `/secrets` (`Секреты`), `/files` (`Файлы`), `/health/*` (`Питание`, `Тренировки`, `Привычки`, `Статистика`, только при `__NEXTER_HEALTH_ENABLED__ === true`), `/settings/*`. Workspace и его панель вкладок удалены; старые `/workspace*` без маршрутов/редиректов → существующий `RouteNotFound` («Страница не найдена», 404). Иконки `NavIcon`: `dashboard`, `trading`, `wallet` (Finance), `tasks`, `notes`, `vault` (Secrets), `files` (папка), `heart` (Здоровье), `settings`; `workspace` удалена. Легаси-редиректы: `/trading/operations` → `/trading/journal`, `/swap` → `/trading`, `/finance/operations` → `/finance/journal`, `/finance/categories` → `/finance/accounts?section=categories`, `/finance/statistics?view=crypto` → `/trading/statistics`. Старые `/portfolio#...`-вкладки — история.

## Темы, Signal и UI Kit (ADR 0116)

- Темы: только `Signal` (default, светлая) и `Signal Dark`. Studio, UI 2.0 и классические Light/Dark/Financial удалены; stored-значения `light/financial/studio → signal`, `dark → signal-dark` мигрируют в `public/theme.js` и `lib/ui-preferences.ts` до отрисовки; ключ `nexter-ui-version` удаляется. `/ui-config.js` и `/theme.js` — `no-store`; `/ui-config.js` отдаёт только `__NEXTER_HEALTH_ENABLED__`.
- DOM всегда `data-design="signal"` и `data-theme="light|dark"`; `data-page-scope` выставляется по маршруту (`resolvePageScope` в `lib/ui-preferences.ts`): `settings-workspace` — `/settings*`, `/tasks`, `/notes`, `/secrets`, `/files`, `/health*`; `trading-finance` — `/trading*`, `/dashboard`, `/import`, `/finance*`; auth/lock-экраны вне scope. Список путей продублирован в pre-paint `public/theme.js` — менять синхронно. Signal-предпочтения (плотность/акцент/тикер/live/motion/reset) применяются до отрисовки.
- Слои CSS: `styles.css` (Tailwind/шрифты/база + auth/ом-модалка/статистика), `signal-shared.css` (общие Signal-токены и примитивы), `signal.css` (тема/оболочка Signal), `signal-mock.css` (mock-слой страниц), `signal-preferences.css`, feature-CSS аддитивно (`finance.css`, `health.css`, `sandbox-v2.css`, `signal-order-modal.css` и т.д.). Не возвращай удалённые темы/UI 2.0 и не плоди per-theme CSS; guard `scripts/lint/signal-only-guard.mjs` запрещает токены Studio/UI 2.0 в активном коде.
- **UI Kit rules (обязательно для любого дизайн-изменения):** сначала переиспользуй общие примитивы `src/components/ui/*` (`Switch`, `Button`, `Input`, `Textarea`, `Select`, `DatePicker`, `SegmentedControl`, `Tabs`, `FilterTabs`, `Badge`, `Card`, `Drawer`, `ConfirmDialog`, `StatusNotice`, `TokenIcon`, `PageHeader` и др.) и семантические токены `--nx-*` (primary/positive/danger/warning/surface/…); никаких самодельных клонов контролов, произвольных hex/rgba и произвольных размеров; не переопределяй стили точечными хаками — расширяй примитив/общее правило. Историческая справка (2026-12-19/20) — `docs/archive/context-2026-12-26/ui-kit-rules.md` (HISTORICAL, not current); active-правила — `AGENTS.md` и этот файл.

## Дизайн-платформа (ADR 0117)

- Дизайны — устанавливаемые пакеты `apps/web/src/designs/<slug>/`: `manifest.json` и `index.tsx` (`export const design: DesignModule` с `Shell`, `AuthLayout`, опциональными `screens` и `Settings`). Встроенный `signal` — всегда доступный default/fallback; выбор хранится в `localStorage['nexter-design']` и применяется без перезагрузки.
- Ядро (данные, маршруты, guards, действия) общее; `DesignScreen` подменяет экран по `DesignScreenId` из `resolveDesignScreenId(pathname)`, иначе рендерит Signal-представление. Никаких `useDesign()`/`if (design === ...)` по фичам; shell получает `navigation`/`notifications`/`onLogout` из контракта.
- Новый дизайн обязан импортировать свой `styles.css`, все селекторы которого scoped под `html[data-design='<id>']` (кроме `@keyframes`/`@font-face`/`@property`), и не импортировать `@/lib/api`/`fetch` напрямую. `pnpm design:new <slug>` создаёт заготовку, `pnpm design:check` проверяет контракт (входит в `pnpm lint`).
- Escape hatch: `?nexter-design=<id>` валидирует установленный дизайн, сохраняет выбор, убирает параметр и применяет его; `?nexter-design=signal` всегда возвращает Signal. Неизвестный id/ошибка загрузки → автоматический fallback на Signal.
- Dev-галерея `/_design` доступна только в dev; в production-роутере её нет. Signal-темы (`nexter-theme`: `signal|signal-dark`) и `data-theme` остаются независимыми от выбора дизайна.
- Signal CSS пока остаётся встроенным fallback-слоем (Phase 1); новые дизайны изолированы своим scoped CSS. Вынос Signal CSS/классов в семантические хуки — Phase 2.
- **`designs/signal-lab/` — редактируемая копия Signal (T-037) + rail T-038 + Settings V3 (T-040) + Files V2 (T-041), production `8ad2230`/`feb5231c`:** отдельный пакет с пере-скоупленными под `html[data-design='signal-lab']` Signal CSS-правилами, применяет Signal-предпочтения; в `shell.tsx`/`styles.css` — узкий тёмный icon-rail 64px (`#18181b` в обеих темах: анимированный `NexterLogo`, `Menu`, иконки разделов с tooltip и активным индикатором, кнопка выхода; ниже `md` — fallback Signal). Панель «Выбранный актив» (котировки/ордера/Купить-Продать) не переносится. Второй выбор в `Настройки → Интерфейс → Дизайн`; Signal остаётся default/fallback и не меняется. Правки кода — через профильных агентов (`frontend-engineer`), документации — через `docs-curator`; правки дизайна вести в `signal-lab`.
- **Signal Lab Settings V3 (T-040, production; сейчас в T-041 `8ad2230`/`feb5231c`):** `designs/signal-lab/index.tsx` экспортирует `screens`: 10 канонических `settings.*` → одна функция `SignalLabSettingsScreen`, 5 legacy редактируемых id (`settings.market/tokens/bots/viber/export`) → `SignalLabSettingsLegacyRedirect`; код V3 — `designs/signal-lab/settings/*` (`settings-model.ts` + `settings-model-fields.ts`, `settings-payloads.ts`, `settings-drafts.ts`, `settings-context.tsx`, `settings-ui.tsx`, `settings-icons.tsx`, `settings-screen.tsx`, `sections/*`), scoped CSS — секция `T-040 Settings V3` в конце `designs/signal-lab/styles.css` (все селекторы `html[data-design='signal-lab']`). Данные — через `features/settings/settings-v3-data.ts` и `use-settings.ts` (пакет не импортирует `@/lib/api`/`fetch`); UI-kit примитивы — `components/ui/select-menu.tsx` (`SelectMenu`) и `components/ui/time-picker.tsx` (`TimePicker`, 48 слотов 00:00–23:30, порталы/ARIA/keyboard; в V3 0 нативных `<select>`/`input[type=time]`). Маршруты: `/settings` → `/settings/interface`; `/settings/{general,interface,tasks,trading,finance,notifications,ai,data,security}` и новый `/settings/notes` (Signal fallback → `/settings/tasks`); в Signal Lab legacy `market/tokens/bots/viber/export` → канон + `?group=`; read-only `accounts/accounting/strategies/audit/system/data-quality/diagnostics` остаются по старым URL (Signal-fallback), но не в V3-навигации; `/system`-хаба нет. Signal-версия настроек и файлы `designs/signal/**`, `signal*.css`, `public/theme.js`, старые `features/settings/*-page.tsx`/`signal-settings-frame.tsx` не изменены. Тесты: `settings-v3*.spec.ts` (+ helper) и unit/SSR в `designs/signal-lab/settings/*`; `screens.test.ts` покрывает `/settings/notes`. `screens.ts` — 50 screen id. Откат: выбор Signal / `?nexter-design=signal` / удаление `screens` override (или папки пакета) — детали в `designs/signal-lab/README.md`.
- **Signal Lab Files V2 (T-041, production `8ad2230`/`feb5231c` с 2026-12-31):** `designs/signal-lab/index.tsx` `screens.files = SignalLabFilesScreen`; код — `designs/signal-lab/files/*` (`files-model`, `files-icons`, `files-ui`, `files-header`, `files-menu*`, `files-modals*`, `files-lightbox`, `files-screen*`, `files-actions`, `files-dnd`, `files-uploads`, `files-selection`, `files-view-model`, `files-copy`, `files-types`), scoped CSS — секция `T-041 Files V2` в конце `designs/signal-lab/styles.css` (все селекторы `html[data-design='signal-lab']`). Данные — core-адаптер `features/files/files-v2-data.ts` + `lib/api/files.ts` (`uploadFileWithProgress` через `apiUploadJson` в `lib/api/core.ts`), пакет не импортирует `@/lib/api`/`fetch`. Signal не изменён: `features/files/files-page.tsx`, `file-groups.ts`, `designs/signal/**`, `signal*.css`, `public/theme.js`, `designs/screens.ts`, `app/router.tsx` не тронуты; `/files` в Signal — старый `FilesPage`, в Signal Lab — Concept B. UI: тёмная командная шапка с реальной квотой (`header-stats`), поиск по центру (Ctrl+K), 8 вкладок, «Новая папка» + «Загрузить», сетка 128px (13/9 колонок @1920/1440, gap 13/10), папки `vb-glass-ref-v3`, файлы `vb-flat-v1` 10 типов (только иконка+имя), hover `brightness(1.1)`, Ctrl/Shift-выделение, единый нижний бар 1/N, меню объекта/фона с клампом, dblclick (папка/PDF inline/lightbox), quick preview text/json/audio/video/svg, DnD, XHR-прогресс/квота, корзина/избранное, light/dark, 1920×1080/1440×900. Реальная квота 512 МиБ default (`FILES_QUOTA_BYTES`), лимит 10 МБ, квота включает корзину. Тесты: unit/SSR `designs/signal-lab/files/*.test.*`, `features/files/files-v2-data.test.ts`, `lib/api/core.test.ts`; Playwright `files-v2.spec.ts`, `files-v2-actions.spec.ts` (доп. спек), `files-v2-fallback.spec.ts` (+ `files.spec.ts` без изменений); web unit 110 файлов/546 тестов. Production: ассеты `index-Cp_iI7zZ.js`/`index-CRUF1Z6Y.css` + lazy `index-DExjgb8B.js`/`index-AXuTf1p7.css` byte-equal локальной сборке HEAD, `/login` 200, маркеры Files V2 в бандле, неавторизованные `/api/v1/files` → 401; авторизованный UI Files V2 на production не проверялся без кредов (QA локально 5/5 Playwright, API e2e 15 + migration 19). Откат UI — выбор Signal / `?nexter-design=signal` (или убрать `screens.files`); откат backend/миграции — образ T-040 (`c391cc8d…`/`9a732ba`, `REMOVED`) / `git revert 8ad2230`, схема `0068` «спящая» (старый код показывает корзину как активные, его `DELETE` жёсткий; destructive drop не делать) — см. `docs/state/handoffs/2026-12-31-T-041.md`.
- Полный сценарий нового дизайна для агента/владельца — `docs/runbooks/design-new.md`; быстрый запуск — команда `/team-design` (канон `agents/commands/team-design.md`). Не начинай новый дизайн без брифа/референсов и не деплой его в production без отдельного одобрения владельца.

## Правила

- UI-копия — русская; первичная навигация и заголовки разделов — английские; идентификаторы/комментарии — английские.
- Деньги и P&L считаются на API; в UI — только форматирование и существующие `format*`-хелперы; не используй `Number()` для денежных расчётов, деньги — строки.
- API-слой строго типизирован: без `any`; ответы валидируются Zod-схемами из `@nexter/contracts`.
- Состояние сервера — TanStack Query (`useQuery`/`useInfiniteQuery`, ключи, `refetchInterval` из настроек); локальный UI-стейт — средствами React.
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; закрытие по backdrop/Escape; длинные журналы — 20 строк + `Ещё`.
- Иконки токенов — через `TokenIcon`/прокси `/api/v1/watchlist/icon`; не фетчь произвольные внешние URL. Markdown — безопасное подмножество без HTML. `autoComplete="off"` для полей ввода.
- Доступность: семантические элементы, подписи, фокус, клавиатурная навигация, контраст; Playwright опирается на роли/лейблы/testid — сохраняй их.
- Sandbox V2: `/trading/sandbox` рендерит только `features/sandbox/sandbox-v2-page.tsx` (`sandbox-v2.css`); legacy `SandboxPage`/`Стратегии` + `Прогон` удалены.
- Health: `features/health/health-page.tsx` (lazy); при выключенном флаге — disabled-экран, навигация скрыта; `today`/`timezone` брать из `GET /api/v1/health/status`, не из браузерных часов; Health-роуты в scope `settings-workspace`.
- Tasks/Notes/Secrets/Files (T-039, production T-041 `8ad2230`/`feb5231c`): самостоятельные страницы `/tasks` (`TasksPage`), `/notes` (`NotesPage`), `/secrets` (`VaultPage`), `/files` (`FilesPage` в Signal) — без props, каждая со своим `useState` поиска; h1 через `WorkspaceHeader title`, `WorkspaceToolbar` принимает только `action` (без `sectionTabs`); общей панели вкладок/счётчиков `ws-counts` нет. `WorkspacePage`/`workspace-tabs*` удалены; `features/workspace/*` — только общие примитивы (`WorkspaceHeader`, `WorkspaceMenu`, `WorkspaceToolbar`, signal-icons/overlays/utils). В Signal Lab `/files` подменяется `SignalLabFilesScreen` (T-041, production `8ad2230`, Files V2 — см. выше), Signal-версия `FilesPage` сохранена.

## Тесты и проверки

```bash
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 design:check
npx pnpm@10.20.0 design:new <slug>
```

- Unit/компонентные тесты — `*.test.ts(x)` рядом с кодом (Vitest); e2e-сценарии — `apps/e2e` (35 спеков / 58 тестов; `settings-v3*.spec.ts` — T-040; `files-v2.spec.ts`, `files-v2-actions.spec.ts`, `files-v2-fallback.spec.ts` — T-041 production `8ad2230`). Production T-041: web unit 110 файлов / 546 тестов, `lint` baseline 90/14/1/69, signal-only guard 955 файлов. Предыдущий T-040 (`532dcad`/`3ad5c286`): web unit 100/476, guard 899 (исторический релиз). Playwright раздаёт собранный `apps/web/dist` — пересобирай web после правок web/CSS.
- Для визуальных изменений проверяй ключевые состояния на десктопе и узком viewport (скриншоты — Signal Light/Signal Dark).
- После merge 2026-12-27 полный прогон на ветке — requires verification; не ослабляй acceptance-тесты ради прохождения.

## Границы для агентов

- `frontend-engineer`: `apps/web/**`, `apps/e2e/**`, плюс `docs/state/**`, `docs/journal/**`.
- Новые API-поля/контракты — только через `analyst-architect`/`backend-engineer` (сначала `packages/contracts`).
- Документы: `docs/state/CURRENT.md` (актуальное), `docs/journal/YYYY-MM.md` (история), `docs/agent/PITFALLS.md` (грабли), правила — `agents/PROTOCOL.md`.

## Границы фич (ESLint, T-019)

- `features/<a>/**` не импортирует внутренности другой фичи `features/<b>/**` (ни `@/features/...`, ни относительными путями); допустимы `components/`, `lib/`, `@nexter/contracts`. Существующие кросс-фичевые рёбра — baseline `FEATURE_CROSS_IMPORT_BASELINE` в `eslint.config.mjs`; новые запрещены.
- `components/` и `lib/` не импортируют `features/*` (исключение `components/robots-tab.tsx` удалено вместе с orphan-обёрткой). Новую композицию размещай в `app/router.tsx`/`app/*` или передавай страницы через props.
- `app/**` — корень композиции: импорт фич разрешён.
- Импорт удалённых/запрещённых модулей/путей (`ai-trading`, `trading-bots/backtest`, `bot-backtest`, `backtest-panel`/`backtest-chart`) — ошибка lint (ADR 0090/0098).
- Файлы >600 строк — предупреждение `max-lines`; существующие крупные файлы зафиксированы в `FILE_SIZE_BASELINE` (69 записей; не расти; при превышении — разбивать; `app/router.tsx` — 719 строк в T-040 (production `532dcad`; ticket T-040)). После возврата upstream-монолитов `token-trade-drawer.tsx` (3907) и `testing-page.tsx` (1114) возможны `max-lines` warning'и; не поднимать baseline молча — переразбить/обновить отдельной задачей.
- Проверка: `npx pnpm@10.20.0 lint` (запускает `eslint .` и self-test `scripts/lint/boundaries-selftest.mjs`, 20 проверок; baseline `90/14/1/69`; `FEATURE_CROSS_IMPORT_BASELINE` 94→90 в T-039; в T-041 baseline не менялся, производственный `8ad2230`). Описание — `docs/reference/ARCHITECTURE.md` §14.
