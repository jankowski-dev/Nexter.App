---
id: ADR-0109
type: adr
number: 0109
slug: trade-drawer-compact-fields-and-amount-rounding
title: 'Trade drawer field layout and token-amount rounding'
status: accepted
date: 2026-12-05
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0109-trade-drawer-compact-fields-and-amount-rounding.md
migratedAt: 2026-12-26
---

# ADR 0109 — Trade drawer field layout and token-amount rounding

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0109-trade-drawer-compact-fields-and-amount-rounding.md`.

- Status: accepted, 2026-12-05.
- Owner request: put the open date next to the token/status, rename and
  rearrange the trade metrics, remove the separate market/Kyber row, move only
  the price difference into the receive card, shorten the minimum-out copy, and
  avoid long fractional token amounts that KyberSwap often rejects.

## Decision

- The open date and holding days move from the bottom of `TradeSummary` to the
  token/status row: `Открыта DD.MM.YYYY · N дн.`
- Trade metrics are renamed to `Курс покупки`, `Текущий курс`, `Остаток` and
  `Инвестиции`. The `всего` value is shown on the same line to the right of the
  `Инвестиции` value instead of a second line. The same labels apply to the
  multi-order summary.
- The standalone `Рынок / KyberSwap / Разница` card is removed. Only the signed
  difference remains, in the top-right of the `Получите …` card, with a
  `Разница к рынку` title.
- The minimum receive line is shortened to `Минимум: <amount>`.
- Token amounts are rounded for the trade drawer using the token price:
  - price ≤ `0.1 USD`: floor to a whole token;
  - price > `0.1 USD`: floor to two decimals;
  - if the rounded value would be zero, keep the original amount so a tiny
    remainder is not silently lost.
    Rounding is downward so a sell never exceeds the remaining balance. It applies
    to the sell amount prefill/percent buttons/blur, the displayed remaining
    amount, the receive and minimum values, and multi-close totals. Quotes and
    ledger transactions still use the exact rounded input string; no financial
    value is rounded only for display while sending a different amount.
- The existing compact drawer/status layout from ADR 0108 remains.

## Consequences

- Long POP-like quantities such as `420444.90581796374` become `420444` in the
  sell field, while a token above $0.10 keeps two decimals.
- A full close may leave a sub-token remainder when the token is cheap; that is
  intentional and avoids sending an amount larger than the wallet balance.
- The price difference no longer consumes a separate full-width row.

## Evidence

- `roundSwapTokenAmount` unit tests cover cheap tokens, two-decimal tokens,
  zero-floor protection and missing market price.
- Playwright buy and two-order sell drawers still fit at 1440×900 without body
  scroll; phase5 covers the updated labels indirectly.
