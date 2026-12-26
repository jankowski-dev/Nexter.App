> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Strategy factory — design

Status: approved in conversation on 2026-12-02 (one strategy per run, promotion as a saved parameter preset, deep modernization with a separate cleanup plan).
Scope: a new strategy-testing factory around the existing historical replay; paper only; no real money, wallets, signing or exchange execution.

## Intent

The current sandbox decision layer is overbuilt for the goal. It ships three hardcoded strategies (`trend_pullback`, `range_reversion`, `recovery`), a regime classifier, an opportunity ranker, a portfolio allocator and a strategy set. The engine chooses and switches strategies per token and per regime. A historical run is therefore a blend of strategies, not a test of one hypothesis. The sandbox also duplicates the robot strategy registry.

The owner wants a **strategy factory**: keep the strong historical data/replay/report pipeline, but make every run test **one code-defined strategy** with explicit parameters on a chosen token set. Promising parameter sets are saved as presets and promoted into the robot strategy list. The journal keeps every run and configuration snapshot, even after a strategy or preset is removed from the active catalog.

## Goals

- One run = one strategy + one parameter set + one token set + one historical window + one capital/risk configuration.
- No automatic strategy switching inside a run and no regime classifier/ranker/strategy-set selection.
- Strategies stay hardcoded in TypeScript; the UI creates **parameter variants/presets**, not code.
- Reuse the existing historical replay: candle store, no-lookahead engine, paper ledger, fills, equity, trades, intents, reports, snapshots, worker thread, chart and JSON/PDF exports.
- Save run configurations and results immutably; journal entries survive strategy/preset deletion.
- Add run title, favorite flag, verdict/status and notes; support archive/delete (soft) and JSON export.
- Promote a tested preset to the robot strategy list; a promoted preset prefills the bot creation form.
- Keep Stage 3 runs and their reports read-only and untouched.
- Remove the obsolete live sandbox/regime decision code only through a separate cleanup plan after the factory is accepted, never by indiscriminate deletion.

## Non-goals

- No visual/no-code strategy builder. A new strategy is still a code change, review, migration-free deploy and tests.
- No real-money execution, wallets, signing or exchange orders.
- No changes to Stage 3 runs, their parameters or their reports.
- No destructive migration or table drop in this project.
- No change to the paper ledger, fee/slippage model, candle integrity or report hashes of existing runs.
- No automatic promotion: the owner promotes a preset explicitly.

## Current state and reuse

- `packages/sandbox-core` (~8.9k source lines) contains the deterministic decision engine, paper runner, ledger, execution, metrics, report and replay runner. Keep the paper/ledger/metrics/report/candle and clock layers.
- `apps/api/src/modules/sandbox` (~9.7k lines) contains the live runner, replay worker, read API, reports, tokens/candles and replay lifecycle. Keep the replay worker, candle store, coverage, read/report/chart and audit patterns. The live forward runner and its Stage 2/3 UI are legacy after the factory.
- `apps/web/src/features/sandbox` (~9.1k lines) already has the replay form, run/replay lists, report/chart and journal patterns. Keep and reshape them; do not write a new design system.
- `apps/api/src/modules/trading-bots/strategies` (~1.7k lines) is the code strategy registry with Zod params, metadata and `evaluate`. It is the right source, but it lives inside the API app. Extract it into a shared `packages/strategies` SDK so the bot runner, sandbox adapter, catalog API and both UIs use one definition; do not duplicate it in `sandbox-core`.

## Approaches

- **A (chosen): adaptive reuse.** Extend `sandbox_replays` as the run journal, add `strategy_presets`, inject a single-strategy decision provider into the existing paper runner, and reuse the replay worker/UI. Old live sandbox code remains until a separate cleanup plan.
- **B: parallel new app/module.** A clean `strategy_runs` domain, new worker and new UI. More isolation but duplicates the data/replay/report stack; rejected as “from scratch” work the owner does not want.
- **C: keep the regime engine and only add a strategy selector.** Smallest change, but preserves the blending/attribution problem and the duplicated strategy model; rejected.

## Strategy SDK and fast path

The owner will add many strategies, so the strategy layer must be a single, boring, repeatable path. Extract the existing registry into a new workspace package:

```text
packages/strategies/
  src/
    define-strategy.ts      # defineStrategy() helper + shared types
    registry.ts             # key -> definition, explicit and deterministic
    contract.test.ts        # every registered strategy must pass
    <strategy-key>.ts       # one file per strategy
    <strategy-key>.test.ts  # strategy-specific golden/fixture cases
  scripts/
    new-strategy.mjs        # scaffold generator
    check-strategies.mjs    # metadata/param/evaluate contract check
```

`defineStrategy` enforces one standard shape: `key`, `version`, `name`, `description`,
`guide`, `bestFor`, `risks`, `icon`, `kind`, `paramFields`,
`defaultParams`, `parseParams`, `evaluate`, optional `historySampling`,
`candleTimeframe` and `stateful`. `paramFields` is the single source for both the
robot form and the sandbox run form; a new strategy must not require a UI patch.

Fast path for a new strategy:

1. `pnpm strategy:new <key>` creates `<key>.ts` and `<key>.test.ts` from the template.
2. Fill `evaluate` and the Zod parameter schema; defaults must pass `parseParams`.
3. Add one line to `registry.ts`.
4. Add a deterministic fixture case to `<key>.test.ts`.
5. `pnpm strategy:check` validates unique key, version, metadata, defaults, parameter
   rejection, deterministic evaluate output and the UI parameter fields.
6. PR/CI; no DB migration, no API/UI change, no manual catalog edit.

The registry is imported by `apps/api` (bot runner and sandbox adapter) and by the
catalog endpoint. `sandbox-core` never imports it; it receives a generic provider
from the API worker. A breaking strategy change increments `version`; presets and
runs keep the old key/version/parameter snapshot and the UI marks them stale.
Existing strategies are moved into the SDK with their current tests as a
behavior-preserving refactor before the factory engine changes.

## Data model

Migration `0059` is additive (`0058` is used by dashboard v3).

### `strategy_presets`

| Column                     | Type / rule                                             |
| -------------------------- | ------------------------------------------------------- |
| `id`                       | uuid PK                                                 |
| `user_id`                  | uuid FK users, cascade                                  |
| `strategy_key`             | text, code registry key                                 |
| `strategy_version`         | integer                                                 |
| `name`                     | text 1–80, owner-visible                                |
| `params`                   | jsonb; validated by the strategy’s Zod `parseParams`    |
| `status`                   | `draft`, `testing`, `promising`, `promoted`, `archived` |
| `source_run_id`            | uuid nullable FK `sandbox_replays` on delete set null   |
| `promoted_at`              | timestamptz nullable                                    |
| `created_at`, `updated_at` | timestamptz                                             |

A preset is the reusable parameter hypothesis. It does not store paper/risk settings; the run stores those. A promoted preset is a robot-form template, not a live bot.

### `sandbox_replays` additions

| Column             | Type / rule                                                 |
| ------------------ | ----------------------------------------------------------- |
| `strategy_key`     | text nullable; null = legacy regime run                     |
| `strategy_version` | integer nullable                                            |
| `strategy_params`  | jsonb nullable; frozen at creation                          |
| `preset_id`        | uuid nullable FK `strategy_presets` on delete set null      |
| `verdict`          | `none`, `promising`, `rejected`, `promoted`; default `none` |
| `favorite`         | boolean default false                                       |
| `notes`            | text nullable, max 2000                                     |

Existing columns (`name`, `token_keys`, `period_days`, `from_time`, `to_time`, `initial_capital_usd`, `seed`, `settings`, `paper`, `report`, hashes, candle snapshot, status, archived_at) remain. New runs require `strategy_key`/`strategy_version`/`strategy_params`; old rows stay readable with `strategy_key = null` and a `Legacy` label. Delete is `archived_at`; no physical delete.

### Existing live `sandbox_*` tables

Stage 3 run tables remain read-only, untouched and accessible until the cleanup project. The factory uses only `sandbox_replays`, `sandbox_tokens`, `sandbox_candles` and report/chart reads.

## Decision/engine design

### One strategy, one provider

Add a small generic interface in `sandbox-core`:

```ts
interface StrategyDecisionProvider {
  readonly key: string;
  readonly version: number;
  evaluate(context: StrategyBarContext): StrategyDecision;
}
```

`PaperRunner` accepts an optional provider. When present, it evaluates that provider for each token/bar; when absent, it keeps the legacy `DecisionEngine` for old replays/Stage 3 compatibility. The provider adapter lives in `apps/api` (worker side), resolves a strategy key from `@nexter/strategies`, validates params with `parseParams`, loads history/candles and returns buy/sell/hold + reason + next state. `sandbox-core` stays independent of `apps/*`, `trading-bots` and `@nexter/strategies`.

### Simplified allocation and risk

Remove the regime classifier, opportunity ranker, strategy set and regime-based eligibility from the new path. Keep a small single-strategy risk layer:

- max positions, cash buffer, min order, per-token exposure and liquidity cap;
- one position per token, no averaging down unless the strategy’s own state explicitly buys (v1 keeps one open position per token);
- strategy buy/sell reasons and optional strategy state;
- paper fees/slippage/liquidity and the existing ledger/fill model;
- deterministic ordering by token id.

The strategy’s `paramFields`/`defaultParams` drive the form and the parameter snapshot. The engine does not choose a different strategy because the regime changed.

### Reports and telemetry

Reuse the existing report shape: equity curve, metrics, trades, intents, counterfactuals, rejected buys, events and chart. Every action must carry the strategy key/version, parameter snapshot, bar time and strategy reason. The report modal exposes the existing chart and journal; JSON export includes the full frozen configuration and report identity. The report hash remains deterministic for identical inputs.

## Run lifecycle and API

- `POST /sandbox/replays` accepts `strategyKey`, `strategyParams`, optional `presetId`, token keys, period, capital, seed, paper settings, allowPartial. The server resolves the code strategy, validates params with `parseParams`, freezes key/version/params/settings/tokens/window, preflights coverage, audits and queues the replay.
- `GET /sandbox/replays` supports status, verdict, favorite, archived and search filters; returns strategy/preset labels.
- `PATCH /sandbox/replays/:id` updates title/name, favorite, verdict, notes and archive (soft). It never changes a completed report/config.
- `GET /sandbox/replays/:id` / `report` / `chart` / `decisions` reuse the existing read/report/chart code; report identity remains immutable.
- `GET /sandbox/strategies` returns the `@nexter/strategies` registry (key, version, name, description, guide, paramFields, defaults) for the form; no writes.
- `GET/POST/PATCH /sandbox/presets` creates and edits parameter variants; `POST /sandbox/presets/:id/promote` sets `promoted`; `POST /sandbox/presets/:id/archive`; all owner-scoped and audited.
- A preset can only be promoted after at least one completed run with that preset/strategy/params (or an explicitly confirmed draft); record `source_run_id` and `promoted_at`.
- No endpoint can change a completed run’s strategy, params, tokens, window or report.

## UI

One `/sandbox` page with a segmented tab set:

1. **Стратегии** — code strategy catalog (read-only metadata) and preset list. Create variant (name + strategy + params), edit draft, duplicate, archive, promote. Show status badges (`Черновик`, `Тестируется`, `Перспективная`, `В роботах`, `Архив`), run count and last result.
2. **Прогон** — token block (add/remove from token base, coverage), strategy select, preset select or inline parameters, period/capital/seed/paper settings, preflight and start. Shows progress and the current run result.
3. **Журнал** — all runs, including legacy. Each row: title, strategy/preset label, token count, window, status/verdict, favorite, result summary, date. Actions: open report modal, JSON export, favorite, verdict, archive/delete (soft). A run whose strategy/preset was deleted remains readable via the snapshot.
4. **Report modal** — equity chart, metrics, trades, intents/telemetry, reasons, rejected/counterfactual analysis, identity/hash, JSON/PDF download. No navigation away from the journal is required.

The old `Обзор`, `Запуски` and `Отчёты` live tabs are not part of the factory UI. Stage 3 runs remain available through a read-only legacy view until the cleanup plan removes/archives the live surface. Mobile keeps the existing one-column patterns; the report modal uses the shared Drawer/Dialog.

## Promotion to robots

- A `promoted` preset appears in the robot creation flow as a selectable preset: key, name, version and parameter values prefill the normal bot form.
- The owner can still edit parameters before creating the bot; the bot stores the actual `strategyKey`/`strategyParams` snapshot as today.
- The preset keeps `source_run_id`/`promoted_at` for audit; no bot schema change is required in v1.
- A promoted preset with a changed code strategy version is shown as stale; the owner must review and re-promote or create a new preset.
- No automatic bot creation/start from a preset; the existing create/start gates remain.

## Cleanup plan (separate)

The factory design intentionally leaves the old live sandbox path in place until the new path is accepted. A **separate cleanup plan** will:

1. archive/freeze Stage 3 evidence and keep the read/report routes;
2. remove the live forward runner, live controls, regime classifier, opportunity ranker, strategy set/eligibility and old UI only after the factory has a clean acceptance run;
3. keep existing `sandbox_*` tables dormant; no destructive drop without an ADR, backup and explicit owner approval;
4. update AGENTS/docs and the sandbox runbook.

The cleanup plan is not part of this project’s implementation PRs; it starts only after factory acceptance.

## Migration and safety

- Migration `0059` is additive: `strategy_presets` and the listed `sandbox_replays` columns. No existing column is dropped or rewritten; no Stage 3 rows are touched.
- Backfill: old replays remain `strategy_key = null` and display as legacy; no fake strategy key.
- Grants: `nexter_app` SELECT/INSERT/UPDATE (DELETE only where the existing pattern permits; archive is soft).
- Pre-deploy encrypted backup, restore check, SHA-256 and rollback image; migration as the owner role; verify app-role grants and a real replay.
- Stage 3 runs stay paused and untouched. No real money/wallet/signing.

## Testing

- Strategy SDK contract tests: every registered key has unique metadata, parses defaults and custom params, rejects invalid params, returns deterministic decisions and preserves reason/state; the scaffold and `strategy:check` are covered.
- Strategy adapter unit tests: the sandbox provider resolves the shared registry key and maps its decision/state without importing `apps/*` into `sandbox-core`; the bot runner uses the same definition.
- Paper runner tests: provider path, one strategy only, no regime switching, position sizing/risk, fees/slippage/liquidity, next-open fills, equity/report identity.
- Replay lifecycle e2e: create preset, run one strategy on 1–3 tokens, report/chart, favorite/verdict/notes/archive, JSON export, legacy reads.
- Promotion e2e: completed run → preset promoted → robot form prefills key/params; stale version handling.
- Regression: existing Stage 3 read/report APIs remain unchanged for the old rows; old replay hashes remain stable.
- UI tests: tab/form/journal/report modal/preset statuses, empty/error/loading, mobile.

## Rollout

1. Extract `@nexter/strategies` SDK + registry + scaffold + contract tests; move the existing strategies with behavior-preserving tests.
2. Schema/contracts and preset CRUD.
3. Strategy adapter + paper provider (the core change).
4. Replay create/read/patch extension and worker input.
5. Strategy catalog/run form.
6. Journal/report modal/export/status/favorite.
7. Promotion to robots + tests/docs.
8. Independent review, backup, migration, deploy; run a real factory replay; only then start the cleanup plan.

No live sandbox/Stage 3 change and no real-money path is introduced.
