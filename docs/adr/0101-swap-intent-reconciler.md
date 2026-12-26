---
id: ADR-0101
type: adr
number: 0101
slug: swap-intent-reconciler
title: 'Server-side swap intent reconciler'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0101-swap-intent-reconciler.md
migratedAt: 2026-12-26
---

# ADR 0101 — Server-side swap intent reconciler

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0101-swap-intent-reconciler.md`.

- Status: accepted, 2026-12-04.
- Request: the owner should enter an amount, approve in the wallet, and never handle a
  transaction hash; a lost WalletConnect response or a changed wallet build must not leave a
  landed swap outside the ledger.

## Context

The swap flow depended on the wallet returning `txHash`. When the response was lost, the server
had nothing to track and the drawer offered a manual hash form. The old tracker also required
the on-chain calldata to match the stored build; a late or re-built transaction was marked
`FAILED` before its receipt was read. The XNY → USDC incident in ADR 0100 showed the full
failure chain: an unaccounted inflow, a negative balance guard and a POP buy that could not be
confirmed.

The existing `OnchainIndexerService` was intended to provide independent chain evidence, but
production logs showed it was not indexing: the BSC endpoint rejected `eth_getLogs` even for
one block, and the Ethereum free tier rejected ranges above 10 blocks. `indexed_transfers` was
empty.

## Decision

Implement the server-side intent reconciler described in
`docs/archive/superpowers/specs/2026-12-04-swap-intent-reconciler-design.md`:

1. **Chain indexer**: adaptive `eth_getLogs` ranges, block-scan fallback, transaction indexing,
   per-order backfill and reorg rewind. `RECONCILIATION_INDEX_INTERVAL_SECONDS` is 5 s.
2. **Swap matcher**: a successful transaction from the order wallet with the exact `tokenIn`
   spent and at least `minOut` of `tokenOut` received is evidence, regardless of calldata. Native
   output uses the router `Swapped` event.
3. **Evidence confirmation**: the reconciler atomically confirms the order, writes
   `swap_order_evidence`, `swap_events` and `swap.order_reconciled`, then calls the same
   accounting path as the tracker.
4. **Accounting repair**: a due-queue worker retries `account()` with backoff, auto-deposits only
   cash-equivalent missing inflows, and escalates non-cash or ambiguous cases.
5. **Status and review**: the API exposes `reconciliationState`, `reconciliationCheckedAt`,
   `reconciliationError` and `matchedBy`; `ACTION_REQUIRED` has a minimal owner
   confirm/reject/manual panel.
6. **Safety**: `NOT_FOUND` requires complete indexer coverage, fresh health and no pending wallet
   nonce; otherwise the state is `CHAIN_UNKNOWN`. Historical orders are `LEGACY` and are not
   swept automatically, including `fa105e26…`.

## Safety and non-goals

- The watcher is read-only; there are no private keys, signing or server-side execution.
- TOTP above $500, wallet/router allowlists and the kill switch are unchanged.
- The ledger remains append-only; evidence confirmation and deposits are audited.
- A reorg after accounting is escalated to `ACTION_REQUIRED`, not auto-reversed.
- No historical rewrite and no invented cost basis for non-cash assets.
- No change to sandbox, robots, finance or vault.

## Rollout

- Migration `0063_swap_reconciler` is additive: new columns, `swap_order_evidence`,
  `swap_accounting_repairs`, `indexed_transactions` and indexer health fields.
- Feature flags default off: `SWAP_RECONCILER_ENABLED`, `SWAP_RECONCILER_DRY_RUN`,
  `SWAP_REPAIR_ENABLED`.
- Phase 0: fix the indexer/provider and verify coverage. Phase 1: dry-run matcher. Phase 2:
  auto-confirm/account on BSC. Phase 3: repair queue and no-hash UI. Phase 4: Ethereum.
- The current BSC endpoint does not support logs; block scanning is the supported fallback.
  A dedicated logs provider can be added later without a code change.

## Evidence

- Implementation commits: `fefbfb9` (schema/contracts), `f2a7867` (wallet watch),
  `ec3beb0` (provider-tolerant indexer), `40b7650` (coverage/backfill), `03eb6cd` (matcher),
  `3136533` (reconciler/evidence), `3f522b6` (repair), `ea3068f` (resolve),
  `a621b59` (status/notifications), `da9d7e6` (no-hash drawer), `a35a52b` (panels).
- Tests: `swap-match.spec.ts` 6/6; `reconciliation.e2e.spec.ts` 3/3;
  `swap-reconciler.e2e.spec.ts` 20/20; existing swap e2e 54/54; web 316/316; Playwright swap
  1/1.
- Independent review follow-up: dry-run is mutation-free; `NOT_FOUND` requires the indexer
  watermark to cover the current tip plus fresh coverage/no pending nonce and is limited to the
  24 h observation window; repair deposits are bounded to the order window, require an
  unaccounted inflow and are single-shot; manual/reject resolution refuses an already-accounted
  order and takes the accounting advisory lock; the drawer applies `waiting_network`,
  `accounting`, `not_found` and `action_required`.
- Deployed as `2edcfad` / `d8260276-875f-4c73-a426-65e7e8c6115d`; migration `0063` applied
  (64 migrations, 112 existing orders `LEGACY`). Flags remain off/dry-run, so the reconciler is
  not auto-confirming or auto-accounting yet. `/health`/`/ready` 200.
- Post-deploy encrypted backup `nexter-2026-12-04T18-23-07-502Z.dump.enc` (dump SHA-256
  `53e40e46d8a6d21762d9bf7a637f70b2f93496169334cd27b89a21269b6452f4`, encrypted
  `16358ea94e46cd0d3bd046a332e58e8b760f6429eaad0798ad0c210578c6c043`) was taken after the
  additive migration because the push auto-deployed before the rollout gate. There is no
  pre-migration backup; rollback is flags-off plus the additive `0063` drop script or a restore.

## Rollback

Disable `SWAP_RECONCILER_ENABLED` and `SWAP_REPAIR_ENABLED`; the old tracker still handles orders
with a hash. Migration `0063` is additive and can remain. A pre-deploy encrypted backup and
restore check are required before production migration.
