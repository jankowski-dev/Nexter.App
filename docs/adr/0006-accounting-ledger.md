---
id: ADR-0006
type: adr
number: 0006
slug: accounting-ledger
title: 'Accounting ledger schema and FIFO model'
status: accepted
date: null
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0006-accounting-ledger.md
migratedAt: 2026-12-26
---

# ADR 0006 — Accounting ledger schema and FIFO model

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0006-accounting-ledger.md`.

## Status

Accepted for Phase 3.

## Context

Phase 2 established authentication and security. Phase 3 adds the append-only accounting core: accounts, assets, transactions, postings, trade groups, lots, and manual prices. The schema must support the invariants in `docs/archive/specs-v1/accounting-spec.md` without introducing swap or import logic yet.

## Decision

### Reference data

- `chains` stores `bsc` and `ethereum`; BSC is the primary chain.
- `assets` are per chain (`chain_id`, `symbol` unique). This lets the same ticker have different decimals on BSC and Ethereum.
- Seed assets: BSC — USDC, USDT, XNY, BASED, APR, POP, LINK, BNB; Ethereum — USDC, USDT, LINK, BASED, APR, ETH.
- USDC and USDT are stablecoins and cash equivalents on both chains. Contract addresses are intentionally left unset until the token registry phase; unknown token decimals default to 18 and can be corrected before import.

### Accounts

- `accounts` belong to a user and have a type: `wallet`, `external`, `income`, `expense`, `equity`.
- Every user receives system accounts `External`, `Income`, `Expense`, `Equity`, plus wallet accounts `Tangem BSC` and `Tangem Ethereum`.
- Wallet accounts are the only accounts that must never have a negative asset balance. System accounts are reporting/counterparty accounts and may be negative.
- Account names are unique per user, which makes bootstrap idempotent.

### Ledger

- `transactions` is append-only and has `type`, `source`, optional `source_id`, `occurred_at`, and optional `trade_group_id`.
- `postings` are signed decimal amounts (`numeric(36,18)`) and signed USD values (`numeric(24,8)`). Money is never stored as a JS number.
- For every transaction and asset, `sum(postings.amount) = 0`.
- Negative wallet balances are rejected before insert. Manual writes take a per-user PostgreSQL advisory transaction lock, so concurrent requests re-check the balance under the lock.
- `source_id` is unique per user/source when present. Manual POSTs accept an `Idempotency-Key` header and replay the existing transaction.
- Deletes are not exposed. Corrections must be new `adjustment` transactions. Adjustment reasons are stored in `notes` and in the audit payload.
- Asset amounts are validated against `assets.decimals`; wallet/asset chain mismatches are rejected.

### Trade groups and lots

- A `trade_group` represents a user-facing trade/round trip. Manual buys create a group; sells consume global FIFO lots and update group status.
- `lots` are global per asset, not per account. Acquisitions create lots; disposals consume oldest lots first.
- `lot_consumptions` records amount, cost basis, proceeds, and realized P&L per consumed lot. Withdrawals of non-cash assets are disposals at the provided USD value and realize P&L; cash withdrawals remain capital flows.
- Stablecoins do not create lots; their balances are tracked by postings.
- Gas is posted as a movement of the gas asset. By default it is included in acquisition cost basis and deducted from sale proceeds according to `settings.include_gas_in_cost_basis`.
- Fees that are not capitalized into a lot or deducted from realized disposal P&L are recorded in `transactions.fees_usd` and subtracted in dashboard total P&L.
- Execution cost is informational only and is never subtracted twice.

### Prices and reporting

- Phase 3 uses manual prices in `prices` (`source = manual`). No third-party price API is added in this phase.
- Cash equivalents are valued at $1 in Phase 3; explicit USD for cash legs must equal the token amount. Manual prices for cash equivalents are ignored until a depeg flag is implemented.
- Fee USD values must be positive when a fee is present; for a cash fee asset they must equal the fee amount.
- Positions and dashboard summaries are derived from postings, lots, and the latest manual price.
- Equity = cash equivalents at $1 + positions at the latest price.
- Net deposits = deposits − withdrawals; total P&L = realized disposals + unrealized + income + adjustments − non-capitalized fees.
- Income is reported separately (`incomeUsd`) so equity − net deposits reconciles with total P&L; the disposal formula `realized = proceeds − cost basis − fees` is unchanged.
- Withdrawals of non-cash assets are treated as disposals at the provided USD value and realize P&L (cash withdrawals remain capital flows).
- Positive adjustments are reported separately (`adjustmentsUsd`) and included in total P&L; adjustment reasons are audited.
- Non-capitalized fees are reported separately (`feesUsd`) and subtracted in total P&L.
- Total P&L = realized disposals + unrealized + income + adjustments − non-capitalized fees.

### Deferred

- Portfolio snapshots, watchlist, imports, swaps, on-chain reconciliation, and price providers are later phases.
- Token contract addresses, verified decimals, and CoinGecko IDs can be filled by the import/token-registry phases.

## Consequences

- The ledger is auditable and append-only from the start.
- Global FIFO keeps the MVP simple; per-account lots can be added later without changing postings.
- Manual prices mean unrealized P&L is only available after the owner enters prices; missing prices are returned as `null`, not invented.
- Unknown token decimals are a known data-quality flag until the token registry is populated.
