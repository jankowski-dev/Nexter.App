# ADR 0114 — Health section data backend (Airy Signal «Здоровье»)

- Status: accepted, 2026-12-25 (additive migration `0067_health_section`, code `ca8b9c9`).
- Related: ADR 0090 (AI trading removal), ADR 0098 (sandbox live cleanup), `docs/project/api.md`,
  `docs/project/data-model.md`, `docs/runbooks/railway.md`.

## Context

The owner approved integrating the Airy Signal design (including the new «Здоровье» section) into
the real application. The section has four tabs — Питание, Тренировки, Привычки, Статистика — and
must work on **real owner data** persisted by the API: no fake seeded plans, logs, measurements or
demo history in production.

The existing API only has the legacy `habits` table/module (`name`, `started_on`, `archived_at`;
`GET/POST/PATCH /api/v1/habits`) used by the Dashboard, and a `health` module that only serves the
`/health` liveness and `/ready` readiness probes. There are no tables, contracts or endpoints for
recipes/meal plans, workout presets/days, body measurements, Health targets or Health statistics.
The approved Airy Signal prototype kept all of that in browser memory on top of static demo
fixtures.

Constraints:

- additive-only schema change that preserves existing data and remains inert for the previous
  image;
- default-off feature flag so deploy is inert until the owner enables it;
- owner-only data with strict audit for every mutation;
- no medical or tax advice; paper/personal data only;
- existing `/health`, `/ready` and `/api/v1/habits` must not change;
- deploy, migration and backups require the usual owner approval.

## Decision

1. **Separate module and API surface.** Add `apps/api/src/modules/health-data` with
   `HealthDataController` under `/api/v1/health/*` (status controller separately) and
   `HealthDataModule` registered in `AppModule`. The existing liveness `modules/health` stays
   untouched; `/health` and `/ready` remain excluded from the `/api/v1` prefix.
2. **Contracts and static catalog.** Add `packages/contracts/src/health-data.ts` (exported from
   the package index) with Zod schemas/types for health status, catalog, profile, habits and logs,
   measurements, meal plans, workout days and statistics. The catalog lives in API code
   (`apps/api/src/modules/health-data/health-content.ts`): 50 recipes (14 breakfast, 14 lunch,
   14 dinner, 8 snack), 14 workout presets, 4 meal slots, the weekly pattern (Sunday rest), habit
   icons/colors and weekday keys. No content tables and no user demo seeds are created.
3. **Additive migration `0067_health_section`:**
   - five new tables: `health_profiles`, `health_measurements`, `health_habit_logs`,
     `health_meal_plan_entries`, `health_workout_days`;
   - five additive columns on `habits`: `icon` (default `walk`), `color` (default `mint`),
     `schedule_mode` (default `daily`), `schedule_days` (`text[]` default `{}`), `note` (nullable);
     existing rows receive defaults and remain readable by the legacy module/Dashboard;
   - unique indexes per owner/date, CHECK constraints for ranges/enums, owner FKs with cascade;
     measurement dimensions use Postgres `numeric` (not money);
   - migration grants `SELECT/INSERT/UPDATE` on `health_profiles`, `health_meal_plan_entries`,
     `health_workout_days` to `nexter_app` with `DELETE` revoked; `health_habit_logs` gets
     `SELECT/INSERT/DELETE` (no `UPDATE`); `health_measurements` gets `SELECT/INSERT/UPDATE/DELETE`
     (in-place upsert/move); `habits` keeps no `DELETE`. Grants apply only if role `nexter_app`
     exists, and `packages/db/scripts/provision-app-role.mjs` mirrors the same revoke/verification
     rules. No destructive statements and no data rewrite.
4. **Habits are soft-archived only.** `PATCH /api/v1/health/habits/:id { archived: true|false }`
   sets/clears `archived_at`. There is no hard delete endpoint and `DELETE` stays revoked from the
   app role. Existing habits are returned with defaults (`walk`/`mint`/daily/empty logs) from their
   `started_on`; no synthetic logs are backfilled. Check-ins are explicit dates via `health_habit_logs`.
5. **Deterministic server-side generation.**
   - Recipes: mulberry32/FNV-style seeded choice per `(date, slot, salt)`, cooldown capped at
     `min(10, pool - 1)` with least-recently-used fallback, so the 8-snack pool rotates without
     forcing adjacent repeats. `GET /nutrition/days/:date` is deterministic and side-effect free;
     the first mutation persists all four slots transactionally. Past days are not fabricated as
     done/skipped.
   - Workouts: `weeklyPattern` maps the owner-local weekday (Sunday rest); a day is either a stored
     row, a deterministic recommendation or a rest day. Reroll/preset writes reset status/items;
     `done` persists the resolved `preset_id` and marks every exercise done, so minutes and kcal
     of dynamically generated days enter statistics. Exercise toggles are rejected with
     `409 HEALTH_WORKOUT_LOCKED` while the day is done/skipped; `planned` clears the checklist.
   - Measurements: `PUT /measurements/:date` upserts (omitted optional fields keep existing values,
     explicit `null` clears); `PATCH /measurements/:date` may move a record atomically and merges
     into an existing target date. Dates after owner-local today are rejected.
   - Workout range queries are capped at 366 days (`HEALTH_RANGE_TOO_LONG`). Future dates may be
     planned/generated and `planned` status is allowed, but `done`/`skipped` mutations for a date
     after owner today are rejected (`HEALTH_WORKOUT_FUTURE_DATE`, `HEALTH_MEAL_FUTURE_DATE`).
6. **Real-data statistics semantics.** `GET /api/v1/health/statistics?period=7d|30d|90d|year|all`
   (default `30d`) computes everything from persisted rows in the owner timezone (`settings.timezone`,
   default `Europe/Minsk`):
   - weight: current/latest, start (`health_profiles.start_weight_kg`, else first measurement, else
     current, else goal), delta, goal, progress, distance to goal and series;
   - sleep: average, goal, series; circumferences: latest value and period delta;
   - workouts: done count, planned non-rest pattern days in the period, percent, minutes and kcal;
   - habits: adherence over scheduled days inside the period, all-time best streak and active count;
   - nutrition: average consumed kcal/protein on days with at least one done meal, targets, plan
     days and consumed days;
   - `all` starts at the earliest real record (measurement date, habit start, meal entry or workout
     day), else today; `range.dataStart` and `range.truncated` report honest coverage. The full
     measurement table is available from `GET /measurements` (all filtered records, not only
     circumference checkpoints).
7. **Flag, access and audit.**
   - `HEALTH_ENABLED` defaults to `false`; the API exposes `window.__NEXTER_HEALTH_ENABLED__` from
     `/ui-config.js` (`Cache-Control: no-store`). `GET /api/v1/health/status` requires auth and
     stays reachable when disabled (`{ enabled, version: 'health-v1' }`); every data route is
     guarded by `HealthEnabledGuard` and returns `404 HEALTH_DISABLED` while off.
   - All routes require the authenticated owner; every query is filtered by `userId`. Every
     mutation runs in a transaction with strict `AuditService` (`health.*` actions). Other GETs are
     side-effect free; `GET /health/profile` lazily creates the default profile row with
     `health.profile_created` (same pattern as Settings). Default targets: kcal 2300, protein 160,
     fat 75, carbs 240, sleep 7.5 h, weight goal 82 kg, start weight null, water 2000 ml.
   - Health error codes (`HEALTH_*`) are registered in the API exception filter so they are not
     collapsed into generic `VALIDATION_ERROR`/`NOT_FOUND`.

## Consequences and risks

- Deploy with `HEALTH_ENABLED` unset/false is completely inert: status reports disabled, data
  routes 404, migration only adds objects, existing Dashboard habits and legacy `/api/v1/habits`
  work unchanged. Enable with `HEALTH_ENABLED=true` once the SPA is ready.
- New owners start with default targets and empty statistics (no demo data). Existing habits
  without check-ins truthfully contribute missed days to adherence; this is intentional.
- Static catalog IDs are stored in plan/workout rows (`recipe_id`, `preset_id`). Catalog changes
  require a code deploy; IDs must be stable or migrated (do not reuse an ID for a different
  recipe/preset).
- Soft-archive keeps history and avoids weakening app-role privileges; UI copy must say archive,
  not deletion. Measurements are overwritten in place or moved between dates; habit check-ins
  are added or removed through the date log endpoint; habits remain soft-archive only.
- Measurement/sleep/target numbers are personal metrics, not money; they use Postgres `numeric`
  and JSON numbers, and do not touch ledger/FIFO/swap/tax logic. Nothing is medical advice.
- No background workers or scheduled jobs are added; all generation/statistics work happens on
  demand.

## Rollback

- Set `HEALTH_ENABLED=false` (or remove it): data routes return `404 HEALTH_DISABLED`, status
  reports `enabled: false`, `/ui-config.js` reports `false`; the SPA hides the section.
- Or redeploy the previous API/SPA image: all schema objects are additive and ignored by older
  code; no data restore is needed. Tables/columns may stay dormant.
- Do not drop Health tables/columns without a separate approved destructive migration and an
  encrypted pre-deploy backup (backup/restore plan per `docs/runbooks/railway.md`).

## Remediation notes (2026-12-25)

- Health habits reuse the existing Dashboard `habits` table (`scheduleMode`, `scheduleDays`, `icon`,
  `color`, `note`, soft-archive) with `health_habit_logs` for check-ins. A habit created, renamed,
  rescheduled or archived in `Здоровье → Привычки` is the same row shown by Dashboard/Workspace
  habits, and vice versa; Health never deletes habit rows. Legacy `/api/v1/habits` remains.
- `GET /api/v1/health/status` also returns the owner-local `today` (ISO date) and `timezone`
  resolved from Settings, so the SPA does not depend on the browser clock. It stays reachable
  with `HEALTH_ENABLED=false` and exposes no health metrics.
- `health_measurements_user_date_idx` and `health_meal_plan_entries_user_date_idx` duplicate the
  leading columns of their unique indexes. They are intentionally left in place to avoid a
  migration; treat them as a future cleanup candidate in a dedicated migration batch.
- Rerolls/preset changes on done or skipped days return `409 HEALTH_WORKOUT_LOCKED` /
  `409 HEALTH_MEAL_LOCKED` without writes or audit rows; measurement PATCH requires an existing
  row (`404 HEALTH_MEASUREMENT_NOT_FOUND`) while PUT stays an upsert.

## References

- Code: `apps/api/src/modules/health-data/*`, `packages/contracts/src/health-data.ts`,
  `packages/db/src/schema/index.ts`, `packages/db/drizzle/0067_health_section.sql`,
  `packages/db/scripts/provision-app-role.mjs`.
- Tests: `apps/api/src/modules/health-data/*.spec.ts`, `apps/api/test/health-data.e2e.spec.ts`,
  `apps/api/test/health-disabled.e2e.spec.ts`, `packages/contracts/src/health-data.test.ts`.
- Docs: `docs/project/api.md` §2.1, `docs/project/data-model.md` §8.1,
  `docs/runbooks/railway.md` «Health section rollout».
