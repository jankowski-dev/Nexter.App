> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# Sandbox Runbook

Owner-only `Песочница` is a factory of paper strategies: a saved preset and one historical replay per strategy over stored 1h candles. Virtual money only; no wallets, keys, signing, exchange orders or real-ledger writes. The old live paper runner, live controls and regime/ranker layer were removed by ADR 0098.

- Factory design: `docs/archive/superpowers/specs/2026-12-02-strategy-factory-design.md`
- Cleanup design: `docs/archive/superpowers/specs/2026-12-03-sandbox-live-cleanup-design.md`
- Cleanup ADR: `docs/adr/0098-sandbox-live-cleanup.md`
- Historical replay ADR: `docs/adr/0085-sandbox-historical-replay.md`

## Product shape

- `Стратегии` — preset CRUD/archive and promotion of a completed matching run into robot creation.
- `Прогон` — one-strategy replay form, factory journal, report/chart/PDF/JSON, favorite/verdict/notes.
- There are no `Обзор`, `Запуски`, live `Журнал`, live `Отчёты`, `/sandbox/overview` or `/sandbox/runs` routes.
- The worker uses advisory lock `nexter:sandbox-replay-worker`; it runs in a worker thread and persists a gzip candle snapshot.

## Tables

Factory tables kept:

- `sandbox_tokens` — owner token universe;
- `sandbox_candles` — stored 1h history;
- `sandbox_replays` — replay journal, frozen strategy and report;
- `strategy_presets` — reusable parameter presets.

Tables dropped by migration `0060`:

- `sandbox_reports`, `sandbox_intents`, `sandbox_equity_points`, `sandbox_ledger_entries`, `sandbox_trades`, `sandbox_positions`, `sandbox_events`, `sandbox_run_tokens`, `sandbox_runs`.

The six legacy replay rows (`strategy_key is null`) are deleted by the same migration. The factory acceptance run `Q_#1` remains.

## Enable / disable

| Variable          | API | Replay worker | UI                       |
| ----------------- | --- | ------------- | ------------------------ |
| `SANDBOX_ENABLED` | yes | yes           | yes (otherwise disabled) |

When off, each data route returns `404 SANDBOX_DISABLED`, the replay worker does not claim new rows, and existing factory rows stay intact. Queued replays resume when the flag is on again.

## Historical replay (`Прогон`)

- `POST /sandbox/replays/preflight` checks coverage; a partial window needs explicit `allowPartial`.
- `POST /sandbox/replays` requires `strategyKey`; the server resolves the registry definition, validates params and freezes `strategyKey`/`strategyVersion`/`strategyParams`.
- `GET /sandbox/replays` lists only strategy-backed factory runs; legacy rows are not a supported product path.
- `GET /sandbox/replays/:id/chart` reads evaluation-window candles and action markers from the stored snapshot.
- `GET /sandbox/replays/:id/decisions` re-runs the frozen strategy provider on demand, caches by report hash, and never mutates the replay.
- `PATCH /sandbox/replays/:id` changes only name/favorite/verdict/notes.
- Archive is a soft `archived_at`; only queued replays can be cancelled.
- The worker uses a 15-minute hard bound. A worker error, non-zero exit, timeout or missing report marks the replay `failed` with a sanitized message.

## Presets and promotion

- Presets are strategy/version/params snapshots; `status` is `draft`, `testing`, `promising`, `promoted` or `archived`.
- Promotion requires a completed owner replay linked by `presetId` or matching strategy/version/params; the source run is recorded.
- Promotion never starts a robot; it only prefills robot creation.

## Migration `0060` — destructive cleanup

Apply only after the code-only cleanup deploy, an encrypted backup and a restore check.

1. Confirm the code-only deploy is healthy and `/overview`/`/runs` return 404.
2. Take the encrypted backup and record dump/encrypted SHA-256 values.
3. Restore the dump into a disposable database and verify the ledger invariants and row counts.
4. Confirm the owner approved the destructive operation in the ADR.
5. Apply `node packages/db/dist/migrate.js` as the owner/migration role.
6. Verify 61 migrations, `/health` and `/ready` 200, `sandbox_replays` contains `Q_#1` only, the nine live tables are absent, and the four factory tables remain.
7. Verify a new factory replay can still be created and its report/chart/decisions work.

Rollback is restore from the pre-drop encrypted backup plus the previous image. There is no in-place down migration.

## Manual verification after deploy

1. Open `Крипта → Песочница → Стратегии`; create a preset and confirm `Черновик`.
2. Open `Прогон → Новый прогон`; select 1–3 tokens with full 1h coverage, a 30/90/180-day period and the preset strategy.
3. After `completed`, check metrics, `reportHash`, PDF and JSON downloads, chart actions and the decisions journal.
4. Save favorite/verdict/notes; archive and confirm the row remains readable.
5. Promote the completed preset and confirm the robot form prefills strategy and params.
6. Confirm `Обзор`, `Запуски`, live `Журнал`, live `Отчёты`, `/overview` and `/runs` are gone.

## Data provider smoke (opt-in)

The data-provider smoke is `apps/api/test/sandbox-data-smoke.e2e.spec.ts`. It fetches real 1h candles and does not touch Postgres. Run it only when provider access is intended.

## Rollback

- Code rollback: redeploy the previous image; factory rows remain readable.
- Database rollback after `0060`: restore the pre-drop encrypted backup, then deploy the matching previous image.
- Never retry an old swap, wallet or live-run operation from the removed sandbox path.
