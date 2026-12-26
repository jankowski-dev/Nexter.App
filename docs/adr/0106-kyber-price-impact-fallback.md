---
id: ADR-0106
type: adr
number: 0106
slug: kyber-price-impact-fallback
title: 'Price-impact fallback for Kyber routes without `priceImpact`'
status: accepted
date: 2026-12-05
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0106-kyber-price-impact-fallback.md
migratedAt: 2026-12-26
---

# ADR 0106 — Price-impact fallback for Kyber routes without `priceImpact`

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0106-kyber-price-impact-fallback.md`.

- Status: accepted, 2026-12-05.
- Owner report: a 10 USDC → POP buy was blocked with "Цена слишком сильно
  изменится из-за размера суммы" even though the order was small.

## Context

Kyber's route for USDC → POP returned no `routeSummary.priceImpact`. The API
then derived a fallback impact from the provider's USD valuations:

- `amountInUsd = 9.93216230`;
- `amountOutUsd = 9.66589894`;
- derived impact = 268 bps, above the configured 200 bps limit.

The route output was `215,873.046 POP`. At the app's own market quote
(`0.00004645 USD`) that output is worth about `10.03 USD`, so the 2.68% "loss"
was caused by the provider valuing POP at a different/stale price, not by price
impact. The block was a false positive and pushed the owner to swap externally
and enter the buys manually.

## Decision

- If Kyber returns `priceImpact`, use it as the authoritative provider value.
- Also compute impact against our own `market_quotes`:
  - buy: `amountOut × tokenOut.priceUsd` versus `amountInUsd`;
  - sell: `amountIn × tokenIn.priceUsd` versus the cash output amount.
- When both values exist, use the larger one. When only one exists, use it.
- Only when neither exists, keep the old provider-USD fallback.
- Do not use provider input/output USD values as a price-impact signal when a
  market quote or provider impact is available.

The same guard remains in preview, quote and build paths. A real provider impact
above `SWAP_MAX_PRICE_IMPACT_BPS` or a real market-price impact above the limit
still returns `SWAP_PRICE_IMPACT_TOO_HIGH`.

## Consequences

- Small POP buys are no longer blocked by stale provider USD values.
- The app now needs a current market quote for the non-cash side; if it is
  missing, the conservative provider-USD fallback still applies.
- The preview UI can show a real impact instead of an empty field when Kyber
  omits it.

## Evidence

- Deployed as `4d4a9e5` / `9caed099-c178-4545-80b7-4f99c35297a8`; no schema
  change.
- Live Kyber gateway route on 2026-12-04: 10 USDC → `215,873.046 POP`,
  `amountInUsd 9.93216230`, `amountOutUsd 9.66589894`, no `priceImpact`.
- API e2e `applies the fraction-based price impact gate and USD fallback`
  now covers a stale provider output USD (`0.80`) with a market quote that
  implies a 1% impact; the quote succeeds with `priceImpactBps = 100`.
