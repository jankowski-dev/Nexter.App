---
id: ADR-0102
type: adr
number: 0102
slug: external-pop-buy-repair
title: 'Record the missing external POP buy'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0102-external-pop-buy-repair.md
migratedAt: 2026-12-26
---

# ADR 0102 — Record the missing external POP buy

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0102-external-pop-buy-repair.md`.

- Status: accepted, 2026-12-04.
- Owner request: two POP purchases were made through an external exchange and entered manually; only one was visible in Operations and in the token balance.

## Context

The owner could not build a POP buy through the UI on 2026-12-04: the 18:07 and 18:12
USDC → POP orders were cancelled with `SWAP_RECEIVER_MISMATCH`. They bought POP externally and
entered the operations manually.

On-chain evidence shows two incoming POP transfers to the `Tangem BSC` wallet:

| #   | Block     | Time UTC | POP                        | Transaction                                                          |
| --- | --------- | -------- | -------------------------- | -------------------------------------------------------------------- |
| 1   | 137425734 | 18:18:26 | 628,850.950474419189498564 | `0x86e3f71f9477b55c26a4b415f8e0a7c6caa0ff62fe945b49755e78924a2d6d58` |
| 2   | 137425865 | 18:19:25 | 628,194.4132061717         | `0x98118eebcccf091019e22a0e15021c2ec3023cbcb52542d6c6b9755e6f4792c7` |

Only the second was in the ledger as manual buy `18bf0ad8…` (628,194 POP, $29.97, group
`6030e766…`). The first was missing. The manual POSTs at 18:22:54 and 18:22:58 returned 400 and
created no transaction; the API returned validation/balance errors, so the UI had nothing to
show in Operations. The interface failures are build-stage `SWAP_RECEIVER_MISMATCH` cases and
belong in `Крипта → Ордера`, not in the ledger.

## Decision

Record the missing external buy through the normal `LedgerService.createManual` path, not by
writing postings/lots directly:

- transaction `72a86740-36f5-4f4e-aa78-75e99cbdaf00`, type `trade`, subtype `buy`, source
  `manual`, source id `external-pop:0x86e3…`;
- account `Tangem BSC`, asset POP, amount `628850.950474419189498564`, USD `29.97`;
- occurred date `2026-12-04 09:00:00+00` to match the owner's date-only manual entry, with the
  actual `18:18:26 UTC` and tx hash in the notes;
- new open group `2311bfc2-8711-4fc4-97b7-b84923bab337` and lot.

The operation is audited by `accounting.transaction_created`; the existing ledger append-only
rules apply.

## Consequences

- POP lots now total `21,972,419.815790869445559307`; the ledger records both external buys.
- The two purchases are now visible in Crypto Operations under the same 2026-12-04 date.
- The remaining on-chain/ledger POP difference is about `6,167` POP and is a separate
  reconciliation question, not one of these two purchases.
- The 18:07/18:12 build failures remain a separate provider/validation issue; the reconciler
  does not fix a swap that never reached signing.

## Evidence

- Pre-repair encrypted backup `nexter-2026-12-04T18-23-07-502Z.dump.enc` (dump SHA-256
  `53e40e46d8a6d21762d9bf7a637f70b2f93496169334cd27b89a21269b6452f4`, encrypted
  `16358ea94e46cd0d3bd046a332e58e8b760f6429eaad0798ad0c210578c6c043`), taken before this
  repair.
- Repair transaction `72a86740-36f5-4f4e-aa78-75e99cbdaf00`; group
  `2311bfc2-8711-4fc4-97b7-b84923bab337`.
- Postings: wallet `+628850.950474419189498564 POP / +29.97 USD`, External
  `-628850.950474419189498564 POP / -29.97 USD`, plus the USDC quote legs.
- Audit: `accounting.transaction_created` for the repair transaction.

## Follow-up

The new reconciler intentionally matches `swap_orders` by token flow; it does not create manual
buys from arbitrary exchange deposits. If the owner wants automatic protection for this class,
add an "unaccounted inbound transfer" notification/review that surfaces a wallet inflow with no
ledger link and asks for the USD cost, rather than inventing a cost basis.
