---
id: ADR-0104
type: adr
number: 0104
slug: bulk-order-close
title: 'Close several orders for one token with one swap'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0104-bulk-order-close.md
migratedAt: 2026-12-26
---

# ADR 0104 — Close several orders for one token with one swap

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0104-bulk-order-close.md`.

- Status: accepted, 2026-12-04.
- Owner request: in Crypto → Overview, open a token's consolidated data, select
  several active orders with green checks, press `Продать`, and close all selected
  orders in one sale. The amount is locked to the selected remainder. The sell
  drawer must appear to the left of the consolidated drawer, not on top of it.

## Context

The ledger, FIFO consumption, `swap_orders` close-group table and the swap
accounting tracker already accepted an array of close group ids. The quote
service, however, rejected anything except one group with
`SWAP_CLOSE_SINGLE_GROUP_REQUIRED`, and the UI only opened one order at a time.

## Decision

- Remove the one-group guard from `SwapService.quote`.
- Validate the sum of selected remainders against `amountIn` (already supported).
- Store one `swap_order_close_groups` row per selected group. For a single group
  keep `expectedAmount = amountIn` so partial closes still work; for several
  groups pin each group's full remaining amount because the bulk flow always
  sells everything selected.
- Consume the selected groups through the existing FIFO `groupIds` filter; no
  new accounting path is introduced.
- UI:
  - every active order row shows a check control; unselected is grey, selected is
    green;
  - clicking the check icon toggles selection and starts the multi-order mode;
    clicking the rest of the row opens that single order as before;
  - the footer shows `Продать · N` when at least one order is selected;
  - the sell drawer aggregates remaining amount, cost basis, realized and
    unrealized P&L, total P&L and the list of selected orders;
  - the amount field is disabled for a multi-order close and the percent buttons
    are hidden; manual/off-chain mode is disabled;
  - the sell drawer uses `placement="beside"` and is anchored to the left of the
    576px consolidated drawer; a transparent beside overlay avoids dimming the
    consolidated drawer;
  - a single selected order uses the same left-side placement, with the amount
    still editable as before.

## Consequences

- The quote/build/sign/accounting flow is unchanged; only the set of close groups
  grows.
- `SWAP_CLOSE_GROUP_CHANGED` still protects against a selected group changing
  between quote and build.
- Bulk close cannot be combined with an arbitrary partial amount from the UI;
  the API keeps the sum check for callers that send a smaller amount.
- No schema change and no migration.

## Evidence

- Deployed as `5669830` / `0dc3c2a0-3272-489f-958f-e004036a366a`.
- API e2e: a two-group quote stores both rows with per-group expected amounts;
  a manual swap over 15 LINK closes both groups in FIFO order with realized
  P&L `-2` and `-6`.
- Playwright phase 5: two active orders are selected, `Продать · 2` opens
  `Закрытие 2 ордеров`, the amount field is disabled, and the drawer is beside
  the consolidated modal.
