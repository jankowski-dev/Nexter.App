---
id: ADR-0100
type: adr
number: 0100
slug: reconcile-failed-swap
title: 'Reconcile a landed swap marked failed'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0100-reconcile-failed-swap.md
migratedAt: 2026-12-26
---

# ADR 0100 — Reconcile a landed swap marked failed

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0100-reconcile-failed-swap.md`.

- Status: accepted, 2026-12-04.
- Owner request: the POP balance stayed near 18–19M after two USDC → POP buys; find the missing tokens.

## Context

On 2026-12-04 the owner swapped XNY for USDC twice and used the proceeds to buy POP twice:

| Time (UTC) | Order       | Flow              | On-chain result                                                            | Ledger result                 |
| ---------- | ----------- | ----------------- | -------------------------------------------------------------------------- | ----------------------------- |
| 10:56      | `c0a45b56…` | 16,236 XNY → USDC | tx `0x39b51fae…` at block `137366899`, 63.979386024386490174 USDC received | missing                       |
| 10:58      | `c7786ea3…` | 64 USDC → POP     | 1,256,879.610725538110867993 POP received                                  | posted, but USDC ran negative |
| 11:55      | `60693f79…` | 16,214 XNY → USDC | 63.378787932259966976 USDC received                                        | posted                        |
| 11:58      | `684712be…` | 63.9 USDC → POP   | 1,272,644.355627310417610541 POP received                                  | blocked by `NEGATIVE_BALANCE` |

The first XNY → USDC transaction landed, but the wallet returned its hash to the app only at 11:49. By then the order row held a later build's calldata, so the tracker compared the hash with the wrong calldata and marked the order `FAILED` (`calldata_mismatch`) before reading the successful receipt. Because the 63.979 USDC inflow was never posted, the 10:58 POP buy drove the wallet USDC balance negative. The 11:58 POP buy was then rejected by the non-negative balance guard, even though the POP was already in the wallet. The XNY ledger also still showed the 16,236 XNY that had been sold.

On-chain evidence for the missing leg:

- tx `0x39b51fae3b411e9fc76c3d00eec88f741d1ea306aa2f4726febcc562c0dd51dc`;
- block `137366899`, timestamp `2026-12-04 10:56:55+00`;
- XNY `Transfer` from the wallet: `16236.000000000000000000`;
- USDC `Transfer` to the wallet: `63.979386024386490174`.

## Decision

1. Migration `0062` restores order `c0a45b56-f53d-4ec1-b2a0-52351afce458` to `CONFIRMED` with the real block, executed amounts and timestamp, clears tracking errors, writes a `confirmed` swap event and an owner-scoped `swap.order_reconciled` audit entry.
2. The existing swap tracker then accounts the order through the normal swap path, including FIFO consumption of the linked XNY group `d5c06a92…`. No ledger rows are written by SQL.
3. The repair deliberately leaves the gas fee unset. The BNB wallet already reflects that spend, but the matching BNB top-up is not in the ledger; posting the fee now would make the BNB wallet negative and block the swap accounting. The omitted fee is about `$0.017`.
4. Once the repair posts, the pending 11:58 POP buy can pass the balance guard and be accounted on its next tracker retry. The expected POP total is `20,715,374.865316450256060743`.

## Consequences

- The ledger records the previously missing XNY, USDC and POP movements; the POP balance matches on-chain exactly. Small pre-existing dust differences remain in XNY (on-chain `1.3249219588187195` vs ledger `0`) and USDC (on-chain `0.03593917256976993` vs ledger `0.130388921062249036`) and are outside this repair.
- The 11:58 POP buy is no longer lost; the earlier 10:58 buy remains as posted.
- The failed order is no longer a dead-end for accounting, but its original `failed` event remains visible in the order journal next to the reconciliation event.
- No schema change. Rollback is a restore of the pre-repair encrypted backup, or a compensating ledger transaction plus reverting the order status.

## Evidence

- Pre-repair encrypted backup: `nexter-2026-12-04T12-27-23-438Z.dump.enc`; dump SHA-256 `84c8ee383e91bb617d7742efb998d3bec518b60c1f8e86f12ae49dd9bc60b066`, encrypted SHA-256 `d00a165db279c3e98eb8a41f623637a1ce2bfa4fa8232e88473676cc1f3a347f`.
- Before repair: POP lots `19,442,730.509689139838450202`; wallet USDC `0.051002896675758862`; wallet XNY `16,236.000000000000000000`.
- After repair (verified in production): POP lots `20,715,374.865316450256060743`; wallet USDC `0.130388921062249036`; wallet XNY `0`; order `c0a45b56…` accounting transaction `d241a38b-0bb2-4065-b308-1ab071fa069a`; order `684712be…` accounting transaction `d7401ba0-9b9d-4248-a426-ab1c8e416f73`.
- The repaired XNY group `d5c06a92…` is closed; its consumption is `16,236 XNY`, cost basis `100.00000000`, proceeds `63.97938602`, realized `-36.02061398`.
- Migration applied to production at `2026-12-04 12:29 UTC`; the tracker confirmed/accounted both orders within the same minute.
- Deployed as `5d4a142` / `b84db9b1-920f-4715-8314-dd2aede72301`; production `/health`/`/ready` 200, bundle `assets/index-C33eqBTu.js`, 63 migrations, zero confirmed swap orders without accounting.
