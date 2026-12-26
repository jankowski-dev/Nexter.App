---
id: ADR-0099
type: adr
number: 0099
slug: swap-partial-pnl-correction
title: 'Correct swap-close realized P&L'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0099-swap-partial-pnl-correction.md
migratedAt: 2026-12-26
---

# ADR 0099 — Correct swap-close realized P&L

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0099-swap-partial-pnl-correction.md`.

- Status: accepted, 2026-12-04.
- Owner request: fix incorrect profit/P&L numbers after a partial sale.

## Context

A swap close consumed the sold token with `proceedsUsd = inUsd` (the pre-swap valuation of the token given), instead of `outUsd` (the value actually received in the output asset). For a partial sale this made `sellUsd` and `realizedPnlUsd` disagree with the cash received and the transaction postings. The code path is fixed in `fb27d40`; 19 historical swap disposals still have the old values.

Verified production impact before repair: 19 swap disposal transactions, old total consumption proceeds `1390.89319278`, corrected total `1400.70747497` (difference `+9.81428219`). Every corrected total matches exactly one positive transaction posting.

## Decision

1. Keep the code fix: swap consumption uses `outUsd` as proceeds.
2. Backfill the 19 historical swap disposals in migration `0061`: allocate the corrected output value pro rata to the existing consumption rows (by their old proceeds), set `proceeds_usd` and `realized_pnl_usd = proceeds - cost_basis`, and leave fees/reporting unchanged.
3. Record an owner-scoped `audit_log` entry `accounting.swap_proceeds_repaired` with the verified before/after totals.
4. Do not change cash, postings, lots, trade-group statuses or any non-swap consumption.

## Consequences

- Historical realized P&L and sell totals become consistent with the actual swap output.
- Dashboard/statistics realized P&L changes by the corrected amount; cash/equity do not.
- Rollback is a restore of the pre-repair encrypted backup; there is no reverse migration.

## Evidence

- Pre-repair encrypted backup: `nexter-2026-12-04T11-14-00-031Z.dump.enc`.
- Dump SHA-256: `a606a7d8e7e9df7f1df4175d617a27c24b53d9aeb25948a76fa366d3b4f70f89`.
- Encrypted SHA-256: `c202a5194c2dc7a6af0be54c92f9d9c41a0888a604e16234062192e371108b80`.
- Restore check: local disposable restore passed; 1 user, 8 accounts, 908 transactions, 473 lot consumptions, 61 migrations.
- Code fix deployed as `fb27d40` / `8747c0bc-4748-41f4-8da0-2f30a5cfa241`; repair migration `0061` deployed as `0266408` / `d8b6df65-2152-4ef4-8449-813d767654e2`, 62 migrations. Production partial POP now has proceeds `0.11166995`, realized `-0.02776633`; audit entry present.
