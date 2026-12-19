# ADR 0113 — Overview position visibility and capital account selection

- Status: accepted, 2026-12-19 (additive migration `0066_owner_ui_finance`).
- Related: ADR 0103 (finance dashboard account selection), owner batch 2026-12-19.

## Context

Two owner-requested UI features need small server-side preferences so they survive reloads and
devices without touching accounting data:

1. **Forget a token position in Trading Overview.** A delisted token (POP) still has open lots that
   the owner wants to keep in accounting/statistics but hide from the Overview positions block and
   its active summary cards. The owner also wants to bring it back visible without closing it.
2. **Choose which finance accounts form capital.** Some accounts (e.g. investment accounts) should
   not inflate the "Чистый капитал" / "Активы" figures while still participating in operations,
   journal and statistics. Accounts are added over time, so hardcoding the exclusion is wrong.

## Decision

Add two nullable/defaulted columns in additive migration `0066_owner_ui_finance`:

- `trade_groups.hidden_at timestamptz NULL` — set on all current non-closed groups of an asset by
  `PATCH /api/v1/trade-groups/visibility` (`{ assetId, hidden }`, strict audit
  `accounting.trade_group_visibility_updated`). New groups created later have `hidden_at = NULL`,
  so a new buy becomes visible again. Closed/zero-remaining groups are unaffected and remain in all
  statistics. `GET /api/v1/portfolio/token-summaries` returns active summaries in `data` and
  hidden-only open summaries in `hidden` (each built from its own set of groups; a token with both
  hidden and active groups appears once in each list).
- `finance_accounts.include_in_capital boolean NOT NULL DEFAULT true` — toggled through
  `PATCH /api/v1/finance/accounts/:id { includeInCapital }` with before/after audit. Existing and
  newly created accounts default to included; archived accounts are not listed in Settings.
  `GET /api/v1/finance/summary` computes `assetsBase`, `liabilitiesBase` and `netWorthBase` only
  from included accounts; cash-flow months/categories/transaction counts and finance statistics
  are unchanged and continue to use all accounts.

## Consequences

- No ledger, lot, swap, tax or report data changes; hiding is presentation preference only and is
  reversible at any time (`hiddenAt = null`).
- Migration is additive and inert for the previous image; rollback is a redeploy of the previous
  image, columns may remain dormant. No data restore required.
- Legacy Trading Overview consumes only `data`, so forgotten groups are absent there too; full
  accounting remains available in Orders, Tokens, Journal and Statistics.
