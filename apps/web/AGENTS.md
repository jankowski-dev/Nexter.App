# apps/web — локальная инструкция для агентов

React 19 + Vite + TanStack Router/Query + Tailwind CSS 4 SPA. Данные — только из API `/api/v1` через типизированный клиент и Zod-контракты `@nexter/contracts`.

## Карта

```text
src/main.tsx               вход
src/app/router.tsx          все маршруты TanStack Router + auth guard (appLayoutRoute -> /api/v1/auth/me)
src/app/root-layout.tsx    app shell: rail-навигация, header, mobile nav, темы
src/app/navigation.ts       основная навигация: 5 разделов (Dashboard, Trading, Finance, Workspace, Settings)
src/features/              22 feature-каталога (8 routed + 14 nested-used; страницы и подкомпоненты)
src/components/            общие компоненты, ui-примитивы (shadcn-совместимые), charts
src/lib/api/               API-клиент: core.ts (fetch/CSRF/ошибки/Zod) + 18 доменных модулей + index.ts (@/lib/api)
src/lib/                   прочие утилиты (форматирование, темы, auth-events и т.п.)
src/styles.css             Tailwind + токены/темы
```

Структура после переработки: крупные страницы разнесены на контейнер + подпапку без изменения публичных
импортов — `features/trade/token-trade-drawer.tsx` + `token-trade-drawer/*` (13 модулей),
`features/testing/testing-page.tsx` + `testing-page/*` (6), `features/import/import-page.tsx` +
`import-page/*` (10). Все 22 каталога фич используются текущей IA; целых `legacy-unused`/`duplicate`-каталогов нет.

Текущая IA: 5 разделов — `/dashboard`, `/trading/*` (`Обзор`, `Токены`, `Ордера`, `Журнал`, `Роботы`, `Песочница`), `/finance/*` (`Обзор`, `Операции`, `Счета`, `Категории`, `Статистика`), `/workspace/*` (`Задачи`, `Заметки`, `Секреты`, `Файлы`), `/settings/*`. Легаси-маршруты `/trading/operations` и `/swap` редиректят; старые фичи (`trade`, `trades`, `portfolio`, `watchlist`, `operations`, `journal`, `testing` и т.п.) могут оставаться как вложенные/исторические — перед правкой проверь, кто их импортирует.

## Правила

- UI-копия — русская; первичная навигация и заголовки разделов — английские; идентификаторы/комментарии — английские.
- Деньги и P&L считаются на API; в UI — только форматирование и существующие `format*`-хелперы; не используй `Number()` для денежных расчётов, деньги — строки.
- API-слой строго типизирован: без `any`; ответы валидируются Zod-схемами из `@nexter/contracts`.
- Состояние сервера — TanStack Query (`useQuery`/`useInfiniteQuery`, ключи, `refetchInterval` из настроек); локальный UI-стейт — средствами React.
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; закрытие по backdrop/Escape; длинные журналы — 20 строк + `Ещё`.
- Темы: `theme.js` применяет тему/акценты до отрисовки (`data-theme`, `data-design`, CSS-переменные `--positive`/`--negative`). Не ломай светлую/тёмную/Студию/Финансовый.
- Иконки токенов — через `TokenIcon`/прокси `/api/v1/watchlist/icon`; не фетчь произвольные внешние URL. Markdown — безопасное подмножество без HTML.
- Доступность: семантические элементы, подписи, фокус, клавиатурная навигация, контраст.

## Тесты и проверки

```bash
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 build
```

- Unit/компонентные тесты — `*.test.ts(x)` рядом с кодом (Vitest).
- E2E-сценарии — `apps/e2e` (Playwright); не ослабляй существующие проверки ради прохождения.
- Для визуальных изменений проверяй ключевые состояния на десктопе и узком viewport.

## Границы для агентов

- `frontend-engineer`: `apps/web/**`, `apps/e2e/**`, плюс `docs/state/**`, `docs/journal/**`.
- Новые API-поля/контракты — только через `analyst-architect`/`backend-engineer` (сначала `packages/contracts`).
- Документы: `docs/state/CURRENT.md` (актуальное), `docs/journal/YYYY-MM.md` (история), `docs/agent/PITFALLS.md` (грабли), правила — `agents/PROTOCOL.md`.

## Границы фич (ESLint, T-019)

- `features/<a>/**` не импортирует внутренности другой фичи `features/<b>/**` (ни `@/features/...`, ни относительными путями); допустимы `components/`, `lib/`, `@nexter/contracts`. Существующие 51 кросс-фичевое ребро (T-005) — baseline `FEATURE_CROSS_IMPORT_BASELINE` в `eslint.config.mjs`; новые запрещены.
- `components/` и `lib/` не импортируют `features/*`; единственное исключение — композиционная обёртка `components/robots-tab.tsx` → `features/testing/testing-page` (T-005). Новую композицию размещай в `app/router.tsx`/`app/*` или передавай страницы через props; обёртку при следующей правке стоит перенести в `app/` (рекомендация, без обязательного рефакторинга сейчас).
- `app/**` — корень композиции: импорт фич разрешён.
- Импорт удалённых/запрещённых модулей/путей (`ai-trading`, `trading-bots/backtest`, `bot-backtest`, `backtest-panel`/`backtest-chart`) — ошибка lint (ADR 0090/0098).
- Файлы >600 строк — предупреждение `max-lines`; существующие крупные файлы зафиксированы в `FILE_SIZE_BASELINE` (не расти).
- Проверка: `npx pnpm@10.20.0 lint` (запускает `eslint .` и self-test `scripts/lint/boundaries-selftest.mjs`, 20 проверок; baseline `51/11/1/42`). Описание — `docs/reference/ARCHITECTURE.md` §14.
