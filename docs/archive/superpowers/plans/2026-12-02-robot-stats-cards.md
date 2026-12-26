> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Robot Aggregate Stats Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show six owner-scoped aggregate robot performance cards (PL, profit, loss, average PF, budget, PL %) for `Сегодня` / `7 дней` / `Месяц` at the top of the Robots page.

**Architecture:** Add a read-only `GET /trading-bots/stats?period=...` endpoint that aggregates realized sell trades in the owner's `settings.timezone`; extract a `BotStatsCards` component and render it above the bot list in `TestingPage`. No schema or execution changes.

**Tech Stack:** TypeScript, NestJS/Fastify, Drizzle/PostgreSQL, Zod, React 19, TanStack Query, Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-token-groups-robot-stats-design.md` §5 and Phase 3.

## Global Constraints

- Read-only endpoint; no migration, no schema change, no bot execution/strategy change.
- Paper only; no real money, wallets, signing, sandbox or Stage 3 change.
- Money stays decimal strings/Postgres `numeric`; use `Decimal` and `usdString`, never JS float math for totals.
- Owner scoping: only the current user's non-archived bots; stopped and draft bots are included; archived/deleted bots are excluded.
- Only `side='sell'` `bot_trades.realized_pnl_usd` counts; unrealized P&L is excluded.
- Periods start at local midnight in `settings.timezone` (`today`, `7d` = 7 calendar days including today, `month` = local first day); `to` is now.
- PF average excludes bots with no closed trades or zero gross loss; `null` when none qualify.
- PL % uses the current total non-archived bot budget; `null` when the budget is zero.
- Russian UI copy, English identifiers/comments.
- Out of scope: the stablecoin Overview card, token-group Phase 2 actions, sandbox/strategy factory.
- `format:check`, `lint`, `typecheck`, `test`, `build`, focused API e2e and Playwright must pass.

## Review Focus

1. **Local midnight/DST boundaries** — a trade one millisecond before `from` is excluded and one millisecond after is included for every period; the response `from`/`to` reflect the owner timezone.
2. **Bot inclusion** — archived bots and their trades are excluded; stopped, draft and running bots' budgets are included; buys and other bot trades are ignored.
3. **PF average** — only bots with gross loss > 0 qualify; a profitable bot with zero losses is excluded; no qualifying bots returns `null`.
4. **Zero states** — no bots, no budget and no closed trades return `0.00000000`, `null` PF and `null` PL %, without division by zero.
5. **Owner scoping** — another owner's bots/trades never affect the response.

---

### Task 1: Contracts, service and `GET /trading-bots/stats`

**Files:**

- Modify: `packages/contracts/src/trading-bots.ts`
- Modify: `apps/api/src/modules/trading-bots/trading-bots.service.ts`
- Modify: `apps/api/src/modules/trading-bots/trading-bots.controller.ts`
- Modify: `apps/api/test/trading-bots.e2e.spec.ts`

**Interfaces:**

- Add to `packages/contracts/src/trading-bots.ts`:
  ```ts
  export const botStatsPeriods = ['today', '7d', 'month'] as const;
  export const botStatsPeriodSchema = z.enum(botStatsPeriods);
  export const botAggregateStatsQuerySchema = z.object({
    period: botStatsPeriodSchema.default('today'),
  });
  export const botAggregateStatsSchema = z.object({
    period: botStatsPeriodSchema,
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    plUsd: z.string(),
    grossProfitUsd: z.string(),
    grossLossUsd: z.string(),
    averageProfitFactor: z.string().nullable(),
    budgetUsd: z.string(),
    plPct: z.string().nullable(),
    botsCount: z.number().int().nonnegative(),
    closedTradesCount: z.number().int().nonnegative(),
  });
  export type BotStatsPeriod = z.infer<typeof botStatsPeriodSchema>;
  export type BotAggregateStats = z.infer<typeof botAggregateStatsSchema>;
  export type BotAggregateStatsQuery = z.infer<typeof botAggregateStatsQuerySchema>;
  ```
- `TradingBotsService.aggregateStats(userId: string, period: BotStatsPeriod): Promise<BotAggregateStats>`
- Controller route: `@Get('stats')` accepting `BotAggregateStatsQuery` through `ZodValidationPipe`.

- [ ] **Step 1: Write the failing API e2e test**

In `apps/api/test/trading-bots.e2e.spec.ts`, add
`it('aggregates robot stats by period with owner timezone and archived exclusion', ...)`.
Use the existing `setupOwner`, `agent`, `db` and asset lookup. Set the timezone with
`PATCH /api/v1/settings` with the owner CSRF header and `{ timezone: 'UTC' }`.

Insert bots directly with `db.insert(tradingBots).values(...)`:

- `Stats A`: `status: 'stopped'`, `budgetUsd: '1000'`, `cashUsd: '1000'`
- `Stats B`: `status: 'draft'`, `budgetUsd: '500'`, `cashUsd: '500'`
- `Stats archived`: `archivedAt: new Date()`, `budgetUsd: '700'`, `cashUsd: '700'`

Get `GET /api/v1/trading-bots/stats?period=today`, then delete existing rows and
insert these sell trades relative to the returned `from`/`to`:

- A at `from + 1ms`, realized `+40`
- A at `to - 1ms`, realized `-10`
- B at `from + 1ms`, realized `+30`
- B at `to - 1ms`, realized `-5`
- archived at `from + 1ms`, realized `+999`
- A at `from - 1ms`, realized `-100`
- A at `to + 1 day`, realized `+999` (future, excluded)

Call `GET .../stats?period=today` again and assert:

```ts
expect(body).toMatchObject({
  period: 'today',
  plUsd: '55.00000000',
  grossProfitUsd: '70.00000000',
  grossLossUsd: '15.00000000',
  averageProfitFactor: '5.00',
  budgetUsd: '1500.00000000',
  plPct: '3.67',
  botsCount: 2,
  closedTradesCount: 4,
});
expect(Date.parse(body.from)).toBeLessThanOrEqual(Date.parse(body.to));
```

Then for each of `7d` and `month`: call the endpoint, read `from`, delete trades,
insert one sell at `from - 1ms` with `-100` and one at `from + 1ms` with `+40`,
call again and assert `plUsd: '40.00000000'`, `grossProfitUsd: '40.00000000'`,
`grossLossUsd: '0.00000000'`, `averageProfitFactor: null`,
`budgetUsd: '1500.00000000'`, `plPct: '2.67'`, `closedTradesCount: 1`.

Add a second owner with no bots and assert:
`budgetUsd: '0.00000000'`, `plUsd: '0.00000000'`, `grossProfitUsd: '0.00000000'`,
`grossLossUsd: '0.00000000'`, `averageProfitFactor: null`, `plPct: null`,
`botsCount: 0`, `closedTradesCount: 0`.

Assert `GET .../stats?period=year` returns 400 with `VALIDATION_ERROR`.

- [ ] **Step 2: Run the test to verify it fails**

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token \
AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
DATABASE_URL="postgres://postgres@127.0.0.1:55566/nexter_test" \
npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/trading-bots.e2e.spec.ts \
  -t "aggregates robot stats"
```

Expected: FAIL with a 404 for `/trading-bots/stats`.

- [ ] **Step 3: Implement contracts, service and controller**

In `trading-bots.service.ts`:

- Read the owner timezone with `settings` + `resolveTimezone` from
  `../accounting/report-period`.
- Resolve the period start in SQL, using a validated timezone literal:
  ```ts
  const tz = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
  const start =
    period === 'today'
      ? sql`date_trunc('day', now() at time zone ${tz}) at time zone ${tz}`
      : period === '7d'
        ? sql`(date_trunc('day', now() at time zone ${tz}) - interval '6 days') at time zone ${tz}`
        : sql`date_trunc('month', now() at time zone ${tz}) at time zone ${tz}`;
  const boundaries = await this.db.execute(sql`select ${start} as from_ts, now() as to_ts`);
  ```
- Use `fromInstant`/`toInstant` to aggregate sell trades joined to non-archived,
  owner-scoped `trading_bots`: total PL, gross profit (positive realized), gross
  loss (absolute negative realized) and closed-trade count.
- Group the same filtered trades by `botId` for per-bot gross profit/loss; compute
  the average PF over bots with `grossLoss > 0` (Decimal, 2 decimals, `null` if none).
- Sum `trading_bots.budget_usd` and count non-archived bots for `budgetUsd` /
  `botsCount`; `plPct = budget > 0 ? pl/budget*100 (2 decimals) : null`.
- Return `plUsd`, `grossProfitUsd`, `grossLossUsd`, `budgetUsd` via `usdString`
  (8 decimals), `from`/`to` as ISO, and the counts.

In the controller, add `@Get('stats')` before `@Get('bots')` and pass
`query.period` to `aggregateStats`.

- [ ] **Step 4: Run the focused test to pass**

Same command as Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/trading-bots.ts \
  apps/api/src/modules/trading-bots/trading-bots.service.ts \
  apps/api/src/modules/trading-bots/trading-bots.controller.ts \
  apps/api/test/trading-bots.e2e.spec.ts
git commit -m "feat(api): add aggregate robot stats endpoint"
```

---

### Task 2: Web client, stats cards and Robots page wiring

**Files:**

- Modify: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/features/testing/bot-stats-cards.tsx`
- Create: `apps/web/src/features/testing/bot-stats-cards.test.tsx`
- Modify: `apps/web/src/features/testing/testing-page.tsx`

**Interfaces:**

- `fetchTradingBotStats(period: BotStatsPeriod): Promise<BotAggregateStats>`
  calls `/api/v1/trading-bots/stats?period=${period}` with
  `botAggregateStatsSchema`.
- `BotStatsCards` props:

  ```ts
  {
    stats?: BotAggregateStats;
    period: BotStatsPeriod;
    onPeriodChange: (period: BotStatsPeriod) => void;
    loading?: boolean;
    error?: string;
    onRetry: () => void;
  }
  ```

- [ ] **Step 1: Write the failing component test**

`bot-stats-cards.test.tsx` renders with `renderToStaticMarkup`:

- Fixture: `plUsd: '125.50'`, `grossProfitUsd: '200.00'`,
  `grossLossUsd: '74.50'`, `averageProfitFactor: '2.68'`,
  `budgetUsd: '1500.00'`, `plPct: '8.37'`, `botsCount: 2`,
  `closedTradesCount: 4`, `period: 'today'`, ISO `from`/`to`.
- Assert the heading `Статистика роботов`, the six titles
  `PL`, `Прибыль`, `Убыток`, `PF (средний)`, `Бюджет`, `PL %`,
  and the helper-produced values `formatSignedUsd('125.50')`,
  `formatUsd('200.00')`, `formatUsd('74.50')`, `formatRatio('2.68')`,
  `formatUsd('1500.00')` and `formatPct('8.37')` (assert the exact strings
  returned by the existing helpers, not hard-coded locale literals).
- A second render with `averageProfitFactor: null` and `plPct: null`
  asserts two `—` values.
- Loading render contains `aria-label="Загрузка статистики роботов"`.
- Error render contains the error text and `Повторить`.

Run:
`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/testing/bot-stats-cards.test.tsx`
Expected: FAIL because the component does not exist.

- [ ] **Step 2: Implement client and component**

- Add the schema import/type and `fetchTradingBotStats` to `lib/api.ts` next to
  `fetchTradingBots`.
- Implement `BotStatsCards`:
  - Header row: `h2` `Статистика роботов` + `SegmentedControl` with
    `Сегодня`/`7 дней`/`Месяц`, `ariaLabel="Период статистики роботов"`.
  - Loading: six `div` skeletons in the same grid, wrapper
    `aria-label="Загрузка статистики роботов"`.
  - Error: compact red row with the message and a `Повторить` button.
  - Stats: `grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6`, six
    `StatCard size="compact"`:
    - `PL`: `formatSignedUsd(stats.plUsd)`, tone `emerald` if >= 0 else `rose`,
      description `закрытые сделки за период`.
    - `Прибыль`: `formatUsd(stats.grossProfitUsd)`, `emerald`.
    - `Убыток`: `formatUsd(stats.grossLossUsd)`, `rose`.
    - `PF (средний)`: `formatRatio(stats.averageProfitFactor)`, `sky`.
    - `Бюджет`: `formatUsd(stats.budgetUsd)`, `violet`, description
      `по всем ботам, включая остановленных`.
    - `PL %`: `formatPct(stats.plPct)`, tone by sign, description
      `от бюджета роботов`.
  - Use available `NavIcon` names (`statistics`, `portfolio`, `finance`,
    `wallet`, `testing`).

- [ ] **Step 3: Wire the page**

- Add `statsPeriod` state with default `'today'`.
- Add the query keyed by period, `fetchTradingBotStats`, `refetchInterval: 15_000`.
- Render `<BotStatsCards ... />` at the top of `TestingPage` before the sort row.
- Add `trading-bots-stats` invalidation to the existing `invalidate` helper.

- [ ] **Step 4: Run tests, typecheck and build**

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run \
  src/features/testing/bot-stats-cards.test.tsx
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/api.ts \
  apps/web/src/features/testing/bot-stats-cards.tsx \
  apps/web/src/features/testing/bot-stats-cards.test.tsx \
  apps/web/src/features/testing/testing-page.tsx
git commit -m "feat(web): show aggregate robot stats cards"
```

---

### Task 3: E2E, docs and full verification

**Files:**

- Modify: `apps/e2e/tests/bots.spec.ts`
- Modify: `docs/project/api.md`
- Modify: `docs/project/trading-bots.md`
- Modify: `docs/decisions.md`

- [ ] **Step 1: Add the E2E assertions**

After `page.getByRole('tab', { name: 'Роботы' }).click()`:

- Assert `page.getByRole('heading', { name: 'Статистика роботов' })` is visible.
- Assert each title `PL`, `Прибыль`, `Убыток`, `PF (средний)`, `Бюджет`, `PL %`
  with `page.getByRole('heading', { name: title, exact: true })`.
- Click the button `7 дней` and assert its `aria-pressed` is `true`; assert the six
  headings remain visible.
- Click `Сегодня` to restore the default.

- [ ] **Step 2: Document**

- `docs/project/api.md`: add `GET /trading-bots/stats?period=today|7d|month` with
  the response fields and owner/archived/timezone rules.
- `docs/project/trading-bots.md`: add the six cards, period control and metric definitions.
- `docs/decisions.md`: add `Robot aggregate stats cards (2026-12-02, no migration; deployment pending)`.

- [ ] **Step 3: Run full verification**

```bash
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 test
npx pnpm@10.20.0 build
```

With a disposable PostgreSQL:

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token \
AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
DATABASE_URL="postgres://postgres@127.0.0.1:55566/nexter_test" \
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test
```

Expected: all green, 12 E2E tests.

- [ ] **Step 4: Commit**

```bash
git add apps/e2e/tests/bots.spec.ts docs/project/api.md \
  docs/project/trading-bots.md docs/decisions.md
git commit -m "test: cover robot aggregate stats and document them"
```

---

## Self-Review

- **Spec coverage:** §5 response fields, definitions, six cards, periods, timezone,
  stopped/draft inclusion, archived exclusion, PF average, zero budget — each mapped
  to Task 1 tests, Task 2 component, or Task 3 E2E.
- **Step scan:** every task starts with a failing test, has exact interfaces/assertions,
  a verification command and a commit.
- **Type consistency:** `BotStatsPeriod`, `BotAggregateStats`, `BotAggregateStatsQuery`,
  `fetchTradingBotStats`, `BotStatsCards` props and period labels are used consistently.
- **Review Focus:** every line has a test in Task 1 (boundaries, inclusion, PF, zeros,
  ownership) and the UI in Task 2.
- **Out of scope:** stablecoin card and token-group Phase 2 are explicitly excluded.
