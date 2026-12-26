---
id: ADR-0095
type: adr
number: 0095
slug: swap-onchain-recovery-and-partial-display
title: 'On-chain swap recovery and partial-trade display'
status: accepted
date: 2026-11-29
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0095-swap-onchain-recovery-and-partial-display.md
migratedAt: 2026-12-26
---

# ADR 0095 — On-chain swap recovery and partial-trade display

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0095-swap-onchain-recovery-and-partial-display.md`.

Status: accepted for implementation on 2026-11-29; production deployment requires
explicit owner approval.

## Context

ADR 0093 made a lost WalletConnect response recoverable by pasting the transaction
hash. In practice the owner often had to switch to `Крипта → Ордера`, paste the
hash into the recovery panel, and then return to a drawer that was still stuck in
`wallet_stalled` with a disabled hash form. The drawer only polled the order while
its own phase was `confirming`, so an order submitted from another tab never
updated it.

The same production close left `0.61161042 AKEDO` (worth well under one cent)
after a partial sell. The trade group was correctly `partial`, but `TradeSummary`
showed the original `buyUsd` as “Вложено” and the whole-trade P&L, which looked as
though the partial sale had not been accounted for.

## Decision

1. Poll the order while the drawer is in `wallet_stalled`, `submitting`, or
   `confirming`. A hash attached in the orders recovery panel, or a late wallet
   response, moves the drawer to `confirming` and then `success` without a
   reload. The recovery panel also invalidates the drawer's
   `['token-trade-order', id]` query.
2. Add `POST /swap/orders/:id/recover`. It is owner-scoped and only accepts an
   `AWAITING_SIGNATURE` order without a hash, with a stored build no older than
   seven days. It searches recent blocks for exactly one transaction with the
   same owner, router, calldata and value, and adopts its hash as `PENDING`.
   Zero matches return `SWAP_RECOVERY_NOT_FOUND`; multiple matches return
   `SWAP_RECOVERY_AMBIGUOUS`. The normal tracker still verifies the receipt,
   `Swapped` event and accounting. A balance change alone is never accepted.
3. The stalled drawer retries recovery after 8 seconds and then every 60 seconds,
   and exposes a manual `Проверить в сети` button. The orders recovery panel gets
   the same `Найти в сети` action. Recovery never signs, re-signs or creates a
   second transaction.
4. Sell amounts are normalized to the token's decimals (capped at 18), not a
   hard-coded eight decimals. This removes avoidable truncation dust before the
   quote.
5. `TradeSummary` shows `remainingCostBasisUsd` as “Вложено в остаток” for an
   open/partial group, keeps the original `buyUsd` as “всего”, and shows
   `realizedPnlUsd` and `unrealizedPnlUsd` separately. “Результат сделки” remains
   the sum of both.

## Consequences

- A lost WalletConnect response no longer requires copying a hash from the
  explorer before the drawer can settle. The exact calldata match means an
  unrelated transfer cannot be adopted.
- Ambiguous matches still require the manual hash path; this is deliberate.
- No schema migration. New API error codes are limited to the swap recovery
  namespace and are mapped to Russian messages.
- The dust remainder itself is not written off by this ADR. A separate owner
  decision and audited adjustment are required before a sub-cent remainder can
  close a trade group automatically.
- Rollback is the previous image; existing orders and trade groups remain
  readable.

## 2026-11-30 update

On-chain recovery now also accepts a canceled order with a stored build, matching the manual-hash path; a successful adoption clears `cancelledAt`. The orders recovery panel hides a canceled quote when a later confirmed swap with the same chain, token pair and input amount exists, because the canceled quote is an intermediate attempt rather than a lost transaction. No schema migration.
