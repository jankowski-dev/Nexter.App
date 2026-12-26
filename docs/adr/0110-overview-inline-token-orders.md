---
id: ADR-0110
type: adr
number: 0110
slug: overview-inline-token-orders
title: 'Inline token expansion in Crypto Overview'
status: accepted
date: 2026-12-05
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0110-overview-inline-token-orders.md
migratedAt: 2026-12-26
---

# ADR 0110 — Inline token expansion in Crypto Overview

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0110-overview-inline-token-orders.md`.

- Status: accepted, 2026-12-05.
- Owner request: remove the consolidated token modal; clicking a token row should
  expand its orders inline, with a Buy action, per-order metrics, and the same
  bulk selection flow. Replace the raw order count with a positive/negative
  parity bar. No chart or summary cards in the expansion.

## Decision

- Delete the `AssetDrawer` modal path from Crypto Overview. The consolidated
  token row is now a disclosure row: click toggles an animated inline section;
  `aria-expanded` exposes the state and the right-side chevron is removed.
- Every consolidated row has a `Купить` button. It stops row-toggle propagation
  and opens the existing `TokenTradeDrawer` in buy mode for that asset.
- Add `positiveOrdersCount` and `negativeOrdersCount` to
  `PortfolioTokenSummary`; the API derives them from each active order's
  `totalPnlUsd` sign (falling back to unrealized when total is unavailable).
  Profit and loss counts flank the green/red proportional bar (profit left,
  loss right), with no caption below it.
- The inline order list uses the existing trade groups:
  - checkbox toggles bulk selection; the footer shows `Продать · N`;
  - clicking the rest of an order row selects it, matching the checkbox;
  - the order's `Продать` button opens that single close drawer;
  - each order shows P&L with return %, current price, purchase price, its share
    bar, tokens, invested and capital; order count is intentionally absent.
- Purchase price is green when it is below the current price and red when it is
  above. The per-order share bar is green for a profitable order and red for a
  losing one, and reports the order's percentage of the token's active invested
  capital as a bare `X%`.
- Token quantities use the shared `formatTokenAmountForPrice` rule: whole
  tokens at a price of $0.10 or less, two decimals above that, rounded down so
  a sell never exceeds the balance. Amounts that would round to zero keep up to
  eight decimals. The same rule is used in Overview, the trade drawer and the
  manual order form; `Остаток` labels become `Токены`. The consolidated
  quantity is shown without the token symbol.
- At 1850px and wider, the order cards offset the nested expansion inset so the
  common columns align exactly with the consolidated row: `Токены` under
  `Кол-во`, then `Инвестировано` and `Капитал`, and the order action button's
  right edge under `Купить`. The bulk-selection header reserves its 32px height
  so `Продать · N` appearing on selection does not shift the order list.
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
- `token-amount.test.ts` covers price-aware rounding and the non-zero fallback.
- Playwright phase 5 expands the BASED row, opens Buy, checks the new order
  metrics and bare share percentage, verifies at 1920px that the order columns
  line up with the consolidated columns and that the action button edges match,
  checks that selecting an order does not move the list, then selects two
  orders, opens the bulk sell drawer, and verifies the chart is absent.
- Full `pnpm test`, format/lint/typecheck/build remain green.
