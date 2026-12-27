> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Signal theme + Health section integration (2026-12-25)

Status: deployed and verified in production (see `docs/context/changelog.md` and `docs/context/current-state.md` for the deployment ID, bundle names and production checks).

## Goal

Bring the owner-approved Airy Signal template into the real Nexter app on a separate branch, remove the legacy appearance clutter (keep only Signal light, Signal Dark and Studio), and add the new «Здоровье» section with real owner data and four tabs (Питание, Тренировки, Привычки, Статистика).

## Scope and constraints

- Real app on top of `origin/main` `1cbb3cc` (UI 2.0 already present); worktree/branch `feat/signal-integration`.
- Local template/design-preview files stay untracked and are never committed.
- Owner approved additive backend/DB work for Health; no destructive changes, no fake/seed health data for existing users, habits soft-archive only, every mutation audited and owner-scoped.
- Owner delegated autonomous deployment while away, with pre-deploy encrypted backup, verification and rollback evidence.
- First rollout may have minor bugs; fix forward, but never risk production data.

## Delivered

1. **Signal theme + shell** (`777266c`): `ThemePreference = 'signal' | 'signal-dark' | 'studio'` (default `signal`), legacy localStorage migration, Signal forced UI 2.0, `SignalShell` with dark rail/topbar/mobile nav, `signal.css` token remap, removal of classic dark/financial branches. ADR 0115.
2. **Health backend** (`ca8b9c9`, docs `0003111`): `health-data` module `/api/v1/health/*` (18 routes), contracts, static catalog (50 recipes / 14 workouts), additive migration `0067_health_section` (5 tables + 5 habits columns + constraints/grants), `HEALTH_ENABLED` flag (default false) and `__NEXTER_HEALTH_ENABLED__`, owner-scoped strict-audited transactions, real-data statistics, 366-day difference limit. ADR 0114.
3. **Tests + e2e updates** (`345d26e`): Playwright specs moved to Signal / Signal Dark / Studio contract without weakening theme persistence/dark coverage.
4. **Health frontend** (`d45412f`): flag-gated `Здоровье` nav between Workspace and Settings, `/health` → `/health/nutrition` with four tabs, nutrition/workout/habit/statistics pages, recipe/preset/measurement/goal drawers, SVG charts, profile/measurement forms, mobile nav scroll/center fix, unit tests and route-mocked `health.spec.ts`.
5. **Review hardening** (`96c2af0`, `91d423c`):
   - `/health` serves liveness JSON for probes (`*/*`) and 302-redirects browser HTML requests to `/health/nutrition` so deep links/refresh work;
   - habit create/update + audit run in one transaction (`executor: tx, strict: true`);
   - future-date completion rejected (`HEALTH_WORKOUT_FUTURE_DATE`, `HEALTH_MEAL_FUTURE_DATE`) server-side and controls disabled in UI;
   - `/theme.js` served `Cache-Control: no-store`;
   - Health day mutations serialized with a day-busy guard; recipe drawer errors visible inline; archived habit edit stays in Archive; measurement overwrite warning; Playwright expectation corrections (Studio toolbar button 36px, Signal borderless inputs transparent border).
6. **CI stabilization**:
   - `20e6844` allowlists a pre-existing gitleaks false positive in historical `docs/decisions.md` (commit `f955e9e`, generic-api-key on prose);
   - `1358236` guards the `0065_files` grant behind `nexter_app` role existence for fresh databases (already-applied production migration is skipped by Drizzle created_at ordering; verified fresh PG18 DB with no role applies all 68 migrations);
   - `d5ba2e8` restores the robot-token group validation lost by an earlier robot refactor (TokenSettingsService injected, configured robot group membership with existing-bot/duplicate exceptions) and preserves caller selection order for swap `closeGroupIds` — these fixed three pre-existing failing tests present on `1cbb3cc`.
7. **Docs**: `docs/adr/0114-health-section.md`, `docs/adr/0115-signal-theme.md`, API/data-model/railway runbook updates, context pool closeout.

## Verification

- `pnpm format:check` passed; `pnpm lint` 0 errors (3 pre-existing unused `_` warnings in `public/theme.js`); `pnpm typecheck` passed.
- Web Vitest: **106 files / 525 tests passed**; web build green.
- API: full unit run on branch 73 files passed / 28 skipped (383 passed / 219 skipped); Health DB e2e 9 passed; fix tests plus `app.e2e` passed; targeted `swap.e2e` + `token-settings.e2e` **70/70 passed** after CI stabilization.
- Local Playwright on disposable DB: `health.spec.ts` 7/7, `ui-v2.spec.ts` 1/1, `studio-design` + `ui-v2-stage1` 2/2, `ui-v2-stage2` + `ui-v2-stage2b` 2/2.
- Independent reviewer verdict **PASS** after two High findings were fixed (`/health` collision, transactional habit audits).
- Production backup: `C:\Users\user\nexter-backups\nexter-2026-12-24T23-56-06-950Z.dump.enc` (39,045,100 bytes; dump 39,045,065 bytes; dump SHA-256 `9b172d2357658077a147bf4f3a7166000b6052f180e8c4a3b5b6c1d68840205b`; encrypted SHA-256 `9e1818e10e124b1e442ce3220a27a8bea17154bb1739a85fc446df01b5cec249`); decrypt + `pg_restore --list` (646 lines / 94 TABLE DATA) and restore into a disposable PG18 cluster reproduced every production baseline count and sum.
- Production baseline before deploy: 67 migrations, 82 tables, 1 user, 8 accounts, 64 assets, 987 transactions, 4,052 postings, 493 lots, 584 lot consumptions, 488 trade groups, 4 habits, 32 notes, 878 tasks, sums realized `-720.57927663`, lots remaining `13182360.788957089969006274`, fees `0.75090767`.

## Rollout

- Railway API variable `HEALTH_ENABLED=true` was set before merging (env change alone did not redeploy the old image).
- PR #414 passed the full CI (secret scan, format, lint, typecheck, fresh-DB migrations, 103 API test files / 603 passed + 3 skipped, build, restore drill, encrypted backup smoke, 38/38 Playwright browser tests, migration re-run, static/API smoke, Docker build/run, audits) and was squash-merged to `main` as **`b4e721e`**.
- Railway deployment **`54780a0c-aca9-4b4c-8a18-895fe78cfc59`** succeeded; production bundle **`assets/index-BxV5r-5n.js`** (2,116,396 bytes) / **`assets/index-B3YBn2kx.css`** (600,496 bytes).
- Post-deploy production checks: `/health` 200 JSON for probes and 302 → `/health/nutrition` for browser HTML; `/health/nutrition` 200 HTML; `/ready` 200 (`database: ok`); `/ui-config.js` 200 `no-store` with both flags `true`; `/theme.js` 200 `no-store`; unauthenticated `/api/v1/health/status` and `/api/v1/dashboard/summary` return 401; bundle contains `Здоровье`, tab labels, `health/nutrition`, `signal-rail`, `Signal Dark`; CSS contains 436 `health-` matches.
- Database after deploy: **68 migrations**, **87 tables** (+5 health tables), **4 habits** with all new columns populated by defaults (`walk`/`mint`/`daily`), all 5 health tables empty (no fake data). Every baseline count and sum unchanged: users 1, accounts 8, assets 64, transactions 987, postings 4,052, lots 493, lot consumptions 584, trade groups 488, settings 1, watchlist 53, notes 32, tasks 878; realized `-720.57927663`, lots remaining `13182360.788957089969006274`, fees `0.75090767`. `audit_log` grew 13,900 → 13,912 from migration/deploy writes.
- Rollback image: previous deployment **`96a9ecc4-72bc-4a6f-b1eb-53f1fe32ac01`** (old bundles `assets/index-SL92T5GJ.js` / `assets/index-emjPXGrn.css`); additive tables/columns may remain dormant; `HEALTH_ENABLED=false` hides Health.

## Known non-blocking follow-ups

See `docs/context/known-issues.md` → «Signal / Health rollout follow-ups»: owner-timezone client `today`, Finance legacy dark CSS cleanup, neutral base CSS restoration, Health route lazy loading, Health E2E mock fidelity/direct `/health` browser test, and measurement optional-field clearing semantics.

## Follow-up — Airy Signal page-level redesign (2026-12-25, deployed)

- **Trigger:** owner feedback that the first rollout only changed the shell/tokens; explicit instruction to redo every page against the approved Airy Signal mock and deploy.
- **Outcome:** separate branch `feat/signal-page-redesign`; full spec and verification evidence in `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md`; PR #415 CI green, squash-merged `8f7f346`, Railway deployment `db8f53a3-9932-44f4-9016-8558fa5583bb`, bundles `assets/index-JPHDg5tY.js` / `assets/index-DrVblT5c.css`, 68 migrations unchanged. New Signal page CSS layers are scoped under `html[data-design='signal']`; Studio and Health remain untouched. Pre-deploy encrypted backup `nexter-2026-12-25T14-10-21-000Z.dump.enc`; Playwright 38/38 locally and on CI; full `pnpm test` green (web 107/536, API 390 passed/219 skipped).
