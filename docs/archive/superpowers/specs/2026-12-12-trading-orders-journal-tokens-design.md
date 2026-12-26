> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trading: Orders / Journal split, token stats, and overview cards — design

Date: 2026-12-12
Status: proposed
Scope: Trading UI, API read models, no database migration

## Intent

Separate two things that are currently mixed in `Trading → Операции`:

- **Ордера** — aggregated trade groups (one position lifecycle per asset), read-only.
- **Журнал** — the operation log (deposits, withdrawals, swaps, buys/sells, income, adjustments).

The owner also wants more all-time statistics for tokens, a compact metrics layout in the token modal, short chart ranges, and a cleaner set of trading overview cards. “PL за сегодня” means the **sum of realized P&L for trades closed during the last 24 hours**, not mark-to-market movement of open positions.

## Goals

1. Add `Ордера` and `Журнал` as separate Trading sections; remove the combined `Операции` section.
2. Orders: standard page header/search/filter layout, read-only order list and order detail drawer.
3. Journal: operation list with search and type tabs; detail modal with exactly two blocks — visual postings and full technical details.
4. Token list: all-time loss, profit, profit factor, and winning/losing trade count; period-change typography matches the P&L value.
5. Token modal: one horizontal metrics row, `1д` and `7д` chart ranges, Swap and group selector under the chart, chain-contract icons in the header, small trade-stat cards; Overview gets its compact Buy button back in the market row.
6. Trading overview cards: add `PL за сегодня`, split active orders and running robots, align all three columns, unify divider spacing and minimum card height, centre market-change percentages.
7. Preserve the current two-accent model (positive blue, negative red); no new violet accents.

## Non-goals

- No change to ledger, FIFO accounting, swap execution, or trade-group creation.
- No removal of buy/sell actions from the rest of the app. Only the new **Orders section** is read-only.
- No real-money trading support.
- No TRON or arbitrary multi-chain contract discovery. The app currently knows BSC and Ethereum contracts; the modal will show icons only for those known contracts.
- No mark-to-market daily P&L.
- No new database tables, columns, or migrations.

## Anti-goals

- Duplicating accounting logic in the frontend when an API aggregation exists.
- Turning Journal into a second orders list.
- Showing separate cards/blocks for trade and swap details inside the journal modal.
- Adding more accent colours or violet Studio bridges.
- Breaking old links to `/trading/operations` or existing trade detail routes.

## Constraints

- Money remains decimal strings and Postgres `numeric`; no JS float math for values.
- API changes are additive.
- Russian UI copy; English code identifiers/comments.
- Shared drawers and reference-counted scroll lock.
- Studio theme uses CSS variables `--positive` / `--negative`.
- Existing `TradeGroupSummary`, `/trade-groups`, and `/transactions` remain the source of truth.

## Approaches considered

### A. Extend existing contracts and reuse existing blocks — chosen

Extend the dashboard summary, bot aggregate stats, report-asset row, and watchlist chart contract. Build Orders on `/trade-groups` and Journal on `/transactions`. Reuse `TradeGroupBlock` / `TradeGroupDrawer`. Split the current Operations page into two pages.

Pros: one accounting source of truth; no duplicate SQL; no migration; minimal new endpoints.
Cons: touches shared contracts and several existing tests.

### B. New dedicated endpoints for orders, token stats, and daily P&L

Pros: isolated contracts.
Cons: duplicates trade-group/report SQL, risks numbers drifting from reports, more code and tests. Rejected as unnecessary.

### C. Two releases (Orders/Journal first, tokens/cards second)

Pros: faster first feedback.
Cons: two deploys and a temporarily inconsistent Trading section. Rejected because the changes share the same API contracts and UI files.

## UX design

### Trading navigation

Tabs become:

`Обзор` · `Токены` · `Ордера` · `Журнал` · `Роботы` · `Песочница`

Routes:

- `/trading/orders` → Orders page.
- `/trading/journal` → Journal page.
- `/trading/operations` → redirect to `/trading/journal` for old links.
- `/trading/trades/$tradeId` stays for existing flows outside the Orders section.

`TradingPage` keeps passing the section tabs into the embedded page so the tabs sit on the page-header/toolbar row like Tokens and Files.

### Orders page

Header: `Trading` title, search input on the right, no primary action.

Toolbar row: section tabs; no create button.

Filter row: `Активные / Закрытые / Убыточные / Прибыльные` (in that order), default `Активные`. Use the shared `SegmentedControl`.

Semantics:

- `Активные` = all orders that are not closed (remaining amount > 0);
- `Закрытые` = all orders with status `closed`;
- `Убыточные` = closed orders with negative realized P&L;
- `Прибыльные` = closed orders with positive realized P&L.

This changes the existing backend semantics, where profitable/losing were active-only. Update the SQL `view` conditions and the in-memory `matchesView` filter so profitable/losing select closed groups and compare `totalPnlUsd`. Filters stay mutually exclusive and paginated server-side.

Data: `GET /trade-groups?view=<filter>&search=<search>&limit=25`, infinite pagination.

Rows: reuse `TradeGroupBlock` with token icon, symbol/name, status badge, result, return %, average price, invested cost, holding days, open date, and price freshness. No buy/sell/edit controls.

Empty and loading states use the existing `LoadingRows`, `ErrorState`, and `Card` patterns.

Clicking a row opens a read-only `OrderDrawer`:

- header: `Ордер · SYMBOL`, asset name + status;
- summary: current P&L, return %, status badge;
- metrics: initial amount, remaining amount, invested, remaining cost basis, realized P&L, unrealized P&L, sold amount, fees;
- dates: opened, closed, holding days, stop/take;
- operations: buy/sell/swap legs with date, postings, notes; show `Покупок: N` and `Продаж: M`;
- lots: amount, remaining, cost basis.

Counts are based on the order asset, not only on `subtype`:

- `Покупок` = legs that increase the order’s asset: `buy`, or `swap` with a positive posting for that asset.
- `Продаж` = legs that reduce the order’s asset: `sell`, or `swap` with a negative posting for that asset.

This keeps partial exits and swap-based closes visible. No action buttons in this drawer.

### Journal page

Header: `Trading` title, search input on the right.

Toolbar row: section tabs plus `Новая операция` (manual operation entry remains available).

Tabs: exactly three operation types — `Обмен / Пополнение / Вывод`; default `Обмен`.

- `Обмен` = `subtype = swap` (token↔token, stable↔token, token↔stable; includes swaps that close an order, but not order rows themselves).
- `Пополнение` = `type = deposit`.
- `Вывод` = `type = withdrawal`.

Buy/sell trade operations do not appear in Journal; they are represented by the Orders section. There is no `Все` or `Прочее` tab and no multi-subtype filter is needed: the existing single `subtype`/`type` query parameters cover all three tabs.

List rows follow the current transaction-row pattern: icon, operation type/subtype, source badge, date/time, notes, posting summary, fees. Clicking opens the journal detail modal.

`JournalEntryDrawer` has exactly two sections.

#### 1. Проводки

A new `PostingRail` component replaces the posting cards.

- Every non-zero posting is a dot on a horizontal rail.
- Negative postings are red, positive postings are blue.
- Under each dot: asset symbol; the dot has an accessible `aria-label` with account, asset, amount and USD value.
- Hover and keyboard focus select a dot. A compact detail strip below the rail shows account name/type, asset name/symbol, signed amount, and USD value.
- The rail can scroll horizontally when there are many postings; it does not create a vertical list.
- With no hover/focus, the strip shows a short hint.

#### 2. Детали

One table-style block with label/value rows. It includes all available fields:

- type, subtype, date/time, source;
- fees, notes;
- linked trade: symbol and `Открыть ордер` action when `tradeGroupId` exists (closes the journal modal and opens the read-only `OrderDrawer`);
- swap execution when linked: network, pair, executed amounts, minimum out, slippage, price impact, route, gas, network fee, wallet, block, confirmations, duration, tx hash/explorer link.

The old separate “Сделка” and “Исполнение свопа” blocks are removed. Loading placeholders for linked trade/swap data stay inside the details block.

### PL за сегодня

Definition: sum of realized P&L for trades closed in the last rolling 24 hours.

- Manual: trade groups with `status = closed` and `closed_at >= now() - interval '24 hours'`; sum the **lifetime** realized P&L of those groups (all lot consumptions that belong to them, including partial sells made earlier). This follows “closed in the last 24h, their total P&L”, not “only consumptions inside the window”.
- Robots: bot sell trades executed in the same rolling 24-hour window; sum `realized_pnl_usd`. Bot trades are individual sell executions, so the robot number is window-only by nature.
- The two cards use the same label and colour rules; the manual number can include earlier partial sales, which is intentional and must be covered by a test.

API:

- `DashboardSummary.closedPnl24hUsd: string` — manual result.
- `BotStatsPeriod` gains `24h`; `GET /trading-bots/stats?period=24h` returns `plUsd` for the rolling window.

UI label: `PL за сегодня`; hint: `Закрытые сделки за последние 24 часа`. Zero is neutral; positive is blue; negative is red.

### Trading overview cards

Both cards use the same structure:

- title on the left; `PL за сегодня` block on the right;
- large current P&L on the left;
- percent scale;
- two rows of three equal columns;
- token chips at the bottom.

Manual card rows:

1. `Текущий плюс/минус`, `Инвестиции`, `Текущая стоимость`.
2. `Свободные стейблы`, `Общие инвестиции`, `Капитал`.

`Капитал` keeps its `% к пополнению` sublabel under the value, using `DashboardSummary.depositsUsd`.

Automatic card rows:

1. `Текущий плюс/минус`, `Инвестиции`, `Текущая стоимость`.
2. `Свободные стейблы`, `Активные ордера`, `Запущенные роботы`.

Column alignment: first column left, second centred, third right; both rows share the same grid so labels and values line up.

Both cards get a minimum height (approximately `min-h-[340px]`) and a fixed footer gap (`mt-auto`, top border, `pt-4`), so the divider position matches even when content differs. No smaller compression.

Market card: row layout `name | buy | change | price`; the compact `Купить` button sits immediately after the token name block, change is centred in the row, price stays right.

### Tokens list

Extend `ReportAsset` with:

- `grossProfitUsd`
- `grossLossUsd`
- `profitFactor: string | null`
- `winningTrades`
- `losingTrades`

These are computed per asset from the same trade-group outcomes used by the report summary. Existing report totals and asset realized P&L remain unchanged.

Token row:

- Keep the existing first line.
- Add a compact second line with `За всё время: Убыток, Прибыль, PF, Сделки`.
- `Сделки` renders `winning / losing` with winning blue and losing red.
- Period changes (`7д/30д/3 мес/1г`) use the same `14px` semibold weight as the P&L value instead of the current larger normal weight.

### Token modal

Header:

- token icon, symbol, name;
- known BSC/Ethereum contract icons (BSC and Ethereum icons only; no text `Контракты` menu);
- edit/delete icon actions remain;
- no Swap toggle and no Buy button in the header.

Chart:

- ranges `1д / 7д / 30д / 90д / 180д / 1г`; default `30д`;
- 1-day and 7-day ranges use hourly points when the provider returns them, with fallback to daily history/manual prices;
- chart stays 220px high.

Under the chart, one row:

- left: `Swap` label + switch;
- right: group selector.

Metrics row:

- one horizontal table-like row, no cards;
- cells: `24ч`, `7д`, `30д`, `3м`, `1г`, `Курс`, `Кап.`, `Объём 24ч`, `Ликвидность`;
- label above value, thin vertical separators, horizontally scrollable on narrow widths.

Trade stats:

- five small cards in a wrapping row, fixed compact width (not stretched to the modal width):
  `PL за всё время`, `Общий убыток`, `Общая прибыль`, `PF`, `Сделки`;
- trade count uses `winning / losing`, blue/red.

Footer:

- No Buy button in the token modal. Edit/delete remain as header icon actions.
- Buying from Overview returns to the `Рынок сегодня` row: a compact `Купить` button sits immediately after the token name block, before the centred change and the right-aligned price.
- The Tokens page keeps its existing row-level `Купить` column; token modal purchase is removed everywhere.

## API and contract changes

- `packages/contracts/src/accounting.ts`
  - `dashboardSummarySchema.closedPnl24hUsd`.
- `packages/contracts/src/trading-bots.ts`
  - `botStatsPeriods` gains `24h`.
- `packages/contracts/src/reports.ts`
  - new `ReportAsset` fields listed above.
- `packages/contracts/src/watchlist.ts`
  - chart query accepts days `1`, `7`, `30`, `90`, `180`, `365`;
  - chart response gains `granularity: 'hour' | 'day'` so the UI can label points correctly.

No database migration.

## Backend changes

- `ReportingService.dashboard`: add a user-scoped SQL sum of realized P&L for trade groups closed in the last 24 hours.
- `ReportsService`: track the asset for each trade group; after group outcomes are calculated, add gross profit/loss and win/loss counts to the matching asset bucket.
- `TradingBotsService.resolveStatsWindow`: handle `24h` as `now() - interval '24 hours'` through `now()`.
- `WatchlistService.chart` / `MarketDataService`: serve hourly points for `1`/`7` days from GeckoTerminal (`1h`) or CoinGecko hourly fallback; keep a bounded in-memory cache (about 5 minutes) and fall back to existing daily/manual history.
- Existing routes and DTOs otherwise unchanged.

## Frontend changes

- `trading-tabs.ts`, `trading-page.tsx`, `router.tsx`: add Orders/Journal routes and redirect `/trading/operations`.
- New `features/orders/orders-page.tsx` (or reuse `trades-panel.tsx` as the list core) and `order-drawer.tsx` (read-only variant of the trade-group drawer).
- New `features/journal/journal-page.tsx`, `journal-entry-drawer.tsx`, `posting-rail.tsx`; remove the old combined operations page/drawer.
- `features/watchlist/token-drawer.tsx`, `token-block.tsx`, `token-price-chart.tsx`: stats, table row, chart ranges, swap/group row, chain icons; remove the modal Buy prop/footer.
- `features/trading/trading-overview-cards.tsx`: compact Buy after the market token name, PL today, row alignment, split auto metrics, min height/divider, market centering.
- `lib/api.ts`: new summary field, bot period, report asset fields, chart granularity.
- Tests and E2E updated accordingly.

## Tests

API:

- dashboard summary exposes `closedPnl24hUsd` for a group closed inside/outside 24h; a group with an earlier partial sale and a closure inside the window contributes its lifetime realized P&L;
- report asset rows expose gross profit/loss, PF and win/loss counts without changing totals;
- bot stats period `24h` uses a rolling window;
- watchlist chart accepts `1` and `7`, returns `granularity`, and falls back when hourly data is missing.

Web:

- Orders filter mapping and empty/loading states; closed losing/profitable orders appear under `Убыточные`/`Прибыльные`;
- Order drawer shows sell count and read-only metrics;
- Journal posting rail selection/keyboard accessibility and details table fields;
- Trading cards render PL today, aligned columns, split bot metrics;
- Token row/table stats and chart range buttons.

E2E phase5:

- `/trading/orders` defaults to `Активные`, filters change the list, order drawer opens and has no sell action;
- `/trading/journal` shows only `Обмен / Пополнение / Вывод`; journal drawer shows only `Проводки` and `Детали`;
- token modal shows the metrics row, `1д/7д`, Swap + groups row, trade-stat cards, and no Buy button; Overview market rows show Buy after the token name;
- Trading overview shows `Ручная торговля`, `Автоматическая торговля`, `PL за сегодня`, `Активные ордера`, `Запущенные роботы`, and centred market changes;
- `/trading/operations` redirects to `/trading/journal`.

## Rollout and rollback

- Code-only deploy; no migration or backup required by the migration rule, but follow the normal production verification (`/health`, `/ready`, bundle hash).
- Rollback to the previous image if the new pages or report fields cause errors.
- Keep old `/trading/operations` links working through a redirect.
- Existing trade detail route and ledger actions are untouched.

## Open decisions made here (owner can override)

- Journal keeps `Новая операция`; only Orders is read-only for trade creation.
- Journal has exactly three tabs: `Обмен / Пополнение / Вывод`; buy/sell order rows are not in Journal.
- Orders filters: `Активные` = all active, `Закрытые` = all closed, `Убыточные`/`Прибыльные` = closed orders only, by realized P&L.
- Order drawer buy/sell counts are based on whether a leg increases or decreases the order asset, so swaps count correctly.
- Contract icons: BSC and Ethereum only, because those are the only chains in the data model.
- Token modal has no Buy button; Overview’s market row gets a compact Buy immediately after the token name.
- Token list trade stats live on a compact second line rather than squeezing four new columns into the first line.
- `Капитал` keeps its `% к пополнению` sublabel in the new grid.
- Token modal chart keeps the existing 30/90/180/365 ranges and adds 1/7; it does not remove older ranges.
- 1-day and 7-day charts use hourly points with daily/manual fallback.
