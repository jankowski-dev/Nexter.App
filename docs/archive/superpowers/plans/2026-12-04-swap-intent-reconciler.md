> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Swap Intent Reconciler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a landed swap self-recovering and self-accounting without ever asking the owner for a transaction hash, even when WalletConnect loses the response or the wallet signs a changed build.

**Architecture:** Extend the existing chain indexer to collect transfer/transaction evidence reliably, add a swap-intent matcher in the swap module that recognizes an order by token flow, confirm the order and call the existing ledger accounting path, and add an accounting-repair queue plus a no-hash UI.

**Tech Stack:** NestJS 11, Fastify, Drizzle/PostgreSQL, Zod contracts, React 19 + TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-swap-intent-reconciler-design.md`

## Global Constraints

- TypeScript strict mode; English identifiers/comments; Russian UI copy.
- Money is decimal strings / Postgres `numeric`; never JS number/float for money.
- The ledger is append-only; corrections are new transactions.
- No private keys, seed phrases, signing keys or server-side swap execution.
- Keep TOTP above $500, wallet/router allowlists and the kill switch unchanged.
- Every mutation writes an audit entry; automatic swap mutations use a strict audit.
- BSC first; Ethereum second.
- New feature flags default off: `SWAP_RECONCILER_ENABLED`, `SWAP_RECONCILER_DRY_RUN`, `SWAP_REPAIR_ENABLED`.
- Historical orders are `LEGACY` and are not swept automatically. The old `fa105e26…` POP order stays `LEGACY` unless the owner explicitly opts in.
- `ACTION_REQUIRED` gets the minimal owner review panel (`confirm` / `reject` / `manual`).
- No destructive migration. Take an encrypted backup and document rollback before producing.
- Tests, typecheck, lint, format and build must pass before completion.
- DB-backed API tests use:
  `NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL=postgres://postgres@127.0.0.1:55573/nexter_test`
  (the local disposable Postgres from the repo runbook).

## Review Focus

These are the failure modes a reader would expect the final software to survive. Each is pinned by a test in the task that owns the code.

1. **False-positive match** — a transfer from another wallet, another token, or below `minOut` must never confirm an order (Task 5).
2. **Premature `NOT_FOUND`** — a `NOT_FOUND` while the wallet has a pending nonce or the indexer has not covered the order window must become `CHAIN_UNKNOWN`, not a retry invitation (Task 6).
3. **Native output missed** — token → BNB/ETH must match through the router `Swapped` event; it must not silently become `NOT_FOUND` (Task 5).
4. **Silent indexer failure** — a provider that rejects `eth_getLogs` must fall back to block scanning and surface `last_index_error`, never leave the indexer dead (Task 3/4).
5. **Double accounting** — a second reconciler tick or a manual ledger fix must not post the same swap twice (Task 6/8).

---

### Task 1: Schema, contracts and config foundation

**Files:**

- Create: `packages/db/drizzle/0063_swap_reconciler.sql`
- Modify: `packages/db/drizzle/meta/_journal.json`
- Modify: `packages/db/src/schema/index.ts`
- Modify: `packages/contracts/src/swap.ts`
- Modify: `apps/api/src/shared/config/env.ts`
- Test: `packages/contracts/src/swap.spec.ts`

**Interfaces:**

- Consumes: none.
- Produces:
  - `SwapReconciliationState` union: `PENDING | MATCHED | ACCOUNTING | DONE | NOT_FOUND | CHAIN_UNKNOWN | REPAIRING | ACTION_REQUIRED | MANUALLY_SETTLED | LEGACY | FAILED`.
  - `swapOrderSummarySchema` fields: `builtBlockNumber`, `reconciliationState`, `reconciliationCheckedAt`, `reconciliationError`, `matchedBy`.
  - `swapOrdersQuerySchema` gains an optional `reconciliationState`.
  - `swapResolveRequestSchema` discriminated union.
  - DB tables `swap_order_evidence`, `swap_accounting_repairs`, `indexed_transactions`; new columns on `swap_orders` and `watched_addresses`.
  - Env keys `SWAP_RECONCILER_ENABLED`, `SWAP_RECONCILER_DRY_RUN`, `SWAP_REPAIR_ENABLED`, `SWAP_RECONCILER_INTERVAL_SECONDS`, `SWAP_RECONCILER_STALE_SECONDS_BSC`, `SWAP_RECONCILER_STALE_SECONDS_ETH`, `SWAP_RECONCILER_NOT_FOUND_SECONDS_BSC`, `SWAP_RECONCILER_NOT_FOUND_SECONDS_ETH`, `RECONCILIATION_REORG_REWIND_BLOCKS`, `BSC_LOGS_RPC_URL`, `ETHEREUM_LOGS_RPC_URL`.

- [ ] **Step 1: Write the failing contract test**

```ts
// packages/contracts/src/swap.spec.ts
import { describe, expect, it } from 'vitest';
import { swapReconciliationStateSchema, swapResolveRequestSchema } from './swap';

describe('swap reconciliation contracts', () => {
  it('accepts every reconciliation state', () => {
    for (const state of [
      'PENDING',
      'MATCHED',
      'ACCOUNTING',
      'DONE',
      'NOT_FOUND',
      'CHAIN_UNKNOWN',
      'REPAIRING',
      'ACTION_REQUIRED',
      'MANUALLY_SETTLED',
      'LEGACY',
      'FAILED',
    ]) {
      expect(swapReconciliationStateSchema.parse(state)).toBe(state);
    }
  });

  it('parses the three resolve actions', () => {
    expect(swapResolveRequestSchema.parse({ action: 'reject' })).toEqual({ action: 'reject' });
    expect(
      swapResolveRequestSchema.parse({
        action: 'confirm',
        txHash: `0x${'a'.repeat(64)}`,
      }).action,
    ).toBe('confirm');
    expect(
      swapResolveRequestSchema.parse({
        action: 'manual',
        transactionId: '00000000-0000-4000-8000-000000000001',
      }).action,
    ).toBe('manual');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/contracts exec vitest run src/swap.spec.ts`
Expected: FAIL because `swapReconciliationStateSchema` is not exported.

- [ ] **Step 3: Implement the schema, migration and config**

Migration `0063_swap_reconciler.sql` must be additive:

```sql
ALTER TABLE swap_orders ADD COLUMN built_block_number integer;
ALTER TABLE swap_orders ADD COLUMN reconciliation_state text NOT NULL DEFAULT 'LEGACY';
ALTER TABLE swap_orders ADD COLUMN reconciliation_checked_at timestamptz;
ALTER TABLE swap_orders ADD COLUMN reconciliation_error text;
ALTER TABLE swap_orders ADD COLUMN matched_by text;
ALTER TABLE swap_orders ADD COLUMN reconciliation_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE swap_orders ADD COLUMN manually_settled_at timestamptz;
ALTER TABLE swap_orders ADD COLUMN manual_transaction_id uuid REFERENCES transactions(id) ON DELETE SET NULL;
ALTER TABLE swap_orders ALTER COLUMN reconciliation_state SET DEFAULT 'PENDING';

CREATE TABLE swap_order_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES swap_orders(id) ON DELETE CASCADE,
  tx_hash text NOT NULL,
  transfer_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  match_type text NOT NULL,
  confidence numeric(5, 2),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, tx_hash)
);
CREATE INDEX swap_order_evidence_order_idx ON swap_order_evidence (order_id);

CREATE TABLE swap_accounting_repairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES swap_orders(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PENDING',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  last_attempt_at timestamptz,
  blocked_by_order_id uuid REFERENCES swap_orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX swap_accounting_repairs_due_idx ON swap_accounting_repairs (status, next_attempt_at);

CREATE TABLE indexed_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chain text NOT NULL,
  tx_hash text NOT NULL,
  block_number integer NOT NULL,
  block_hash text,
  from_address text NOT NULL,
  to_address text,
  value numeric(78, 0) NOT NULL DEFAULT 0,
  input text,
  status boolean,
  gas_used numeric(78, 0),
  effective_gas_price numeric(78, 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chain, tx_hash)
);
CREATE INDEX indexed_transactions_chain_block_idx ON indexed_transactions (chain, block_number);
CREATE INDEX indexed_transactions_from_idx ON indexed_transactions (chain, from_address);

ALTER TABLE watched_addresses ADD COLUMN last_indexed_at timestamptz;
ALTER TABLE watched_addresses ADD COLUMN last_indexed_block_hash text;
ALTER TABLE watched_addresses ADD COLUMN last_index_error text;
```

Add the matching Drizzle table definitions and inferred types. Add the journal entry with `idx: 63`, a fresh `when` timestamp and tag `0063_swap_reconciler`. Add the contract enum/fields and the env keys with safe defaults (`false`, 5 s, 300/900 s stale, 600/1800 s not-found).

- [ ] **Step 4: Run the contract test and the migration**

Run: `npx pnpm@10.20.0 --filter @nexter/contracts exec vitest run src/swap.spec.ts`
Expected: PASS.
Run: `DATABASE_URL="postgres://postgres@127.0.0.1:55573/nexter_test" npx pnpm@10.20.0 db:migrate`
Expected: `Migrations applied`.

- [ ] **Step 5: Commit**

```bash
git add packages/db/drizzle/0063_swap_reconciler.sql packages/db/drizzle/meta/_journal.json \
  packages/db/src/schema/index.ts packages/contracts/src/swap.ts packages/contracts/src/swap.spec.ts \
  apps/api/src/shared/config/env.ts
git commit -m "feat: add swap reconciler schema and contracts"
```

---

### Task 2: Watch the order wallet and record its build block

**Files:**

- Create: `apps/api/src/modules/reconciliation/watched-addresses.service.ts`
- Modify: `apps/api/src/modules/reconciliation/reconciliation.module.ts`
- Modify: `apps/api/src/modules/swap/swap.module.ts`
- Modify: `apps/api/src/modules/swap/swap.service.ts` (`build`)
- Test: `apps/api/test/swap.e2e.spec.ts`

**Interfaces:**

- Consumes: `WatchedAddressesService.ensure(userId, chain, address, label?)`.
- Produces: build stores `swap_orders.built_block_number`; every built wallet is present and enabled in `watched_addresses`.

- [ ] **Step 1: Write the failing e2e test**

Add to `apps/api/test/swap.e2e.spec.ts`:

```ts
it('watches the build wallet and stores the built block', async () => {
  const agent = request.agent(app.getHttpServer());
  const owner = await setupOwner(agent);
  // ... create the order exactly like the existing quote/build helper ...
  const built = await buildOrder(agent, owner);
  expect(built.body.builtBlockNumber).toEqual(expect.any(Number));
  const watched = await db.execute(sql`
    select enabled from watched_addresses
    where user_id = ${owner.userId}
      and chain = 'bsc'
      and address = ${built.body.walletAddress.toLowerCase()}
  `);
  expect(watched.rows).toHaveLength(1);
  expect(watched.rows[0].enabled).toBe(true);
});
```

Use the existing `setupOwner`, `wallet` and quote/build helpers rather than inventing a second setup.

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap.e2e.spec.ts -t "watches the build wallet"`
Expected: FAIL because `builtBlockNumber` is missing and no watch row exists.

- [ ] **Step 3: Implement the watch service and build changes**

`WatchedAddressesService.ensure` inserts/upserts on `(userId, chain, address)`, sets `enabled: true`, and writes an audit entry `reconciliation.address_upserted` only when a row was created or changed. Export the service from `ReconciliationModule`; import `ReconciliationModule` in `SwapModule` and inject `WatchedAddressesService` into `SwapService`.

In `SwapService.build`, after the wallet is normalized and before the order update:

```ts
const builtBlockNumber = await this.rpc.getBlockNumber(order.chain);
if (builtBlockNumber === null) {
  await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
  throw new ServiceUnavailableException({
    code: 'SWAP_PROVIDER_UNAVAILABLE',
    message: 'RPC is unavailable',
  });
}
await this.watched.ensure(userId, order.chain, wallet, 'KyberSwap wallet');
```

Store `builtBlockNumber` in the same update that stores `builtAt`.

- [ ] **Step 4: Run the test to verify it passes**

Run the same command.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/reconciliation/watched-addresses.service.ts \
  apps/api/src/modules/reconciliation/reconciliation.module.ts \
  apps/api/src/modules/swap/swap.module.ts apps/api/src/modules/swap/swap.service.ts \
  apps/api/test/swap.e2e.spec.ts
git commit -m "feat: watch swap wallets before signing"
```

---

### Task 3: Indexer adaptive log ranges and block-scan fallback

**Files:**

- Create: `apps/api/src/modules/reconciliation/indexer-range.ts`
- Modify: `apps/api/src/modules/reconciliation/onchain-indexer.service.ts`
- Test: `apps/api/src/modules/reconciliation/indexer-range.spec.ts`
- Test: `apps/api/test/reconciliation.e2e.spec.ts`

**Interfaces:**

- Consumes: `EvmRpcService.getLogs`, `getBlockTransactions`, `getTransactionReceipt`.
- Produces: `nextLogRange(range: number, error: unknown): number | null`; `indexed_transactions` rows; a working fallback when `eth_getLogs` is unavailable.

- [ ] **Step 1: Write the failing range test**

```ts
import { describe, expect, it } from 'vitest';
import { nextLogRange } from './indexer-range';

describe('nextLogRange', () => {
  it('halves a range on a provider range error', () => {
    expect(nextLogRange(50, new Error('limit exceeded'))).toBe(25);
    expect(nextLogRange(9, new Error('block range is too wide'))).toBe(4);
  });
  it('returns null when a single block still fails', () => {
    expect(nextLogRange(1, new Error('limit exceeded'))).toBeNull();
  });
  it('returns null for unrelated errors', () => {
    expect(nextLogRange(50, new Error('timeout'))).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/reconciliation/indexer-range.spec.ts`
Expected: FAIL because `indexer-range.ts` does not exist.

- [ ] **Step 3: Implement the range helper and fallback**

`indexer-range.ts`:

```ts
export function nextLogRange(range: number, error: unknown): number | null {
  const message = error instanceof Error ? error.message : String(error);
  if (!/limit exceeded|block range|free tier|too many|range/i.test(message)) return null;
  if (range <= 1) return null;
  return Math.max(1, Math.floor(range / 2));
}
```

In `OnchainIndexerService`:

- On bootstrap, probe `eth_getLogs` over one recent block. If it fails, log a clear warning and
  start in block-scan mode; do not leave the timer silently dead.
- Use `BSC_LOGS_RPC_URL`/`ETHEREUM_LOGS_RPC_URL` for log queries when set; fall back to the
  execution RPC and then to block scanning.
- Keep an in-memory `Map<string, number>` of effective log ranges per chain.
- `getLogsWithFallback(chain, filter)` tries `rpc.getLogs`; on a range error, calls `nextLogRange`, retries up to 5 times; if it returns null at one block, mark `last_index_error` and return `null`.
- `indexRange` first tries logs; if `null`, calls `scanBlocks`:
  - fetch full blocks with `getBlockTransactions`;
  - keep transactions where `from` or `to` is the watched address;
  - store them in `indexed_transactions`;
  - fetch receipts for txs whose `to` is an allowlisted router or whose value is non-zero;
  - parse ERC-20 `Transfer` logs and insert them with the existing `insertTransfer`.
- Add `insertTransaction` with `onConflictDoNothing` on `(chain, tx_hash)`.
- Write `last_index_error` when a range/fallback failure occurs; clear it on a successful tick.

- [ ] **Step 4: Run the tests**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/reconciliation/indexer-range.spec.ts`
Expected: PASS.
Add a DB-backed test in `apps/api/test/reconciliation.e2e.spec.ts` that mocks `getLogs` to throw `limit exceeded`, mocks `getBlockTransactions`/`getTransactionReceipt` to return one wallet transfer, runs `indexer.tick()`, and asserts `indexed_transfers` has the row and `last_index_error` is null after fallback.
Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/reconciliation.e2e.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/reconciliation/indexer-range.ts \
  apps/api/src/modules/reconciliation/indexer-range.spec.ts \
  apps/api/src/modules/reconciliation/onchain-indexer.service.ts \
  apps/api/test/reconciliation.e2e.spec.ts
git commit -m "feat: make the chain indexer provider-tolerant"
```

---

### Task 4: Indexer coverage, backfill and health

**Files:**

- Modify: `apps/api/src/modules/reconciliation/onchain-indexer.service.ts`
- Modify: `apps/api/src/modules/reconciliation/watched-addresses.service.ts`
- Modify: `apps/api/src/modules/system/system.service.ts`
- Test: `apps/api/test/reconciliation.e2e.spec.ts`

**Interfaces:**

- Consumes: `WatchedAddressesService.coverage(userId, chain, address)`.
- Produces: `IndexerCoverage { lastIndexedBlock; lastIndexedAt; lastIndexError; healthy }`; first-run start block from the oldest open order; `/system` health fields.

- [ ] **Step 1: Write the failing coverage test**

```ts
it('reports stale coverage and starts from the oldest open order', async () => {
  const order = await insertOpenSwapOrder({ builtBlockNumber: latest - 500 });
  await indexer.tick();
  const coverage = await watched.coverage(order.userId, 'bsc', order.walletAddress);
  expect(coverage.lastIndexedBlock).toBeGreaterThanOrEqual(order.builtBlockNumber);
  expect(coverage.healthy).toBe(true);
  await db.execute(
    sql`update watched_addresses set last_indexed_at = now() - interval '10 minutes'`,
  );
  expect((await watched.coverage(order.userId, 'bsc', order.walletAddress)).healthy).toBe(false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/reconciliation.e2e.spec.ts -t "coverage"`
Expected: FAIL because `coverage`/`last_indexed_at` are missing.

- [ ] **Step 3: Implement coverage and backfill**

`WatchedAddressesService.coverage` reads the watched row and returns `healthy` only when
`lastIndexedAt` is newer than `now - 2 * RECONCILIATION_INDEX_INTERVAL_SECONDS` and
`lastIndexError` is null.

`OnchainIndexerService` first-run start block:

```ts
const [oldest] = await db
  .select({ block: min(swapOrders.builtBlockNumber) })
  .from(swapOrders)
  .where(
    and(
      eq(swapOrders.userId, watch.userId),
      eq(swapOrders.chain, chain),
      isNull(swapOrders.accountingTransactionId),
      inArray(swapOrders.reconciliationState, ['PENDING', 'CHAIN_UNKNOWN', 'MATCHED']),
      isNotNull(swapOrders.builtBlockNumber),
    ),
  );
const from =
  watch.lastIndexedBlock === null
    ? Math.max(0, (oldest?.block ?? latest) - env.RECONCILIATION_LOOKBACK_BLOCKS)
    : watch.lastIndexedBlock + 1;
```

Add a public `backfill(chain, address, fromBlock, toBlock)` that reuses `indexRange`; use it
from a one-off CLI later, not on every tick. Update `last_indexed_at`, `last_indexed_block_hash`
and `last_index_error` in the same transaction that advances `lastIndexedBlock`.

Before advancing, compare the stored `last_indexed_block_hash` with the current chain hash. On a
mismatch, rewind by `RECONCILIATION_REORG_REWIND_BLOCKS` (default 10), re-index that range, and
record a `reorg_rewind` log/audit entry. Add a test that mutates the stored hash and asserts the
next tick re-indexes the rewound range.

`SystemService` adds `swapReconciler` with `indexerLagBlocks`, `unwatchedActiveWallets`,
`dueRepairs`, `oldestUnresolvedSwapAgeSeconds`.

- [ ] **Step 4: Run the test to verify it passes**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/reconciliation.e2e.spec.ts -t "coverage"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/reconciliation/onchain-indexer.service.ts \
  apps/api/src/modules/reconciliation/watched-addresses.service.ts \
  apps/api/src/modules/system/system.service.ts apps/api/test/reconciliation.e2e.spec.ts
git commit -m "feat: track indexer coverage and backfill open swaps"
```

---

### Task 5: Pure swap flow matcher

**Files:**

- Create: `apps/api/src/modules/swap/swap-match.ts`
- Test: `apps/api/src/modules/swap/swap-match.spec.ts`

**Interfaces:**

- Consumes: order fields, `indexed_transfers` rows, `indexed_transactions` rows, decoded router `Swapped` event.
- Produces:

  ```ts
  export interface MatchOrder {
    id;
    chain;
    walletAddress;
    tokenInAddress;
    tokenOutAddress;
    amountIn;
    minOut;
    builtAt;
    deadline;
  }
  export interface MatchTransfer {
    id;
    txHash;
    blockNumber;
    fromAddress;
    toAddress;
    assetAddress;
    amount;
  }
  export interface MatchTransaction {
    txHash;
    fromAddress;
    toAddress;
    blockNumber;
    value?: string;
  }
  export interface SwappedEvent {
    sender;
    srcToken;
    dstToken;
    dstReceiver;
    spentAmount;
    returnAmount;
  }
  export interface MatchEvidence {
    orderId;
    txHash;
    blockNumber;
    executedAmountIn;
    executedAmountOut;
    transferIds;
    matchType: 'token_flow' | 'native_swapped_event';
  }
  export function matchTokenFlow(order, transfers, tx): MatchEvidence | null;
  export function matchNativeOutput(order, swapped): MatchEvidence | null;
  ```

- [ ] **Step 1: Write the failing matcher tests**

Cover:

- exact token flow from the order wallet to the order wallet;
- changed calldata is irrelevant (the matcher never reads calldata);
- wrong wallet / wrong token / `returnAmount < minOut` → `null`;
- native output via `Swapped` with `dstToken` native → match;
- native input: `tx.value == order.amountIn` plus a token-out transfer → match;
- a transfer from another wallet → `null`.

```ts
it('matches a token flow even when the wallet build changed', () => {
  const evidence = matchTokenFlow(order, [spent, received], tx);
  expect(evidence).toEqual(
    expect.objectContaining({
      txHash: tx.txHash,
      executedAmountIn: order.amountIn,
      executedAmountOut: received.amount,
      matchType: 'token_flow',
    }),
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/swap/swap-match.spec.ts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the pure matcher**

Use decimal strings and exact input matching. `matchTokenFlow` requires:

- `tx.fromAddress` equals `order.walletAddress`;
- one `Transfer` with `fromAddress == wallet`, `assetAddress == tokenInAddress`, `amount == order.amountIn`
  (when `tokenInAddress` is the native sentinel, require `tx.value == order.amountIn` instead);
- one `Transfer` with `toAddress == wallet`, `assetAddress == tokenOutAddress`, `amount >= order.minOut`;
- both in the same `txHash`.

`matchNativeOutput` requires the `Swapped` event's `sender`/`dstReceiver` equal the wallet,
`srcToken` equals `tokenInAddress`, `spentAmount == order.amountIn`, `returnAmount >= minOut`,
and the native output sentinel. Return the actual amounts.

Do not read `calldata`, `routerAddress` or `transactionValue` in these functions.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/swap/swap-match.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/swap/swap-match.ts apps/api/src/modules/swap/swap-match.spec.ts
git commit -m "feat: add token-flow swap matcher"
```

---

### Task 6: Reconciler service and evidence confirmation

**Files:**

- Modify: `apps/api/src/modules/swap/swap-tracking.service.ts` (make `account` available as `accountConfirmedOrder`; add `confirmFromEvidence`)
- Create: `apps/api/src/modules/swap/swap-reconciler.service.ts`
- Modify: `apps/api/src/modules/swap/swap.module.ts`
- Test: `apps/api/test/swap-reconciler.e2e.spec.ts`

**Interfaces:**

- Consumes: `matchTokenFlow`/`matchNativeOutput`, `WatchedAddressesService.coverage`, `SwapTrackingService.confirmFromEvidence`.
- Produces: `SwapReconcilerService.tick()` and `recheck(orderId)`; `confirmFromEvidence(orderId, evidence): Promise<SwapOrder | null>`.

- [ ] **Step 1: Write the failing e2e test**

```ts
it('confirms and accounts a landed swap that the old tracker marked failed', async () => {
  const order = await insertFailedSwapOrder({ builtBlockNumber: latest - 20 });
  await insertIndexedTransferPair(order, { txHash: landedHash, blockNumber: latest - 5 });
  await reconciler.tick();
  const row = await getSwapOrder(order.id);
  expect(row.status).toBe('CONFIRMED');
  expect(row.txHash).toBe(landedHash);
  expect(row.accountingTransactionId).not.toBeNull();
  await reconciler.tick();
  expect(await countLedgerTransactionsForHash(landedHash)).toBe(1);
});
```

Also add:

- `LEGACY` order is skipped;
- pending wallet nonce and stale coverage produce `CHAIN_UNKNOWN`, not `NOT_FOUND`;
- `REPLACED` and stale `SUBMITTED`/`PENDING` orders are candidates;
- a transaction to an unknown router produces `ACTION_REQUIRED`, not accounting;
- a late match inside the 24 h observation window transitions `NOT_FOUND` to `CONFIRMED`;
- a reorg after accounting produces `ACTION_REQUIRED` with no automatic reversal.

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts`
Expected: FAIL because the service does not exist.

- [ ] **Step 3: Implement the confirmation path and service**

In `SwapTrackingService`:

- `async accountConfirmedOrder(orderId: string): Promise<void>` loads the order and calls the existing private `account(order)`.
- `async confirmFromEvidence(orderId: string, evidence: MatchEvidence): Promise<SwapOrder | null>` (import the type from `swap-match.ts`):
  - fetch the receipt and assert success + confirmations;
  - compute gas from the receipt and order gas quote;
  - atomically update the order only if `accountingTransactionId IS NULL` and status is one of
    `AWAITING_SIGNATURE`, `CANCELLED`, `FAILED`, `REPLACED`, `SUBMITTED`, `PENDING`;
  - set `status='CONFIRMED'`, `tx_hash`, `block_number`, `confirmed_at`,
    `executed_amount_in/out`, `network_fee_wei/usd`, `errors=[]`,
    `reconciliation_state='ACCOUNTING'`, `matched_by='watcher'`;
  - insert `swap_order_evidence`, `swap_events` (`confirmed`, `source: intent_reconciler`),
    audit `swap.order_reconciled`;
  - call `accountConfirmedOrder` immediately.

`SwapReconcilerService`:

- `onApplicationBootstrap` starts a 5 s timer with advisory lock `nexter:swap-reconciler`; skip when `SWAP_RECONCILER_ENABLED` is false.
- `tick()` selects orders with `accounting_transaction_id IS NULL`,
  `reconciliation_state IN ('PENDING','CHAIN_UNKNOWN','MATCHED')` or status in the candidate
  set; excludes `LEGACY`, `MANUALLY_SETTLED`, `DONE`, `ACTION_REQUIRED`. `SUBMITTED`/`PENDING`
  are candidates only after the per-chain stale window; a healthy receipt keeps the existing
  tracker in charge.
- Loads `indexed_transfers` for each order's wallet/token pair in the order window; groups by
  `tx_hash`; calls the pure matcher; if found, checks `tx.to` against the router allowlist
  before `confirmFromEvidence`. An unknown router is `ACTION_REQUIRED`.
- If one tx matches multiple orders, pick the exact input amount and closest `builtAt`; if
  still tied, mark all candidates `ACTION_REQUIRED`. If one order matches multiple confirmed
  txs, mark it `ACTION_REQUIRED` and notify; never guess.
- On no match: if coverage is unhealthy or the wallet has a pending nonce, set
  `CHAIN_UNKNOWN`; else before the not-found window set `PENDING`; after it set `NOT_FOUND`
  and notify.
- After `NOT_FOUND`, keep rechecking for 24 h; a late match transitions to `CONFIRMED`
  and accounts.
- If an accounted order's `block_hash` is no longer canonical, set `ACTION_REQUIRED` with a
  `reorg` event; never auto-reverse the ledger.
- `dryRun` logs matches and does not mutate.

- [ ] **Step 4: Run the test to verify it passes**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts`
Expected: PASS, including the `CHAIN_UNKNOWN` and `LEGACY` cases.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/swap/swap-tracking.service.ts \
  apps/api/src/modules/swap/swap-reconciler.service.ts \
  apps/api/src/modules/swap/swap.module.ts apps/api/test/swap-reconciler.e2e.spec.ts
git commit -m "feat: reconcile swaps from on-chain evidence"
```

---

### Task 7: Accounting repair queue

**Files:**

- Create: `apps/api/src/modules/swap/swap-accounting-repair.service.ts`
- Modify: `apps/api/src/modules/swap/swap.module.ts`
- Test: `apps/api/test/swap-reconciler.e2e.spec.ts`

**Interfaces:**

- Consumes: `accountConfirmedOrder`, `LedgerService.createManual`, `indexed_transfers`.
- Produces: `enqueue(orderId, errorCode, blockedByOrderId?)`, `tick()`; repair rows with backoff; automatic cash-equivalent deposits.

- [ ] **Step 1: Write the failing repair test**

```ts
it('repairs a negative USDC balance from a missing on-chain inflow', async () => {
  const order = await insertConfirmedUnaccountedOrder({
    error: 'SWAP_ACCOUNTING_NEGATIVE_BALANCE',
  });
  await insertIndexedUsdcInflow(order.walletAddress, '63.979386024386490174', latest - 10);
  await repairs.tick();
  expect(await getSwapOrder(order.id)).toMatchObject({
    accountingTransactionId: expect.any(String),
    reconciliationState: 'DONE',
  });
});
```

Also test non-cash inflow → `ACTION_REQUIRED`, and a blocked order re-opens when its blocker
becomes `DONE`.

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "repairs a negative"`
Expected: FAIL because the repair service does not exist.

- [ ] **Step 3: Implement the queue and repair policy**

- `tick()` with advisory lock `nexter:swap-accounting-repair`; select due rows; call `repair`.
- On `accountConfirmedOrder` failure, read `swap_orders.errors` and create/update a repair row.
- `NEGATIVE_BALANCE`: find an unaccounted inbound `indexed_transfers` row for the input asset
  before the order block. If cash equivalent, create an audited `deposit` transaction with
  `source: onchain_reconciler`, then retry. If non-cash or no quote, set `ACTION_REQUIRED`.
- If blocked by another order, store `blocked_by_order_id`; when the blocker reaches `DONE`,
  reset dependents to `PENDING` with `attempts=0`.
- Backoff exactly as the spec (1 s … 6 h, max 12 attempts), then `ACTION_REQUIRED`.
- On success set `reconciliation_state='DONE'` and write a notification.

- [ ] **Step 4: Run the test to verify it passes**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "repairs a negative"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/swap/swap-accounting-repair.service.ts \
  apps/api/src/modules/swap/swap.module.ts apps/api/test/swap-reconciler.e2e.spec.ts
git commit -m "feat: repair swap accounting automatically"
```

---

### Task 8: `ACTION_REQUIRED` resolve API and manual guard

**Files:**

- Modify: `packages/contracts/src/swap.ts`
- Modify: `apps/api/src/modules/swap/swap.controller.ts`
- Modify: `apps/api/src/modules/swap/swap-reconciler.service.ts` or `swap.service.ts`
- Test: `apps/api/test/swap-reconciler.e2e.spec.ts`

**Interfaces:**

- Consumes: `swapResolveRequestSchema`.
- Produces: `POST /swap/orders/:id/resolve` with `confirm`/`reject`/`manual`; `MANUALLY_SETTLED` excludes the order from auto-accounting.

- [ ] **Step 1: Write the failing API test**

```ts
it('resolves an action-required order without double posting', async () => {
  const order = await insertActionRequiredOrder({});
  await agent
    .post(`/api/v1/swap/orders/${order.id}/resolve`)
    .set('x-csrf-token', owner.csrf)
    .send({ action: 'reject' })
    .expect(200);
  expect((await getSwapOrder(order.id)).reconciliationState).toBe('FAILED');
  await reconciler.tick();
  expect(await countLedgerTransactionsForOrder(order.id)).toBe(0);
});
```

Add a `manual` case that links a transaction and asserts the reconciler skips it.

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "resolves an action-required"`
Expected: FAIL because the route is missing.

- [ ] **Step 3: Implement the endpoint and guard**

- Add `resolve` to `SwapController` with `@Post('orders/:id/resolve')`.
- `confirm` calls `confirmFromEvidence` with the supplied candidate hash; `reject` sets
  `status='FAILED'`, `reconciliation_state='FAILED'`; `manual` sets
  `reconciliation_state='MANUALLY_SETTLED'`, `manual_transaction_id`, `manually_settled_at`.
- All actions are owner-scoped, audited, and reject orders not in `ACTION_REQUIRED`.
- The reconciler and repair worker exclude `MANUALLY_SETTLED`.

- [ ] **Step 4: Run the test to verify it passes**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "resolves an action-required"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/swap.ts apps/api/src/modules/swap/swap.controller.ts \
  apps/api/src/modules/swap/swap-reconciler.service.ts apps/api/test/swap-reconciler.e2e.spec.ts
git commit -m "feat: add swap action-required resolution"
```

---

### Task 9: Notifications and API status surfaces

**Files:**

- Modify: `apps/api/src/modules/notifications/notifications.service.ts` (`createOnce`)
- Modify: `apps/api/src/modules/swap/swap-reconciler.service.ts`
- Modify: `apps/api/src/modules/swap/swap-accounting-repair.service.ts`
- Modify: `apps/api/src/modules/swap/swap.service.ts` (`detail`/`summary`)
- Test: `apps/api/test/swap-reconciler.e2e.spec.ts`

**Interfaces:**

- Consumes: `NotificationsService.createOnce({ userId, type, title, body, href, payload })`.
- Produces: order detail includes the reconciliation fields; notifications for `accounted`, `failed`, `not_found`, `action_required`.

- [ ] **Step 1: Write the failing test**

```ts
it('creates one accounted notification and exposes the status', async () => {
  const order = await insertFailedSwapOrder({});
  await insertIndexedTransferPair(order, { txHash: landedHash, blockNumber: latest - 5 });
  await reconciler.tick();
  const detail = await agent.get(`/api/v1/swap/orders/${order.id}`).expect(200);
  expect(detail.body.reconciliationState).toBe('DONE');
  const notifications = await db.execute(sql`
    select type from notifications where user_id = ${order.userId}
  `);
  expect(notifications.rows.filter((row) => row.type === 'swap.accounted')).toHaveLength(1);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "creates one accounted"`
Expected: FAIL because `detail` lacks the fields and no notification exists.

- [ ] **Step 3: Implement notifications and detail mapping**

- Add `createOnce` to `NotificationsService`: query for an existing row with the same
  `userId`, `type` and `payload->>'key'`; insert only when absent.
- Emit `swap.accounted`, `swap.failed`, `swap.not_found`, `swap.action_required` with a stable
  `payload.key` (order id + state).
- `SwapService.detail`/`summary` map `reconciliationState`, `reconciliationCheckedAt`,
  `reconciliationError`, `matchedBy`.
- `SwapController` list query accepts `reconciliationState`.

- [ ] **Step 4: Run the test to verify it passes**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "creates one accounted"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/notifications/notifications.service.ts \
  apps/api/src/modules/swap/swap-reconciler.service.ts \
  apps/api/src/modules/swap/swap-accounting-repair.service.ts \
  apps/api/src/modules/swap/swap.service.ts apps/api/test/swap-reconciler.e2e.spec.ts
git commit -m "feat: surface swap reconciliation status and notifications"
```

---

### Task 10: Web state machine and drawer without hash input

**Files:**

- Modify: `apps/web/src/features/trade/swap-order-state.ts`
- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`
- Modify: `apps/web/src/features/trade/swap-order-state.test.ts`
- Modify: `apps/e2e/tests/swap.spec.ts`

**Interfaces:**

- Consumes: order fields from Task 9.
- Produces: phases `waiting_network`, `confirming`, `accounting`, `success`, `not_found`, `action_required`; no manual hash UI.

- [ ] **Step 1: Write the failing state test**

```ts
it('maps CHAIN_UNKNOWN to a waiting phase and NOT_FOUND to a retry phase', () => {
  expect(
    nextPhaseFromOrder('waiting_network', {
      status: 'AWAITING_SIGNATURE',
      reconciliationState: 'CHAIN_UNKNOWN',
      accountingTransactionId: null,
    }),
  ).toBe('waiting_network');
  expect(
    nextPhaseFromOrder('confirming', {
      status: 'AWAITING_SIGNATURE',
      reconciliationState: 'NOT_FOUND',
      accountingTransactionId: null,
    }),
  ).toBe('not_found');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/trade/swap-order-state.test.ts`
Expected: FAIL because the new states/phases are not handled.

- [ ] **Step 3: Implement the state machine and UI**

- Add the new phases and map `reconciliationState`:
  - `CHAIN_UNKNOWN`/`PENDING` → `waiting_network`;
  - `MATCHED`/`ACCOUNTING` → `accounting`;
  - `DONE` → `success`;
  - `NOT_FOUND` → `not_found`;
  - `ACTION_REQUIRED`/`REPAIRING` → `action_required`.
- Remove `manualHash`, `manualHashError`, `applyManualHash`, the hash input block and the
  "Привязать хеш"/"Учесть хеш" strings from `token-trade-drawer.tsx`.
- Keep the auto `recoverOnChain` polling; when the wallet stalls, show
  "Кошелёк не ответил. Проверяем сеть автоматически — можно закрыть окно."
- Poll every 2 s while the order is not `DONE`/`NOT_FOUND`/`ACTION_REQUIRED`.
- Update `apps/e2e/tests/swap.spec.ts` to assert there is no hash input and the new waiting copy
  is visible.

- [ ] **Step 4: Run the tests**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/trade/swap-order-state.test.ts`
Expected: PASS.
Run the web e2e swap spec with the repo's Playwright setup.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/swap-order-state.ts \
  apps/web/src/features/trade/swap-order-state.test.ts \
  apps/web/src/features/trade/token-trade-drawer.tsx apps/e2e/tests/swap.spec.ts
git commit -m "feat: remove manual swap hash handling from the drawer"
```

---

### Task 11: Processing and review panels

**Files:**

- Modify: `apps/web/src/features/trade/swap-recovery-panel.tsx` (read-only processing list)
- Create: `apps/web/src/features/trade/swap-review-panel.tsx`
- Modify: `apps/web/src/features/portfolio/portfolio-page.tsx`
- Modify: `apps/web/src/lib/api.ts`
- Test: `apps/e2e/tests/swap.spec.ts`

**Interfaces:**

- Consumes: `GET /swap/orders?reconciliationState=ACTION_REQUIRED`, `POST /swap/orders/:id/resolve`.
- Produces: no hash input anywhere in the normal UI; a minimal review panel with
  `Подтвердить`/`Отклонить`/`Учесть вручную`.
- `fetchSwapOrders` accepts the new `reconciliationState` filter; add `resolveSwapOrder`.

- [ ] **Step 1: Write the failing e2e test**

```ts
test('shows processing status without a hash field', async ({ page }) => {
  await page.goto('/portfolio');
  await expect(page.getByText('Операции в обработке')).toBeVisible();
  await expect(page.getByPlaceholder('0x…')).toHaveCount(0);
});
```

Add a review-panel test that seeds an `ACTION_REQUIRED` order and clicks `Отклонить`.

- [ ] **Step 2: Run the test to verify it fails**

Run the web e2e swap spec.
Expected: FAIL because the old recovery panel still has the hash field.

- [ ] **Step 3: Implement the panels**

- `swap-recovery-panel.tsx` lists orders with `PENDING`/`CHAIN_UNKNOWN`/`NOT_FOUND`/
  `ACTION_REQUIRED` and displays the human status; remove `Input`, `submitSwap`,
  `isTransactionHash` and the hash copy.
- `swap-review-panel.tsx` lists `ACTION_REQUIRED` orders with candidate tx hashes and the three
  actions; calls `resolveSwapOrder`.
- Add `resolveSwapOrder` to `apps/web/src/lib/api.ts`.
- Keep `SwapRecoveryPanel` on the portfolio page; add the review panel next to it.

- [ ] **Step 4: Run the test to verify it passes**

Run the web e2e swap spec.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/swap-recovery-panel.tsx \
  apps/web/src/features/trade/swap-review-panel.tsx \
  apps/web/src/features/portfolio/portfolio-page.tsx apps/web/src/lib/api.ts \
  apps/e2e/tests/swap.spec.ts
git commit -m "feat: replace swap hash recovery with processing status"
```

---

### Task 12: System health, feature flags, docs and rollout

**Files:**

- Modify: `apps/api/src/modules/system/system.service.ts`
- Modify: `packages/contracts/src/system.ts`
- Modify: `apps/web/src/features/settings/system-status-page.tsx` (or the existing system-status view)
- Modify: `apps/api/src/shared/config/env.ts`
- Create: `docs/adr/0101-swap-intent-reconciler.md`
- Create: `docs/runbooks/swap-reconciler.md`
- Modify: `docs/project/api.md`, `docs/project/architecture.md`, `AGENTS.md`
- Test: `apps/api/test/swap-reconciler.e2e.spec.ts` (health test)

**Interfaces:**

- Consumes: all prior tasks.
- Produces: `/system` health fields; documented flags/rollout/rollback; final verification.

- [ ] **Step 1: Write the failing health test**

```ts
it('reports indexer lag, due repairs and unwatched active wallets', async () => {
  const system = await agent.get('/api/v1/settings/system-status').expect(200);
  expect(system.body.indexer).toEqual(expect.any(Array));
  expect(system.body.swapReconciler).toMatchObject({
    dueRepairs: expect.any(Number),
    unwatchedActiveWallets: expect.any(Number),
    oldestUnresolvedSwapAgeSeconds: expect.any(Number),
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run with the DB test env:
`npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/swap-reconciler.e2e.spec.ts -t "reports indexer lag"`
Expected: FAIL because `swapReconciler` is missing.

- [ ] **Step 3: Implement health, flags and docs**

- Add `swapReconciler` to `SystemService` with indexer lag, due repair count, unwatched active
  wallets and oldest unresolved swap age.
- Ensure the three flags default off and are documented.
- Write ADR 0101 (decision and evidence), the runbook (enable/disable, backfill, inspect
  repairs, rollback), API/architecture notes and the AGENTS.md state entry.
- Run the full verification:
  - `npx pnpm@10.20.0 format:check`
  - `npx pnpm@10.20.0 lint`
  - `npx pnpm@10.20.0 typecheck`
  - `npx pnpm@10.20.0 test`
  - `npx pnpm@10.20.0 build`
  - DB-backed API e2e for swap/reconciliation.
  - Web e2e swap spec.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/system/system.service.ts apps/api/src/shared/config/env.ts \
  docs/adr/0101-swap-intent-reconciler.md docs/runbooks/swap-reconciler.md \
  docs/project/api.md docs/project/architecture.md AGENTS.md \
  apps/api/test/swap-reconciler.e2e.spec.ts
git commit -m "docs: add swap reconciler rollout and health"
```

---

## Execution notes

- Phase order: Task 1–4 (data foundation), Task 5–6 (matcher/accounting), Task 7–8 (repair/review), Task 9–11 (API/UI), Task 12 (health/docs).
- Keep `SWAP_RECONCILER_ENABLED=false` until Task 6 tests pass; keep `SWAP_RECONCILER_DRY_RUN=true` for the first production deploy.
- Take an encrypted backup before the production migration and record its SHA-256 values.
- Do not opt in `LEGACY` orders, including `fa105e26…`, without explicit owner approval.
- If the BSC logs provider remains unavailable, the block-scan fallback is the supported path; do not block the release on a new vendor.
