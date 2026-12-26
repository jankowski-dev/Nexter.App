> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Sandbox Live/Legacy Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the obsolete live sandbox, its decision layer and its data, leaving only the strategy-preset + historical-replay factory path.

**Architecture:** First remove every live UI/API/contract and the legacy decision engine while the old tables still exist (code-only deploy). Then take an encrypted backup, write the ADR, and apply a destructive `0060` migration that deletes the six legacy replay rows and drops the nine obsolete live-run tables.

**Tech Stack:** NestJS/Fastify API, React 19 + TanStack Query, Drizzle/PostgreSQL, Zod contracts, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-sandbox-live-cleanup-design.md`

## Global Constraints

- Paper only: no real money, wallet, private key, signing, swap or exchange execution.
- Keep `sandbox_tokens`, `sandbox_candles`, `sandbox_replays` and `strategy_presets`.
- Do not drop or rewrite any non-sandbox table.
- Stage 3 runs stay paused and untouched until the destructive phase; the owner approved deleting their evidence then.
- No destructive migration before the code-only deploy, encrypted backup, restore check, ADR and explicit owner approval.
- Every remaining mutation is audited; migration cleanup gets an owner-scoped `audit_log` entry.
- UI copy is Russian; code identifiers/comments are English.
- `format:check`, `lint`, `typecheck`, `test`, `build` must pass before each deploy.
- One commit per task, focused on that task.

## Review Focus

- A stale import or route still references a removed live table/service, breaking build or returning 500.
- The destructive migration drops only the nine old live tables and leaves the four factory tables untouched.
- `Q_#1` stays readable and its decisions endpoint still builds the frozen strategy provider after the legacy engine is gone.
- New replay creation without `strategyKey` is rejected; no silent legacy fallback remains.
- Old live tabs/hashes/routes behave as specified: absent from the UI, `#reports` falls back to `#replay`, `/overview` and `/runs` return 404.

---

### Task 1: Extract replay-owned settings from the live run form

**Files:**

- Create: `apps/web/src/features/sandbox/sandbox-replay-settings.ts`
- Create: `apps/web/src/features/sandbox/sandbox-replay-settings.test.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-replay-form.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-replay-tab.tsx`

**Interfaces:**

- Produces:
  - `SandboxReplaySettingsValues` — name, `initialCapitalUsd`, `tokenKeys`, and the current risk/paper form fields.
  - `sandboxReplaySettingsDefaults(): SandboxReplaySettingsValues`
  - `sandboxReplaySettingFields` — the same field definitions currently exported as `sandboxSettingFields`.
  - `sandboxReplaySettingsMatchDefaults(values): boolean`
  - `resetSandboxReplaySettings(values, defaults?): SandboxReplaySettingsValues`
  - `sandboxReplaySettingsFromForm(values, base?): SandboxDecisionSettings`
  - `sandboxReplayPaperFromForm(values, base?): SandboxPaperSettings`
  - `validateSandboxReplaySettings(values): string[]`
- Consumes: `SANDBOX_DEFAULT_SETTINGS`, `SANDBOX_DEFAULT_PAPER_SETTINGS`, the contracts' `SandboxDecisionSettings` and `SandboxPaperSettings`.

- [ ] **Step 1: Write the failing test**

Create `sandbox-replay-settings.test.ts` with tests that assert:

- defaults equal the current `sandboxRunFormDefaults()` values for every risk/paper key;
- `validateSandboxReplaySettings` rejects empty name, zero capital, zero tokens, duplicate tokens and out-of-range values;
- `sandboxReplaySettingsFromForm` maps `maxPositions`, `cashBufferPct` and `minOrderUsd` to `SandboxDecisionSettings`;
- `sandboxReplayPaperFromForm` maps `feeBps`, `slippageBps` and `cooldownHoursAfterStop`;
- `resetSandboxReplaySettings` restores only settings fields and keeps `name`/`tokenKeys`.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/sandbox/sandbox-replay-settings.test.ts`

Expected: FAIL because `sandbox-replay-settings.ts` does not exist.

- [ ] **Step 3: Implement the module**

Move the relevant constants/functions from `sandbox-run-form.ts` into `sandbox-replay-settings.ts`. Keep the same numeric parsing and Decimal behavior. Do not change validation messages or default values.

- [ ] **Step 4: Rewire the replay form and tab**

`sandbox-replay-form.ts` must import only `sandbox-replay-settings`, not `sandbox-run-form`. `sandbox-replay-tab.tsx` must import `sandboxReplaySettingFields`, `resetSandboxReplaySettings` and `SandboxSettingKey` from the new module.

- [ ] **Step 5: Run the focused tests**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/sandbox/sandbox-replay-settings.test.ts src/features/sandbox/sandbox-replay-form.test.ts src/features/sandbox/sandbox-replay-tab.test.tsx`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/sandbox/sandbox-replay-settings.ts apps/web/src/features/sandbox/sandbox-replay-settings.test.ts apps/web/src/features/sandbox/sandbox-replay-form.ts apps/web/src/features/sandbox/sandbox-replay-tab.tsx
git commit -m "refactor: own replay settings outside the live run form"
```

---

### Task 2: Reduce the sandbox UI to strategies and replay

**Files:**

- Modify: `apps/web/src/features/sandbox/sandbox-page.tsx`
- Modify: `apps/web/src/features/sandbox/sandbox-tabs.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-tabs.test.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-api.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-hooks.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-api.test.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-labels.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-report-helpers.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-report-helpers.test.ts`
- Modify: `apps/web/src/features/sandbox/sandbox-test-fixtures.ts`
- Delete: `apps/web/src/features/sandbox/sandbox-api-read.test.ts`
- Modify: `apps/e2e/tests/sandbox-factory.spec.ts`
- Delete: `sandbox-dashboard.tsx`, `sandbox-dashboard-helpers.ts`, `sandbox-dashboard.test.tsx`, `sandbox-dashboard-helpers.test.ts`
- Delete: `sandbox-health.tsx`, `sandbox-health.test.tsx`
- Delete: `sandbox-runs-tab.tsx`, `sandbox-runs-tab.test.tsx`
- Delete: `sandbox-run-card.tsx`, `sandbox-run-card.test.tsx`
- Delete: `sandbox-run-drawer.tsx`
- Delete: `sandbox-run-form.ts`, `sandbox-run-form.test.ts`
- Delete: `sandbox-run-picker.tsx`
- Delete: `sandbox-run-token-prompt.test.tsx`
- Delete: `sandbox-runs-actions.ts`, `sandbox-runs-actions.test.ts`
- Delete: `sandbox-journal.tsx`, `sandbox-journal.test.tsx`, `sandbox-journal-helpers.ts`, `sandbox-journal-helpers.test.ts`
- Delete: `sandbox-reports.tsx`, `sandbox-reports.test.tsx`
- Delete: `sandbox-selection.ts`, `sandbox-selection.test.ts`

**Interfaces:**

- Produces: `SandboxTab = 'strategies' | 'replay'`; `sandboxTabFromHash()` maps `#strategies` and `#replay`, and maps `#overview`, `#runs`, `#journal`, `#reports` and an empty hash to `replay`.
- Consumes: `SandboxStrategiesTab`, `SandboxReplayTab`, `SandboxEnabledGuard` status.

- [ ] **Step 1: Write the failing tab test**

Update `sandbox-tabs.test.ts` to assert the exact two-tab list, `#strategies` resolution, `#replay`/unknown hash resolution, and every legacy hash resolving to `replay`.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/sandbox/sandbox-tabs.test.ts`

Expected: FAIL because the current tab union still includes live tabs.

- [ ] **Step 3: Implement the two-tab page**

In `sandbox-tabs.ts`, remove live status labels, tones and coverage helpers; leave only the tab types, labels, hash resolver and `SANDBOX_PATH`. In `sandbox-page.tsx`, remove `useSandboxOverview`, `useSandboxRuns`, run merging, selection state, `?run=` handling and shared props. Render only `strategies` and `replay`, default `replay`, and update the header to factory wording.

- [ ] **Step 4: Delete the live components and their tests**

Delete the files listed above. Prune live run/report reads from `sandbox-api.ts` and `sandbox-hooks.ts`, but keep status, tokens/coverage, presets, replay report/chart and mutation hooks used by the factory. Keep the shared formatting functions in `sandbox-report-helpers.ts` that `sandbox-replay-detail.tsx` imports; remove only live-only report helpers. Keep the used labels in `sandbox-labels.ts`. Fix any remaining imports; `sandbox-replay-*` must keep working through the Task 1 settings module.

- [ ] **Step 5: Add the E2E assertion**

In `apps/e2e/tests/sandbox-factory.spec.ts`, after opening `/sandbox#strategies`, assert that `Обзор`, `Запуски`, `Журнал` and `Отчёты` tabs are absent and `Стратегии`/`Прогон` are present.

- [ ] **Step 6: Run focused web and E2E tests**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/sandbox`

Run the factory Playwright spec with the disposable test database.

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/features/sandbox apps/e2e/tests/sandbox-factory.spec.ts
git commit -m "refactor: reduce sandbox UI to strategies and replay"
```

---

### Task 3: Remove live API routes, services and repository paths

**Files:**

- Modify: `apps/api/src/modules/sandbox/sandbox.controller.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.module.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.disabled.spec.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.module.spec.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.repository.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.repository.spec.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.types.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox.types.spec.ts`
- Delete: `sandbox-run.service.ts`, `sandbox-run.service.spec.ts`
- Delete: `sandbox-runner.service.ts`, `sandbox-runner.service.spec.ts`
- Delete: `sandbox-read.service.ts`, `sandbox-read.service.spec.ts`
- Delete: `sandbox-read.mapper.ts`, `sandbox-read.mapper.spec.ts`
- Delete: `sandbox-report.service.ts`, `sandbox-report.service.spec.ts`
- Delete: `sandbox-live-tick.ts`, `sandbox-live-tick.spec.ts`
- Delete: `sandbox-live-broker.ts`, `sandbox-live-broker.spec.ts`
- Delete: `sandbox-event-log.ts`
- Delete live e2e tests: `sandbox.e2e.spec.ts`, `sandbox-event-log.e2e.spec.ts`, `sandbox-live-runner.e2e.spec.ts`, `sandbox-live-tick-smoke.e2e.spec.ts`, `sandbox-projections.e2e.spec.ts`, `sandbox-read.e2e.spec.ts`, `sandbox-run-lifecycle.e2e.spec.ts`, `sandbox-run-store.e2e.spec.ts`
- Rename: `sandbox-live-smoke.e2e.spec.ts` to `sandbox-data-smoke.e2e.spec.ts` (it tests candle providers, not a live run)
- Modify: `apps/api/test/helpers/sandbox-fixtures.ts` (keep only replay/token fixtures still used)

**Interfaces:**

- Produces: controller routes for `status`, `tokens`, `tokens/candidates`, `tokens/:id`, `tokens/:id/refresh`, `coverage`, `presets`, `replays` only.
- Consumes: `SandboxTokensService`, `SandboxReplayService`, `SandboxPresetsService`, `SandboxReplayReportService`, `SandboxReplayPdfService`, `SandboxReplayChartService`.

- [ ] **Step 1: Write the failing route-inventory test**

Add a focused API test that inspects the registered controller routes or source and asserts no `runs` or `overview` route methods remain. Keep the existing disabled/route tests.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/sandbox/sandbox.disabled.spec.ts`

Expected: FAIL because live routes still exist.

- [ ] **Step 3: Trim the controller and module**

Remove live imports, constructor services and every live run route. Keep the audit helper, guard and replay/preset routes. Remove live providers and exports from `SandboxModule`.

- [ ] **Step 4: Prune the repository and live types**

Remove live run methods and `sandboxRuns`/live table imports from `SandboxRepository`; keep token, candle and coverage methods. Reduce `sandbox.types.ts` to `SANDBOX_ENABLED`, `SANDBOX_VERSION`, `SandboxStatus` and any replay-required exports.

- [ ] **Step 5: Delete live services and tests**

Delete the files listed above. Update `sandbox.module.spec.ts`, `sandbox.disabled.spec.ts`, `sandbox.repository.spec.ts` and `sandbox.types.spec.ts` for the reduced surface and route count.

- [ ] **Step 6: Run focused API tests**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/sandbox`

Run the replay/status/tokens/schema e2e specs with the disposable test database.

Expected: PASS, and `/api/v1/sandbox/overview` and `/api/v1/sandbox/runs` return 404.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules/sandbox apps/api/test
git commit -m "refactor: remove live sandbox API and services"
```

---

### Task 4: Prune live-run contracts and fixtures

**Files:**

- Modify: `packages/contracts/src/sandbox.ts`
- Modify: `packages/contracts/src/sandbox.test.ts`

**Interfaces:**

- Produces: contracts for status/tokens/coverage, presets and historical replays only.
- Removes: live run create/update/start, live run status/summary/detail, positions/trades/intents/events/equity, overview, live report and run query/response schemas.

- [ ] **Step 1: Write the failing contract test**

Replace live-run tests in `sandbox.test.ts` with assertions that the module no longer exports `sandboxRunCreateRequestSchema`, `sandboxOverviewSchema` or `SandboxReportResponse`, while replay/preset/token schemas still parse their fixtures.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/contracts exec vitest run src/sandbox.test.ts`

Expected: FAIL because live exports still exist.

- [ ] **Step 3: Remove the live schemas and types**

Delete the live-only schemas and inferred types from `packages/contracts/src/sandbox.ts`. Keep `sandboxDecisionSettingsSchema`, `sandboxPaperSettingsSchema`, tokens/coverage, presets and all replay schemas.

- [ ] **Step 4: Build and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/contracts build`

Then run API and web typechecks; fix only references to intentionally removed contracts.

Expected: contracts tests PASS; API/web typecheck PASS after Task 3/Task 2.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/sandbox.ts packages/contracts/src/sandbox.test.ts
git commit -m "refactor: remove live sandbox contracts"
```

---

### Task 5: Require a strategy for replay creation and decisions

**Files:**

- Modify: `packages/contracts/src/sandbox.ts` (replay create schema)
- Modify: `packages/contracts/src/sandbox.test.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox-replay.service.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox-replay.executor.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox-replay.worker.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox-replay-chart.service.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox-replay-chart.service.spec.ts`
- Modify: `apps/api/src/modules/sandbox/sandbox-replay.executor.spec.ts`
- Modify: `apps/api/test/sandbox-replays.e2e.spec.ts`

**Interfaces:**

- Produces: `SandboxReplayCreateRequest.strategyKey` required; executor input `strategy: ReplayStrategyConfig` required; `getDecisions` always builds `createStrategyProvider`.
- Error codes: `VALIDATION_ERROR` for invalid strategy params; `SANDBOX_REPLAY_STRATEGY_MISSING` only for an impossible stored row without a strategy.

- [ ] **Step 1: Write the failing tests**

Add contract/service tests that reject a replay create payload without `strategyKey`, accept one with `strategyKey` and default params, and assert the worker/executor requires `strategy`. Add a decisions test that captures `RunPaperFromCandlesInput.strategyProvider` for a `Q_#1`-shaped replay.

- [ ] **Step 2: Run them and confirm they fail**

Run the contracts test and the focused API replay/chart tests.

Expected: FAIL because the fields and provider fallback are still optional.

- [ ] **Step 3: Implement the required strategy path**

Make `strategyKey` required in the replay create schema; always resolve the definition, parse params and store key/version/params. Remove the optional/legacy branch. Make `strategy` required in `ReplayExecutionInput` and pass `createStrategyProvider(input.strategy)` in both executors. In `getDecisions`, require the stored strategy fields and pass the provider; remove the legacy `runDecisions` fallback. Filter `strategy_key is null` from the replay list query so the factory journal hides the six legacy rows during the code-only deploy window; add a repository/list test.

- [ ] **Step 4: Update fixtures and e2e**

Update replay fixtures to include a strategy. Add an e2e assertion that `POST /sandbox/replays` without `strategyKey` returns 400 and that a factory replay's decisions contain one strategy key.

- [ ] **Step 5: Run focused tests**

Run: `npx pnpm@10.20.0 --filter @nexter/contracts test`

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/sandbox/sandbox-replay-chart.service.spec.ts src/modules/sandbox/sandbox-replay.executor.spec.ts`

Run the replay e2e spec with the disposable test database.

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/src/sandbox.ts packages/contracts/src/sandbox.test.ts apps/api/src/modules/sandbox apps/api/test/sandbox-replays.e2e.spec.ts
git commit -m "feat: require a strategy for every replay"
```

---

### Task 6: Make `sandbox-core` provider-only and delete the legacy decision engine

**Files:**

- Modify: `packages/sandbox-core/src/paper/types.ts`
- Modify: `packages/sandbox-core/src/paper/paper-runner.ts`
- Modify: `packages/sandbox-core/src/decision/index.ts`
- Modify: `packages/sandbox-core/src/index.ts`
- Modify: paper/CLI tests that construct a run without a provider
- Delete: `packages/sandbox-core/src/decision/decision-engine.ts`, `decision-engine.test.ts`, `decision-engine.golden.test.ts`
- Delete: `decision-logger.ts`, `regime-classifier.ts`, `regime-classifier.test.ts`
- Delete: `opportunity-ranker.ts`, `opportunity-ranker.test.ts`
- Delete: `portfolio-allocator.ts`, `portfolio-allocator.test.ts`
- Delete: `risk-manager.ts`, `risk-manager.test.ts`
- Delete: `token-state.ts`, `token-state.test.ts`
- Delete: `indicators.ts`, `indicators.test.ts`
- Delete: legacy runner/CLI modules that only drive `DecisionEngine`

**Interfaces:**

- Produces: `RunPaperFromCandlesInput.strategyProvider` is required; `PaperRunner` has one decision path.
- Consumes: `StrategyDecisionProvider` from `decision/strategy-provider.ts`.

- [ ] **Step 1: Write the failing provider-only test**

In `paper-runner.provider.test.ts`, add a stub provider with a deterministic buy/hold sequence and assert the report contains only its strategy key/version and that a second provider key is never used. Add a compile-time fixture that omits `strategyProvider`; TypeScript must reject it.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/sandbox-core exec vitest run src/paper/paper-runner.provider.test.ts`

Expected: FAIL or typecheck fails because the optional field still allows the legacy path.

- [ ] **Step 3: Make the provider required**

Change `RunPaperFromCandlesInput.strategyProvider` from optional to required. Remove the `DecisionEngine` import, instance, engine state branch and legacy `else` from `paper-runner.ts`. Keep the existing provider sizing, risk, fills and report code.

- [ ] **Step 4: Delete the legacy decision modules**

Delete the files listed above and update `decision/index.ts`/`index.ts` so only provider/decimal/reason-code/type exports that remain in use are exported. Fix all compile errors by converting tests to stub providers, not by restoring the engine.

- [ ] **Step 5: Run the package tests and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/sandbox-core test`

Run: `npx pnpm@10.20.0 --filter @nexter/sandbox-core typecheck`

Expected: PASS, with no references to `DecisionEngine`, `regime-classifier`, `opportunity-ranker` or `portfolio-allocator`.

- [ ] **Step 6: Commit**

```bash
git add packages/sandbox-core
git commit -m "refactor: make sandbox paper runs provider-only"
```

---

### Task 7: Prune the Drizzle schema without generating the destructive migration

**Files:**

- Modify: `packages/db/src/schema/index.ts`
- Create: `packages/db/src/schema/sandbox-cleanup.test.ts`

**Interfaces:**

- Produces: schema exports without `sandboxRuns`, `sandboxRunTokens`, `sandboxEvents`, `sandboxPositions`, `sandboxTrades`, `sandboxLedgerEntries`, `sandboxEquityPoints`, `sandboxIntents`, `sandboxReports`.
- Keeps: `sandboxTokens`, `sandboxCandles`, `sandboxReplays`, `strategyPresets`.
- Important: do not run `db:generate` yet; this task is part of the code-only deploy.

- [ ] **Step 1: Write the failing schema test**

Create `sandbox-cleanup.test.ts` that imports `* as schema` from `./index` and asserts the nine live table exports are absent and the four factory table exports are present.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/db exec vitest run src/schema/sandbox-cleanup.test.ts`

Expected: FAIL because the live table exports still exist.

- [ ] **Step 3: Remove the nine live table definitions**

Delete the nine live table definitions and their relations/imports from `packages/db/src/schema/index.ts`. Do not touch the factory tables. Do not generate a migration in this task.

- [ ] **Step 4: Run database tests and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/db test`

Run: `npx pnpm@10.20.0 --filter @nexter/db typecheck`

Expected: PASS; the migration journal is still 60 and no `0060` file exists.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema
git commit -m "refactor: prune live sandbox tables from the schema"
```

---

### Task 8: Document the cleanup and draft the ADR

**Files:**

- Create: `docs/adr/0098-sandbox-live-cleanup.md`
- Modify: `AGENTS.md`
- Modify: `docs/decisions.md`
- Modify: `docs/project/architecture.md`
- Modify: `docs/project/api.md`
- Modify: `docs/runbooks/sandbox.md`

**Interfaces:**

- Produces: an ADR covering the destructive drop, the owner approval, the exact table/row counts, the backup/restore requirements and the rollback path.
- Updates: the product shape (`Стратегии`/`Прогон` only), removed routes, kept factory tables/routes and the `Q_#1` acceptance evidence.

- [ ] **Step 1: Write the ADR draft**

Record the nine tables to drop, the six legacy replay rows to delete, the four protected factory tables, the owner approval and the rollback rule (restore + previous image, not an in-place down migration). Leave the backup SHA-256 values as explicit placeholders to fill in Task 10.

- [ ] **Step 2: Update the docs**

Replace live sandbox descriptions with the factory-only shape. Remove references to live runner controls, live reads/reports, Stage 3 archive and regime/ranker. Keep the replay/preset/promotion documentation and the sandbox enable/disable flag.

- [ ] **Step 3: Run formatting**

Run: `npx pnpm@10.20.0 format:check`

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add docs AGENTS.md
git commit -m "docs: record the sandbox live cleanup"
```

---

### Task 9: Full verification and code-only deploy

**Files:** none new; use the completed tree.

- [ ] **Step 1: Run the full local verification**

Run:

```bash
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 build
npx pnpm@10.20.0 test
```

Run the full Playwright suite with `NEXTER_TEST_DB=1` and a disposable local database.

Expected: all green. The full Playwright suite must still include the factory spec and no live-sandbox spec.

- [ ] **Step 2: Review the route/table inventory**

Run `rg` for `sandboxRuns|sandbox_run|/sandbox/runs|/sandbox/overview|DecisionEngine|regime-classifier|opportunity-ranker|portfolio-allocator` outside tests and docs.

Expected: only intentional historical references, no live imports or route handlers. Confirm `packages/db/drizzle` still ends at `0059` and no `0060` file exists.

- [ ] **Step 3: Deploy the code-only change**

Merge/push the branch to `main` and let Railway build. This deploy must not apply `0060`; the migration file does not exist yet.

Verify: deployment `SUCCESS`, `/health` and `/ready` 200, old live routes 404, factory replay/report/promotion still work.

- [ ] **Step 4: Commit any verification-only fixes**

Commit only if a test exposed a real issue; otherwise no commit.

---

### Task 10: Backup, restore check, destructive migration and final deploy

**Files:** none new before the backup; this is the gated data phase.

- [ ] **Step 1: Take the encrypted production backup**

Use `packages/db/scripts/backup.mjs` with the owner/migration connection and `BACKUP_ENCRYPTION_KEY`. Record the dump SHA-256 and encrypted SHA-256.

- [ ] **Step 2: Run the restore check**

Restore the dump into a disposable database, run migrations to 60, and verify:

- 1 user, 8 accounts, the current transactions count;
- 6 legacy replay rows, `Q_#1`, and 6 Stage 3 runs exist in the backup;
- ledger sums and orphan invariants match;
- only expected live-write drift appears.

Do not proceed if the restore check fails.

- [ ] **Step 3: Generate and test migration `0060`**

Run `npx pnpm@10.20.0 db:generate`. Inspect the generated `0060_*.sql`; ensure it drops only the nine live tables, children first, and add `delete from sandbox_replays where strategy_key is null;` as the first statement. Add one owner-scoped `audit_log` insert with action `sandbox.legacy_cleanup` and the before/after table/row counts. Do not add `cascade` unless the generated FK order requires it; document it if it does.

Update `apps/api/src/modules/sandbox/sandbox.migration.spec.ts` to assert 61 entries and the delete/drop/protected-table rules. Update `apps/api/test/sandbox-schema.e2e.spec.ts` to assert the factory tables exist and the nine live tables are absent after `db:migrate`.

Run:

```bash
npx pnpm@10.20.0 --filter @nexter/db test
npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/sandbox/sandbox.migration.spec.ts
```

Run the schema e2e spec against a disposable database migrated to 61.

Expected: PASS. Commit this migration/ADR-evidence change separately.

- [ ] **Step 4: Fill the ADR evidence and get explicit approval**

Fill the ADR with the backup hashes, restore result and exact table/row counts. Ask the owner for explicit approval for the destructive migration. Do not apply `0060` before that approval.

- [ ] **Step 5: Deploy `0060`**

Push the migration commit; Railway runs `node packages/db/dist/migrate.js` as the pre-deploy command. Verify:

- deployment `SUCCESS`;
- 61 migrations;
- `/health` and `/ready` 200;
- `sandbox_replays` contains `Q_#1` only;
- the nine live tables are gone;
- `sandbox_tokens`, `sandbox_candles`, `strategy_presets` remain;
- a new factory replay can still be created and its report/chart/decisions work;
- old `/overview` and `/runs` routes return 404;
- `audit_log` contains the `sandbox.legacy_cleanup` entry.

- [ ] **Step 6: Record the deployment**

Update `AGENTS.md` and `docs/decisions.md` with the deployment ID, commit, migration, bundle, backup hashes, rollback image and the post-deploy checks. Commit the docs update.

- [ ] **Step 7: Stop and report**

Report the final production state and the only remaining follow-up: any later replay-settings simplification if the owner wants it.
