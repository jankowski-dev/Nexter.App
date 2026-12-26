> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trading Orders / Journal, Token Stats, and Overview Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split Trading into read-only Orders and a three-type Journal, add per-token all-time statistics and compact token-modal analytics, and finish the overview cards with closed-24h P&L and aligned metrics.

**Architecture:** Extend existing accounting/report/watchlist contracts and services additively; reuse `/trade-groups`, `/transactions`, `TradeGroupBlock`, and the shared drawer/UI primitives. The frontend gains separate Orders and Journal pages and new compact components for the posting rail and token metrics. No database migration.

**Tech Stack:** NestJS/Fastify API, Drizzle/Postgres, React 19 + TanStack Router/Query + Tailwind, Zod contracts, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-trading-orders-journal-tokens-design.md`

## Global Constraints

- Money is decimal strings or Postgres `numeric`; never JS float math for monetary values.
- UI copy is Russian; code identifiers/comments are English.
- API changes are additive; no schema change or migration.
- Positive/negative colours use `--positive` / `--negative`; no violet accents.
- Do not change ledger/accounting behaviour or existing trade detail routes.
- Orders is read-only; the rest of the app keeps existing buy/sell flows.
- Journal has exactly three tabs: `Обмен / Пополнение / Вывод`.
- `PL за сегодня` = lifetime realized P&L of trade groups closed in the last 24 hours; bot sales executed in the last 24 hours.
- Token modal chain icons are limited to BSC and Ethereum.
- Run `npx pnpm@10.20.0` from the repository root.

## Review Focus

1. A group partially sold before the 24-hour window and fully closed inside it: the manual `PL за сегодня` must include its whole realized P&L, not only consumptions inside the window.
2. A closed order with positive or negative P&L: `Прибыльные`/`Убыточные` must list closed orders; do not keep the old active-only SQL filter.
3. A swap that closes an order: it must appear in Journal `Обмен`, and the order drawer sell count must count it through the order-asset posting direction.
4. A 1-day chart when intraday providers return nothing: fall back to daily/manual history and render a valid empty/limited state, not an error.
5. Buy placement: the token modal never shows Buy; Overview `Рынок сегодня` shows a compact Buy after the token name for the entries that currently allow buying.

---

## Task 1: Closed-24h P&L in dashboard and bot stats

**Files:**

- Modify: `packages/contracts/src/accounting.ts`
- Modify: `packages/contracts/src/trading-bots.ts`
- Modify: `apps/api/src/modules/accounting/reporting.service.ts`
- Modify: `apps/api/src/modules/trading-bots/trading-bots.service.ts`
- Test: `apps/api/test/accounting.e2e.spec.ts`
- Test: `apps/api/test/trading-bots.e2e.spec.ts`
- Modify: `apps/api/test/phase5.e2e.spec.ts`

**Interfaces:**

- Produces: `DashboardSummary.closedPnl24hUsd: string`.
- Produces: `BotStatsPeriod = '24h' | 'today' | '7d' | 'month'`.

- [ ] **Step 1: Write the failing API tests**

In `accounting.e2e.spec.ts`, add a test that creates a buy, an earlier partial sell (outside 24h), and a final sell that closes the group now. Assert:

```ts
const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
expect(summary.body.closedPnl24hUsd).toBe('<lifetime realized P&L of the closed group>');
```

Also assert a group closed more than 24 hours ago is not included. Use the existing `create` helper and `occurredAt` values.

In `trading-bots.e2e.spec.ts`, extend the period loop with `'24h'` and assert the same shape as the `7d`/`month` cases, using the returned `from`/`to` boundaries. Add one trade just before `from` and one inside the window to prove the rolling boundary.

In `phase5.e2e.spec.ts`, add `closedPnl24hUsd` to the dashboard summary `toMatchObject` expectation (expected value from that fixture).

- [ ] **Step 2: Run the tests to verify they fail**

Run:

```bash
NEXTER_TEST_DB=1 DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/nexter_test" SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/accounting.e2e.spec.ts test/trading-bots.e2e.spec.ts
```

Expected: FAIL because `closedPnl24hUsd` is missing and `period=24h` is rejected.

- [ ] **Step 3: Implement the contract and API fields**

In `packages/contracts/src/accounting.ts`, add `closedPnl24hUsd: z.string()` to `dashboardSummarySchema` after `equityUsd`.

In `packages/contracts/src/trading-bots.ts`, change:

```ts
export const botStatsPeriods = ['24h', 'today', '7d', 'month'] as const;
```

In `ReportingService.dashboard`, add a private `closedPnl24h(userId: string): Promise<Decimal>` helper. It must sum `lotConsumptions.realizedPnlUsd` for lots in trade groups where:

```sql
trade_groups.user_id = userId
and trade_groups.status = 'closed'
and trade_groups.closed_at >= now() - interval '24 hours'
```

This intentionally sums all consumptions of those groups, including earlier partial sales. Return `usdString(...)` in the summary as `closedPnl24hUsd`.

In `TradingBotsService.resolveStatsWindow`, handle `24h` before the calendar-day cases:

```ts
period === '24h'
  ? sql`now() - interval '24 hours'`
  : period === 'today'
    ? ...
```

Keep `to = now()`.

- [ ] **Step 4: Run the tests to verify they pass**

Run the command from Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/accounting.ts packages/contracts/src/trading-bots.ts apps/api/src/modules/accounting/reporting.service.ts apps/api/src/modules/trading-bots/trading-bots.service.ts apps/api/test/accounting.e2e.spec.ts apps/api/test/trading-bots.e2e.spec.ts apps/api/test/phase5.e2e.spec.ts
git commit -m "feat: add closed 24h pnl summaries"
```

---

## Task 2: Per-asset profit, loss, PF, and trade counts

**Files:**

- Modify: `packages/contracts/src/reports.ts`
- Modify: `apps/api/src/modules/accounting/reports.service.ts`
- Test: `apps/api/test/accounting.e2e.spec.ts`

**Interfaces:**

- Produces: `ReportAsset` gains `grossProfitUsd`, `grossLossUsd`, `profitFactor`, `winningTrades`, `losingTrades`.

- [ ] **Step 1: Write the failing test**

In the existing reports test in `accounting.e2e.spec.ts`, assert the `LINK` asset row contains:

```ts
expect(allTime.body.byAsset).toEqual([
  expect.objectContaining({
    asset: expect.objectContaining({ symbol: 'LINK' }),
    realizedPnlUsd: '19.16000000',
    grossProfitUsd: '19.16000000',
    grossLossUsd: '0.00000000',
    profitFactor: null,
    winningTrades: 1,
    losingTrades: 0,
  }),
]);
```

Add a losing group/trade to the same fixture or a new test and assert the negative asset row has `grossLossUsd` equal to the absolute loss, `profitFactor` null when there is no profit, and `losingTrades: 1`.

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
NEXTER_TEST_DB=1 DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/nexter_test" SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/accounting.e2e.spec.ts
```

Expected: FAIL because the new fields are missing.

- [ ] **Step 3: Implement per-asset aggregation**

In `packages/contracts/src/reports.ts`, add the five fields to `reportAssetSchema`.

In `reports.service.ts`:

- Extend `AssetBucket` with `grossProfit: Decimal`, `grossLoss: Decimal`, `winningTrades: number`, `losingTrades: number`.
- Track `groupAsset: Map<string, string>` while iterating `consumptionRows` (`tradeGroupId → assetId`).
- After `groupPnl` is built, for each `[groupId, value]`:
  - find the asset bucket via `groupAsset`;
  - positive value adds to `grossProfit` and `winningTrades`;
  - negative value adds `abs` to `grossLoss` and `losingTrades`.
- In the `byAsset` map add:

```ts
grossProfitUsd: usdString(entry.grossProfit),
grossLossUsd: usdString(entry.grossLoss),
profitFactor: entry.grossLoss.gt(0) ? entry.grossProfit.div(entry.grossLoss).toFixed(4) : null,
winningTrades: entry.winningTrades,
losingTrades: entry.losingTrades,
```

Do not change `summary` totals.

- [ ] **Step 4: Run the test to verify it passes**

Run the command from Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/reports.ts apps/api/src/modules/accounting/reports.service.ts apps/api/test/accounting.e2e.spec.ts
git commit -m "feat: add per-asset trading statistics"
```

---

## Task 3: Add 1-day and 7-day watchlist charts

**Files:**

- Modify: `packages/contracts/src/watchlist.ts`
- Modify: `apps/api/src/modules/market-data/market-data.service.ts`
- Modify: `apps/api/src/modules/watchlist/watchlist.service.ts`
- Test: `apps/api/src/modules/market-data/market-data.service.spec.ts`
- Test: `apps/api/test/phase5.e2e.spec.ts` (chart query acceptance)

**Interfaces:**

- `watchlistChartQuerySchema` accepts days `1 | 7 | 30 | 90 | 180 | 365`.
- `WatchlistChartResponse` gains `granularity: 'hour' | 'day'`.
- `MarketDataService` gains `getIntradayHistory(chainCode: string, contractAddress: string | null, coingeckoId: string | null, hours: number): Promise<{ source: string; points: PriceHistoryPoint[] }>`.

- [ ] **Step 1: Write the failing tests**

In `market-data.service.spec.ts`, add a test where GeckoTerminal returns hourly candles and assert:

```ts
const history = await service.getIntradayHistory('bsc', '0xabc', 'token', 24);
expect(gecko.getOhlcvCandles).toHaveBeenCalledWith('bsc', '0xabc', '1h', 48);
expect(history.points).toHaveLength(2);
expect(history.points[0]).toEqual({ date: '2026-11-13T10:00:00.000Z', priceUsd: '1.2' });
```

Add a fallback test where Gecko returns `[]` and CoinGecko hourly returns two points.

In `phase5.e2e.spec.ts`, request `/api/v1/watchlist/:id/chart?days=1` and `?days=7`, assert 200 and `granularity` is `hour` or `day`.

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/market-data/market-data.service.spec.ts
```

Expected: FAIL because `getIntradayHistory` does not exist.

- [ ] **Step 3: Implement intraday history and chart routing**

In `watchlist.ts`:

- Allow `[1, 7, 30, 90, 180, 365]` in `watchlistChartQuerySchema`.
- Add `granularity: z.enum(['hour', 'day'])` to `watchlistChartResponseSchema`.

In `MarketDataService`:

- Add an in-memory `intradayCache` keyed by `${chainCode}:${contractAddress}:${coingeckoId}:${hours}` with a 5-minute TTL.
- For BSC/Ethereum contracts, call `geckoterminal.getOhlcvCandles(chainCode, address, '1h', Math.min(hours * 2, 1000))`.
- If empty and `coingeckoId` exists, call `coingecko.getHourlyCandles(coingeckoId, Math.max(1, Math.ceil(hours / 24)))`.
- Map to `{ date: openTime.toISOString(), priceUsd: close }`, sort ascending, and take the last `hours` points.
- Return `{ source: 'geckoterminal' | 'coingecko' | 'none', points }`.

In `WatchlistService.chart`:

- For `days === 1 || days === 7`, call `getIntradayHistory(..., days * 24)` first.
- If it returns at least 2 points, return `{ days, source, granularity: 'hour', points }`.
- Otherwise keep the existing daily/manual fallback and return `granularity: 'day'`.
- All existing return paths must include `granularity: 'day'`.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/market-data/market-data.service.spec.ts
NEXTER_TEST_DB=1 DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/nexter_test" SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/phase5.spec.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/watchlist.ts apps/api/src/modules/market-data/market-data.service.ts apps/api/src/modules/market-data/market-data.service.spec.ts apps/api/src/modules/watchlist/watchlist.service.ts apps/e2e/tests/phase5.spec.ts
git commit -m "feat: support intraday token charts"
```

---

## Task 4: Closed profitable/losing order filters

**Files:**

- Modify: `apps/api/src/modules/accounting/trade-groups.service.ts`
- Test: `apps/api/test/accounting.e2e.spec.ts`

**Interfaces:**

- `GET /trade-groups?view=profitable|losing` now selects closed groups with positive/negative `totalPnlUsd`.

- [ ] **Step 1: Write the failing test**

In `accounting.e2e.spec.ts`, create one closed winning group and one closed losing group. Assert:

```ts
const profitable = await agent.get('/api/v1/trade-groups?view=profitable').expect(200);
expect(profitable.body.data.map((g) => g.id)).toContain(winningGroupId);
expect(profitable.body.data.map((g) => g.id)).not.toContain(losingGroupId);

const losing = await agent.get('/api/v1/trade-groups?view=losing').expect(200);
expect(losing.body.data.map((g) => g.id)).toContain(losingGroupId);
expect(losing.body.data.map((g) => g.id)).not.toContain(winningGroupId);
```

Also assert `view=closed` includes both and `view=active` excludes both.

- [ ] **Step 2: Run the test to verify it fails**

```bash
NEXTER_TEST_DB=1 DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/nexter_test" SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/accounting.e2e.spec.ts
```

Expected: FAIL because closed groups are excluded.

- [ ] **Step 3: Change the SQL and in-memory filters**

In `queryRows`, replace the view block with:

```ts
if (query.view === 'closed') {
  conditions.push(eq(tradeGroups.status, 'closed'));
} else if (query.view === 'active') {
  conditions.push(ne(tradeGroups.status, 'closed'));
  conditions.push(
    sql`exists (
      select 1 from ${lots}
      where ${lots.tradeGroupId} = ${tradeGroups.id}
        and ${lots.remainingAmount} > 0
    )`,
  );
} else if (query.view === 'profitable' || query.view === 'losing') {
  conditions.push(eq(tradeGroups.status, 'closed'));
}
```

In `matchesSummaryFilter`:

```ts
if (query.view === 'closed') return summary.status === 'closed';
if (query.view === 'active') {
  return summary.status !== 'closed' && decimal(summary.remainingAmount).gt(0);
}
if (!summary.totalPnlUsd) return false;
const pnl = decimal(summary.totalPnlUsd);
return query.view === 'profitable' ? pnl.gt(0) : pnl.lt(0);
```

For profitable/losing, only closed rows reach this code because of the SQL prefilter.

- [ ] **Step 4: Run the test to verify it passes**

Run the command from Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/accounting/trade-groups.service.ts apps/api/test/accounting.e2e.spec.ts
git commit -m "feat: filter closed orders by profit and loss"
```

---

## Task 5: Orders page, read-only order drawer, and route

**Files:**

- Modify: `apps/web/src/features/trading/trading-tabs.ts`
- Modify: `apps/web/src/features/trading/trading-page.tsx`
- Modify: `apps/web/src/app/router.tsx`
- Create: `apps/web/src/features/orders/orders-page.tsx`
- Modify: `apps/web/src/features/operations/trade-group-drawer.tsx`
- Test: `apps/web/src/features/orders/orders-filter.test.ts`
- Test: `apps/web/src/features/operations/trade-group-drawer.test.tsx`

**Interfaces:**

- Produces: `OrdersPage({ embedded?: boolean; sectionTabs?: ReactNode })`.
- Produces: `orderFilterOptions: ReadonlyArray<{ value: TradeGroupView; label: string }>` exported for tests.
- `TradeGroupDrawer` adds buy/sell counts based on legs/postings.

- [ ] **Step 1: Write the failing tests**

`orders-filter.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { orderFilterOptions } from './orders-page';

it('orders filters are active, closed, losing, profitable', () => {
  expect(orderFilterOptions.map((item) => item.value)).toEqual([
    'active',
    'closed',
    'losing',
    'profitable',
  ]);
});
```

`trade-group-drawer.test.tsx`: render a small pure helper `countOrderLegs` (exported from the drawer module) with legs containing buy, sell and swap postings; assert:

```ts
expect(countOrderLegs(legs, assetId)).toEqual({ buys: 2, sells: 2 });
```

The swap with a negative posting for the asset counts as a sell; the swap with a positive posting counts as a buy.

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/orders/orders-filter.test.ts src/features/operations/trade-group-drawer.test.tsx
```

Expected: FAIL because the files/exports do not exist.

- [ ] **Step 3: Implement the Orders page and route**

Add `orders` to `TradingTab` and `tradingTabs` between Tokens and Journal. Keep `operations` for now only if the Journal task has not landed; otherwise remove it in Task 6.

`OrdersPage`:

- `PageHeader` title `Trading`, actions: search `Input` (Studio pill style, same width class as Tokens).
- `WorkspaceToolbar` with `sectionTabs`, no action.
- Filter row: `SegmentedControl` with `orderFilterOptions`, default `active`, plus a count label.
- `useInfiniteQuery` keyed by `['orders', filter, search]` calling `fetchTradeGroups({ view: filter, search, limit: 25 })`.
- Rows: `TradeGroupBlock` with `logos` from `group.asset.logoUrl`; no buy/sell.
- `LoadingRows`, `ErrorState`, empty Card, and load-more button.
- Click opens `TradeGroupDrawer` with accounts/assets maps loaded via `fetchAccounts`/`fetchAssets`.

Router: add `/trading/orders` and route component; keep `/trading/operations` until Task 6.

`TradeGroupDrawer`:

- Rename visible title to `Ордер · SYMBOL`.
- Add `countOrderLegs(legs, group.asset.id)` helper in the same file and export it.
- Render `Покупок: N` / `Продаж: M` and list the legs as before.
- No action buttons.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/orders/orders-filter.test.ts src/features/operations/trade-group-drawer.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trading/trading-tabs.ts apps/web/src/features/trading/trading-page.tsx apps/web/src/app/router.tsx apps/web/src/features/orders apps/web/src/features/operations/trade-group-drawer.tsx
git commit -m "feat: add read-only orders page"
```

---

## Task 6: Journal page, posting rail, and journal drawer

**Files:**

- Create: `apps/web/src/features/journal/journal-page.tsx`
- Create: `apps/web/src/features/journal/journal-entry-drawer.tsx`
- Create: `apps/web/src/features/journal/posting-rail.tsx`
- Test: `apps/web/src/features/journal/posting-rail.test.tsx`
- Test: `apps/web/src/features/journal/journal-tabs.test.ts`
- Modify: `apps/web/src/features/trading/trading-tabs.ts`
- Modify: `apps/web/src/features/trading/trading-page.tsx`
- Modify: `apps/web/src/app/router.tsx`
- Delete: `apps/web/src/features/operations/operations-page.tsx`
- Delete: `apps/web/src/features/operations/transaction-drawer.tsx`

**Interfaces:**

- Produces: `journalTabs = [{ value: 'swap', label: 'Обмен' }, { value: 'deposit', label: 'Пополнение' }, { value: 'withdrawal', label: 'Вывод' }]`.
- Produces: `PostingRail({ postings, accounts, assets })`.
- Produces: `JournalEntryDrawer({ transaction, accounts, assets, onClose, onOpenOrder })`.

- [ ] **Step 1: Write the failing tests**

`journal-tabs.test.ts` asserts exactly the three values/labels in order.

`posting-rail.test.tsx` renders static markup with two postings and asserts:

- one negative dot and one positive dot have distinct `aria-label` text;
- the rail contains the asset symbols;
- filtering removes zero-amount postings.

Task 6 also updates `apps/web/src/features/trading/trading-tabs.test.ts` to assert the new six-tab list: `overview`, `tokens`, `orders`, `journal`, `robots`, `sandbox` with labels `Обзор`, `Токены`, `Ордера`, `Журнал`, `Роботы`, `Песочница`.

`JournalEntryDrawer` is covered by E2E later; unit-test its exported `durationLabel` if needed.

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/journal
```

Expected: FAIL because the files do not exist.

- [ ] **Step 3: Implement Journal**

`JournalPage`:

- Header `Trading` + search.
- `WorkspaceToolbar` with section tabs and `Новая операция` action (manual dialog).
- Three `SegmentedControl` tabs, default `swap`.
- `useInfiniteQuery` on `fetchTransactions({ limit: 50, ...(tab === 'swap' ? { subtype: 'swap' } : { type: tab }) })`.
- Search filters loaded rows with `filterBySearch` across type/subtype/notes/assets/accounts.
- Rows copy the transaction row pattern from the old Operations page.
- Click opens `JournalEntryDrawer`.
- `onOpenOrder` closes the journal drawer and opens the shared `TradeGroupDrawer` with `orderGroupId`; Journal keeps that state and the accounts/assets maps.

`PostingRail`:

- Filter zero postings.
- Render a horizontally scrollable rail with one button per posting: dot (red for negative, blue for positive) + asset symbol.
- `onFocus`/`onMouseEnter` set the active posting; show its account, asset, signed amount and USD in a strip below.
- `aria-label` includes all four values; buttons are keyboard focusable.

`JournalEntryDrawer`:

- Exactly two headings: `Проводки`, `Детали`.
- `Проводки` contains only `PostingRail`.
- `Детали` contains rows: type, subtype, date/time, source, fees, notes; optional trade link (button calls `onOpenOrder(tradeGroupId)`); optional swap fields (network, pair, executed, min out, slippage, price impact, route, gas, network fee, wallet, block, confirmations, duration, tx hash link).
- Remove trade/swap as separate sections.

Navigation: replace `operations` with `journal` in `TradingTab`/tabs/routes; add `/trading/operations` redirect to `/trading/journal`.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/journal
npx pnpm@10.20.0 --filter @nexter/web typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/journal apps/web/src/features/trading/trading-tabs.ts apps/web/src/features/trading/trading-page.tsx apps/web/src/app/router.tsx
git rm apps/web/src/features/operations/operations-page.tsx apps/web/src/features/operations/transaction-drawer.tsx
git commit -m "feat: add operations journal with posting rail"
```

---

## Task 7: Token list all-time statistics

**Files:**

- Modify: `apps/web/src/features/watchlist/watchlist-page.tsx`
- Modify: `apps/web/src/features/watchlist/token-block.tsx`
- Test: `apps/web/src/features/watchlist/token-block.test.tsx`

**Interfaces:**

- `TokenBlock` gains `tradeStats?: ReportAsset | null`.
- `TokenMetric` uses `text-[14px] font-semibold`.

- [ ] **Step 1: Write the failing test**

Render `TokenBlock` with a `ReportAsset` fixture containing `grossProfitUsd`, `grossLossUsd`, `profitFactor`, `winningTrades`, `losingTrades`. Assert the HTML contains:

- `Убыток`, `Прибыль`, `PF`, `Сделки`;
- the winning and losing counts as separate spans;
- the period change value has `text-[14px]` and `font-semibold`.

- [ ] **Step 2: Run the test to verify it fails**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/watchlist/token-block.test.tsx
```

Expected: FAIL because stats are not rendered.

- [ ] **Step 3: Implement the stats line and typography**

In `WatchlistPage`, build `assetStatsByAsset` from `reports.data?.byAsset` and pass `tradeStats` to `TokenBlock`.

In `TokenBlock`:

- Keep the first row unchanged except `TokenMetric` typography: `font-mono text-[14px] font-semibold tabular-nums`.
- Add a second compact line under the main row:

```text
За всё время · Убыток <red> · Прибыль <blue> · PF <value> · Сделки <blue wins>/<red losses>
```

- Use `formatUsd` for loss/profit, `formatRatio` or `profitFactor` with `—`, and the counts as separate spans.
- If `tradeStats` is missing, show `—` values.

- [ ] **Step 4: Run the test and web suite**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/watchlist/token-block.test.tsx
npx pnpm@10.20.0 --filter @nexter/web test
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/watchlist/watchlist-page.tsx apps/web/src/features/watchlist/token-block.tsx apps/web/src/features/watchlist/token-block.test.tsx
git commit -m "feat: show all-time token trading stats"
```

---

## Task 8: Token modal redesign

**Files:**

- Modify: `apps/web/src/features/watchlist/token-drawer.tsx`
- Modify: `apps/web/src/features/watchlist/token-price-chart.tsx`
- Test: `apps/web/src/features/watchlist/token-drawer.test.tsx`
- Test: `apps/web/src/features/watchlist/token-price-chart.test.tsx`

**Interfaces:**

- `TokenDrawer` no longer accepts `onBuy`.
- `TokenPriceChart` ranges include `1` and `7`; default stays `30`.

- [ ] **Step 1: Write the failing tests**

`token-price-chart.test.tsx` imports the exported `TOKEN_CHART_RANGES` and asserts the values are `[1, 7, 30, 90, 180, 365]`; the component maps them to labels `1д`, `7д`, `30д`, `90д`, `180д`, `1г`.

`token-drawer.test.tsx` renders `TokenMetricsRow` and `TokenTradeStats` (exported pure components) with a `WatchlistEntry`/`ReportAsset` fixture and asserts:

- all nine metric labels are present;
- the five trade-stat labels are present;
- no `Купить` text appears in the drawer content;
- BSC/Ethereum icon labels are present only for known addresses.

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/watchlist/token-drawer.test.tsx src/features/watchlist/token-price-chart.test.tsx
```

Expected: FAIL because the new components/ranges do not exist.

- [ ] **Step 3: Implement the modal**

Header:

- Remove `ContractMenu` text button and `headerStart` Swap.
- Show `BnbIcon` / `EthIcon` next to the symbol when the corresponding address exists; each icon has `aria-label` and a `title` with the address.
- Header actions remain edit/delete; remove `onBuy` and the Buy button.

After the chart:

- Add a row with Swap switch on the left and `TokenGroupPicker` on the right (`flex items-center justify-between gap-3`, group picker can wrap/scroll).

Metrics:

- Replace the two grids of `ChangeStat`/`PlainStat` with one `TokenMetricsRow` component: nine cells in a horizontal grid, thin separators, labels above values.
- Use `overflow-x-auto` and `min-w-[680px]` for narrow drawers.

Trade stats:

- Add `TokenTradeStats` with five compact fixed-width cards in a wrapping flex row: `PL за всё время`, `Общий убыток`, `Общая прибыль`, `PF`, `Сделки`.
- Fetch `fetchReports()` inside `TokenDrawer` (shared cache) and find the row by `entry.asset.id`.

Chart:

- Extend `TokenPriceChart` `RANGES` to `[1, 7, 30, 90, 180, 365]`; labels `1д`, `7д`, `30д`, `90д`, `180д`, `1г`.
- Format point labels as `HH:mm` for days 1/7 when the timestamp contains `T`, otherwise keep the date.

Remove `onBuy` from `TokenDrawer` usage in `WatchlistPage` and `TradingOverview`.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/watchlist/token-drawer.test.tsx src/features/watchlist/token-price-chart.test.tsx
npx pnpm@10.20.0 --filter @nexter/web typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/watchlist/token-drawer.tsx apps/web/src/features/watchlist/token-price-chart.tsx apps/web/src/features/watchlist/token-drawer.test.tsx apps/web/src/features/watchlist/token-price-chart.test.tsx apps/web/src/features/watchlist/watchlist-page.tsx apps/web/src/features/trading/trading-overview.tsx
git commit -m "feat: redesign token detail modal"
```

---

## Task 9: Trading overview cards and market Buy

**Files:**

- Modify: `apps/web/src/features/trading/trading-overview-cards.tsx`
- Modify: `apps/web/src/features/trading/trading-overview.tsx`
- Test: `apps/web/src/features/trading/trading-overview-cards.test.tsx`

**Interfaces:**

- `TradingOverviewCards` props add `closedPnl24hUsd: string` and `onBuy(entry: WatchlistEntry): void`.
- `TradingPnlCard` and `BotsPnlCard` (or extracted `TradingStatsGrid`) accept the daily P&L value.

- [ ] **Step 1: Write the failing test**

Render `TradingPnlCard` with fixtures for current P&L, investments, current value, cash, deposits, capital and `closedPnl24hUsd`. Assert:

- `PL за сегодня` and the signed daily value are rendered;
- `Активные ордера` is not in the manual card; `Капитал` and `% к пополнению` are;
- the three columns use alignment classes for left/center/right (assert exact `text-left`, `text-center`, `text-right`);
- the card root contains `min-h-[340px]`.

Render the exported pure `MarketTokenRow` with a row fixture and assert the Buy button appears after the token name block in DOM order, change has `text-center`, price has `text-right`.

- [ ] **Step 2: Run the test to verify it fails**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/trading/trading-overview-cards.test.tsx
```

Expected: FAIL because the layout/labels are missing.

- [ ] **Step 3: Implement the cards**

Manual card:

- Header right block: `PL за сегодня` + signed value, coloured by sign; add `data-testid="pl-today-manual"`.
- Main current P&L stays left.
- Row 1: `Текущий плюс/минус`, `Инвестиции`, `Текущая стоимость`.
- Row 2: `Свободные стейблы`, `Общие инвестиции`, `Капитал` (with `% к пополнению` sublabel).
- Stat grid: `text-left`, `text-center`, `text-right` for the three columns; the same alignment in both rows.
- Root `min-h-[340px]`; footer `mt-auto border-t pt-4`.

Auto card:

- Header right block: `PL за сегодня` from `fetchTradingBotStats('24h')`; add `data-testid="pl-today-bots"`.
- Row 1 unchanged.
- Row 2: `Свободные стейблы`, `Активные ордера`, `Запущенные роботы`.

Market card:

- Extract a pure `MarketTokenRow` component (icon, name/cap, Buy, centered change, right price) and map query rows through it.
- Row grid `name / buy / change / price`.
- Compact `Button variant="info" className="h-7 px-2.5 text-[11px]"` immediately after the name block.
- Change `text-center`; price `text-right`.
- Buy calls `onBuy(entry)` and stops row click propagation; row click still opens the token modal.

`TradingOverview`:

- Pass `dashboard.data?.closedPnl24hUsd ?? '0'` to cards.
- Pass `onBuy` to cards and remove `onBuy` from `TokenDrawer`.

- [ ] **Step 4: Run the tests and suite**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/trading/trading-overview-cards.test.tsx
npx pnpm@10.20.0 --filter @nexter/web test
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trading/trading-overview-cards.tsx apps/web/src/features/trading/trading-overview.tsx apps/web/src/features/trading/trading-overview-cards.test.tsx
git commit -m "feat: refine trading overview cards"
```

---

## Task 10: E2E, docs, and verification

**Files:**

- Modify: `apps/e2e/tests/phase5.spec.ts`
- Modify: `AGENTS.md`
- Modify: `docs/decisions.md`
- Test: `apps/e2e/tests/phase5.spec.ts`

- [ ] **Step 1: Update phase5**

Replace the old Operations assertions with:

```ts
await page.goto('/trading/orders');
await expect(page.getByRole('tab', { name: 'Активные' })).toHaveAttribute('aria-selected', 'true');
await page.getByRole('tab', { name: 'Закрытые' }).click();
await expect(page.getByText('Закрытые сделки')).toBeVisible();
await page
  .getByRole('button', { name: /Открыть сделку BASED/ })
  .first()
  .click();
await expect(page.getByRole('heading', { name: /Ордер · BASED/ })).toBeVisible();
await expect(page.getByText(/Продаж:/)).toBeVisible();
await expect(page.getByRole('button', { name: 'Продать' })).toHaveCount(0);
```

Then:

```ts
await page.goto('/trading/operations');
await expect(page).toHaveURL(/\/trading\/journal$/);
await expect(page.getByRole('tab', { name: 'Обмен' })).toHaveAttribute('aria-selected', 'true');
await page.getByRole('tab', { name: 'Пополнение' }).click();
await expect(page.getByText('Пополнение').first()).toBeVisible();
await page.locator('[role="button"]').filter({ hasText: 'Пополнение' }).first().click();
const drawer = page.getByRole('dialog');
await expect(drawer.getByText('Проводки')).toBeVisible();
await expect(drawer.getByText('Детали')).toBeVisible();
await expect(drawer.getByText('Проводки')).toHaveCount(1);
```

Token modal assertions:

```ts
await page.getByTestId('token-block-BASED').click();
const tokenDrawer = page.getByRole('dialog');
await expect(tokenDrawer.getByText('24ч')).toBeVisible();
await expect(tokenDrawer.getByRole('button', { name: '1д' })).toBeVisible();
await expect(tokenDrawer.getByRole('button', { name: '7д' })).toBeVisible();
await expect(tokenDrawer.getByText('PL за всё время')).toBeVisible();
await expect(tokenDrawer.getByRole('button', { name: 'Купить' })).toHaveCount(0);
```

Overview assertions:

```ts
await page.goto('/trading');
await expect(page.getByTestId('pl-today-manual')).toBeVisible();
await expect(page.getByTestId('pl-today-bots')).toBeVisible();
await expect(page.getByText('Активные ордера')).toBeVisible();
await expect(page.getByText('Запущенные роботы')).toBeVisible();
await expect(page.getByTestId('market-buy-BASED')).toBeVisible();
```

Add a `data-testid="market-buy-${entry.asset.symbol}"` to the market row Buy button.

- [ ] **Step 2: Run the E2E**

```bash
NEXTER_TEST_DB=1 DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/nexter_test" SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/phase5.spec.ts
```

Expected: PASS.

- [ ] **Step 3: Run the full checks**

```bash
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 test
npx pnpm@10.20.0 build
```

Expected: all green. Full tests should report API 340+ passed and web 360+ passed, with DB-backed tests skipped unless env is set.

- [ ] **Step 4: Update docs**

Add a decision-log entry describing the Orders/Journal split, three Journal tabs, closed-order filter semantics, token all-time stats, token-modal layout, closed-24h P&L, and no migration. Add a matching top `AGENTS.md` current-state bullet after a successful production deploy (include commit, deployment id, bundle, rollback image). Do not mark deployed before verification.

- [ ] **Step 5: Commit**

```bash
git add apps/e2e/tests/phase5.spec.ts AGENTS.md docs/decisions.md
git commit -m "test: cover orders journal and token analytics"
```

---

## Self-review notes

- Coverage: Orders/Journal split, journal modal, token stats, token modal, PL today, card alignment, filters, chart ranges, tests, docs.
- All monetary values remain decimal strings; no migration.
- Closed-order filters are covered by Task 4 and Review Focus #2.
- Swap-based order closes are covered by Task 5 helper and Journal `Обмен` in Task 6; Review Focus #3.
- 1d/7d fallback is covered by Task 3; Review Focus #4.
- Buy placement is split: modal has none, Overview market row has one; Review Focus #5.
