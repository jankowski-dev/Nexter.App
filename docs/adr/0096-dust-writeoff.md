---
id: ADR-0096
type: adr
number: 0096
slug: dust-writeoff
title: 'Manual dust write-off for partial trades'
status: accepted
date: 2026-11-30
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0096-dust-writeoff.md
migratedAt: 2026-12-26
---

# ADR 0096 — Manual dust write-off for partial trades

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0096-dust-writeoff.md`.

Status: accepted and deployed on 2026-11-30 as `8116110` / deployment
`c4a017b6-b285-484c-9e70-85900f56c90e`, bundle `assets/index-B-J9Nema.js`.

## Context

A close can sell almost the whole token amount, but KyberSwap may reject the
remaining sub-cent quantity. The ledger correctly keeps the trade group `partial`
with a dust lot, while the owner cannot economically sell it: network gas costs
more than the remainder. Keeping the group open forever also keeps the original
cost and whole-trade P&L in the close drawer.

ADR 0095 fixed the misleading display (`Вложено в остаток`, realized/unrealized
split). The remaining product decision is what to do with the dust itself.

## Decision

1. The close-order drawer offers `Списать остаток` only when the remaining value
   is at most **$0.10** and the remaining amount is at most **0.1%** of the
   original lot. The server repeats both checks; the client cannot pass an
   arbitrary amount.
2. The server derives the amount and remaining cost basis from the lots, never
   from the request. The write-off is an audited `adjustment` transaction with
   zero proceeds: the token leaves the wallet ledger, the residual cost basis is
   realized as a loss, the lots are consumed and the trade group becomes
   `closed`.
3. The action is manual and requires an explicit confirmation. It is not
   automatic: a sub-cent remainder can still be a deliberate position, and a
   write-off is irreversible in the append-only ledger.
4. Reconciliation treats a difference as dust only when an asset price is
   available and the absolute difference is at most $0.10. Such an item is
   reported as `MATCH` with `details.dust=true`; without a price, the normal
   `MISMATCH`/`MISSING_LEDGER` status is kept. This covers the on-chain token
   that remains because moving it costs more than its value.
5. No schema migration. The transaction uses the existing `adjustment` type and
   the existing lot-consumption path. The source is `system` and the source id is
   `dust:<groupId>` for idempotency.

## Consequences

- The owner can close a dust remainder without a fake swap, and the realized
  loss is visible in the ledger.
- The on-chain token remains in the wallet; reconciliation shows it as a dust
  match when a price is available. The next reconciliation after a price outage
  may temporarily show it as `MISSING_LEDGER`, which is expected.
- Automatic write-off is deliberately not enabled; it can be added later behind
  a setting after the manual path has been used in production.
- If the threshold is too low for a future token, the owner can still sell the
  remainder or keep it partial; the button is hidden above $0.10.
