> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Sandbox live/legacy cleanup — design

Status: approved by the owner on 2026-12-03. The factory foundation is already deployed as `b12d8ea` / `252988f8-d697-494c-922c-00df9b266a6a`.

## Intent

The sandbox now has one product direction: a saved strategy preset, one strategy per historical paper replay, and promotion of a completed preset into robot creation. The old live forward runner and its regime/ranker decision layer are no longer part of that product. Keeping them leaves reachable live controls, stale API routes, unused tables, duplicate strategy models and tests that will keep drifting.

This project removes the old live sandbox and legacy decision layer completely, including the old data, and leaves only the factory path. The owner explicitly chose a clean removal over keeping dormant legacy data or a read-only Stage 3 archive.

Acceptance evidence for starting this cleanup:

- `Q_#1` completed in production with `momentum_breakout` v1 on BSC token Q;
- 214 trades, 466 intents, 4,320 equity points, report hash `7e13ff8e…b56a30`;
- `reconciliationOk = true` and every reconciliation check passed;
- the decisions journal contains exactly one strategy;
- preset `ZCASH_#1` was promoted and the robot form prefilled `Импульсный пробой` with the preset parameters.

## Goals

- Leave two sandbox surfaces: `Стратегии` and `Прогон`. No `Обзор`, `Запуски`, live `Журнал`, live `Отчёты` or Stage 3 archive.
- Remove the live forward runner, live controls, live overview, live reads/reports and all live-run mutation routes.
- Remove the legacy `DecisionEngine`, regime classifier, opportunity ranker, strategy set/eligibility and the legacy decisions overlay from historical replays.
- Require a strategy for every newly created replay; legacy `strategy_key = null` rows are no longer a supported product path.
- Keep tokens, candles/coverage, presets, replay creation/read/report/chart/PDF/JSON, favorite/verdict/notes and promotion.
- Drop the obsolete live-run tables and delete the six legacy replay rows after backup and ADR.
- Keep the one factory acceptance run `Q_#1` as the first run of the new journal unless the owner later asks to delete it.
- Keep the paper-only boundary: no real money, wallet, signing, exchange execution or Stage 3 resume.

## Non-goals

- No change to the 14 strategies, their parameters, strategy versions or robot execution.
- No change to replay evaluation rules, fills, fees, slippage, metrics or report hashes.
- No change to the ledger, finance, swaps, vault or trading robots.
- No new real-money path.
- No attempt to preserve Stage 3 evidence or legacy replay reports.
- No drop of `sandbox_tokens`, `sandbox_candles`, `sandbox_replays` or `strategy_presets`.

## Constraints

- Stage 3 runs stay paused and unmodified until the destructive phase; the owner confirmed their evidence is no longer needed.
- The destructive migration needs an ADR, an encrypted pre-deploy backup, a restore check and explicit owner approval for that specific operation.
- The app role must not gain DDL or `DELETE`; the migration runs as the owner/migration role.
- `sandbox_replays` remains the factory journal. Only rows with `strategy_key is null` are deleted.
- Existing factory run `Q_#1` must remain readable after the change.
- UI copy is Russian; code identifiers/comments stay English.

## Approaches considered

1. **Keep old data dormant and remove only UI/code.** Safe and reversible, but leaves the tables, permissions and false dependencies the owner explicitly wants gone. Rejected.
2. **Delete old live tables and legacy replay rows after backup, keep factory tables.** Chosen: removes the obsolete model without rebuilding the factory schema.
3. **Drop every `sandbox_*` table and recreate the factory schema.** Unnecessarily destructive and would also delete tokens/candles/presets; no product benefit. Rejected.

The Stage 3 read-only archive was also considered and rejected by the owner: the data is not part of the new product.

## Target product shape

Tabs in `Песочница`:

- `Стратегии` — preset list, create/edit/archive, promote a completed matching run.
- `Прогон` — create a one-strategy historical replay, journal of factory runs, report/chart/PDF/JSON, favorite/verdict/notes.

Default tab is `Прогон`. Old hashes `#overview`, `#runs`, `#journal` and `#reports` fall back to `#replay`; `#strategies` stays. There is no `?run=` live selection and no live run picker.

## Backend removal

Remove the live-run path from `apps/api/src/modules/sandbox`:

- `SandboxRunnerService` and the 60-second live loop;
- `sandbox-live-tick.ts`, `sandbox-live-broker.ts` and their tests;
- live run create/update/start/pause/resume/stop/archive/close methods and routes;
- `GET /sandbox/overview` and live run reads (`/runs`, `/runs/:id`, positions, trades, intents, events, equity, live report JSON/Markdown);
- live-only report service and read service paths that have no remaining caller;
- live-run contracts: create/update/start requests, run summary/detail/position/trade/intent/event/equity/report/overview schemas and their tests.

Keep and adjust:

- `SandboxController` routes for status, tokens, coverage, presets and replays only;
- `SandboxDataService`, `SandboxTokensService`, replay worker/executor/repository/service, report/chart/PDF services and preset service;
- `SandboxEnabledGuard` and the feature flag;
- the replay worker no longer accepts a missing strategy: `strategy` is required in the executor input and worker adapter;
- replay create rejects a missing `strategyKey` with a typed Russian error;
- `GET /sandbox/replays/:id/decisions` always builds the frozen strategy provider; the legacy `runDecisions` fallback is removed.

## Decision-layer removal

Remove from `packages/sandbox-core`:

- `decision/decision-engine.ts`, `decision-logger.ts`, `regime-classifier.ts`, `opportunity-ranker.ts`, `portfolio-allocator.ts`, `risk-manager.ts`, `token-state.ts`, `indicators.ts` and their tests;
- the legacy `DecisionEngine` branch in `paper-runner.ts`; the provider path becomes the only path for new runs;
- legacy runner/CLI paths that only exist to drive the regime engine, if they have no remaining product caller;
- legacy decision exports from `packages/sandbox-core/src/index.ts` and `decision/index.ts`.

Keep:

- `StrategyDecisionProvider`, provider types and reason codes used by the factory adapter;
- paper execution, ledger, metrics, report, event chain, counterfactuals, candles and snapshot code;
- the replay risk/paper settings needed by the provider path and `Q_#1` read compatibility.

The persisted `settings` JSON shape is not rebuilt in this project; the factory form only exposes the risk/paper fields and the provider path ignores regime/strategy-set fields. Removing the last stored-config compatibility can be a later, separate simplification if the owner wants it.

## Frontend removal

Remove live UI components and tests:

- `sandbox-dashboard.tsx`, `sandbox-dashboard-helpers.ts`, `sandbox-health.tsx`;
- `sandbox-runs-tab.tsx`, `sandbox-run-card.tsx`, `sandbox-run-drawer.tsx`, `sandbox-run-form.ts`, `sandbox-run-picker.tsx`, `sandbox-run-token-prompt.tsx`, `sandbox-runs-actions.ts`;
- live `sandbox-journal.tsx` and its helpers, live `sandbox-reports.tsx` and live report helpers that are not reused;
- live hooks/API methods and live contracts.

Before deleting `sandbox-run-form.ts`, extract the shared risk/paper field definitions and builders used by `sandbox-replay-form.ts` and `sandbox-replay-tab.tsx` into a replay-owned module (for example `sandbox-replay-settings.ts`). The replay form must not depend on live run create/edit/hydration helpers. `sandbox-tabs.ts` keeps only tab/hash helpers; live status labels, tones and live coverage prompts move out or are deleted with their callers.

Update:

- `sandbox-page.tsx` to two tabs and the factory header;
- `sandbox-tabs.ts` to `strategies | replay`, with legacy-hash fallback;
- `sandbox-selection.ts` to remove live run selection;
- factory E2E and unit fixtures that still reference live tabs/routes;
- mobile/navigation tests that assume live sandbox content.

`SandboxReplayTab`, `sandbox-replay-detail`, `sandbox-replay-chart`, `sandbox-replay-list`, `sandbox-strategies-tab`, `sandbox-replay-form` and the shared tokens drawer stay.

## Database cleanup (migration `0060`, destructive)

After the code-only cleanup is deployed and verified, take an encrypted backup and run a restore check. Then apply a destructive migration in this order:

1. Delete legacy replay rows: `delete from sandbox_replays where strategy_key is null;` (six rows; `Q_#1` has a strategy and stays).
2. Drop the obsolete live tables, children first:
   `sandbox_reports`, `sandbox_intents`, `sandbox_equity_points`, `sandbox_ledger_entries`, `sandbox_trades`, `sandbox_positions`, `sandbox_events`, `sandbox_run_tokens`, `sandbox_runs`.
3. Do not drop `sandbox_tokens`, `sandbox_candles`, `sandbox_replays`, `strategy_presets` or any non-sandbox table.
4. Record the action in the ADR, deployment notes and one owner-scoped `audit_log` entry (`sandbox.legacy_cleanup`, before/after table and row counts) written by the controlled cleanup step; no application route is added for it.

The migration is irreversible in place. Rollback is restore from the pre-deploy encrypted backup plus redeploying the previous image. No down migration is expected; the ADR records the restore path.

## Tests and verification

- `sandbox-core`: provider-only paper runner; removal of legacy engine tests; report/metrics/hash tests unchanged; `Q_#1` report remains parseable.
- API: route inventory has no live run or overview routes; replay require-strategy validation; factory decisions use the provider; preset CRUD/promotion unchanged; module boots with the reduced providers.
- Web: only `Стратегии`/`Прогон` tabs; no live components/hooks/contracts; replay form/report/chart/promotion tests; mobile responsive.
- E2E: create preset, run one strategy on 1–3 tokens, report/chart/decisions, favorite/verdict, promotion prefill; assert old live tabs and `/overview`/`/runs` routes are gone.
- Build, typecheck, lint, format, full Playwright and full test suite green before each deploy.
- Post-deploy: `/health` and `/ready` 200, migration count 61, new bundle, `sandbox_replays` contains `Q_#1` only, obsolete tables absent, Stage 3 rows/tables gone, a new factory replay can still be created.

## Rollout

1. **Code cleanup deploy (no DB drop).** Remove live UI/API and legacy decision code; keep old tables dormant; verify factory replay, reports/chart/decisions and promotion. Old live routes return 404.
2. **Backup and ADR.** Encrypted production backup, restore check, ADR with exact table/row counts, owner approval for the destructive migration.
3. **Destructive migration `0060` + deploy.** Drop live tables and delete legacy replay rows. Verify health, migration count, `Q_#1` read, new factory replay, and absence of old tables/routes.
4. **Docs.** Update `AGENTS.md`, `docs/decisions.md`, `docs/project/architecture.md`, `docs/project/api.md`, `docs/runbooks/sandbox.md` and the ADR.

## Risks and mitigations

- **Permanent loss of Stage 3 and legacy replay evidence.** Owner confirmed it is not needed; encrypted backup and restore check precede the drop.
- **A missed reference to a dropped table.** Code cleanup deploys first with tables present; tests and a repository-wide search for old table/route names gate the migration.
- **Accidentally dropping factory tables.** The migration lists only the nine live tables; `sandbox_tokens`, `sandbox_candles`, `sandbox_replays` and `strategy_presets` are explicitly protected.
- **`Q_#1` becomes unreadable after contract pruning.** Keep the existing settings/report contracts or make only additive compatibility changes; add a read test using the stored report fixture.
- **Rollback cannot undo a drop in place.** Restore from the pre-deploy backup and redeploy the previous image; document the RTO and the exact backup SHA.

## Open decisions

None blocking. `Q_#1` stays by default; if the owner wants a completely empty journal, add one row deletion before the drop.
