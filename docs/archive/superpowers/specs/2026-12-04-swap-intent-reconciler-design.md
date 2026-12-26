> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Swap execution and accounting reconciler

- Status: design for approval
- Date: 2026-12-04
- Scope: BSC first, Ethereum second
- Related: ADR 0093 (wallet recovery), ADR 0099 (swap-close P&L), ADR 0100 (failed-swap reconciliation)

## 1. Intent

The owner should be able to enter an amount, approve the swap in the wallet, and receive a
clear result without ever handling a transaction hash. A lost WalletConnect response, a
wallet-modified build, an RPC outage or an accounting error must not leave a landed swap
outside the ledger.

The current flow depends on the wallet returning the transaction hash. When that response is
lost, the server has nothing to track. The fix is not a better wallet prompt; it is a
server-side chain watcher that recognises the swap by the token movements and drives the
order to confirmation and accounting on its own.

## 2. Goals

1. Never require the user to paste, copy or search for a transaction hash in the normal flow.
2. Recover a landed swap even when:
   - the wallet response never arrives, arrives late, or arrives after a retry;
   - the wallet signs a different calldata than the one stored on the order;
   - the wallet uses a replacement transaction or a different allowed router;
   - the browser or drawer is closed after the wallet broadcast.
3. Show a fast, human result: `подтверждение → в сети → учтено`, or `не найдено / не исполнено`
   with a clear statement that funds were not moved.
4. Account a confirmed swap automatically; if accounting fails, repair known causes
   automatically and surface only the cases that truly need review.
5. Keep the ledger append-only, audited and idempotent.
6. Keep the security model: non-custodial wallet, allowlist, TOTP above $500, kill switch.

## 3. Non-goals

- No server-side private keys, signing or custody.
- No new swap provider, chain or real-money path.
- No removal of TOTP, wallet/router allowlists or the kill switch.
- No automatic invention of cost basis, lots or tax treatment.
- No full historical chain archive; only the window needed for open/recent orders plus a
  bounded backfill.
- No changes to sandbox, robots, finance or vault.

## 4. Anti-goals

- A watcher that silently confirms a transaction that did not actually move the expected
  tokens.
- A repair loop that posts the same swap twice.
- A UI that hides a real failure behind an endless "подтверждается".
- A background worker that weakens the existing execution gates.

## 5. Current flow and failure points

### 5.1 Flow

```text
quote -> build -> wallet approval/signature -> broadcast -> hash -> tracker -> confirm -> account -> UI
```

### 5.2 Failure points

| Stage                    | Current behaviour                                                                                                             | Consequence                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Wallet response          | `trackWalletRequest` waits 45 s, then the drawer shows a manual hash form                                                     | The user must diagnose and paste `0x…`                     |
| Hash discovery           | `recoverOrder` only accepts `AWAITING_SIGNATURE`/`CANCELLED` without a hash, scans 240 blocks and requires exact calldata     | A late or changed build is not found                       |
| Transaction verification | `verifyTransaction` requires exact calldata, router and value; a mismatch marks the order `FAILED` before the receipt is read | A successful swap can be marked failed and never accounted |
| Failed order retry       | The tracker only scans `SUBMITTED`/`PENDING` and `CONFIRMED` without accounting                                               | `FAILED` is terminal; no automatic repair                  |
| Accounting               | `safeAccount` logs errors; retries after 60 s; no notification                                                                | `CONFIRMED` without accounting can hang the UI             |
| Balance guard            | `assertNonNegative` blocks a spend when a prior inflow is missing from the ledger                                             | A completed buy is rejected                                |
| UI                       | Recovery panel asks for a hash; drawer has a manual hash input                                                                | The owner is exposed to technical failure handling         |
| Chain indexing           | The existing `OnchainIndexerService` is running but not indexing                                                              | No independent evidence source                             |

### 5.3 The existing indexer is not actually working

Production logs from the current deployment show:

```text
Indexer failed for bsc 0x3092…: limit exceeded
Indexer failed for ethereum 0x3092…: Under the Free tier plan, you can make eth_getLogs
requests with up to a 10 block range.
```

A direct probe of the configured endpoints confirmed:

- BSC: `eth_getLogs` fails with `limit exceeded` even for one block, with and without token
  filters. The current BSC endpoint cannot be used for log indexing.
- Ethereum: a 9-block range works; 10+ blocks fails on the free tier.

`indexed_transfers` is empty and both `watched_addresses.last_indexed_block` values are null.
The existing indexer is the right foundation, but it is dead until the provider/range strategy
is fixed. This is part of the project, not an assumption.

### 5.4 What is already good and stays

- Non-custodial wallet flow and the existing allowlists.
- `swap_orders` persists the quote, build, wallet, router, calldata and deadline.
- Transaction-hash idempotency and the append-only ledger.
- The fast WalletConnect recovery already deployed (`2 s`/`4 s` polling, 45 s stall).
- Existing audit and order-event timeline.
- Existing `OnchainIndexerService`, `indexed_transfers`, `watched_addresses` and system
  indexer status page.

## 6. Approaches considered

### A. Point hardening

Add token-flow verification, re-check `FAILED` orders, remove hash inputs and notify on
accounting errors. No new infrastructure.

- Pros: small, fast, fixes the observed incident class.
- Cons: still needs a transaction hash or a short block scan; does not cover a wallet that
  never returns a hash and uses a changed calldata; no independent evidence source.

### B. Server-side intent reconciler (chosen)

Fix and extend the chain indexer, add a swap-intent matcher that recognises the swap by token
movements, confirm and account automatically, add an accounting repair queue, and remove hash
handling from the UI.

- Pros: removes the dependency on the wallet response; covers changed calldata, late hashes,
  closed tabs and failed transactions; gives one place for automatic repair.
- Cons: new worker/indexer, RPC provider, more tests and operational care.

### C. Hosted indexer/webhook

Use BscScan/Etherscan/Alchemy webhooks or a hosted indexer to notify wallet transfers.

- Pros: less indexing code.
- Cons: vendor dependency, rate limits, cost, privacy and latency; the matching/repair logic
  is still needed. Useful as a fallback, not the primary design.

**Decision: B.** A is a useful first slice inside B; C can be a fallback provider later.

## 7. Target architecture

```text
wallet signature
      |
      v
swap order (server, persisted)  <---- existing quote/build/step-up
      |
      |  hash fast path (optional)
      v
swap tracker (existing) ----+
                            |
chain indexer (fixed) ------+--> swap intent reconciler --> confirm + account --> notifications
      |                                   |
      |                                   +--> accounting repair queue
      v
indexed_transfers / indexed_transactions
```

The wallet hash remains a fast path. It is no longer the only path.

### 7.1 Components

1. **Chain indexer** (extend `OnchainIndexerService`):
   - watches the owner's `watched_addresses`;
   - indexes ERC-20 `Transfer` logs and native transfers;
   - indexes wallet transactions (for failed-transaction detection);
   - advances `last_indexed_block`, handles RPC ranges and reorg rewind;
   - runs every 5 s on BSC and Ethereum.

2. **Swap intent reconciler** (new `SwapReconcilerService` in `SwapModule`):
   - selects open/recoverable swap orders;
   - matches `indexed_transfers`/`indexed_transactions` to an order by token flow;
   - atomically confirms the order with the matched transaction;
   - calls the existing accounting path.

3. **Accounting repair** (new `SwapAccountingRepairService`):
   - owns retries after `account()` failures;
   - resolves missing inflows and transient RPC errors;
   - escalates only permanent cases.

4. **Status and notifications**:
   - new reconciliation fields on the order contract;
   - in-app notifications for accounted, failed, not-found and action-required;
   - no hash input in the normal UI.

5. **Provider/health gate**:
   - startup probe for `eth_getLogs`;
   - adaptive block ranges;
   - clear warning and fallback if the provider cannot serve logs.

## 8. Chain indexer

### 8.1 Provider prerequisite

The current BSC endpoint does not support `eth_getLogs`. Before the reconciler can be relied
on, production needs a BSC RPC provider that supports log queries (QuickNode, Ankr, GetBlock,
Chainstack or equivalent). The existing `BSC_RPC_URL` can remain the execution RPC; add an
optional `BSC_LOGS_RPC_URL` and `ETHEREUM_LOGS_RPC_URL` for indexing.

- If a logs URL is configured, use it for `eth_getLogs` and keep the execution RPC for
  builds/simulation.
- If no logs URL is configured, fall back to block scanning:
  - fetch full blocks in the window;
  - keep transactions where `from` or `to` is a watched address;
  - fetch receipts for candidate swap transactions and parse their `Transfer` logs.
- The fallback is slower but keeps the feature working on providers without logs.

The startup probe runs one `eth_getLogs` over one block. A failure logs a clear warning and
selects the block-scan fallback; it must not silently leave the indexer dead.

### 8.2 Adaptive ranges

- BSC: start with 50 blocks per tick when logs work; halve on `limit exceeded`/range errors.
- Ethereum: start with 9 blocks per tick (the current free-tier limit is 10 inclusive).
- On a range error, halve the range down to 1 and back off for that chain.
- Persist the effective range in memory per chain; no schema change needed.
- The indexer interval becomes 5 s (`RECONCILIATION_INDEX_INTERVAL_SECONDS` min 5). If the
  provider cannot keep up, the indexer catches up over multiple ticks instead of failing.

### 8.3 Per-order backfill

The current first-run lookback of 100 blocks is too short: on BSC it is about 75 seconds, while
an order can be minutes or hours old before it is reconciled.

- Add `built_block_number` to `swap_orders` at build time (the build already calls RPC).
- On first indexer run for a watched address, start from the oldest unresolved order's
  `built_block_number - margin` (capped by a configurable maximum), not `latest - 100`.
- Add a bounded one-off backfill command/endpoint for recent orders without a stored block;
  use a date range (default 7 days) and the same adaptive chunking.
- The reconciler can also trigger a targeted backfill for a specific order window if the
  indexer has not covered it yet.

### 8.4 Reorg handling

- Store `block_hash` on indexed transfers and transactions.
- Before advancing `last_indexed_block`, compare the last N indexed blocks' hashes; on a
  mismatch, rewind by N blocks and re-index.
- Do not confirm an order until the chain-specific confirmation threshold is met.
- If a transaction is reorged out before accounting, return the order to `SEARCHING`; no
  ledger rows exist yet. If it was already accounted, mark `ACTION_REQUIRED` with a `reorg`
  event and notify. Automatic reversal is explicitly out of scope for the first release
  (see §22.7); never mutate the old posting.

### 8.5 Indexed data

Reuse `indexed_transfers`. Add `indexed_transactions` for transaction-level evidence:

```text
indexed_transactions
  id, chain, tx_hash, block_number, block_hash,
  from_address, to_address, value, input,
  status (null until receipt), gas_used, effective_gas_price,
  created_at
  unique(chain, tx_hash)
```

`indexed_transfers` remains the source for token amounts; `indexed_transactions` is the source
for failed transactions and gas.

## 9. Swap intent matching

### 9.1 Candidate orders

The reconciler selects orders that are not accounted and can still need help:

- `AWAITING_SIGNATURE` — the wallet may have broadcast without returning a hash.
- `CANCELLED` — the app cancelled locally, but the wallet may have broadcast.
- `FAILED` — the old tracker rejected the hash/calldata, but the transfer may have landed.
- `REPLACED` — the tracker wrote a replacement that did not match the stored calldata; this is
  the wallet-modified-build case this project exists for. The reconciler searches for a
  matching transfer flow and may adopt the replacement.
- Stale `SUBMITTED`/`PENDING` — the hash has no receipt after the chain's stale window (BSC
  5 min, Ethereum 15 min) and the order is not accounted. The tracker gets first refusal while
  the hash is healthy; the reconciler only takes over after the stale window or a
  `REPLACED`/`FAILED` mark.
- `CONFIRMED` with `accounting_transaction_id IS NULL` — accounting repair, not matching.

**Ownership rule:** the existing tracker owns an order while its stored hash has a receipt or
is still inside the stale window. The reconciler owns `AWAITING_SIGNATURE`, `CANCELLED`,
`FAILED`, `REPLACED`, stale `SUBMITTED`/`PENDING` and unaccounted `CONFIRMED` orders. A match
uses an atomic conditional update; if the tracker wins the race, the reconciler writes evidence
only (no second confirmation).

### 9.2 Matching rules

A transaction matches an order when all of these hold:

1. `tx.chain` equals `order.chain`.
2. `tx.from` equals `order.walletAddress` (case-insensitive).
3. `tx.to` is the order's router or an address in the configured router allowlist.
4. The receipt status is successful.
5. The same transaction contains:
   - a `Transfer` of `tokenIn` from the wallet with `spentAmount == order.amountIn`
     (exact; fee-on-transfer tokens are not in the allowlist);
   - a `Transfer` of `tokenOut` to the wallet with `returnAmount >= order.minOut`.
6. The block timestamp is inside `[builtAt - 120 s, deadline + grace]`.
7. The tx hash is not already linked to another swap order.
8. The transfer contracts are the allowlisted token addresses, not arbitrary contracts.

`tx.input`, `tx.value` and exact calldata are **not** required for token-to-token swaps. For a
native-input swap, the native value must equal the order amount and the native transfer must
appear in the transaction. This is what makes a wallet-modified build recoverable.

**Native output (token → BNB/ETH).** A native output is an internal value transfer, not an
ERC-20 `Transfer` log and not `tx.value`. The primary evidence is the router's `Swapped`
event, which the existing `swappedAmounts()` already decodes: it provides `srcToken`,
`dstToken`, `dstReceiver`, `spentAmount` and `returnAmount`, including the native sentinel.
Use that event with the same wallet/token/minOut checks. If the router event is unavailable,
use a native balance delta from archive `eth_getBalance` (before/after block, minus gas) when
the provider supports it. If neither source is available, mark `ACTION_REQUIRED`; do not
silently miss the swap.

### 9.3 Ambiguity

- If one tx matches multiple orders: choose the order with the exact input amount and the
  closest `builtAt`; if still tied, mark all candidates `ACTION_REQUIRED` and notify. Do not
  guess.
- If one order matches multiple txs: choose the first confirmed tx; if more than one confirmed
  tx moved the expected tokens, mark `ACTION_REQUIRED` and notify (possible double execution).
- A soft warning can be shown when another swap for the same wallet/chain is unresolved, but
  the flow is not blocked; the matcher resolves by amount/time and escalates ambiguity.

### 9.4 Confirmation

On a match:

1. Fetch the receipt and confirm the block has the required confirmations.
2. Derive `executedAmountIn` and `executedAmountOut` from the transfer logs.
3. Fetch gas used/effective gas price and compute the USD fee using the order's `gasUsd` /
   `gasEstimate` ratio (same rule as the existing tracker).
4. Atomically update the order only if it is still unaccounted and its status is one of the
   candidate states:

```text
status = CONFIRMED
tx_hash = matched hash
block_number = receipt block
confirmed_at = block timestamp
executed_amount_in / executed_amount_out = actual transfer amounts
network_fee_wei / network_fee_usd = actual gas
errors = []
reconciliation_state = ACCOUNTING
matched_by = watcher
```

5. Insert `swap_order_evidence` (order, tx, transfer ids, match type, confidence).
6. Insert `swap_events` type `confirmed` with `source: intent_reconciler`.
7. Audit `swap.order_reconciled` with before/after.
8. Call the existing accounting path immediately.

The existing `confirm()` can be refactored to accept a `match` object or a new
`confirmFromEvidence()` can reuse its update/event/audit code. There must be one accounting
path, not a copy.

### 9.5 Failure and not-found

- If a transaction from the wallet to an allowed router exists in the window but reverted, mark
  the order `FAILED` with `SWAP_ONCHAIN_REVERTED`, write an event, notify. No ledger rows.
- If a transaction exists but the token flow does not match, mark `ACTION_REQUIRED` and notify;
  do not account.
- If no transaction is found after the safe window (BSC 10 min, Ethereum 30 min), do **not**
  immediately invite a retry. The absence is meaningful only when all three are true:
  1. the watched address's indexer watermark covers the order's `deadline + grace` block;
  2. the provider/indexer health is fresh (no range errors, no stale tick);
  3. the wallet has no pending transaction (`eth_getTransactionCount(wallet, 'pending')` equals
     the latest count).
     If any condition is false, set `reconciliation_state = CHAIN_UNKNOWN` and show "проверяем
     сеть, подождите"; do not unlock a retry.
     Only when all three hold, set `NOT_FOUND`, notify "средства не списаны", and unlock a retry.
     The first order stays under observation for 24 h; a late match transitions it to confirmed
     and accounted, and the owner is notified. A retry is therefore an intentional second swap,
     not a guess.
- A wallet rejection before broadcast remains a client-side failure; the server order is
  cancelled as today.

## 10. Accounting and repair

### 10.1 The existing accounting path

`LedgerService.createManual` already writes the transaction, postings, lot consumption,
realized P&L and audit in one database transaction. The reconciler must call this path, not
write ledger rows directly.

### 10.2 Repair queue

Add `swap_accounting_repairs`:

```text
id, order_id unique, status, attempts, next_attempt_at,
last_error, last_attempt_at, blocked_by_order_id, created_at, updated_at
```

When `account()` fails for a confirmed order, the tracker or reconciler upserts a repair row
with the error code and a backoff. A single advisory-locked worker processes due rows.

Backoff: 1 s, 5 s, 15 s, 60 s, 5 min, 15 min, 1 h, 6 h; max 12 attempts, then
`ACTION_REQUIRED`.

**Dependencies and re-open:** if the repair is blocked by another order, store
`blocked_by_order_id`. When the blocker reaches `DONE`, reset dependent repairs to `PENDING`
with `attempts = 0` and `next_attempt_at = now()`. An escalated repair also re-opens when a new
matching inbound transfer is indexed or when the owner presses `Повторить` in the review UI.

### 10.3 Error handling

- **Transient RPC / receipt missing**: retry with backoff. Do not change the order status.
- **`NEGATIVE_BALANCE`**: before retrying, look for an unaccounted inbound transfer of the
  input asset to the wallet at or before the order block.
  - If the inflow belongs to another swap order, reconcile/account that order first and mark
    this repair `blocked_by_order_id`.
  - If it is an external transfer of a **cash equivalent** (USDC/USDT), create an audited
    `deposit` transaction at 1:1 USD with `source: onchain_reconciler`, then retry. For a
    non-cash asset, do **not** invent a cost basis: escalate to `ACTION_REQUIRED` and let the
    owner value it. This preserves the "no invented tax basis" rule.
  - Use a block-time market quote for any non-stable value; if no quote exists, escalate.
  - Limit auto-deposits to inflows inside the reconciler window and tied to an open order; do
    not rewrite historical ledger state.
  - If no inflow is found, escalate to `ACTION_REQUIRED` after the first few attempts.
- **`INSUFFICIENT_LOTS`**: do not invent lots; escalate with the missing amount and symbol.
- **`RECEIPT_MISSING`**: retry; after two attempts, re-check the tx hash on-chain.
- **`SWAP_ACCOUNTING_TOKEN_MISSING` / validation errors**: escalate; these indicate a
  configuration or data problem.
- **Gas USD missing**: derive from the receipt and the order's gas quote; if impossible,
  escalate.

Every repair attempt writes a `swap_events` entry and an audit entry. On success, the order
gets `reconciliation_state = DONE` and a "Сделка учтена" notification.

### 10.4 Idempotency

- `swap_orders.accounting_transaction_id` is the guard: an accounted order is never processed
  again.
- `LedgerService.createManual` is called with the tx hash as the idempotency key.
- `swap_order_evidence` is unique on `(order_id, tx_hash)`.
- The ledger transaction itself is transactional; a failed attempt leaves no partial postings.

## 11. Status, UI and notifications

### 11.1 Order contract

Add to `SwapOrderSummary`/`SwapOrderDetail`:

```text
reconciliationState: 'PENDING' | 'MATCHED' | 'ACCOUNTING' | 'DONE' |
                     'NOT_FOUND' | 'REPAIRING' | 'ACTION_REQUIRED' | 'FAILED'
reconciliationCheckedAt: string | null
reconciliationError: string | null
matchedBy: 'wallet' | 'watcher' | 'manual' | null
```

The canonical `status` stays as it is; the reconciliation state explains the post-broadcast
part to the UI.

### 11.2 UI flow

```text
[Подтвердите в кошельке]
   -> [Кошелёк не ответил. Проверяем сеть автоматически — можно закрыть окно]
   -> [Транзакция в сети, ждём подтверждение]
   -> [Исполнено, записываем в учёт]
   -> [Учтено]

   -> [Не найдено. Средства не списаны. Можно повторить]
   -> [Не исполнено: сеть отклонила транзакцию]
   -> [Исполнено, но учёт требует проверки. Мы уже разбираемся]
```

- Remove the manual hash input from `token-trade-drawer.tsx` and the hash form from
  `swap-recovery-panel.tsx`.
- Replace the recovery panel with a read-only "Операции в обработке" list that shows the
  automatic state and a `Проверить сейчас` action (optional, no hash).
- `isSwapSettled` continues to require `accountingTransactionId`, so "success" means
  "accounted".
- While an order is open, poll every 2 s (or use SSE later). The current 3–4 s polling is
  acceptable but the new states should be visible immediately.
- Keep the existing API `POST /orders/:id/submitted` and `POST /orders/:id/recover` for
  internal compatibility, but do not link them in the normal UI. An owner-only advanced
  fallback can remain behind a settings flag.

### 11.3 Notifications

In-app notifications via the existing `NotificationsService`:

- `swap.accounted` — "Сделка учтена: X → Y";
- `swap.failed` — "Сделка не исполнена: причина";
- `swap.not_found` — "Транзакция не найдена; средства не списаны";
- `swap.action_required` — "Сделка исполнена, но учёт требует проверки".

Deduplicate by `payload.orderId` + type + state. Do not spam on every retry.

### 11.4 `ACTION_REQUIRED` review

A rare ambiguous or permanent case needs a human decision. The first release includes a
minimal owner-only review surface, not a hash form:

- `GET /swap/orders?reconciliationState=ACTION_REQUIRED` lists the cases with the order,
  candidate tx hashes, amounts, wallet and a machine-readable reason.
- `POST /swap/orders/:id/resolve` accepts:
  - `{ action: 'confirm', txHash }` — adopt the candidate and account through the normal path;
  - `{ action: 'reject' }` — mark the order `FAILED`/`IGNORED`, no ledger rows;
  - `{ action: 'manual', transactionId }` — link an existing manual ledger transaction and
    mark `MANUALLY_SETTLED`.
- Every action is audited; `MANUALLY_SETTLED` orders are excluded from auto-accounting, so a
  manual ledger entry cannot be posted twice.
- The UI is a small "Требует проверки" panel; the normal flow never shows it unless the state is
  `ACTION_REQUIRED`.

## 12. API and data model

### 12.1 Additive migration

- `swap_orders`: `built_block_number integer`, `reconciliation_state text not null default
'LEGACY'` (migration sets every existing row to `LEGACY`, then changes the default to
  `PENDING` for new rows), `reconciliation_checked_at timestamptz`, `reconciliation_error text`,
  `matched_by text`, `reconciliation_attempts integer not null default 0`,
  `manually_settled_at timestamptz`, `manual_transaction_id uuid references transactions(id)`.
- `swap_order_evidence` (new).
- `swap_accounting_repairs` (new, with `blocked_by_order_id`).
- `indexed_transactions` (new).
- `watched_addresses`: `last_indexed_at timestamptz`, `last_indexed_block_hash text`,
  `last_index_error text` for health/coverage checks.

No destructive changes. No changes to ledger tables.

### 12.2 Endpoints

- `GET /swap/orders` and `GET /swap/orders/:id` return the new reconciliation fields.
- `POST /swap/orders/:id/recover` remains for internal/manual use but is no longer the UI path.
- Optional `POST /swap/orders/:id/recheck` triggers the reconciler for one order (owner-only,
  disabled by default).
- The existing `GET /system` indexer block is extended with lag and last error.

### 12.3 Services

- `OnchainIndexerService`: fix ranges/provider, add transaction indexing, reorg rewind.
- `SwapReconcilerService`: matching, atomic confirmation, accounting trigger.
- `SwapAccountingRepairService`: due-queue worker.
- `SwapTrackingService`: keep the hash fast path; expose a shared `accountConfirmedOrder`
  method (or move accounting to a small service) so the reconciler and tracker use one path.
- `NotificationsService`: add swap notification helpers.

All workers use PostgreSQL advisory locks, matching the existing bot/swap/sandbox pattern.

## 13. Security

- The watcher is read-only; no private keys, signing or transaction submission.
- Only allowlisted token contracts are trusted for transfer evidence.
- The wallet address must match the order exactly; reject transfers from other addresses.
- Both legs must be in the same successful transaction; `tokenOut >= minOut`; `tokenIn`
  exact.
- Router addresses must be in the configured allowlist; a transaction to an unknown router is
  `ACTION_REQUIRED`, not auto-accounted.
- TOTP, wallet allowlist and kill switch remain in force.
- Every automatic confirmation/accounting/repair writes an audit entry.

## 14. Observability

- `swap_events` timeline: `matched`, `confirmed`, `accounted`, `repair_attempt`, `repair_failed`,
  `not_found`, `reorg`.
- `GET /system` shows indexer lag, last indexed block, indexed transfer count, due repair
  count, oldest unresolved swap age.
- Warning if indexer lag > 2 minutes or an order is unresolved > 10 minutes.
- Structured logs include order id, tx hash, chain, match type, error code; no secrets.

## 15. Rollout

1. **Phase 0 — provider and indexer repair.** Add the logs RPC URL/fallback, adaptive ranges,
   startup probe, 5 s interval, per-order backfill. Verify `indexed_transfers` grows and the
   system page shows a healthy lag. No user-facing change.
2. **Phase 1 — shadow matcher.** Run `SwapReconcilerService` in dry-run: log matches, write
   evidence optionally, do not mutate orders. Compare against known confirmed orders.
3. **Phase 2 — auto-confirm and accounting for BSC.** Enable for `AWAITING_SIGNATURE`,
   `CANCELLED` and `FAILED` orders without accounting. Keep the manual hash UI behind a flag.
   Monitor for false matches and duplicate postings.
4. **Phase 3 — repair queue and UI.** Enable accounting repair, notifications, remove hash
   inputs, add the new statuses. Verify the old incident class end to end.
5. **Phase 4 — Ethereum.** Enable after BSC is stable, with its own range/confirmation
   settings.

Feature flags: `SWAP_RECONCILER_ENABLED`, `SWAP_RECONCILER_DRY_RUN`,
`SWAP_REPAIR_ENABLED`. Default off until each phase is verified.

Rollback: disable the flags; the old tracker still handles orders with a hash; the additive
schema remains. No destructive migration.

## 16. Testing

- Unit: matcher decisions (exact, changed calldata, different router, wrong wallet, wrong
  token, low output, multiple candidates, ambiguity, reorg).
- Unit: repair classification and backoff.
- Integration with a mock RPC:
  - no hash, landed tx, different calldata → confirmed and accounted;
  - landed tx, no wallet response, drawer closed → confirmed;
  - reverted tx → failed, no ledger rows;
  - no tx → not found, no ledger rows;
  - accounting `NEGATIVE_BALANCE` with a missing prior inflow → repaired;
  - ambiguous match → action required, no ledger rows.
- E2E: no hash input in the drawer/recovery panel; status transitions; notifications.
- Regression: existing swap e2e suite (52 tests) must stay green.
- Migration test on a disposable database; restore drill for the pre-deploy backup.

## 17. Backfill and rollback

- Pre-deploy encrypted backup and restore check, as with previous migrations.
- One-off backfill for the last 7 days on BSC (and Ethereum when enabled), rate-limited.
- Manual repair of the current incident is already in ADR 0100; this project prevents the
  next one.
- Rollback: flags off, previous image; no schema rollback needed. The indexer can keep
  running harmlessly.

## 18. Success metrics

- 100% of landed swaps are accounted within 60 s of the confirmation threshold.
- 0 swaps remain `AWAITING_SIGNATURE`/`FAILED` without accounting after 10 minutes.
- 0 manual hash entries in the normal flow.
- Indexer lag < 30 s on BSC; no silent indexer failure.
- 0 duplicate ledger transactions for a tx hash.
- Every automatic mutation has an audit entry.

## 19. Decisions made here

- BSC first; Ethereum after BSC is stable.
- The wallet hash remains a fast path, not a dependency.
- Exact calldata is not required for token-to-token matching; token flow is.
- A hidden owner-only hash fallback may remain for diagnostics, but it is not part of the
  normal UI.
- Automatic repair may create a `deposit` transaction only for a cash-equivalent external
  inflow, at 1:1, inside the reconciler window; non-cash basis is never invented.
- Concurrent swaps are allowed; ambiguity is escalated, not guessed.
- Historical orders are `LEGACY` and are not swept automatically; only orders created after
  the rollout (or explicitly opted in) are reconciled.
- `NOT_FOUND` requires indexer coverage through the order window, fresh provider health and no
  pending wallet nonce. Otherwise the state is `CHAIN_UNKNOWN` and retry is blocked.
- Native outputs are matched from the router `Swapped` event; no trace support is assumed.
- A reorg after accounting is escalated, not auto-reversed; reorg reversal semantics are a
  separate project.
- `ACTION_REQUIRED` gets a minimal owner review surface; `MANUALLY_SETTLED` excludes the order
  from auto-accounting.

## 20. Left to the builder

- Exact RPC vendor/plan and cost.
- Exact backoff constants and the BSC/Ethereum quiet periods (defaults above).
- Whether to use polling or SSE for the final UI updates.
- Whether the first release includes Ethereum or only BSC.
- Whether to keep the hidden hash fallback in the first release.
- The exact visual scope of the `ACTION_REQUIRED` review panel (the API/actions are defined).

## 21. Evidence

- Production indexer logs and direct RPC probe: see section 5.3.
- Existing indexer: `apps/api/src/modules/reconciliation/onchain-indexer.service.ts`.
- Existing tracker: `apps/api/src/modules/swap/swap-tracking.service.ts`.
- Existing wallet wait: `apps/web/src/features/trade/wallet-request.ts`.
- Existing recovery UI: `apps/web/src/features/trade/swap-recovery-panel.tsx`.
- Existing reconciliation tables: `indexed_transfers`, `watched_addresses`.
- Incident evidence: ADR 0100.

## 22. Builder-check resolutions

### 22.1 `NOT_FOUND` safety

`NOT_FOUND` is not a timeout-based guess. It requires the persisted indexer watermark to cover
the order's `deadline + grace` block, a fresh healthy provider tick, and
`eth_getTransactionCount(wallet, 'pending') == eth_getTransactionCount(wallet, 'latest')`.
If any condition is false, the state is `CHAIN_UNKNOWN` and the UI does not invite a retry.
Only a healthy, fully covered, non-pending window becomes `NOT_FOUND`; a retry is then an
intentional second swap. The first order remains under observation for 24 h and a late match is
accounted and notified.

### 22.2 `REPLACED` and stale `SUBMITTED`/`PENDING`

`REPLACED` is a first-class candidate. Stale `SUBMITTED`/`PENDING` (BSC 5 min, Ethereum 15 min
without a receipt) are also candidates. The existing tracker keeps first refusal while the
stored hash is healthy; the reconciler takes over after the stale window or after
`FAILED`/`REPLACED`. An atomic conditional update decides the winner; the loser writes
evidence only. This closes the wallet-modified-build and replacement cases.

### 22.3 Historical orders

The migration marks every existing order `LEGACY`; new orders start `PENDING`. The reconciler
does not sweep history. A one-off command can opt in specific orders. In particular, the old
POP order `fa105e26…` with tx `0xfc69a3…` remains `LEGACY` and is not auto-accounted; changing
that needs an explicit owner request. This preserves the earlier decision not to
retroactively rewrite old divergence.

### 22.4 Native-output swaps

Token → BNB/ETH is matched from the router `Swapped` event (`swappedAmounts()`), which carries
the native sentinel and the actual return amount. Archive `eth_getBalance` before/after is a
secondary check when the provider supports it. If neither source is available, the order is
`ACTION_REQUIRED`; it is not silently missed and no trace support is assumed.

### 22.5 What the owner can do with `ACTION_REQUIRED`

A minimal owner-only review surface is in scope: list the case, inspect the candidate tx and
amounts, then `confirm` (adopt and account), `reject` (mark failed/ignored, no ledger) or
`manual` (link an existing manual transaction and mark `MANUALLY_SETTLED`). All actions are
audited. `MANUALLY_SETTLED` is excluded from auto-accounting, so a manual ledger fix cannot be
posted twice. The normal flow never shows this panel unless the state is `ACTION_REQUIRED`.

### 22.6 Valuation of a repair deposit

Only cash equivalents (USDC/USDT) are auto-deposited, at 1:1 USD, from an on-chain inflow
inside the reconciler window and tied to an open order. A non-cash asset is never auto-valued:
the order goes to `ACTION_REQUIRED` so the owner sets the basis. If a non-stable value must be
used, a block-time market quote is required; otherwise escalate. No historical rewrite.

### 22.7 Reorg after accounting

Before accounting, a reorg returns the order to `SEARCHING`; there are no ledger rows to undo.
After accounting, the order goes to `ACTION_REQUIRED` with a `reorg` event. Automatic reversal
(what price, which lots, how to re-open the group) is explicitly a separate financial design
and is out of scope for the first release. The old posting is never mutated.

### 22.8 Watched-address dependency

`build` upserts and enables the order's wallet in `watched_addresses` (audited). The reconciler
refuses to evaluate an order whose wallet is not watched or whose indexer coverage does not
reach the order window; it reports `CHAIN_UNKNOWN`. `/system` lists unwatched active wallets
and coverage lag, so a silently blind wallet is visible.

### 22.9 Blocked repairs and re-open

A repair that depends on another order stores `blocked_by_order_id`. When the blocker reaches
`DONE`, dependent repairs reset to `PENDING` with `attempts = 0`. An escalated repair also
re-opens when a new matching inbound transfer is indexed or when the owner presses `Повторить`
in the review panel. This prevents a confirmed swap from staying unaccounted forever just
because a blocker arrived later.
