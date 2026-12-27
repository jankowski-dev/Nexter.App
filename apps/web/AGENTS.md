# apps/web — локальная инструкция для агентов

React 19 + Vite + TanStack Router/Query + Tailwind CSS 4 SPA. Данные — только из API `/api/v1` через типизированный клиент и Zod-контракты `@nexter/contracts`.

## Карта

```text
src/main.tsx               вход
src/app/router.tsx          все маршруты TanStack Router + auth guard (appLayoutRoute -> /api/v1/auth/me); Health — lazy chunk
src/app/root-layout.tsx     app shell: SignalShell (Signal/Signal Dark) или Studio-layout; выбор по теме/UI 2.0
src/app/navigation.ts       первичная навигация: Dashboard, Trading, Finance, Workspace, Здоровье (если HEALTH_ENABLED), Settings
src/features/               24 feature-каталога (9 routed + 14 nested-used; health — lazy; reports — upstream orphan без импортов)
src/components/             общие компоненты, ui-примитивы (components/ui/*), charts, robots-tab wrapper
src/lib/api/                API-клиент: core.ts (fetch/CSRF/ошибки/Zod, 161) + 18 доменных модулей + index.ts + boundaries.test.ts
src/lib/                    утилиты (форматирование, темы, ui-preferences, strategy-params, auth-events и т.п.)
src/styles.css / signal.css / signal-mock.css / ui-v2.css / <feature>.css — слои стилей (см. ниже)
```

Структура после merge 2026-12-27: `features/import/import-page.tsx` (219) + `import-page/*` (10), `lib/api/*`,
`lib/strategy-params.ts` сохранены. `features/trade/token-trade-drawer.tsx` (3907) и `features/testing/testing-page.tsx`
(1114) временно возвращены к upstream-монолитам из-за 120-коммитного дрейфа — наш split (`token-trade-drawer/*` 13,
`testing-page/*` 6) отложен; проверяй фактический файл и не создавай дубли подпапок. Каталоги фич:
`auth`, `dashboard`, `files`, `finance`, `health`, `import`, `journal`, `notes`, `notifications`, `operations`, `orders`,
`portfolio`, `reports`, `sandbox`, `settings`, `statistics`, `tasks`, `testing`, `trade`, `trades`, `trading`, `vault`,
`watchlist`, `workspace`; `reports/reports-page.tsx` из upstream сейчас не импортируется (orphan — не удалять без решения;
crypto-статистика `statistics` использует `/reports` через API-клиент).

Текущая IA: 6 пунктов навигации — `/dashboard`, `/trading/*` (`Обзор`, `Токены`, `Ордера`, `Журнал`, `Статистика`, `Роботы`, `Песочница`), `/finance/*` (`Обзор`, `Журнал`, `Счета` [внутри `Счета / Категории`], `Статистика`), `/workspace/*` (`Задачи`, `Заметки`, `Секреты`, `Файлы`), `/health/*` (`Питание`, `Тренировки`, `Привычки`, `Статистика`, только при `__NEXTER_HEALTH_ENABLED__ === true`), `/settings/*`. Легаси-редиректы: `/trading/operations` → `/trading/journal`, `/swap` → `/trading`, `/finance/operations` → `/finance/journal`, `/finance/categories` → `/finance/accounts?section=categories`, `/finance/statistics?view=crypto` → `/trading/statistics`. Старые `/portfolio#...`-вкладки — история.

## Темы, UI 2.0 и UI Kit (ADR 0115)

- Темы: `Signal` (default, светлая), `Signal Dark`, `Studio`. Классические Light/Dark/Financial удалены; stored-значения мигрируют в `public/theme.js` до отрисовки. `/ui-config.js` и `/theme.js` — `no-store`, флаги `__NEXTER_UI_V2_ENABLED__` / `__NEXTER_HEALTH_ENABLED__`.
- `Signal`/`Signal Dark` всегда `data-ui="v2"` (игнорируют локальный/kill switch); `Studio` — опциональный UI 2.0 + серверный kill switch `UI_V2_ENABLED`. Слои: `signal.css` (токены/оболочка Signal), `signal-mock.css` (mock-слой), `ui-v2.css` (правила UI 2.0, gated `html[data-ui='v2']`/`data-ui-scope`), `styles.css` (legacy Studio), feature-CSS аддитивно. Не возвращай удалённые классические темы и не плоди per-theme CSS.
- Scope (`resolveUi2Scope` в `lib/ui-preferences.ts`): `settings-workspace` — `/settings*`, `/workspace*`, `/health*`; `trading-finance` — `/trading*`, `/dashboard`, `/import`, `/finance*`; auth/lock-экраны вне scope. Signal-предпочтения (плотность/акцент/тикер/live/motion/reset) применяются до отрисовки и только для Signal.
- **UI Kit rules (обязательно для любого дизайн-изменения):** сначала переиспользуй общие примитивы `src/components/ui/*` (`Switch`, `Button`, `Input`, `Textarea`, `Select`, `DatePicker`, `SegmentedControl`, `Tabs`, `FilterTabs`, `Badge`, `Card`, `Drawer`, `ConfirmDialog`, `StatusNotice`, `TokenIcon`, `PageHeader` и др.) и семантические токены `--nx-*` (primary/positive/danger/warning/surface/…); никаких самодельных клонов контролов, произвольных hex/rgba и произвольных размеров; не переопределяй стили точечными хаками — расширяй примитив/общее правило. Историческая справка (2026-12-19/20) — `docs/archive/context-2026-12-26/ui-kit-rules.md` (HISTORICAL, not current); active-правила — `AGENTS.md` и этот файл.

## Правила

- UI-копия — русская; первичная навигация и заголовки разделов — английские; идентификаторы/комментарии — английские.
- Деньги и P&L считаются на API; в UI — только форматирование и существующие `format*`-хелперы; не используй `Number()` для денежных расчётов, деньги — строки.
- API-слой строго типизирован: без `any`; ответы валидируются Zod-схемами из `@nexter/contracts`.
- Состояние сервера — TanStack Query (`useQuery`/`useInfiniteQuery`, ключи, `refetchInterval` из настроек); локальный UI-стейт — средствами React.
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; закрытие по backdrop/Escape; длинные журналы — 20 строк + `Ещё`.
- Иконки токенов — через `TokenIcon`/прокси `/api/v1/watchlist/icon`; не фетчь произвольные внешние URL. Markdown — безопасное подмножество без HTML. `autoComplete="off"` для полей ввода.
- Доступность: семантические элементы, подписи, фокус, клавиатурная навигация, контраст; Playwright опирается на роли/лейблы/testid — сохраняй их.
- Sandbox V2: при UI 2.0 `/trading/sandbox` рендерит `features/sandbox/sandbox-v2-page.tsx` (`sandbox-v2.css`), legacy UI — `sandbox-page.tsx` (`Стратегии` + `Прогон`). Не ломать legacy-ветку.
- Health: `features/health/health-page.tsx` (lazy); при выключенном флаге — disabled-экран, навигация скрыта; `today`/`timezone` брать из `GET /api/v1/health/status`, не из браузерных часов; Health-роуты в scope `settings-workspace`.

## Тесты и проверки

```bash
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
```

- Unit/компонентные тесты — `*.test.ts(x)` рядом с кодом (Vitest; 112 тест-файлов); e2e-сценарии — `apps/e2e` (30 спеков/44 теста). Playwright раздаёт собранный `apps/web/dist` — пересобирай web после правок web/CSS.
- Для визуальных изменений проверяй ключевые состояния на десктопе и узком viewport (скриншоты — в актуальной теме UI 2.0/Studio).
- После merge 2026-12-27 полный прогон на ветке — requires verification; не ослабляй acceptance-тесты ради прохождения.

## Границы для агентов

- `frontend-engineer`: `apps/web/**`, `apps/e2e/**`, плюс `docs/state/**`, `docs/journal/**`.
- Новые API-поля/контракты — только через `analyst-architect`/`backend-engineer` (сначала `packages/contracts`).
- Документы: `docs/state/CURRENT.md` (актуальное), `docs/journal/YYYY-MM.md` (история), `docs/agent/PITFALLS.md` (грабли), правила — `agents/PROTOCOL.md`.

## Границы фич (ESLint, T-019)

- `features/<a>/**` не импортирует внутренности другой фичи `features/<b>/**` (ни `@/features/...`, ни относительными путями); допустимы `components/`, `lib/`, `@nexter/contracts`. Существующие 51 кросс-фичевое ребро (T-005) — baseline `FEATURE_CROSS_IMPORT_BASELINE` в `eslint.config.mjs`; новые запрещены.
- `components/` и `lib/` не импортируют `features/*`; единственное исключение — композиционная обёртка `components/robots-tab.tsx` → `features/testing/testing-page` (T-005). Новую композицию размещай в `app/router.tsx`/`app/*` или передавай страницы через props.
- `app/**` — корень композиции: импорт фич разрешён.
- Импорт удалённых/запрещённых модулей/путей (`ai-trading`, `trading-bots/backtest`, `bot-backtest`, `backtest-panel`/`backtest-chart`) — ошибка lint (ADR 0090/0098).
- Файлы >600 строк — предупреждение `max-lines`; существующие крупные файлы зафиксированы в `FILE_SIZE_BASELINE` (42 записи; не расти; при превышении — разбивать). После возврата upstream-монолитов `token-trade-drawer.tsx` (3907) и `testing-page.tsx` (1114) возможны `max-lines` warning'и; не поднимать baseline молча — переразбить/обновить отдельной задачей.
- Проверка: `npx pnpm@10.20.0 lint` (запускает `eslint .` и self-test `scripts/lint/boundaries-selftest.mjs`, 20 проверок; baseline `51/11/1/42`). Описание — `docs/reference/ARCHITECTURE.md` §14.
