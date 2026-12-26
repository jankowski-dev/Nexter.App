---
id: ADR-0111
type: adr
number: 0111
slug: kyber-nomiswap-source-receiver
title: 'Exclude Nomiswap stable routes with pool source receivers'
status: accepted
date: 2026-12-08
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0111-kyber-nomiswap-source-receiver.md
migratedAt: 2026-12-26
---

# ADR 0111 — Exclude Nomiswap stable routes with pool source receivers

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0111-kyber-nomiswap-source-receiver.md`.

- Status: accepted, 2026-12-08.
- Owner request: USDC → POP buys failed with «Получатели входа не прошли проверку».

## Context

The 2026-12-08 19:30–19:39 UTC USDC → POP builds (`0fa404b5…`, `730b9b5f…`, `fbe4afcb…`,
`44f1583a…`, `17dc6b3c…`, `34d44463…`, `db2d794b…`, `89201ede…`) were cancelled with
`SWAP_RECEIVER_MISMATCH`. The quotes used the same two-hop route:

1. `nomiswap-stable` pool `0x1e40450f8e21bb68490d7d91ab422888fb3d60f1`: USDC → USDT;
2. `pancake-v3` pool `0xe5ce5bc4785cd2a246151364f5a190cee3fdb142`: USDT → POP.

A diagnostic build on production for order `17dc6b3c…` showed:

- `callTarget` = the allowlisted executor `0x8f10b468b06c6fd214b65f87778827f7d113f996`;
- `srcReceivers` = [`0x1e40450f8e21bb68490d7d91ab422888fb3d60f1`] — the Nomiswap pool;
- `srcAmounts` = the full 50 USDC input;
- allowlist = only the executor.

The calldata guard correctly rejected this because source receivers must point at an allowlisted
executor. The receiver is the first-hop pool, not an executor, so the failure is deterministic for
that route. A successful route from the same period used `pancake-infinity-cl` / `uniswap-v4` for
the USDC → USDT leg and passed validation.

## Decision

Exclude the `nomiswap-stable` source from Kyber BSC route queries by sending
`excludedSources=nomiswap-stable`. The calldata allowlist stays unchanged: a route whose source
receiver is not the executor is still rejected.

Verification from the production container with the exclusion:

- route: `pancake-infinity-cl-fairflow` → `pancake-v3`;
- `srcReceivers` = [`0x8f10b468…`] (the allowlisted executor);
- `srcAmounts` = 50 USDC;
- `validateKyberSwapBuild` returned no issues;
- quoted output was 1,085,081 POP, above the rejected Nomiswap route.

## Consequences

- USDC → POP builds avoid the failing Nomiswap stable leg and proceed with the normal executor.
- BSC quotes may be slightly different because Nomiswap stable liquidity is not considered.
- The fail-closed source-receiver check remains active for every other DEX/route.
- No schema, API contract, ledger or UI change.

## Evidence

- Diagnostic order: `17dc6b3c-08fa-4571-b21d-f39d5ce024c2`.
- Kyber build decoded `srcReceivers` = `0x1e40450f8e21bb68490d7d91ab422888fb3d60f1`, while the
  allowlist was `0x8f10b468b06c6fd214b65f87778827f7d113f996`.
- Regression tests: `kyber-swap.client.spec.ts` asserts the BSC route URL includes
  `excludedSources=nomiswap-stable` and Ethereum does not.
- Production verification script was run read-only over SSH; it only queried the order and called
  Kyber route/build. No database or chain state was changed.

## Rollback

Remove the `excludedSources` parameter from `KyberSwapClient.getRoutes`; no migration or data
repair is required. The previous application image remains the rollback target.
