# ADR 0110 — Inline token expansion in Crypto Overview

- Status: accepted, 2026-12-05.
- Owner request: remove the consolidated token modal; clicking a token row should
  expand its orders inline, with a Buy action, per-order metrics, and the same
  bulk selection flow. Replace the raw order count with a positive/negative
  parity bar. No chart or summary cards in the expansion.

## Decision

- Delete the `AssetDrawer` modal path from Crypto Overview. The consolidated
  token row is now a disclosure row: click toggles an animated inline section;
  the chevron and `aria-expanded` expose the state.
- Every consolidated row has a `Купить` button. It stops row-toggle propagation
  and opens the existing `TokenTradeDrawer` in buy mode for that asset.
- Add `positiveOrdersCount` and `negativeOrdersCount` to
  `PortfolioTokenSummary`; the API derives them from each active order's
  `totalPnlUsd` sign (falling back to unrealized when total is unavailable).
  The row shows two numbers and a green/red proportional bar instead of the
  order count.
- The inline order list uses the existing trade groups:
  - check icon toggles bulk selection; the footer shows `Продать · N`;
  - clicking the rest of an order row opens that single close drawer;
  - each order shows P&L, current price, purchase price, capital, investments
    and remaining amount; order count is intentionally absent.
- The expansion contains no price chart and no extra summary cards. It is a
  single list under the consolidated row.
- `selectedAssetId` and the old modal state are removed from `PortfolioPage`;
  buy and sell drawers are independent top-level drawers.

## Consequences

- Overview is one page: no modal overlay for token details; nested sell drawers
  open normally on the right.
- The parity bar reflects the same active orders as the row P&L; a token with
  no priced orders shows an empty bar.
- No schema change or migration. API response adds two fields.

## Evidence

- API unit test `token-summaries.spec.ts` covers parity counts.
- Playwright phase 5 expands the BASED row, opens Buy, opens one order, selects
  two orders, opens the bulk sell drawer, and verifies the chart is absent.
- Full `pnpm test`, format/lint/typecheck/build remain green.
