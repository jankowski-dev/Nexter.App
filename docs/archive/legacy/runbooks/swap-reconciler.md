> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# Swap intent reconciler runbook

## Purpose

The reconciler makes a landed swap independent of the WalletConnect response. It watches the
owner's wallets, matches token flow to open swap orders, confirms the order and calls the normal
ledger accounting path.

## Flags

- `SWAP_RECONCILER_ENABLED` — starts the 5 s reconciler loop.
- `SWAP_RECONCILER_DRY_RUN` — logs matches without changing orders; use for the first deploy.
- `SWAP_REPAIR_ENABLED` — starts the accounting repair queue.
- `BSC_LOGS_RPC_URL` / `ETHEREUM_LOGS_RPC_URL` — optional dedicated log endpoints.

`SWAP_RECONCILER_ENABLED` and `SWAP_REPAIR_ENABLED` default off; `SWAP_RECONCILER_DRY_RUN` defaults on.
The indexer also requires `RECONCILIATION_ENABLED=true`. The BSC execution endpoint does not
support `eth_getLogs`; the indexer falls back to block scanning and records `last_index_error`
if the provider is unhealthy.

## Enable

1. Apply migration `0063_swap_reconciler` with the pre-deploy encrypted backup in place.
2. Set `SWAP_RECONCILER_ENABLED=true`, `SWAP_RECONCILER_DRY_RUN=true`, `SWAP_REPAIR_ENABLED=false`.
3. Wait until `/settings/system-status` shows fresh indexer coverage and `indexed_transfers`
   grows. If BSC uses block scanning, expect several minutes for the first catch-up.
4. Inspect dry-run logs for a day (`[dry-run] swap … matched …`).
5. Set `SWAP_RECONCILER_DRY_RUN=false` and restart. Keep `SWAP_REPAIR_ENABLED=false` until the
   first auto-confirmed orders look correct.
6. Enable `SWAP_REPAIR_ENABLED=true`.

## Health checks

`GET /api/v1/settings/system-status` returns:

- `indexer[]` — per-chain last indexed block, last update, transfer count;
- `swapReconciler.indexerLagBlocks`;
- `swapReconciler.dueRepairs`;
- `swapReconciler.unwatchedActiveWallets`;
- `swapReconciler.oldestUnresolvedSwapAgeSeconds`.

Useful SQL:

```sql
select reconciliation_state, count(*)
from swap_orders
where accounting_transaction_id is null
group by reconciliation_state
order by 2 desc;

select order_id, status, attempts, next_attempt_at, last_error, blocked_by_order_id
from swap_accounting_repairs
order by next_attempt_at
limit 20;

select chain, address, last_indexed_block, last_indexed_at, last_index_error
from watched_addresses
where enabled
order by chain, address;
```

## Backfill

`OnchainIndexerService.backfill(chain, address, fromBlock, toBlock)` reuses the same indexer
and is intended for a one-off bounded repair. For a new watched wallet the indexer starts at the
oldest open order's `built_block_number`; historical orders are `LEGACY` and are not swept
automatically.

## Repair queue

- Transient RPC errors retry with backoff.
- `NEGATIVE_BALANCE` looks for an unaccounted inbound transfer. Cash equivalents (USDC/USDT) are
  auto-deposited 1:1; non-cash cases go to `ACTION_REQUIRED` so the owner sets the basis.
- If another order is the blocker, the repair stores `blocked_by_order_id` and reopens when the
  blocker is accounted.
- After 12 attempts the order goes to `ACTION_REQUIRED`; use the review panel or the API
  `POST /swap/orders/:id/resolve`.

## Review API

- `GET /api/v1/swap/orders?reconciliationState=ACTION_REQUIRED`
- `POST /api/v1/swap/orders/:id/resolve`
  - `{ "action": "confirm", "txHash": "0x…" }`
  - `{ "action": "reject" }`
  - `{ "action": "manual", "transactionId": "<uuid>" }`

`MANUALLY_SETTLED` orders are excluded from auto-accounting.

## Common states

- `PENDING` / `CHAIN_UNKNOWN` — waiting for coverage or the wallet's pending nonce to clear.
- `MATCHED` / `ACCOUNTING` — evidence found; waiting for confirmations or ledger posting.
- `NOT_FOUND` — coverage is healthy and there is no pending nonce; funds were not moved.
- `REPAIRING` — accounting failed and the queue is retrying.
- `ACTION_REQUIRED` — needs the owner review panel.
- `DONE` — accounted.
- `LEGACY` — pre-rollout order; intentionally untouched.

## Rollback

Set `SWAP_RECONCILER_ENABLED=false` and `SWAP_REPAIR_ENABLED=false`; restart. The old hash-based
tracker still handles orders with a hash. Migration `0063` is additive and needs no schema
rollback. If an automatic accounting action is suspected, restore the pre-deploy encrypted
backup or use a compensating ledger transaction; never mutate the original posting.

## Do not

- Do not opt in `LEGACY` orders, including `fa105e26…`, without explicit owner approval.
- Do not add a new router to the allowlist just to make a match succeed.
- Do not lower confirmations or disable TOTP/allowlist/kill switch for the reconciler.
- Do not use `eth_getLogs` against the current BSC execution endpoint; use the fallback or a
  dedicated logs provider.
