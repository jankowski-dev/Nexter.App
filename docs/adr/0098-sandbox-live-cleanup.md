---
id: ADR-0098
type: adr
number: 0098
slug: sandbox-live-cleanup
title: 'Sandbox live/legacy cleanup'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: [ADR-0084, ADR-0086]
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0098-sandbox-live-cleanup.md
migratedAt: 2026-12-26
---

# ADR 0098 — Sandbox live/legacy cleanup

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0098-sandbox-live-cleanup.md`.

- Status: accepted, 2026-12-04.
- Owner approval: explicit approval of the cleanup design and all ten implementation tasks on 2026-12-03.
- Supersedes the live-forward part of ADR 0084 and the Stage 3 archive expectation in ADR 0086.

## Context

The strategy factory is deployed (`b12d8ea`, migration `0059`). Its acceptance run `Q_#1` completed with `momentum_breakout` v1, reconciled its ledger, produced 214 trades and 466 decisions, and promoted preset `ZCASH_#1` into the robot form.

The old live sandbox still had a 60-second forward runner, live controls, live read/report APIs, a regime classifier, an opportunity ranker, a portfolio allocator and a legacy `DecisionEngine`. The owner confirmed that the old run principle and its data are obsolete and asked for a clean removal rather than dormant tables or a Stage 3 read-only archive.

## Decision

1. Remove the live sandbox UI, API routes, runner, live controls and legacy decision layer. Only `Стратегии` and `Прогон` remain.
2. Require a frozen strategy for every new replay; provider decisions are the only replay decision path.
3. Keep the factory tables `sandbox_tokens`, `sandbox_candles`, `sandbox_replays` and `strategy_presets`.
4. Delete the six legacy replay rows (`strategy_key is null`); keep the factory acceptance run `Q_#1`.
5. Drop the nine obsolete live tables:
   `sandbox_reports`, `sandbox_intents`, `sandbox_equity_points`, `sandbox_ledger_entries`, `sandbox_trades`, `sandbox_positions`, `sandbox_events`, `sandbox_run_tokens`, `sandbox_runs`.
6. Run the destructive migration only after a code-only deploy, an encrypted backup, a restore check and this ADR. Record one owner-scoped `audit_log` entry for the cleanup.

## Consequences

- Stage 3 evidence and the six legacy replay reports are permanently removed from the product and database.
- `Q_#1` remains the first factory run; old replay hashes are not preserved.
- Rollback of the drop is a restore from the pre-deploy encrypted backup plus the previous image. There is no in-place down migration.
- The app role keeps DML least privilege; the migration runs as the owner/migration role.

## Evidence

- Code-only deployment: `56170dbb-d12b-488f-b338-02820f3b4d06` (`f9bfeb5`), bundle `assets/index-Dr9Q-Fkt.js`.
- Pre-drop encrypted backup: `nexter-2026-12-03T23-29-01-219Z.dump.enc`.
- Dump SHA-256 `3deddf3c93d9c2108a52afa6a7160905ad7ca0d19a696fd89d671d80ec7f4b90`; encrypted SHA-256 `960fba4283ca1f9e00d6cac3bafa8fee2342d7bfb2f224a2dd6faddbbf9f7c9d`.
- Restore-check result: PASS on a local disposable database; 87 tables, 60 migrations, 1 user, 8 accounts, 908 transactions, 6 live runs, 7 replays (6 legacy + `Q_#1`), 1 preset; ledger sums equal and zero orphan postings/lots/consumptions. Only live bot snapshot/quote tables moved after the dump.
- Destructive deployment and migration `0060`: `1d99f6f0-d4b8-4cc2-986b-b92f46ab7839` (`fc1ad8f`), 61 migrations, bundle `assets/index-Dr9Q-Fkt.js`.
- Rollback image: `56170dbb-d12b-488f-b338-02820f3b4d06` (`f9bfeb5`).
