---
type: reference
status: current
owner: analyst-architect
lastVerified: 2026-12-31
sources:
  - docs/archive/legacy/project/architecture.md
  - docs/archive/context-2026-12-26/architecture.md
verifyWith:
  - apps/api/src/app.module.ts
  - apps/api/src/modules
  - apps/web/src/app/router.tsx
  - apps/web/src/lib/api
  - apps/web/src/lib/ui-preferences.ts
  - packages/contracts/src
  - packages/db/src/schema
  - docs/state/CURRENT.md
  - eslint.config.mjs
  - scripts/lint/boundaries-selftest.mjs
---

# Архитектура Nexter

> Справочник описывает устройство системы на 2026-12-31 (Signal-only, ADR 0116: Health, Sandbox V2, finance/trading redesign;
> T-042 Auth V2 · Feather в Signal Lab (6 auth-экранов + Feather app-lock, ADR 0119) — production `c43381c`/`b2d57cbf`, 69 миграций/88 таблиц;
> T-041 Files V2 в Signal Lab + папки/корзина/квота/inline — предыдущий релиз/rollback-цель T-042 (`8ad2230`/`feb5231c`, `9548afe3…`/`c192475`; Railway `REMOVED`);
> T-040 Settings V3 — релиз до T-041/rollback-цель T-041 (`9a732ba`/`c391cc8d`, образ `sha256:c3aa3157…`, `REMOVED`).
> Источник фактов — код и `docs/state/CURRENT.md`;
> прежняя версия — `docs/archive/legacy/project/architecture.md`, upstream-срез 2026-12-26 —
> `docs/archive/context-2026-12-26/architecture.md` (HISTORICAL). Изменения архитектуры — через ADR.

## 1. Контекст

Nexter — приватное однопользовательское приложение личных финансов. Один владелец, без публичной
регистрации и мультитенантности. UI на русском, первичная навигация и заголовки разделов — на английском;
базовая крипто-валюта — USD, личные финансы — BYN.

```text
Владелец → SPA (React 19, Vite, TanStack Router/Query, Tailwind)
   │ HTTPS /api/v1, HttpOnly cookie + CSRF
   ▼
@nexter/api (NestJS 11 + Fastify) — единственная точка записи в PostgreSQL; раздаёт SPA
   ├─ контроллеры → сервисы → Drizzle ORM → PostgreSQL 17
   ├─ фоновые сервисы in-process под advisory locks (отдельного worker нет)
   └─ внешние: DexScreener, CoinGecko, GeckoTerminal, KyberSwap, BSC/Ethereum RPC,
               NBRB, DeepSeek, Viber-бот (отдельный репозиторий Nexter.Bot)
```

WalletConnect/Tangem — единственный путь подписи; сервер не хранит приватных ключей и seed.
RPC/индексер используется для балансов, квитанций и сверки, а не как источник цен.

## 2. Слои API

- **Bootstrap** (`apps/api/src/main.ts`): Sentry, Fastify-адаптер, helmet/CSP, rate limit, лимиты
  body для импорта/аудио/файлов, статика SPA, Swagger (`ENABLE_DOCS=true`, dev/test).
- **Guards/interceptors**: cookie-сессия, CSRF, origin check, no-store для API, import-auth hook.
- **Controllers**: тонкие, валидируют вход Zod-схемами из `@nexter/contracts`.
- **Services**: бизнес-логика, транзакции, аудит; Drizzle используется напрямую (без репозиториев).
- **AuditService**: пишет `audit_log` в той же транзакции; критичные мутации — `strict: true`;
  в production на `audit_log` действует append-only trigger.

Модули (`apps/api/src/modules/`): `accounting`, `auth`, `swap`, `reconciliation`, `market-data`,
`watchlist`, `pending-orders`, `trading-bots`, `sandbox`, `finance`, `tasks`, `notes`, `habits`,
`vault`, `files`, `imports`, `notifications`, `audio-notes`, `ai`, `settings`, `system`, `audit`,
`health` (liveness/readiness), `health-data` (раздел «Здоровье», ADR 0114).
В `src/modules/` 24 каталога; `app.module.ts` подключает 23 доменных модуля напрямую, `market-data`
импортируется через `WatchlistModule`.

### 2.1 Структура модулей и пакетов

Крупные сервисы и фронтенд-модули разбиты на фасад/контейнер и доменные подмодули; публичные API, DI,
маршруты, контракты и поведение сохранены (таблица ниже — фактические пути после merge 2026-12-27;
часть web-разбиений временно отложена — см. ниже).

- **API (`apps/api/src/modules/`):**
  - `swap/`: `swap.service.ts` (фасад, 174 строки) + `swap-service/*` (17 файлов: `quote`, `preview`,
    `validate`, `checks`, `build`, `build-failures`, `market-impact`, `ready`, `order-state`,
    `close-groups`, `resolve`, `access`, `order-access`, `provider-guard`, `route-cache`, `overview`,
    `shared`); `swap-tracking.service.ts` (91) + `swap-tracking/*` (5 файлов: `tracker`, `replacement`,
    `reorg`, `confirmations`, `shared`).
  - `imports/`: `notion-import.service.ts` (115) + `notion-import.{parser,preview,commit,commit-ledger,rollback,control}.ts`.
  - `accounting/`: `ledger.service.ts` (279) + `ledger.{postings,fifo,trade-groups,reporting,types}.ts`,
    `ledger.dust.ts`, `dust-policy.ts`; `reports.service.ts`/`statistics.service.ts` (statistics — `/reports/statistics`).
  - `finance/`: `finance.service.ts` (186) + `finance.{accounts,categories,transactions,transfers,journal,summary,shared,types}.ts`,
    `finance-statistics.ts`; курсы — `finance-fx-rates.service.ts`, импорт — `finance-import.service.ts`.
  - `trading-bots/`: `trading-bots.service.ts` (144) + `trading-bots.{bots,bots-write,positions,trades,stats,telemetry,shared}.ts`.
  - `watchlist/`: `watchlist.service.ts` (130) + `watchlist.{entries,groups,discovery,chart,icon,shared}.ts`.
  - `auth/`: `auth.service.ts` (220) + `auth.{setup,login,sessions,recovery,shared}.ts`.
  - `health-data/`: контроллер `/api/v1/health/*` + `HealthEnabledGuard` (`HEALTH_ENABLED`, 404 `HEALTH_DISABLED`),
    `health-status.controller.ts` (`/health/status`), сервисы profile/habits/measurements/nutrition/workouts/statistics
    и `health-content.ts` (статический каталог рецептов/тренировок; без content-таблиц).
  - `files/` (T-041; production T-042 `c43381c`, ADR 0118): `files.controller.ts`/`files.service.ts` (list/create/update/
    soft-delete/purge/restore/trash-empty/stats/inline/quota), `files-folders.controller.ts`/
    `files-folders.service.ts` (`/api/v1/file-folders`), `files-naming.ts`, `files-tree.ts`,
    `files-inline.ts`, `files-sql.ts`, `files-records.ts`, `files-validation.pipe.ts`,
    `files-body-limit.ts`; unit-тесты рядом (`*.spec.ts`), DB-backed e2e — `test/files*.e2e.spec.ts`.
- **Контракты (`packages/contracts/src/`):** 24 доменные подпапки (`accounting`, `ai`, `audio-notes`,
  `audit`, `auth`, `files` (`files.ts` — Files V2 схемы с optional/default `folderId/favorite/deletedAt`,
  `folders.ts`, `groups.ts` — 10 видов/5 групп), `finance`, `habits`, `health`, `imports`, `market`, `notes`, `notifications`,
  `pending-orders`, `reconciliation`, `sandbox`, `settings`, `shared`, `swap`, `system`, `tasks`,
  `trading-bots`, `vault`, `watchlist`) + `index.ts` — re-export barrel, единственная публичная точка входа.
- **Схема БД (`packages/db/src/schema/`):** 16 доменных файлов (`auth`, `accounting`, `market`,
  `watchlist`, `swap`, `finance`, `tasks`, `health`, `notes`, `files`, `vault`, `bots`, `sandbox`, `settings`,
  `audit`, `notifications`) + `index.ts` (re-export, **88 таблиц** — production и исходники HEAD `c43381c`);
  `drizzle.config.ts` смотрит на `schema/index.ts`; миграции — `packages/db/drizzle/`
  (**69 файлов** — production и исходники, последняя `0068_files_v2`).
- **Web API-клиент (`apps/web/src/lib/api/`):** `core.ts` (fetch/CSRF/ошибки/Zod, 265 строк; + `apiUploadJson` —
  XHR-загрузка с прогрессом, CSRF, Zod, ApiError) + 18 доменных
  модулей (`accounting`, `audit`, `auth`, `bots`, `dashboard`, `files`, `finance`, `habits`, `imports`,
  `market`, `notes`, `notifications`, `pending-orders`, `settings`, `swap`, `tasks`, `vault`, `watchlist`)
  - `index.ts` (публичный вход; прежние импорты `@/lib/api`) + `boundaries.test.ts`.
- **Web-фичи (`apps/web/src/features/`):** 23 каталога (12 routed: `auth`, `dashboard`, `files`, `finance`,
  `health`, `import`, `notes`, `settings`, `tasks`, `trades`, `trading`, `vault`; 11 nested-used: `journal`,
  `notifications`, `operations`, `orders`, `portfolio`, `sandbox`, `statistics`, `testing`, `trade`,
  `watchlist`, `workspace` — общие примитивы Workspace; `WorkspacePage`/`workspace-tabs*` удалены в T-039). `reports/reports-page.tsx`
  и `components/robots-tab.tsx` удалены как orphan в чистке Signal-only (ADR 0116). `health` грузится lazy.
  - Сохранено: `import/import-page.tsx` + `import/import-page/*`, `lib/api/*`, `lib/strategy-params.ts`.
  - `features/files/`: `files-page.tsx`/`file-groups.ts` (старый Signal UI, не изменён) + `files-v2-data.ts`
    (core-адаптер Files V2, T-041 production с 2026-12-31; сейчас T-042 `c43381c`); `features/auth/auth-v2-data.ts`
    (core-адаптер Auth V2 · Feather, T-042 production `c43381c`).
  - `trade/token-trade-drawer.tsx` и `testing/testing-page.tsx` — монолиты (разбиение отложено), их
    размеры в `FILE_SIZE_BASELINE` не превышены после чистки.
- **Удалённые артефакты:** `apps/worker/` отсутствует (фоновые задачи — in-process); `packages/ui/` удалён
  (workspace 8 проектов; `cn()` — `apps/web/src/lib/utils.ts`).

### 2.2 Signal-темы, Health и Sandbox V2 (web)

- **Темы (ADR 0116):** только `ThemePreference = 'signal' | 'signal-dark'` (default `signal`); DOM всегда
  `data-design="signal"` и `data-theme="light|dark"`. Studio, UI 2.0 и классические Light/Dark/Financial удалены;
  legacy-значения `nexter-theme` мигрируют в `public/theme.js`/`lib/ui-preferences.ts` до отрисовки, ключ
  `nexter-ui-version` удаляется. `/ui-config.js` и `/theme.js` — `Cache-Control: no-store`; `/ui-config.js`
  отдаёт только `__NEXTER_HEALTH_ENABLED__`.
- **Scope (`resolvePageScope` в `lib/ui-preferences.ts`):** `settings-workspace` — `/settings*`, `/tasks`,
  `/notes`, `/secrets`, `/files`, `/health*` (T-039; production T-042 `c43381c`/`b2d57cbf`; список
  продублирован в pre-paint `public/theme.js` и должен совпадать); `trading-finance` — `/trading*`, `/dashboard`,
  `/import`, `/finance*`; auth/lock-экраны вне scope.
  CSS-слои: `styles.css` (Tailwind/шрифты/база + auth/ом-модалка/статистика), `signal-shared.css` (общие
  Signal-токены/примитивы), `signal.css` (тема/оболочка Signal), `signal-mock.css` (mock-слой страниц),
  `signal-preferences.css`, feature-CSS аддитивно. Общие примитивы — `components/ui/*`, токены — `--nx-*`;
  исторические UI Kit rules — `docs/archive/context-2026-12-26/ui-kit-rules.md`; guard — `scripts/lint/signal-only-guard.mjs`.
- **Дизайн-платформа (ADR 0117, Phase 1; AppLock slot — ADR 0119):** `apps/web/src/designs/<slug>/` — устанавливаемый пакет
  (`manifest.json` + `index.tsx`: `Shell`, `AuthLayout`, опциональные `screens`/`Settings`/`AppLock`). Встроенный `signal` —
  default и fallback; активный id хранится в `localStorage['nexter-design']`, тема light/dark — независимо в
  `nexter-theme`. `DesignProvider` лениво загружает пакет и подменяет `Shell`/`AuthLayout`/экраны через
  `DesignScreen` (`resolveDesignScreenId(pathname)`); при ошибке/неизвестном id — откат на Signal.
  Escape hatch — `?nexter-design=<id>` (валидирует, сохраняет, убирает параметр). `pnpm design:new <slug>` создаёт
  заготовку, `pnpm design:check` (в `pnpm lint`) проверяет манифесты и CSS-изоляцию новых дизайнов
  (`html[data-design='<id>']`, без `@/lib/api`/`fetch`); dev-галерея `/_design` только в dev.
  **AppLock (ADR 0119, additive):** `DesignModule.AppLock?: ComponentType<DesignAppLockProps>` (`view: 'unlock' | 'setup'`);
  рендер оверлея локального PIN вынесен из `LockProvider` в composition root — `AppLockHost` в `app/root-layout.tsx`
  (`design.module.AppLock` или `LegacyAppLock` из `lib/app-lock.tsx`). `LockProvider`/`useAppLock` — `lib/app-lock-state.tsx`
  (состояние/действия: `locked`, `hasPin`, `setupOpen`, `lock`, `openSetup`, `closeSetup`, `removePin`, `resetPin`,
  `clearLocked`, `verifyPin`, `savePin`, `resetPinAndLogout`; `resetPinAndLogout` → `POST /auth/logout` +
  `queryClient.clear()` + `/login` + очистка lock-флага). Signal не задаёт `AppLock` → `LegacyAppLock` (прежний DOM
  `.auth-page--lock` без изменений).
  Signal CSS пока остаётся встроенным fallback-слоем (Phase 1), новые дизайны используют собственный scoped CSS.
  `screens.ts` — 50 screen id (T-039 `tasks|notes|secrets|files`; T-040 `+settings.notes`, production `532dcad`;
  T-041 production `8ad2230` не меняет `screens.ts`, только добавляет `screens.files` override в `designs/signal-lab/index.tsx`;
  T-042 (production `c43381c`/`b2d57cbf`) также не меняет `screens.ts` — добавляет `screens` для 6 существующих `auth.*` id и `AppLock`).
- **Signal Lab Settings V3 (T-040; production, сейчас в T-042 `c43381c`/`b2d57cbf`):**
  `designs/signal-lab/index.tsx` экспортирует `screens`: 10 канонических `settings.*` → одна функция `SignalLabSettingsScreen`
  (черновики переживают смену раздела), 5 legacy-редактируемых id (`market/tokens/bots/viber/export`) →
  `SignalLabSettingsLegacyRedirect` (канонический путь + `?group=`). UI V3 — `designs/signal-lab/settings/*`
  (10 разделов/25 групп, модель/поля, payloads, нормализация drafts, context, ui, icons, screen, sections),
  scoped CSS — секция `T-040 Settings V3` в конце `designs/signal-lab/styles.css`. Общие UI-kit примитивы —
  `components/ui/select-menu.tsx` (`SelectMenu`) и `components/ui/time-picker.tsx` (`TimePicker`, 48 слотов 00:00–23:30,
  порталы/ARIA/клавиатура/viewport flip); core-адаптер данных — `features/settings/settings-v3-data.ts` (пакет не импортирует
  `@/lib/api`/`fetch`). Маршруты: `/settings` → `/settings/interface`; `/settings/{general,interface,tasks,notes,trading,finance,notifications,ai,data,security}`;
  в Signal Lab legacy `market/tokens/bots/viber/export` → канон + `?group=`; read-only
  `accounts/accounting/strategies/audit/system/data-quality/diagnostics` — Signal-fallback по старым URL, не в V3-навигации;
  `/system`-хаба нет. Signal (`designs/signal/**`, `signal*.css`, `public/theme.js`, старые `features/settings/*-page.tsx`/
  `signal-settings-frame.tsx`, маршруты/фрейм) не изменён; `/settings/notes` для Signal редиректит на `/settings/tasks`.
  Сохранение: primary Save в шапке активной секции (на «Данных»/«Доступе» скрыт), черновики в контексте с нормализованным
  diff, `beforeunload`/confirm при выходе за пределы 10 канонических V3-путей; канон полей `notificationsPollSeconds`,
  `robotGroupId`, `autosaveIntervalSeconds`. API/БД/контракты не менялись.
- **Signal Lab Files V2 (T-041, production с 2026-12-31; сейчас в T-042 `c43381c`/`b2d57cbf`):** `designs/signal-lab/index.tsx`
  `screens.files = SignalLabFilesScreen`; код — `designs/signal-lab/files/*` (model/icons/ui/header/menu/
  modals/lightbox/screen/actions/dnd/uploads/selection/view-model/copy/handlers/types), scoped CSS —
  секция `T-041 Files V2` в конце `designs/signal-lab/styles.css`. Данные — core-адаптер
  `features/files/files-v2-data.ts` + `lib/api/files.ts` (`apiUploadJson` in `core.ts`); пакет не
  импортирует `@/lib/api`/`fetch`. Signal-файлы (`files-page.tsx`, `file-groups.ts`, `designs/signal/**`,
  `signal*.css`, `theme.js`, `screens.ts`, `router.tsx`) не изменены. UI — Concept B «Командная полка»:
  тёмная шапка с реальной квотой, поиск по центру, 8 вкладок, сетка 128px (13/9 колонок @1920/1440,
  gap 13/10), папки `vb-glass-ref-v3`, файлы `vb-flat-v1` 10 типов, единый нижний бар, контекстные
  меню, lightbox/PDF inline/quick preview, DnD, XHR-загрузка с прогрессом/квотой, корзина/избранное;
  лимит файла 10 МиБ, квота `FILES_QUOTA_BYTES` default 512 МиБ (включает корзину). Миграция
  `0068_files_v2.sql` применена в production (69 миграций / 88 таблиц), ADR 0118.
- **Signal Lab Auth V2 · Feather (T-042, production `c43381c`/`b2d57cbf` с 2026-12-31, `done`):**
  `designs/signal-lab/index.tsx` — `screens` для 6 `auth.*` id (`auth.login`, `auth.2fa`, `auth.setup`, `auth.setup-2fa`,
  `auth.recovery`, `auth.reset-password`) + `AppLock: SignalLabAppLock`; код — `designs/signal-lab/auth/*` (feather-model/
  motion/shell/field/code-input/pin/controls/focus, 6 экранов, app-lock unlock/setup, unit/SSR-тесты);
  `SignalLabAuthLayout` — Feather-оболочка `FeatherShell` (белый фон всегда включая `signal-dark`, живой
  `NexterLogo` 24×24, Inter/Inter Tight, карточка 400px); scoped CSS — секция `T-042 Auth V2 · Feather` в `styles.css`.
  Данные — core-адаптер `features/auth/auth-v2-data.ts` (существующие `/api/v1/auth/*` и схемы `@nexter/contracts`;
  `authV2ErrorCode`/`authV2ErrorReason`/`authV2ErrorMatches` — матч `error.code` ИЛИ `details.reason`, в т.ч.
  `409 CONFLICT + details.reason: TOTP_ALREADY_ENABLED` → `/dashboard`); пакет не импортирует `@/lib/api`/`fetch`.
  Signal не изменён: `designs/signal/**`, `signal*.css`, `theme.js`, старые `features/auth/*-page.tsx`, `screens.ts`,
  `router.tsx` не тронуты; в Signal — прежние `.fa-auth` и `.auth-page--lock`. App-lock — через `DesignModule.AppLock`
  (ADR 0119, см. выше). QA PASS (круг 2 на `139cc88`, 0 Critical/High; Low-флейк `auth-v2-fallback` login-focus
  стабилизирован `d8cdf7d`); production: deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, commit
  `c43381c`), smoke PASS (маркеры `sl-auth`/`sl-auth--lock`/`sl-auth-logo`, Playwright 3/3 signal-lab/signal/invalid,
  deep links 200, 401 API), ассеты `index-DSnyO0ay.js`/`index-CRUF1Z6Y.css`/lazy `index-BOm69giY.js`/`index-CI5HK2Z9.css`
  byte-equal; web unit 113/564, e2e 38/68, guard 981, baseline 90/14/1/69. Миграций/API/БД нет (69/88); авторизованный
  production auth-flow без кредов не проверялся. Rollback-цель — T-041 `9548afe3…`/`c192475` (`sha256:3bdf…`) и
  `feb5231c…`/`8ad2230` (`sha256:594c…`), Railway `REMOVED`; немедленный fallback — Signal / `?nexter-design=signal`.
- **Health (ADR 0114):** маршруты `/health` → `/health/nutrition`, `/health/workouts`, `/health/habits`,
  `/health/statistics` (lazy chunk); при `HEALTH_ENABLED=false` пункт навигации скрыт, UI — disabled-экран,
  data-API — 404 `HEALTH_DISABLED`. `GET /health` — liveness JSON для probe / 302 → `/health/nutrition` для HTML;
  `GET /ready` — готовность + БД.
- **Sandbox V2:** `/trading/sandbox` рендерит `SandboxV2Page` (журнал, визард, отчёт, график действий,
  библиотека стратегий/пресеты, токены; `sandbox-v2.css`); legacy `SandboxPage` удалена. API/схема/ledger прежние.
- **Роботы:** `features/testing/*` — Signal-страница роботов/диспетчерские drawer'ы (Variant A), `features/trade/*`
  — trade drawer/order modal (включая Signal P0 order ticket); `trade`/`trades`/`trading` — кластер имён сохранён.

## 3. Аутентификация и сессии

- Пароль — Argon2id; после настройки TOTP обязателен при входе; каждый TOTP-код одноразовый на
  30-секундный шаг (`users.last_totp_step` потребляется атомарно; повтор → `TOTP_REPLAY`).
- Сессии хранятся хэшами; cookie `HttpOnly`/`Secure` в production; pending-сессии до 2FA живут 15 минут.
- Восстановление — recovery-коды; сброс пароля/смена инвалидируют сессии; публичной регистрации нет,
  первичная настройка — по `SETUP_TOKEN` (singleton-владелец на уровне БД).
- Step-up TOTP для операций дороже `SWAP_STEP_UP_THRESHOLD_USD` (по умолчанию $500).
- Rate limit: edge in-memory (auth 10/мин, mutations 60/мин, reads 300/мин) + DB-backed auth-лимиты.
- UI auth-экранов: Signal (default/fallback) — прежние `features/auth/*-page.tsx` (`.fa-auth`) и legacy app-lock
  `LegacyAppLock` (`.auth-page--lock`); Signal Lab (T-042, production `c43381c`) — Feather-экраны
  `designs/signal-lab/auth/*` (`.sl-auth*`, белый фон всегда) и Feather app-lock через `DesignModule.AppLock`.
  Логика/API/редиректы/ошибки общие (адаптер `features/auth/auth-v2-data.ts`; `/api/v1/auth/*`).

## 4. Учётный контур (ledger)

- `transactions` + `postings` — append-only источник истины (двойная запись по счетам).
- Покупка создаёт `lots`; продажа/списание списывает FIFO-лоты (`lot_consumptions`) и фиксирует
  `proceedsUsd` / `realizedPnlUsd`. Частичное закрытие переводит группу в `partial`.
- `trade_groups` объединяют лоты/сделки актива; `trade_details` хранят reference/execution цены.
- Типы счетов: `wallet`, `external`, `income`, `expense`, `equity`.
- Стейблкоины USDT/USDC — cash equivalents: лоты не создаются, учитываются как cash.
- Газ при покупке капитализируется в cost basis, если включён `includeGasInCostBasis`; иначе — комиссия.
- Ручные adjustment только добавляют стоимость; уменьшение позиции — продажа/вывод.
- Исправления — только новыми операциями; удаление строк — аварийная операция с одобрением владельца,
  бэкапом и аудитом.

## 5. Рыночные данные и оценка

- Приоритет: DexScreener для контрактных токенов с ликвидностью ≥ `MARKET_QUOTE_MIN_LIQUIDITY_USD`
  ($25k по умолчанию), refresh 60с; CoinGecko — fallback/native и 7d/30d/1y/market cap, refresh 10 мин.
- `market_quotes.fetched_at` — время проверки; `changed_at` — время изменения цены.
- `PricingService.latestForAssets` читает `market_quotes`, fallback — ручные `prices`.
- `MarketHistoryRefreshService` раз в час обновляет 90-дневную историю токенов watchlist не чаще раза в 6 часов;
  `GET /watchlist` отдаёт `change90dPct` и 12-точечный `sparkline` из `market_history`.
- Для 1д/7д графиков запрашивается почасовая история GeckoTerminal/CoinGecko с fallback на дневную/ручную;
  `GET /watchlist/:id/chart` возвращает `granularity` (`hour`/`day`), `source`, `points`.
- Иконки проксируются `/api/v1/watchlist/icon` (allowlist CoinGecko, кэш 24ч).

## 6. Свопы (BSC, Ethereum)

```text
QUOTED → BUILT → [APPROVAL_REQUIRED] → READY → AWAITING_SIGNATURE
   → SUBMITTED → PENDING → CONFIRMED → ACCOUNTED
```

- Quote/build — KyberSwap Aggregator; сервер проверяет allowlist кошельков/роутеров/executor/селекторов,
  декодирует calldata (токены, суммы, minOut, recipient, executor, fees, deadline, permit/partial-fill),
  проводит симуляцию/проверки газа и price impact, gasLimit с буфером (20%, clamp 150k–10M).
- Подпись — только в кошельке владельца (WalletConnect/Tangem). Сервер не может подписать транзакцию.
- После `SUBMITTED` tracker опрашивает RPC, ждёт подтверждения, проверяет receipt и создаёт accounting.
- `OnchainIndexerService` индексирует переводы/транзакции по watch-адресам; на BSC вместо `eth_getLogs`
  используется сканирование блоков; `SwapReconcilerService` сопоставляет token flow с открытыми интентами,
  подтверждает ордер и вызывает обычный путь учёта.
- `SwapAccountingRepairService` повторяет transient RPC-ошибки с backoff, обрабатывает missing cash-equivalent
  inflow; спорные случаи → `ACTION_REQUIRED` (review-панель/`POST /swap/orders/:id/resolve`).
- Legacy-ордера (`LEGACY`) автоматически не трогаются; `SWAP_KILL_SWITCH` и per-chain флаги исполнения —
  аварийные рычаги. Детали и процедуры — `docs/reference/SECURITY.md`, `docs/runbooks/swap*.md`, ADR 0092–0101, 0111–0112.
- Build идёт с `enableGasEstimation: false` (ADR 0112): проверки баланса/allowance, симуляция и gas-limit —
  на стороне API; первый ERC-20 sell возвращает `APPROVAL_REQUIRED` (точный approve), затем `ready`
  перепроверяет allowance и симулирует транзакцию. Провайдерский `gasUsd=0` игнорируется в пользу quote.

## 7. Импорт Notion

- `preview` парсит и валидирует `source.json`/`orders.json`/`transactions.json`, staging в `import_rows`.
- `commit` пишет ledger в одной транзакции; `rollback` возможен только для последнего импорта без
  последующих операций. `sourceHash` защищает от повторного commit того же экспорта.
- Исторический control для 429 ордеров применяется только к исходному экспорту с ID ≤ 466 (ADR 0032);
  новые экспорты используют preview totals и per-row detection.

## 8. Финансы (BYN)

- Отдельный контур: счета (cash/card/bank/credit), категории, операции, переводы, курсы НБРБ с ручными override.
- Базовая валюта BYN; USD/EUR/CNY счета хранят native balance и курс; исторические `fx_rate`/`base_amount`
  не пересчитываются при смене курса.
- Кредит — liability: net worth = активы − долг. Погашение кредита переводом с asset-счёта на credit-счёт
  входит в cash-flow расходы, но не меняет net worth; получение кредита не доход.
- Операции не удаляются, а отменяются (soft cancel) и исключаются из статистики.
- `finance_accounts.include_in_capital` (default true, миграция `0066`, ADR 0113): счета с `false` не входят
  в «Чистый капитал»/активы (`GET /finance/summary`), но участвуют в операциях/журнале/статистике.
- `GET /finance/statistics?preset=day|week|month|ytd|year|all` — агрегаты для вкладки `Статистика`
  (доходы/расходы/метрики по месяцам/дням).

## 9. Задачи, заметки, привычки, vault, файлы

- `tasks`: повторяющиеся серии (`seriesId`, `recurrence`, `occurrenceIndex`); изменение контента/удаление
  применяется к серии, выполнение/статус — к конкретному вхождению. Вложения — до 5 × 1.5 МБ.
- `notes`: безопасный Markdown subset (без HTML), pin, вложения, аудио-заметки, ИИ-улучшение через DeepSeek.
- `habits`: имя + дата старта + архив; с миграцией `0067` (ADR 0114) — `icon`, `color`, `schedule_mode`,
  `schedule_days`, `note`; те же строки использует раздел «Здоровье» (soft-archive, без hard delete).
- **Health (ADR 0114, модуль `health-data`):** 5 таблиц (`health_profiles`, `health_measurements`,
  `health_habit_logs`, `health_meal_plan_entries`, `health_workout_days`); питание/тренировки генерируются
  детерминированно на сервере из статического каталога (`health-content.ts`), без demo-сидов; `GET /api/v1/health/status`
  (`enabled`, `version`, `today`, `timezone`) доступен и при выключенном флаге, data-роуты — под `HealthEnabledGuard`
  (404 `HEALTH_DISABLED`). Статистика (`/health/statistics`) считается on-demand из реальных записей.
- `vault`: E2E-шифрование в браузере (PBKDF2-SHA-256 600k → AES-256-GCM); сервер хранит salt, iterations,
  wrapped key, IV и ciphertext, расшифровать не может. Мастер-пароль не сохраняется и не восстанавливается.
- `files`: хранилище раздела «Файлы» (`/files`; ранее Workspace) в Postgres (data URL, до 10 МБ/файл), owner-scoped, `source_kind`/`source_id`. С T-041 (production `8ad2230`, ADR 0118): `file_folders` (вложенность ≤10, удаление переносит прямые файлы/подпапки в корень), `files.folder_id/favorite/deleted_at` (корзина только файлов), избранное, `GET /files/stats`, квота `FILES_QUOTA_BYTES` (default 512 МиБ, включает корзину, advisory lock), inline `GET /files/:id/content?disposition=inline` по allowlist MIME+расширение (415 для html/svg/xml/js/css), strict-аудит всех мутаций; старые API/поведение совместимы. Signal UI — старый `FilesPage`; новый UI только в Signal Lab. Миграция `0068` применена в production (69/88).

## 10. Бумажные торговые роботы

- Только виртуальные деньги; таблицы `bot_*` изолированы от реального ledger.
- Стратегии — код-реестр `packages/strategies` (14 стратегий, Zod-параметры); UI справочника — `Настройки → Стратегии`.
- `BotRunnerService` тикает раз в 60с под `pg_try_advisory_lock('nexter:bot-runner')`; котировки только из
  `market_quotes` (старше 5 минут пропускаются); paper-execution с комиссией/проскальзыванием, average-cost P&L.
- Подробности — [`TRADING_BOTS.md`](TRADING_BOTS.md).

## 11. Независимая песочница

- `@nexter/sandbox-core` не импортирует `apps/*`, AI и trading-bots; только paper-режим.
- Продукт: `/trading/sandbox` рендерит `SandboxV2Page` (журнал, визард, отчёт, библиотека, токены); legacy `SandboxPage` удалена.
- `SandboxReplayWorker` — worker thread под `nexter:sandbox-replay-worker`, замораживает стратегию/параметры/seed
  и gzip-снимок свечей; отчёт (PDF/JSON) и хеши воспроизводимы. `chart`/`decisions` — read-only проекции.
- Новые токены — только из default-группы `Избранное` по chain+contract. Live-режим и Stage 3 удалены (ADR 0098).

## 12. Фоновые задачи и отказоустойчивость

Интервальные сервисы in-process под advisory locks: котировки, история, индексер, swap tracker/reconciler/repair,
pending-orders/protection, bot runner, capital alerts, portfolio snapshots, sandbox replay.
Отдельного worker-процесса нет; при остановленном API тиков нет, повторный запуск безопасен благодаря блокировкам.
При нескольких репликах все должны использовать одну БД; in-memory edge rate limit не распределён между репликами.

## 13. Наблюдаемость

- `GET /health` — liveness: JSON `status: ok` для probe/не-HTML клиентов; `Accept: text/html` → `302 /health/nutrition`;
  `/ready` — готовность + БД; Railway healthcheck — `/ready`.
- `/ui-config.js` (render `__NEXTER_HEALTH_ENABLED__`) и `/theme.js` (pre-paint Signal-темы) — `no-store`.
- Логи — pino JSON с redaction; Sentry — API, только безопасный контекст (traces 0.1); веб Sentry не отправляет.
- `/settings/audit`, `/settings/data-quality`, `/settings/system-status`, `external_api_calls`, `swap_events`.
- Метрик/трейсинга/алертов на 5xx и свежесть данных пока нет — см. `docs/state/CURRENT.md` §5.

## 14. Границы модулей и размер файлов (автоматические правила, T-019)

Правила заданы в `eslint.config.mjs`; `pnpm lint` запускает `eslint .` и self-test правил
`scripts/lint/boundaries-selftest.mjs` (20 проверок). Нарушение границ — ошибка lint, превышение размера — предупреждение.
Baseline-списки — замороженные снапшоты с обязательным тикетом в каждой записи; их размеры (90/14/1/69)
проверяет self-test, поэтому расширение baseline — только осознанным изменением с ревью `platform-security`/Lead.
`pnpm lint` также запускает `scripts/lint/signal-only-guard.mjs` (запрет возврата Studio/UI 2.0-токенов).

- **Web-фичи (`apps/web/src/features/*`)**: фича не импортирует внутренности другой фичи (ни `@/features/...`,
  ни относительными путями); общий код — `components/`, `lib/`, `@nexter/contracts`. Существующие 90
  кросс-фичевых рёбер — в `FEATURE_CROSS_IMPORT_BASELINE` (T-039: 94→90, −4 ребра удалённого
  `workspace-page.tsx`; production T-042 `c43381c`/`b2d57cbf`); новые ребра запрещены. Общий слой
  `components/`/`lib/` не импортирует `features/*`; единственное исключение — `lib/app-lock.tsx` →
  `features/auth/form-helpers` (T-027). `app/**` — корень композиции, ему импорт фич разрешён.
- **API-модули (`apps/api/src/modules/<module>/**`)**: междоменные импорты — только через публичную
  поверхность модуля: `*.module.ts` (DI-модули NestJS), `*.service.ts` (публичные сервисы), `*.types.ts`
  (типы/контракты), а также публичные auth-декораторы/типы (`auth/current-auth.decorator.ts`,
  `auth/public.decorator.ts`, `auth/auth.types.ts`). Импорт внутренних файлов другого модуля — ошибка;
  существующие 11 внутренних рёбер — в `API_INTERNAL_CROSS_IMPORT_BASELINE`. Общий код — `apps/api/src/shared/`.
- **Песочница (`packages/sandbox-core/src/**`)**: пакет изолирован — только относительные импорты внутри
  пакета, `node:*` и объявленные зависимости (`decimal.js`, `zod`, `vitest` в тестах); запрещены `apps/*`,
  `@nexter/*` (включая AI/trading-bots), `ai-trading`, `trading-bots`, `bot-backtest`. Дополнительно действует
  `apps/api/src/modules/sandbox/sandbox-isolation.spec.ts`.
- **Удалённые/запрещённые модули**: импорт путей с `ai-trading`, `trading-bots/backtest`, `bot-backtest`,
  `backtest-panel`/`backtest-chart` — ошибка lint (ADR 0090/0098: AI-торговля, бэктест ботов, live/Stage 3 Песочницы).
- **Размер файла**: `max-lines` для `apps/**` и `packages/**` (TS/JS) — предупреждение при >600 строк
  (пустые строки и комментарии учитываются). Снимок `FILE_SIZE_BASELINE` (69 записей) фиксирует лимиты
  крупных файлов: их рост даёт предупреждение, как и новый файл >600 строк; записи удалённых файлов
  вычищены в чистке Signal-only. `token-trade-drawer.tsx` и `testing-page.tsx` — монолиты (разбиение
  отложено), их baseline-лимиты сохранены. В T-040 (production `532dcad`) обновлена только max-lines запись
  `apps/web/src/app/router.tsx` (702→719, ticket T-040), count 69 не менялся. T-041 (production `8ad2230`)
  baseline не менял (90/14/1/69), новые файлы <600 строк; signal-only guard — 955 файлов (T-041). T-042 (production
  `c43381c`/`b2d57cbf`) baseline также не менял (90/14/1/69), новые файлы <600 строк; signal-only guard — 981 файл
  (production T-042; T-041 — 955).
