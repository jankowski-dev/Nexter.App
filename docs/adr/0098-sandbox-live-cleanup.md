# ADR 0098 — Sandbox live/legacy cleanup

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

- Code-only deployment: `<to be filled in Task 10>`
- Pre-drop encrypted backup: `<to be filled in Task 10>`
- Dump SHA-256 / encrypted SHA-256: `<to be filled in Task 10>`
- Restore-check result: `<to be filled in Task 10>`
- Destructive deployment and migration `0060`: `<to be filled in Task 10>`
- Rollback image: `<to be filled in Task 10>`
