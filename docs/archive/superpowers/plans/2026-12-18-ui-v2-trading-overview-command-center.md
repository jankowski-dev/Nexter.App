> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI 2.0 Trading Overview — Command Center Implementation Plan

**Goal:** Port the selected `design-preview/trading-overview/index.html` concept A layout into production `Trading → Обзор` under UI 2.0, rendered with the UI Kit 2.0 tokens and shared primitives while keeping the legacy overview untouched.

**Architecture:** Add a UI 2.0-only command-center composition in `apps/web/src/features/trading/`. `TradingOverview` keeps all existing queries/mutations, trade/market/operation drawers and swap panels, and switches its body to `TradingOverviewCommand` when `useUi2Scope()` is active. The new command center composes a command strip, three summary cards, a full-width positions/orders card with expandable orders and bulk close, and a recent-operations card. Pure aggregation/target helpers live in `trading-overview-command-model.ts`; scoped styling lives at the end of `apps/web/src/ui-v2.css`.

**Tech Stack:** React 19, TanStack Query, Tailwind v4 + scoped CSS in `ui-v2.css`, Decimal.js, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md` (Trading Overview Command Center section)

## Global Constraints

- Only applies when `html[data-ui='v2'][data-ui-scope='trading-finance']` is active; legacy/Studio/Financial themes keep the previous overview unchanged.
- No API, accounting, schema or migration changes.
- Preserve buy/sell trade drawers, multi-close, delayed/automation flows, market token drawer, position filters, expandable orders, swap review/recovery panels, loading/error/empty states and Russian UI copy.
- Do not touch Dashboard, Robots, Sandbox, Auth, tokens/orders/journal pages or the untracked `design-preview/` experiments.
- Existing UI 2.0 e2e compatibility markers remain: `.ui-card`, `.ui2-panel-header`, `[data-metric-block]`, `pl-today-manual`, `pl-today-bots`.

## Review Focus

1. Command strip shows real capital/allocation/manual P&L/bot P&L/today P&L/in-work counts and quick Buy/Close actions target the largest open holding (or fallback market token / active order) with no invented data.
2. Three summary cards match concept A structure (header icon/link, big P&L, today's P&L, centered percent scale, 6 metric cells, footer/bot rows/market rows) and use `--nx-*` tokens, Inter/JetBrains Mono, 16px cards, 14px card padding/full-width page on desktop.
3. Positions card is full width with `Все / Убыточные / Прибыльные`, expandable token groups, per-order selection with click + Shift range, bulk `Продать · N`, single/row-level close, row-level Buy and token quantity/purchase/current/PL data.
4. Recent operations card shows latest real ledger operations, signed amount tones and opens the journal entry drawer.
5. Mobile 390px has no page overflow and positions/orders use stacked readable cards rather than a clipped table; 1440×900 has no layout clipping.
6. Market rows keep click-to-open token drawer and a separate accessible Buy button.

---

### Task 1: Command-center data model and pure helpers

**Files:**

- Create: `apps/web/src/features/trading/trading-overview-command-model.ts`
- Test: `apps/web/src/features/trading/trading-overview-command-model.test.ts`

- [x] Build Decimal-based portfolio summary (invested, current value, positive/negative/total P&L, daily, capital, cash, deposits, capital difference, P&L %, active orders/tokens, stables/positions shares).
- [x] Build bot portfolio summary (positions cost/value/positive/negative/total, daily P&L, free cash, active bots/open positions, unique position assets).
- [x] Build recent operation rows with signed USD amount, tone, title/subtitle, kind, date and asset metadata.
- [x] Build filter helper and quick trade target selector (largest open holding, active order, default-group market fallback).
- [x] Cover aggregations, negative/zero edge cases, filters, operations formatting and quick targets with unit tests.

### Task 2: Command strip and summary cards

**Files:**

- Create: `apps/web/src/features/trading/trading-overview-command-cards.tsx`
- Test: `apps/web/src/features/trading/trading-overview-command-cards.test.tsx`

- [x] Implement `TradingCommandStrip`: capital, allocation bar/legend, four KPIs and `Закрыть`/`Купить` actions with disabled states.
- [x] Implement `CommandTradingCard` (manual): header with `Ордера` link, big P&L, `PL за сегодня` (`pl-today-manual`), percent scale, six `data-metric-block` metrics, active token chips, `К позициям` anchor.
- [x] Implement `CommandBotsCard`: header with `Роботы` link, big/daily P&L (`pl-today-bots`), scale, six metrics, bot rows with running/stopped/draft statuses and loading/empty state.
- [x] Implement `CommandMarketCard`/`CommandMarketRow`/`MarketSparkline`: `Растущие/Падающие` segmented control, top-7 default-group ranking, SVG sparklines, separate Buy button, empty/loading/error/retry states, `Все токены` link.
- [x] Cover rendered markup, states, keyboard-safe row behavior and sparkline fallback in tests.

### Task 3: Positions, orders and recent operations

**Files:**

- Create: `apps/web/src/features/trading/trading-overview-command-positions.tsx`
- Test: `apps/web/src/features/trading/trading-overview-command-positions.test.tsx`

- [x] Implement `CommandPositionsCard` with filter controls and overall subtitle counts.
- [x] Implement `CommandPortfolioTokenRow`: collapsible order list, live detail query, item P&L/return and compact centered scale, price/24h change, token amount, invested/capital, Buy/Close actions, outside-click selection reset and Shift range selection.
- [x] Implement order rows with selection checkbox, status badge, opened date/holding days, count/average/invested/now/PL cells and single-order close.
- [x] Implement row-level Close via cached/shared detail query and row-level Buy.
- [x] Implement `CommandOperationsList`/`CommandOperationsCard` querying latest transactions/accounts/assets, rendering signed rows and opening `JournalEntryDrawer`/`TradeGroupDrawer`.
- [x] Add unit tests for positions markup/actions, empty/filter states and operations list states.

### Task 4: Container integration and legacy isolation

**Files:**

- Create: `apps/web/src/features/trading/trading-overview-command.tsx`
- Modify: `apps/web/src/features/trading/trading-overview.tsx`
- Modify: `apps/web/src/features/trading/trading-page.tsx`

- [x] Add bot overview hook, market query and active-groups query for quick actions.
- [x] Compose command strip, summary grid, positions card and operations card with loading/error handling for summaries and child queries.
- [x] Render `TradingOverviewCommand` only when `useUi2Scope()` is active; keep legacy `TradingOverviewCards` + `PortfolioTokenRow` + `Портфель по токенам` path unchanged.
- [x] Share existing modals/trade drawers and swap panels; pass `watchlistLogos`, prices, default group and callbacks.
- [x] Add `toc-page` wrapper class for the UI 2.0 overview spacing/padding.

### Task 5: Scoped UI 2.0 styling

**Files:**

- Modify: `apps/web/src/ui-v2.css`

- [x] Add `UI 2.0 — Trading Overview Command Center` section scoped to `trading-finance`: page horizontal padding 14px/10px mobile via `:has(.toc-page)`, command strip, summary cards/headers/icon tiles/links/hero/scale/metrics/chips, bot rows, market rows/sparklines/buy buttons, positions table/groups/orders, operations, and responsive grid.
- [x] Stack positions and expanded orders into labeled cards below 900px so actions stay in viewport; hide market sparkline below 560px.
- [x] Use `--nx-*` tokens only (surface/border/text/primary/success/danger/focus ring/shadow/fonts), dark-theme-safe color mixes, and collapse `visibility` for hidden order panels.
- [x] Keep legacy overview CSS outside this scope untouched.

### Task 6: Verification

- [x] `ui-v2-trading-overview.spec.ts`: seed real deposit/buys/watchlist/quotes, enable UI 2.0, assert data markers, market sorting, token drawer, market Buy, position filters, expand orders, selection/Shift range, multi-close, single/row-level close, row Buy, quick Buy/Close, recent operation drawer, mobile no page overflow, mobile positions no inner horizontal scroll and Buy button reachable in viewport.
- [x] Run web unit tests (470 passed / 99 files), `typecheck`, `lint` on changed paths, Prettier check on changed files, root build.
- [x] Playwright regressions: `phase5`, `manual-flows`, `swap`, `ui-v2-stage1` standalone, `ui-v2-stage2`, `ui-v2-stage2b`, new overview spec all green.
- [x] Refresh screenshots (desktop light, seeded; mobile seeded) and review; fix market truncation and mobile clipped positions found during review.

### Task 7: Production rollout and documentation

- [x] Take and verify fresh encrypted backup before push.
- [x] Push code commit to `main`, monitor Railway deployment, verify routes/bundle/CSS markers and health endpoints.
- [x] Record rollout/rollback evidence in rollout spec, AGENTS current state and decision log; preserve `design-preview/` as untracked local work.
- [x] Production result: code commit `fb6cfc8` / Railway deployment `671ebd84-386a-4ac3-9a9f-19afef4ddfcf` (`SUCCESS`), production bundle `assets/index-M_tPh5hE.js` / `assets/index-B_8cFsXn.css`, pre-deploy backup `nexter-2026-12-17T22-32-34-559Z.dump.enc`, rollback image `d06dac23-6256-445f-8545-1cc2bfab6ad1` (`fe75d0c`).

## Follow-up — indent parity with Tokens (2026-12-19)

- [x] Reproduced production report: overview main padding was 14px and heading/content left edge 238px at 1440, while `/trading/tokens` used 24px padding and 248px left edge; Overview title/tabs/content gaps were also tighter.
- [x] Removed `#main:has(.toc-page)` padding rules and `.toc-page`; switched UI 2.0 Overview to `PageHeader` + section-tabs row + `space-y-4` (24px desktop / 16px mobile padding, 16px title→tabs→content gaps).
- [x] Added failing geometry regression in `ui-v2-trading-overview.spec.ts` comparing Overview with `/trading/tokens` at 1440 and 390; added inline header assertions for the market filter (1440) and bots link (390).
- [x] Compacted market header filter and moved 2-column summary breakpoint to 1380px after padding change exposed wrapping/truncation risk in 3-column layout; tightened title/header gaps for mobile bots header.
- [x] Verified `ui-v2-trading-overview.spec.ts` and `ui-v2-stage2.spec.ts` pass; web typecheck/build, ESLint/Prettier on changed files green; screenshots reviewed.
- [x] Production: backup `nexter-2026-12-18T22-11-05-703Z.dump.enc`; code `fcee0e9` / deployment `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` (`SUCCESS`); bundle `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`; rollback `671ebd84-386a-4ac3-9a9f-19afef4ddfcf` (`fb6cfc8`).
