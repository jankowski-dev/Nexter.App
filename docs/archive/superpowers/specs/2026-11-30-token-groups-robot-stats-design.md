> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Token groups, buy/robot policies, robot stats and stablecoin overview

Status: draft for owner approval, 2026-11-30. Base: `origin/main` `ed4417b`
(production). New ADR: 0097. Implementation branch:
`feature/tokens-robots-stats`.

## Intent

The owner wants the token base to be the control plane for two workflows that
are currently hardcoded to the default `Избранное` group:

- buying a token;
- choosing which tokens a paper robot may trade.

At the same time the owner wants to see aggregate robot performance without
opening every bot, and to see stablecoin liquidity on the Crypto `Обзор`
instead of the profit factor (which stays on `Статистика`).

The five requests are connected:

1. aggregate robot cards: PL, profit, loss, average PF, budget, PL % for today,
   7 days and the current month;
2. Crypto `Обзор`: replace the profit-factor card with stablecoins on wallets;
3. one token can belong to several token groups;
4. the robot token group is selected in Settings, not hardcoded;
5. the `Токены` list shows `Купить` for the configured buy group and
   `Запустить робота` for the configured robot group; the robot dialog opens
   with that token preselected.

Items 3–5 are one foundation: many-to-many groups, configurable group IDs and
server-side enforcement. Items 1 and 2 are independent.

## Goals

- A token can be a member of several groups without duplicating its metadata.
- Existing behavior stays the same while the new settings are unset: buy and
  robot token lists fall back to the default `Избранное` group.
- Renaming a group does not break the settings: only the group ID is stored.
- Deleting a group does not delete tokens or bots; memberships are removed and
  orphaned tokens move to the default group.
- Buying is still enforced by the API, not only by a hidden button.
- Robot creation still validates tokens on the API, now against the configured
  robot group.
- The `Токены` list can open the existing buy drawer and the existing robot
  setup dialog in place.
- The robot cards use realized closed-trade P&L only; deleted bots are excluded,
  stopped and draft bots are included.
- The stablecoin card matches the existing `cashUsd` definition, so the total is
  consistent with `Капитал`.
- No changes to the sandbox engine, Stage 3 runs, swap allowlists, ledger or
  strategy behavior.

## Non-goals / anti-goals

- No real-money trading, exchange execution, private keys or signing.
- No change to robot execution, strategy parameters, risk rules or the bot
  runner interval.
- No change to the on-chain swap policy: swaps remain gated by
  `watchlist.swapEnabled` and the default `Избранное` group. The buy group is a
  manual-trade policy, not a swap policy.
- No change to sandbox token candidates: they still come from the default
  `Избранное` group (ADR 0089). A token removed from `Избранное` but kept in
  `Роботы` stops being a sandbox candidate; this is deliberate.
- No manual stats reset button. "С обнулением" is implemented as period-scoped
  cards that start at the period boundary. A manual reset would need a stored
  reset timestamp and is a separate feature.
- No dropping `watchlist.group_id` in this batch. It remains the primary group
  for backward compatibility; a later cleanup can remove it after the join
  table has shipped.
- No Uniswap/PancakeSwap/aggregator provider work in this batch.

## Current state and constraints

- `watchlist` has one `group_id` and a unique index on
  `(user_id, asset_id)`. A token cannot be in two groups today.
- `watchlist_groups.entry_count` is computed from `watchlist.group_id`.
- `TradePolicyService.assertBuyAssetInDefaultGroup` joins
  `watchlist.group_id = watchlist_groups.id` and requires `is_default = true`.
  This is the server-side buy authorization.
- `TestingPage` loads the default group and shows its tokens in the bot dialog.
  `TradingBotsService.assertTokens` only checks that a token is an active
  `watchlist` entry; it does not check a group.
- `deleteBot` purges `bot_trades`, `bot_tokens`, equity snapshots and events,
  resets signals and marks the bot archived. Stopped and draft bots are not
  archived; deleted bots are excluded by `listBots(false)`.
- Per-bot stats in `toSummary` are lifetime stats. There is no aggregate
  endpoint and no period filter.
- The production Crypto `Обзор` has a `Профит-фактор` card backed by
  `GET /reports`. The old Overview favorites buy block was removed in #377;
  `Купить` now lives on the default-group rows in `Токены`. There is no
  `TokenBuyList` in production. `ReportingService.getPositions` sums
  `is_cash_equivalent` balances into `cashUsd` and skips them in `positions`.
- `settings` is a single row per user. The `Роботы` settings page exists; there
  is no `Токены` settings page.
- Latest migration is `0056`; the next migration is `0057`.
- The repo requires an ADR and review for schema/data changes, audit for every
  mutation, decimal strings for money, Russian UI copy and English code
  identifiers.

## Approaches considered

### Many-to-many token groups

**A. Join table + keep the primary group (chosen).** Add
`watchlist_group_items` and backfill it from `watchlist.group_id`. Keep
`watchlist.group_id` as the primary/default group. Pros: no duplicated token
metadata, backward-compatible queries for legacy features, safe rollback
(drop the join table, old column remains). Cons: two sources of truth while the
column stays; queries that need "all groups" must use the join table.

**B. Array of extra group IDs on `watchlist`.** Fast to add, no join table.
Rejected: no foreign keys, group deletion leaves dangling IDs, filtering and
counts require array operators, and the data model cannot enforce membership.

**C. Duplicate `watchlist` rows per group.** Rejected: duplicates thesis, tags,
contract addresses, `swapEnabled` and audit rows; the unique `(user, asset)`
constraint would have to be removed and every metadata update would have to fan
out.

### Settings storage

**A. Separate `token_settings` table (chosen).** `user_id` primary key,
`buy_group_id`, `robot_group_id`, FKs to `watchlist_groups` with
`on delete set null`. Pros: clean ownership, dedicated `GET/PUT
/settings/tokens`, no forward-reference problem (the `settings` table is
defined before `watchlist_groups` in the Drizzle schema), and token permissions
are separate from bot execution defaults. Cons: one more table and service.

**B. Add columns to `settings`.** Fewer files, but couples token permissions to
the large settings row and requires a forward reference or moving the
`watchlist_groups` definition. Rejected for this batch.

**C. Per-group capability flags (`can_buy`, `can_robot`).** More flexible, but
the owner asked for one buy group and one robot group, and flags would make the
UI and the policy queries more complex. Deferred as a possible extension.

### Stats semantics

**A. Average of per-bot profit factors (chosen).** Matches "PF (Средний)".
Bots with no closed trades or zero gross loss in the period are excluded; if no
bot qualifies, the card shows `—`. Aggregate gross profit / gross loss is a
different metric and stays available from the totals.

**B. Aggregate PF.** Simpler SQL, but it is not an average and would contradict
the label. Rejected.

### Stablecoin card

**A. Total `cashUsd` plus a per-token breakdown (chosen).** The main value is
the USD amount, consistent with `Капитал`; the hint lists the largest
cash-equivalent symbols. Requires a `cashPositions` array in the positions
response.

**B. Count of distinct stablecoin assets.** Easy but not a financial metric;
rejected as the primary value. The breakdown still exposes the count.

### Shared robot dialog

**A. Extract the create/edit dialog into a shared component (chosen).** The
`Токены` page can open it in place with `initialTokenAssetId`; the `Роботы` page
reuses it. This is a UI refactor with no API change.

**B. Navigate to `/testing?token=...` and open the dialog there.** Less code,
but it leaves the `Токены` page and does not satisfy "прямо из раздела токены".
Rejected.

## Design

### 1. Data model

New table `watchlist_group_items`:

```sql
create table watchlist_group_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  watchlist_id uuid not null references watchlist(id) on delete cascade,
  group_id uuid not null references watchlist_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (watchlist_id, group_id)
);
create index watchlist_group_items_user_group_idx
  on watchlist_group_items(user_id, group_id);
create index watchlist_group_items_watchlist_idx
  on watchlist_group_items(watchlist_id);
```

`user_id` is denormalized for ownership checks and group counts; the service
always derives it from the watchlist row. `watchlist.group_id` remains the
primary group; API membership writes mirror it in `watchlist_group_items`,
while reads fall back to `watchlist.group_id` for unmirrored legacy rows. A token's full
membership is the join rows; the primary is used by legacy features (sandbox,
swap) and as the fallback when a token is created.

**Primary selection rule:** if the default `Избранное` group is among the
selected groups, it is always the primary; otherwise the primary is the first
selected group (or the current primary if it is still selected). This keeps the
legacy `watchlist.group_id = default` checks used by sandbox and swaps correct
when a token also belongs to `Роботы` or another group.

New table `token_settings`:

```sql
create table token_settings (
  user_id uuid primary key references users(id) on delete cascade,
  buy_group_id uuid references watchlist_groups(id) on delete set null,
  robot_group_id uuid references watchlist_groups(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

Both group IDs are nullable. `null` means "use the default `Избранное` group".
The FK `on delete set null` gives the fallback automatically when a configured
group is deleted.

### 2. Contracts and API

`WatchlistEntry`:

- keep `groupId` (primary, nullable) for compatibility;
- add `groupIds: string[]` (all memberships, including the primary; ordered by
  the group sort order/name).

`WatchlistCreateRequest`, `WatchlistUpdateRequest`,
`WatchlistFromContractRequest`:

- add `groupIds?: string[]` (1–20 unique IDs);
- keep `groupId?: string` for older clients; if both are present, `groupIds`
  wins;
- **create:** if neither is present, use the default group; if only `groupId`
  is present, treat it as `[groupId]`;
- **update:** if both are omitted, leave memberships unchanged (partial
  metadata edits must not touch groups); `groupId: null` keeps the existing
  meaning "move to the default group"; `groupIds: []` is invalid; if
  `groupIds` is present, it replaces the full membership set; a legacy
  `groupId` sets the primary and ensures membership, but does **not** remove
  other memberships (use `groupIds` to replace the set).

`GET /api/v1/watchlist`:

- `groupId` filter joins `watchlist_group_items`; a token appears in every
  group it belongs to;
- the response includes `groupIds` for each entry;
- `includeArchived` behavior is unchanged.

`GET /api/v1/watchlist/groups`:

- `entryCount` counts distinct non-archived `watchlist_id` rows in
  `watchlist_group_items` for the group;
- the response shape does not change.

New endpoints:

- `GET /api/v1/settings/tokens` → `{ buyGroupId, robotGroupId }`;
- `PUT /api/v1/settings/tokens` → partial `{ buyGroupId?, robotGroupId? }`;
  validates that each non-null ID belongs to the owner; audited;
- `GET /api/v1/trading-bots/stats?period=today|7d|month` → aggregate stats
  (section 5);
- `GET /api/v1/portfolio/positions` (existing) adds
  `cashPositions: Array<{ asset, amount, valueUsd }>`; the contract defaults the
  array to `[]` so older fixtures and cached responses remain readable.
- `BotCreateRequest` adds `duplicateOfBotId?: string`; `createBot` validates
  that the source bot belongs to the owner and is not archived, then accepts its
  tokens in addition to the effective robot group's tokens.

The `GET /trading-bots/stats` route must be declared before
`GET /trading-bots/:id` so `stats` is not parsed as an ID.

### 3. Buy and robot policies

**Buy group.** `TradePolicyService` gets a resolver:

```
effectiveBuyGroupId = token_settings.buy_group_id ?? default_group.id
```

The check becomes a membership query:

```sql
select 1
from watchlist
join watchlist_group_items wgi on wgi.watchlist_id = watchlist.id
where watchlist.user_id = $1
  and watchlist.asset_id = $2
  and watchlist.archived_at is null
  and wgi.group_id = $effectiveBuyGroupId
```

If no group can be resolved (no settings row and no default group), the policy
fails closed with `TRADE_ASSET_NOT_ALLOWED`. The error details include the
group ID and name; the web copy becomes generic ("Покупка доступна только для
токенов из разрешённой группы") and may show the group name from details. The
existing `TRADE_ASSET_NOT_ALLOWED` code is preserved.

**Robot group.** `TradingBotsService.assertTokens` resolves the same way:

```
effectiveRobotGroupId = token_settings.robot_group_id ?? default_group.id
```

New token selections must be members of that group. Tokens already attached to
the bot are accepted even if they are no longer in the group (so a settings
change does not break an existing bot); the UI marks them "вне группы роботов".
The API error is a `VALIDATION_ERROR` with `missing` asset IDs and the group
name. The bot dialog lists the effective group's tokens plus the edited bot's
existing tokens.

**Duplicate bot.** `Дублировать` is a create, not an update. `BotCreateRequest`
gets `duplicateOfBotId?: string`; when it is supplied and belongs to the owner,
`assertTokens` also accepts the source bot's tokens, including tokens outside
the effective robot group. This preserves the existing duplicate flow and the
same "existing tokens stay valid" rule. The dialog marks those tokens "вне
группы роботов"; the owner can remove them but is not forced to. A missing or
archived source bot is a validation error.

Changing the buy or robot group is a settings mutation and is audited
(`settings.token_groups_updated`, before/after). The owner is the only user.

### 4. Group lifecycle

- **Create:** a token is created with `groupIds`; the primary is the default
  group when it is among the selected groups, otherwise the first selected
  group. Insert the watchlist row and all join rows in one transaction; audit
  `groupIds`.
- **Update:** if `groupIds` is provided, validate all groups, replace the join
  rows, and set `watchlist.group_id` to the default group when it is selected,
  otherwise the existing primary if it is still selected, otherwise the first
  selected group. Audit before/after.
- **Delete group:** the default group cannot be deleted (existing rule). In one
  transaction:
  1. delete the group's join rows;
  2. for each watchlist whose primary was the deleted group, set the primary to
     the default group when it is among the remaining groups, otherwise the
     first remaining group;
  3. if a watchlist has no remaining groups, insert the default membership and
     make it the primary;
  4. delete the group;
  5. `token_settings` FKs become null, which means fallback to default;
  6. audit the deleted group and the number of moved tokens.
- **Rename:** no data change; settings store the ID, so a rename is safe.
- **Archive:** keep join rows; group counts and lists exclude archived tokens, as
  today.

### 5. Robot aggregate stats

New `GET /api/v1/trading-bots/stats?period=today|7d|month` response:

```
{
  period: "today" | "7d" | "month",
  from: ISO,
  to: ISO,
  plUsd: string,
  grossProfitUsd: string,
  grossLossUsd: string,
  averageProfitFactor: string | null,
  budgetUsd: string,
  plPct: string | null,
  botsCount: number,
  closedTradesCount: number
}
```

Definitions:

- **PL** — net realized P&L on closed sell trades in the period:
  `sum(bot_trades.realized_pnl_usd) where side = 'sell'`. Unrealized P&L is not
  included.
- **Прибыль** — sum of positive `realized_pnl_usd` on closed sell trades.
- **Убыток** — sum of absolute negative `realized_pnl_usd` on closed sell
  trades.
- **PF (средний)** — average of per-bot `grossProfit / grossLoss` for the
  period. Bots with no closed trades or zero gross loss are excluded; if none
  qualify, `null`.
- **Бюджет** — sum of `trading_bots.budget_usd` for all non-archived bots,
  regardless of status. This is a current snapshot, not period-scoped.
- **PL %** — `plUsd / budgetUsd * 100` against the current total robot budget,
  `null` when the budget is zero. The owner's list ended with a second "PL";
  this is the chosen interpretation (return on the robots' budget). If it was a
  duplicate, the card can be removed without touching the API.
- **Периоды** — computed in the owner's `settings.timezone`:
  - `today`: local midnight → now;
  - `7d`: local midnight 6 days ago → now (7 calendar days including today);
  - `month`: local first day of the month → now.
- **Bots included** — `archived_at is null`; stopped and draft bots are
  included. Deleted bots are excluded both by `archived_at` and because
  `deleteBot` purges their trades. The query joins `trading_bots` on
  `user_id` and `archived_at is null` even though the trades are purged, as a
  second line of defense.
- **"С обнулением"** — the cards are period-scoped and start at the period
  boundary; there is no manual reset button.

UI: a `SegmentedControl` (`Сегодня`, `7 дней`, `Месяц`) above six compact cards
in a responsive grid (`2 / 3 / 6` columns). The `Бюджет` card is the same on
every period; its hint says "по всем существующим ботам, включая остановленных".
The card values use the existing `formatUsd`/`formatSignedUsd`/`formatRatio`
helpers; PL and PL % use `pnlTone`.

### 6. Crypto Overview stablecoin card

`ReportingService.getPositions` adds cash equivalents to a new
`cashPositions` array instead of only `continue`-ing:

```
cashPositions.push({
  asset: assetContract,
  amount: amount.toFixed(18),
  valueUsd: usdString(amount), // existing cashUsd convention: 1:1
});
```

The `cashUsd` total and `equityUsd` remain unchanged. The card replaces the
`Профит-фактор` card in `portfolio-page.tsx`:

- title `Стейблкоины`;
- value `formatUsd(data.cashUsd)`;
- hint: the two largest `cashPositions` by `valueUsd`, e.g.
  `USDT 1 000 · USDC 250`, plus `+N` when there are more; `Нет стейблкоинов`
  when empty;
- icon `finance` or `portfolio`, tone `amber`/`emerald`;
- no `reports` query on the Overview if it was only used by the removed card.
  The `Профит-фактор` stays on `Статистика`.

The card follows the existing `isCashEquivalent` definition, so its total
matches `Капитал`. If an asset is cash-equivalent but not flagged stablecoin,
it is still included; the label describes the owner-facing use.

### 7. Settings UI

- Add `Settings → Токены` (`/settings/tokens`), a `SettingsNavCard` and a new
  `TokensSettingsPage`:
  - `Группа для покупки` select (`buyGroupId`), hint: "Кнопка «Купить» и
    серверная проверка покупки";
  - `Группа для роботов` select (`robotGroupId`), hint: "Список токенов в
    настройке бота и серверная проверка";
  - both selects include "По умолчанию (Избранное)" for `null`;
  - one save bar; errors; audit.
- `BotsSettingsPage` gets an editable `Группа токенов для роботов` card with the
  same select and the same `PUT /settings/tokens` field, plus a link to
  `Settings → Токены`. This satisfies the request to choose the group from the
  Robots settings while the Tokens page remains the consolidated place for both
  permissions. Both controls write the same `token_settings.robot_group_id`;
  there is no second source of truth.
- If the selected group is deleted, the settings read back `null` and the UI
  shows "По умолчанию (Избранное)".

### 8. Tokens page actions

`TokenBlock` gets an optional `onRunBot` callback next to `onBuy`. The
`WatchlistPage` resolves the effective buy and robot group IDs and renders:

- `Купить` only when the selected group filter is the effective buy group;
- `Запустить робота` only when the selected group filter is the effective
  robot group;
- both when the same group is configured for both;
- no buy/robot buttons on `Все группы` (no group filter); the page still opens
  on `Избранное`, so `Купить` is visible there only when the buy group is the
  default group.

This is the "при переходе в группу" reading: the owner switches to `Покупка`
or `Роботы` in `Токены` and sees the corresponding action on each row. The
default-group `Купить` button on `Токены` is the existing surface; there is no
separate Crypto Overview buy list (the old favorites block was removed in
#377), so no new Overview component is added.

Both buttons stop propagation so the token drawer does not open. The buy button
opens the existing `TokenTradeDrawer` with `initialMode="buy"` and the token's
market price. The robot button opens the shared `BotDialog` with
`initialTokenAssetId`; the dialog loads the effective robot group's tokens and
preselects the clicked token.

The add-from-contract flow, the token drawer and the `Изменить токен` dialog in
`watchlist-page.tsx` all use a group checklist instead of a single select. The
edit dialog must send `groupIds` (or omit group fields on unrelated metadata
edits) and must never send a single `groupId` that would drop the other
memberships. `changeGroupMutation` becomes a group-list update. At least one
group is required. The token drawer marks the primary group and shows a `+N`
badge in the list when a token is in more than one group. Existing assets are
not re-created; additional memberships are edited in the drawer or the edit
dialog.

### 9. Shared bot dialog

Extract the create/edit dialog from `testing-page.tsx` into
`apps/web/src/features/testing/bot-dialog.tsx`:

- props: `open`, `onClose`, `editingBotId?`, `duplicateOfBotId?`,
  `initialTokenAssetId?`, `onSaved?`;
- it owns the form state, strategy params, icon upload, token search and the
  create/update mutations; `duplicateOfBotId` is passed through to the create
  request so a duplicated bot keeps its source tokens;
- it fetches strategies, runtime settings, token settings, groups and the
  effective robot group's watchlist; for edit it fetches the bot detail and
  merges existing tokens;
- `TestingPage` keeps the list, sorting, detail drawer and action buttons, and
  opens the dialog for create/edit. Behavior must remain identical on the
  `Роботы` page.

### 10. Migration, backfill and rollback

Migration `0057_token_groups_and_token_settings.sql`:

1. create `watchlist_group_items` and indexes;
2. backfill from `watchlist.group_id` where it is not null, with
   `on conflict do nothing`; then attach rows with `group_id is null` to the
   user's default group and set `group_id` to that default when one exists
   (preserving the old default-group filter behavior for unassigned rows);
3. create `token_settings`;
4. grant `SELECT, INSERT, UPDATE, DELETE` on both tables to the API role
   (follow the existing migration grant style);
5. no destructive change to `watchlist`.

Rollback: drop `watchlist_group_items` and `token_settings`; `watchlist.group_id`
still contains the primary group, so the old code path works. No token, bot or
ledger data is lost. The migration must be tested against a dump of production
(restore drill) before deploy; the deploy itself requires owner approval and an
encrypted backup per the repo rules.

### 11. Security and audit

- The buy group is an authorization policy. Changing it must not bypass
  `swapEnabled`, TOTP, wallet allowlists or any swap gate. The policy still
  checks `archived_at is null` and fails closed.
- The robot group is a paper-trading allowlist; it never enables real money.
- Settings updates and group membership changes are audited with before/after.
- No secrets, no new external calls, no third-party analytics.
- Existing API role permissions are extended only for the two new tables.

### 12. Testing

- Migration/unit: backfill count equals non-null `watchlist.group_id`; no
  orphans; no duplicate `(watchlist_id, group_id)`; rollback leaves
  `watchlist.group_id` intact.
- API e2e:
  - create a token with two groups; list it in both; `entryCount` counts it in
    both;
  - update memberships; remove a group; delete a group and verify orphaned
    tokens move to default;
  - buy policy: allowed in the configured buy group, rejected outside it,
    fallback to default when the setting is null;
  - robot policy: new token outside the robot group is rejected; an existing
    bot token remains accepted after the setting changes;
  - `GET /trading-bots/stats`: period boundaries, stopped/draft included,
    deleted excluded, PF average, PL %, zero budget;
  - positions: `cashPositions` totals match `cashUsd`.
- Web unit: multi-group badges/checklist, action visibility by group, settings
  selects, stats card formatting, stablecoin card, dialog preselect.
- Playwright acceptance: owner adds a token to `Избранное` and `Роботы`; sets
  the buy and robot groups; buys from `Токены`; starts a robot from `Токены`;
  sees the six stats cards and the stablecoin card; `Статистика` still shows the
  profit factor.
- Commands: `format:check`, `lint`, `typecheck`, `test`, `build`; DB e2e with
  `NEXTER_TEST_DB=1` and a local Postgres.

### 13. Phases

**Phase 1A — many-to-many foundation.** ADR 0097, migration, schema, contracts,
watchlist service, group counts/filters, multi-select drawer and add flow,
badges, tests and docs. Buy/robot policies still use the default group; no
behavior change beyond multi-group membership.

**Phase 1B — token settings and policies.** `token_settings` service/API,
`Settings → Токены`, `BotsSettingsPage` robot group selector, buy policy and
robot token policy, audit, tests.

**Phase 2 — actions from `Токены`.** Shared `BotDialog` (including the
duplicate flow), `TokenBlock` actions, `WatchlistPage` buy drawer and robot
dialog, and the `Изменить токен` group checklist. No new Crypto Overview buy
list: the existing `Купить` on `Токены` rows is the buy-group surface.

**Phase 3 — insights.** Robot aggregate stats endpoint/cards and the Crypto
Overview stablecoin card (`cashPositions`).

Each phase is a focused PR/worktree. Phase 1A must merge before 1B, and 1B
before 2. Phase 3 is independent of the group schema and can start immediately;
it only touches the robot stats endpoint/cards and the portfolio positions
response/card.

### 14. Files likely touched

- `packages/db/src/schema/index.ts`, `packages/db/drizzle/0057_*.sql`
- `packages/contracts/src/watchlist.ts`, `settings.ts`, `trading-bots.ts`,
  `portfolio.ts`
- `apps/api/src/modules/watchlist/*`, `settings/*`, `trading-bots/*`,
  `accounting/trade-policy.service.ts`, `accounting/reporting.service.ts`
- `apps/web/src/features/watchlist/*`, `portfolio/*`, `settings/*`,
  `testing/*`, `lib/api.ts`, `app/router.tsx`
- `docs/adr/0097-*.md`, `docs/decisions.md`, `docs/project/data-model.md`,
  `api.md`, `trading-bots.md`, `README.md`
- tests under `apps/api/test`, `apps/web/src/**/*.test.tsx`,
  `apps/e2e/tests`

## Calls for approval

These are the decisions I made where the request was ambiguous; the owner can
override any of them before implementation:

1. **Join table + primary group.** Keep `watchlist.group_id` for compatibility
   and rollback; the join table is the source of truth for membership.
2. **`token_settings` table.** Dedicated settings row, one buy group and one
   robot group, `null` = default `Избранное`.
3. **Settings pages.** `Settings → Токены` consolidates both groups;
   `Settings → Роботы` also exposes the robot group select for convenience.
   Both write the same `token_settings` row.
4. **Periods.** Today = local midnight; 7 days = 7 calendar days including
   today; month = current calendar month; timezone from settings.
5. **PF average.** Average of per-bot PF for the period, excluding bots with no
   closed trades or zero gross loss.
6. **Sixth card.** The second "PL" is treated as `PL %` (return on the total
   robot budget); if it was a duplicate, the card can be removed.
7. **Stablecoin card.** Main value is the USD total (`cashUsd`), with a per-token
   breakdown; not a count of assets.
8. **Existing bots.** Tokens already attached to a bot remain valid after the
   robot group changes; only new selections must be in the group.
9. **No manual stats reset.** "С обнулением" means period-scoped cards; a manual
   reset is out of scope.
10. **Sandbox/swap unchanged.** Sandbox candidates and on-chain swaps still use
    the default `Избранное` group and `swapEnabled`.
11. **PATCH semantics.** Omitted group fields leave memberships unchanged;
    `groupId: null` means "move to default"; `groupIds` replaces the full set;
    a legacy `groupId` adds/keeps that membership and sets the primary without
    dropping the others.
12. **Action visibility.** Buy/robot buttons appear only when the selected
    group filter equals the configured group; `Все группы` has no actions.
13. **Duplicate bot.** A duplicate keeps the source bot's tokens, including
    out-of-group ones, via `duplicateOfBotId`; new manual selections still must
    be in the robot group.
14. **No new Overview buy list.** The existing `Купить` on `Токены` rows is the
    buy-group surface; no `TokenBuyList` component is added.

## Acceptance criteria

- A token can be added to `Избранное` and `Роботы` at once; it appears in both
  group filters and shows both badges; there is still one `watchlist` row.
- Renaming `Роботы` keeps the robot setting; deleting it falls back to
  `Избранное` and moves only tokens with no other group.
- With `buyGroupId = Покупка`, switching `Токены` to the `Покупка` group shows
  `Купить` on each row; the API accepts those buys and rejects tokens outside
  the group; `Все группы` shows no buy button; with `null`, the old
  `Избранное` behavior is unchanged.
- With `robotGroupId = Роботы`, switching `Токены` to `Роботы` shows
  `Запустить робота`; the bot dialog lists `Роботы` tokens; the API rejects new
  tokens outside the group; the dialog opens with the clicked token
  preselected; duplicating a bot with out-of-group tokens still works and marks
  them "вне группы роботов".
- The six robot cards show the correct values for today/7 days/month, include
  stopped and draft bots, exclude deleted bots, and show `—` when no PF is
  defined.
- Crypto `Обзор` shows `Стейблкоины` with the same total as `cashUsd` and a
  per-token hint; `Статистика` still shows `Профит-фактор`.
- `format:check`, `lint`, `typecheck`, `test`, `build` pass; migration and
  rollback are documented; audit rows exist for settings and membership changes;
  Stage 3 runs are untouched.
