---
id: ADR-0107
type: adr
number: 0107
slug: apr-notion-remainder-writeoff
title: 'Write off the bad APR remainder imported from Notion'
status: accepted
date: 2026-12-05
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0107-apr-notion-remainder-writeoff.md
migratedAt: 2026-12-26
---

# ADR 0107 — Write off the bad APR remainder imported from Notion

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0107-apr-notion-remainder-writeoff.md`.

- Status: accepted, 2026-12-05.
- Owner request: the APR token showed a remaining position that was a bad
  calculation in Notion and was imported into the ledger; write it off.

## Context

APR has 58 imported lots. All are closed except group
`61829e98-0452-4f86-acc2-da21e1d9caac`, which has `41 APR` remaining with
`4.77855478 USD` remaining cost basis. The group was `partial`; the remainder is
4.8% of the original 858 APR and therefore far above the dust write-off limits
(`0.10 USD` and `0.1%`).

## Decision

Add an internal `LedgerService.writeOffRemainder` repair path. It uses the same
write-off transaction shape as dust cleanup (wallet asset decrease, Equity
increase, FIFO consumption with zero proceeds), but bypasses only the dust
thresholds. It is not exposed through the public dust route; the reason is
mandatory and the transaction is audited.

Write off group `61829e98…`:

- transaction `fab1514b-69fe-4e0e-8185-05b6dc9cb73e`;
- type `adjustment`, subtype `adjustment`, source `manual`;
- `41 APR` at `4.77855478 USD` cost;
- postings: `Tangem BSC -41 APR / -4.77855478 USD`, `Equity +41 APR /
+4.77855478 USD`;
- reason: bad Notion calculation imported into the ledger, approved by the
  owner on 2026-12-05;
- audit: `accounting.transaction_created`.

## Consequences

- APR remaining lots are now zero; the group is closed and the token no longer
  shows a position.
- The `4.77855478 USD` cost is realized as a loss against Equity, not invented
  proceeds.
- The public `write-off-dust` endpoint still enforces the dust limits; only the
  internal repair path can write off a larger remainder.

## Evidence

- Deployed with the repair code as `576cdb4` /
  `137994b5-b6bf-4e78-a9bc-3efe0244f503`; the data repair itself was applied
  before the code deploy.
- Pre-repair encrypted backup `nexter-2026-12-04T21-59-17-690Z.dump.enc` (dump
  SHA-256 `fc70c9c6b6ab138c1ee7b1b9fccc0f74bd2167ad733348fb43aeae0db2f1fe3a`,
  encrypted `4ccd9093416a983c3ad02ac3442fc60541dbdf47642862b6ff9069a95eccd646`).
- Post-check: no APR lot has `remaining_amount > 0`; group is `closed`.
