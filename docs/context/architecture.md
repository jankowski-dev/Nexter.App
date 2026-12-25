# Architecture memory

Last reviewed: 2026-12-25 (Airy Signal page-level redesign + Health rollout).

## 1. System shape

- **SPA** (React 19, TanStack Router/Query, Tailwind 4, Vite) never talks to the DB directly and holds no keys. It is built into `apps/web/dist` and served by the API (`@fastify/static` + SPA fallback).
- **API** (NestJS 11 on Fastify 5, Drizzle ORM, PostgreSQL) is the only write path: Zod-validated controllers → domain services → Drizzle, with `AuditService` writing `audit_log` (strict mutations roll back if audit fails). Background jobs run in-process under advisory locks (quotes, snapshots, indexer, swap tracker/repair, bots, capital alerts, sandbox replay).
- **Money**: Postgres `numeric`, decimal strings over API, `decimal.js` in services. Append-only `transactions` + `postings`; FIFO lots global per asset; stablecoins are cash equivalents (no lots); dust write-off creates an audited adjustment.
- **Swaps**: WalletConnect/Tangem signs only in the wallet; KyberSwap aggregator quotes/builds; API validates allowlists, calldata, receiver, simulation, gas cap, price impact (default 300 bps, max 500), step-up TOTP > $500, per-chain flags and kill switch. `enableGasEstimation: false` in Kyber build so first-time ERC-20 sells return `APPROVAL_REQUIRED` instead of reverting (ADR 0112). Indexer/reconciler services reconcile chain flow.
- **Robots**: paper-only, strategy registry in `packages/strategies`, `bot_*` tables isolated from ledger, runner under `nexter:bot-runner`; quotes from `market_quotes`.
- **Sandbox**: `@nexter/sandbox-core` is independent (no imports from `apps/*`, AI trading or trading-bots). Only `Стратегии` + `Прогон`; replays freeze a `strategyKey`, persist gzip candle snapshot, report PDF+JSON; legacy live tables were dropped by `0060` (ADR 0098).
- **Files**: `files` table (migration `0065`), owner-scoped, 10 MB limit, stored unencrypted by owner choice; note/task attachments and audio/sandbox reports can be saved into Files.
- **Auth**: custom single-owner auth: Argon2id, TOTP AES-256-GCM encrypted secret, hashed session/CSRF cookies, DB rate limits, recovery codes; app lock is client-side overlay reusing the auth scene.

## 2. API/service map (high level)

Modules under `apps/api/src/modules/`: `auth`, `accounting` (ledger, trade policy, swaps, swaps tracker/reconciler/repair, indexer), `market-data`/`watchlist`/`assets`, `reports`/`statistics`, `finance`, `tasks`, `notes`, `habits`, `vault`, `files`, `import`, `trading-bots`, `sandbox`, `strategies` (presets), `settings`, `notifications`, `audit`, `bot` (Viber-bot integration: upcoming tasks, audio notes), `admin/health`. Contracts are generated in `packages/contracts` (Zod schemas/types); build contracts before API/web typecheck after changing them.

## 3. Frontend architecture and UI 2.0 rules

### 3.1 Appearance & scoping

- Theme contract (ADR 0115, 2026-12-25): `ThemePreference = 'signal' | 'signal-dark' | 'studio'`; default `signal`. Stored legacy values migrate (`light`/`financial` → `signal`, `dark` → `signal-dark`, `studio` stays) in `theme.js` and `readTheme()`. Classic Light/Dark/Financial themes are removed; only Signal (light/dark) and Studio remain.
- `apps/web/src/lib/ui-preferences.ts` resolves `data-theme`, `data-design`, `data-ui` and `data-ui-scope`; `DesignProvider` exposes theme context; `Ui2ScopeProvider` (`useUi2Scope()`) exposes the active scope to components.
- `apps/web/public/theme.js` (served `Cache-Control: no-store`) sets `data-design="signal"`, `data-ui="v2"` and `data-ui-scope` **before paint**. Signal always runs UI 2.0 regardless of `localStorage['nexter-ui-version']`/server kill switch; Studio keeps the server kill switch (`__NEXTER_UI_V2_ENABLED__`) and local toggle. `/ui-config.js` is API-rendered with `no-store` and exposes `__NEXTER_UI_V2_ENABLED__` and `__NEXTER_HEALTH_ENABLED__`.
- Root layout renders `SignalShell` for Signal / Signal Dark and the existing Studio shell for Studio. Signal shell: 84px dark rail (Dashboard, Trading, Finance, Workspace, Здоровье when enabled, Settings, logout), 62px top bar (ticker, wallet, notifications, chain, Демо, clock), mobile scrollable nav with active item centered.
- `resolveUi2Scope(path, version, serverEnabled)`:
  - `settings-workspace`: `/settings`, `/settings/*`, `/workspace`, `/workspace/*`, `/health`, `/health/*`.
  - `trading-finance`: `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/dashboard`, `/import`, `/finance`, `/finance/*`.
  - Everything else (Auth/login/setup/2FA/recovery/reset, app lock) stays outside: the Auth scene is separate and must not be scoped.
- Health section (`apps/web/src/features/health/**`, ADR 0114): flag-gated nav item `/health`; routes `/health/nutrition` (default), `/health/workouts`, `/health/habits`, `/health/statistics`; disabled screen when `window.__NEXTER_HEALTH_ENABLED__ !== true`. API `GET /health` is the liveness probe (JSON for non-HTML clients) and 302-redirects browser HTML navigation to `/health/nutrition`.

### 3.2 Tokens & CSS layers

- **Mandatory:** read `docs/context/ui-kit-rules.md` before any UI/design change — reuse shared UI Kit 2.0 primitives (`Switch`, `Button`, `Select`, `SegmentedControl`, etc.) and semantic `--nx-*` tokens; no hand-made controls or amber/brown one-offs.

- `apps/web/src/signal.css`: Signal token remap for `html[data-design='signal']` light and `[data-theme='dark']` dark, Signal shell (`signal-*`), display typography (local `Inter Tight` stack), borderless soft-blue fields, underline tabs, cards and responsive shell/mobile rules. Imported last in `main.tsx`. `health.css` uses `--nx-*` tokens with scoped fallbacks for Studio legacy.
- **Signal page layer (2026-12-25):** the approved Airy Signal mock is applied down to page content, not only through shell/token remaps. Feature-scoped CSS files are imported by their feature and guarded by `html[data-design='signal']` (light/dark via `--nx-*`/`--signal-*` tokens), leaving Studio legacy markup untouched: `features/dashboard/signal-dashboard.css` (+ `signal-dashboard.tsx`), `features/trading/signal-trading.css` (+ `signal-trading-overview.tsx`), `features/finance/signal-finance.css`, `features/workspace/signal-workspace.css`, `features/settings/signal-settings.css` (+ `signal-settings-frame.tsx` wrapping every settings route, sidebar grouped `Общие/Безопасность/Интерфейс/Trading/Финансы и курсы/DeepSeek/Стратегии/ViberBot` + `Ещё разделы`, `/settings` redirects to `/settings/interface` in Signal), and `app/signal-auth.css` (+ `signal-auth-layout.tsx`, `AuthLayout`, `LoginPage` split brand/form for Signal while Studio keeps the click-to-reveal scene). `signal.css` page-head helpers (`sig-eyebrow`/`sig-display-title`) and page CSS are additive; Studio keeps its legacy components and CSS. The old `.ui-card`/`.ui-button`/`.ui-input` global UI 2.0 rules still exist for Studio/legacy and are overridden only inside the Signal page scopes.
- `apps/web/src/ui-v2.css`: all UI 2.0 rules gated by `html[data-ui='v2']` and usually `[data-ui-scope=...]`. Tokens use `--nx-*` (typography 11–32px Sans/Mono, spacing 4pt, radii 8/12/16/999, shadows, controls 32/36/40, semantic primary/success/warning/danger). Signal remaps these tokens; Studio uses the original UI 2.0 token values.
- `apps/web/src/styles.css`: legacy/Studio styles + feature-specific bases (classic dark/financial blocks removed). New sub-feature styles must be additive and not alter Studio selectors unintentionally.

### 3.3 Trading section frame

- Every Trading tab under UI 2.0 uses `TradingSectionLayout` (`apps/web/src/features/trading/trading-section-layout.tsx`): under Signal it renders an eyebrow `Trading` + 32px thin display `h1` named after the active tab (`Обзор`, `Токены`, `Ордера`, `Журнал`, `Статистика`, `Роботы`, `Песочница`) with optional `headerActions` → tabs row (`data-trading-tabs-row`, underline `Tabs` + optional `tabActions` on the right) → optional `filters` row (`data-trading-filters`) → content (`data-trading-content`). Studio keeps `PageHeader title="Trading"`; the shared structural hooks and responsive mobile tab scrolling are preserved. Formal vertical gap between the page head, tabs and content is 32px in Signal (legacy `space-y-4` stays 16px).
- Signal Overview renders `.toc-root.st-overview`: `.st-ov-top` holds three summary cards (white `.st-cap-card` capital, ice `.toc-summary-card--manual`, lavender `.toc-summary-card--bots`), followed by `CommandPositionsCard` (`.toc-positions-card`, Signal headers `Актив / Количество / Средняя / Текущая / Стоимость / PL / Доля`, filters `Все / Прибыльные / Убыточные`, default `Все`), `CommandMarketCard` (`.toc-market-card`, `.toc-market-tape` 7/4/3/3 columns responsive) and `SignalJournalOperationsCard` (`.st-ops-card`). `.command-position-*`, `pl-today-*`, order/test hooks remain.
- Journals share soft-field toolbars: Finance Journal uses `.sf-journal-toolbar` / `.sf-search` (30/32px pills, 34px search, 10px radius); Trading Journal header inputs and sort trigger are aligned to the same 34px/10px soft fields via scoped CSS in `signal-trading.css`.
- Tokens table in Signal is `.st-token-row` with period columns `24ч/7д/30д/3мес/1г + кап.` and a blue `Купить` button `.ui2-token-buy.st-token-buy` (28px high, 8px radius, min 72px) that opens the existing order drawer; `data-testid="token-block-*"` and `aria-label="Купить SYMBOL"` are kept.
- Pages that render standalone outside a tab (e.g. `/trading/trades/:id` detail, `/import`) may have their own header but still sit inside the UI 2.0 scope and must use `--nx-*` surfaces.
- Legacy branches (`ui2 === false`) keep `SectionTabs`/segmented styles and must not be moved onto the UI 2.0 frame.

### 3.3b Navigation performance (2026-12-19)

- Shared `QueryClient` (`apps/web/src/lib/query-client.ts`) is used by `main.tsx` and router `beforeLoad`; `['me']` is cached 30 s and reused by RootLayout (`fetchMe`), forced to refetch when cached `me` requires 2FA/setup; logout/401 still clear the cache. Tab switches within 30 s make no `/auth/me` request.
- `RouteLoadingOverlay` is delayed 150 ms while pending and hides immediately; the page wrapper is not keyed by pathname, so `page-enter` animation runs only on initial app mount.
- Shared `Tabs`/`FilterTabs` support optional `onIntent` (pointer enter/focus). `TradingPage` prefetches Tokens/Orders/Journal/Statistics queries on intent, Statistics chunk idle-preloads, token group pills and Journal/Statistics sub-tabs prefetch on intent.
- `WatchlistPage` resolves default group once (`effectiveGroupId`) and memoizes search/sort; `TokenDrawer` reports query only runs when an entry is open. Recharts statistics charts use `isAnimationActive={false}`.
- Regression guard: `apps/e2e/tests/trading-navigation-performance.spec.ts`.
- **List rendering/performance (2026-12-19 follow-up):** `TradingPage` idle-prefetches Tokens and Orders; `format.ts` caches `Intl` formatters; `PriceFreshness` uses one shared 30s external store; `TradeGroupBlock` and token rows are memoized with stable callbacks; Orders rows use static values (`live={false}`); long Tokens/Orders/Journal rows use `content-visibility:auto`; list token charts omit non-hovered point circles. Backend `WatchlistService.list` loads cached chart histories via batched `MarketDataService.getCachedPriceHistories`.
- **Overview/positions polish:** market tiles use `MarketChangeScale` (24h scale matching the displayed percent); manual footer has no allocation bar; positions/orders share compact `--toc-pos-columns` grid with parent/order column alignment and per-order PL scale; header visually labels only Курс/Кол-во/Инвестировано/Капитал.

### 3.4 Overview — hybrid D (UI 2.0 only)

- **Current layout (owner-approved hybrid D, polished 2026-12-19/20):** top full-width `Рынок сегодня` tape (top 7 `Топ-7 из Избранного`, 7-column desktop grid, 3 ≤1360px / 2 ≤640px; tiles show identity, `+` buy, price and 24h change with no scales; `Растущие/Падающие` switch and `Все токены` link). Below it a two-column summary grid (~1.75fr manual / 1fr bots): `Ручная торговля` (hero PL + inline percent pill, today PL box, calm 3×2 hairline metric strip, footer with active token chips + grouped `.toc-capital-line` strip of `.toc-capital-fact` groups, icon tiles, `.toc-capital-delta` pill and divider) and `Автоматическая торговля` (today PL + PF pill, all-time PL line, capital box, compact budget usage bar, 4-cell metric strip, footer with position tokens + active orders/running robots facts). Full-width `Позиции и ордера` follows below. No command strip and no recent-operations card.
- **Derived aggregates:** `trading-overview-command-model.ts` adds bot summary `allTime`, `capital`, `budget`, `positionsValue`, `budgetUsedPct`, `profitFactor` alongside manual `pnlPercent`, capital/deposits and allocation shares. All money math uses `Decimal`; formatting stays in `lib/format`.
- **Components:** `trading-overview.tsx` switches to command-center components `CommandMarketCard` (top 7, label `Топ-7 из Избранного`), `CommandTradingCard` (capital footer strip), `CommandBotsCard`, `CommandPositionsCard`. Legacy/Studio/Financial overview uses `trading-overview-cards.tsx` and also limits `marketTodayRows` to 7.
- **Forget visibility (owner batch 2):** filters are `Все / Активные / Убыточные / Прибыльные` with `Активные` default; hidden/forgotten rows (`trade_groups.hidden_at`) are returned separately by `GET /portfolio/token-summaries` (`hidden` array) and shown dimmed only under `Все`, with the shared `Switch` (`Забыть`) before Buy/Close. Summary cards and counts use active summaries only; accounting/reporting endpoints remain untouched. Visibility toggle: `PATCH /api/v1/trade-groups/visibility { assetId, hidden }` (strict audit `accounting.trade_group_visibility_updated`).
- **CSS:** scoped `.toc-*` rules in `ui-v2.css` use `--nx-*` tokens and the shared UI Kit primitives; the obsolete `.toc-scale`/six-tile markup and the global `[data-metric-block]` trick are not used by the new cards. Responsive: summary grid collapses at ≤1180px, market tape 3 columns ≤1180px / 2 columns ≤640px, stat strips 2 columns ≤640px, positions stack into labeled cards ≤900px.
- Shared drawers (trade/market/journal/group) are reused, not duplicated.

### 3.5 Journal manual-operation modal

- **Asset picker (owner batch 2):** native `<select>` replaced by searchable `JournalAssetPicker` popover (token icon/symbol/name/chain, search, listbox/option roles, check mark, Escape closes only the popover). Trigger accessible names: `Отдаю`, `Получаю`, `Актив`.

- `ManualOperationDialog` (`apps/web/src/features/operations/manual-operation-dialog.tsx`) renders `Drawer size="lg"` with `om-journal-modal`, header avatar/title/subtitle, 4 equal mode tabs (`Обмен`, `Пополнение`, `Вывод`, `Корректировка`; no separate adjustment button), clean wallet selector, stacked amount cards (receive card highlighted primary-soft), labeled USD/reason fields, date+note grid, footer with `Отмена`/primary `Сохранить` and `StatusNotice` errors. Existing labels/test IDs and Accounting API calls preserved; tone classes `om-modal--<tone>` per mode.

### 3.5b Trading Journal entry drawer (owner batch 2)

- `JournalEntryDrawer` is now a tone-tinted card: header icon/title/source, hero with turnover sum/posting count/fees, posting rail card, info grid, linked trade card (`Открыть ордер`) and swap execution card (pair, metrics grid, route/wallet/tx explorer link). CSS `.je-*` appended to `styles.css`.

### 3.5c Finance pages, capital accounts and modals (owner batch 2)

- **Capital accounts:** `finance_accounts.include_in_capital` (default true, migration `0066`); `Summary` assets/liabilities/netWorth use included accounts only; Settings → Finance has `CapitalAccountsCard` with per-account `Switch` calling `PATCH /finance/accounts/:id { includeInCapital }`; Overview composition also filters `includeInCapital`.
- **Cleanup:** no `Новая операция` button in Finance header; Overview shows quick `Доход/Расход/Перевод` (FX note removed, vertically centered), no totals strip, no recent-operations card; Journal has no summary strip/bottom info note; Accounts has no top summary block.
- **Finance modals:** approved Variant A “Воздушный лист” implemented via `.fin-modal`/`.fin-*` classes in `finance.css` and `finance-modal-kit.tsx` (`FinanceModalHead/Error/Footer`) for `FinanceOperationDialog`, `FinanceAccountDialog`, `FinanceCreditDialog`, `FinanceCategoryDialog` (+ restyled `FinanceCategoryPicker`, `CategoryColorPicker`, `FinanceAccountOption`). High-specificity UI 2.0 overrides must target `:is(#main, .drawer-panel).fin-modal` (not `:is(#main, .drawer-panel.fin-modal)`, which leaks into `#main` inputs).

- Shared `Drawer`/`ConfirmDialog` with reference-counted scroll lock; `.drawer-panel` width 768px for trade/journal modals. Trade drawers use `.om-overlay .om-modal` scoped UI 2.0 rules.
- Inputs `autoComplete="off"` app-wide. Russian labels with accessible names; Playwright tests rely on roles/labels/testids — preserve them.
- Token quantity display is price-aware (`formatTokenAmountForTrade`): whole tokens ≤ $0.10, compact decimals otherwise; exact values stay in state/submission.
- Toast/status feedback: `StatusNotice` in pinned modal footer (`data-testid="modal-status-notice"`).

### 3.7 Remaining pages in scope

- **Dashboard** (`features/dashboard/*`): cards via shared `.ui-card`; `DashboardSectionTitle` icon chips use `data-section-icon` and are violet primary-soft under UI 2.0; `TaskAquarium` uses accent; fixed-height 3-column grid at xl only (`h-[calc(100dvh-6.5rem)]` when nothing expanded).
- **Robots** (`features/testing/*`): `TestingPage` uses `TradingSectionLayout` under UI 2.0 (search/sort header actions, `Добавить робота` tab action, filter chips row, bot cards). Detail/create/edit use the owner-approved Variant A `.drawer-panel.robot-sheet` dispatcher sheets (`bot-detail-drawer.tsx` with `Обзор / Ордера / Журнал` tabs, hero KPI cards, `BotEquityChart`, collapsible settings/stats, strategy/tokens/events and start/stop `Switch`; `bot-form-drawer.tsx` with `Основное / Токены / Стратегия / Риск и исполнение`, token search + `TokenGroupTabs` + 2-column cards, `StrategyParamInputs variant="sheet"`). Shared `.ui-tabs`/`.ui-filter-tab`/`.ui-segmented` rules apply inside `.drawer-panel`; `.robot-sheet` carries `:not([data-ui='v2'])` light/dark token fallbacks so legacy rollback remains styled. Shared helpers: `.ui2-icon-input`, `.ui2-unit-input`, `.ui2-icon-select`, `.ui2-danger-ghost`. New robots default token group to `token_settings.robotGroupId` (`useTokenSettings`).
- **Sandbox** (`features/sandbox/*`): under UI 2.0 the `/trading/sandbox` tab renders `SandboxV2Page` (owner-approved Variant B «Эксперимент») inside `TradingSectionLayout`: journal-first landing with KPIs/filters/search, 4-step replay wizard (`Стратегия → Токены → Период и капитал → Издержки и запуск`) with passport sidebar, preflight and partial-window confirmation, full-page report with top shared `Tabs` (`Сводка / Карта действий / Позиции / Сделки / Журнал интентов / Контрфакты / Конфиг`) instead of a sidebar/breadcrumb title (local follow-up), compact summary card (tinted `primary-soft` return panel + `surface-2` equity chart) and one wide `Card` metrics panel (4 headline metrics + 4 compact secondary rows; local follow-up), action chart + all-decisions drawer, strategies library + preset editor drawer, token universe/coverage screen. Equal-height token/strategy panels with glyph icons. Styles live in `features/sandbox/sandbox-v2.css` scoped to `html[data-ui='v2'][data-ui-scope='trading-finance']` using `--nx-*` tokens only. Legacy `SandboxPage` (internal `Стратегии / Прогон` segmented switch, shared cards/empty states) remains untouched when UI 2.0 is off. No API/schema/ledger/report-hash changes. Deployed in production as `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` (`959b9ac`; code `34ab9af`, `ae92c43`, `f61847e`) with the tabs, clean UI-kit hero and two-tier metrics panel.
- **Trade detail** (`features/trades/trade-detail-page.tsx`) and **Import** (`features/import/import-page.tsx`): in scope; import file inputs styled via `input[type=file]` rules, dashboard link violet.
- **Finance**: `.finance-workspace` variables remapped to `--nx-*`; separate finance operation/transfer dialogs.

## 4. Data & accounting invariants an agent must preserve

- Never use JS numbers/floats for money in API/DB; web formatting only.
- Every mutation writes audit; corrections are new transactions, never edits/deletes of ledger rows.
- Swap gates (simulation, step-up TOTP > $500, allowlists, per-chain flags, kill switch, exact approvals) must never be weakened. Never retry old failed swap orders manually.
- Do not change factory decision/risk rules, saved report hashes, or introduce real-money code in sandbox/robots.
- No `any` in the frontend API layer; Zod for I/O; Drizzle direct; no repository abstraction.
- No new tables/columns without separate owner approval + ADR + migration review + backup.
