# Current state

Updated: 2026-12-25 (Signal theme + Health section deployed and verified).

## Production

- URL: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, Postgres service `Postgres`).
- **Current verified deployment:** `54780a0c-aca9-4b4c-8a18-895fe78cfc59` (`SUCCESS`, created 2026-12-25 around 03:19 UTC), main commit **`b4e721e`** (squash of PR #414).
- **Current production web bundle:** `assets/index-BxV5r-5n.js` (2,116,396 bytes) / `assets/index-B3YBn2kx.css` (600,496 bytes), served 200 immutable.
- **Rollback target:** previous deployment `96a9ecc4-72bc-4a6f-b1eb-53f1fe32ac01` (bundles `assets/index-SL92T5GJ.js` / `assets/index-emjPXGrn.css`). Additive tables/columns from `0067` may remain dormant; `HEALTH_ENABLED=false` hides Health.
- **Schema:** **68 migrations** in production (additive `0067_health_section`: 5 new health tables + 5 additive `habits` columns, checks/FKs/indexes/grants; no destructive changes). 87 public tables (+5 health tables, all empty at verification).
- **Flags:** `UI_V2_ENABLED` unset (code default `true`, still controls Studio UI 2.0/kill switch); `HEALTH_ENABLED=true` set in Railway API service variables; `/ui-config.js` returns 200 `no-store` with `window.__NEXTER_UI_V2_ENABLED__ = true;` and `window.__NEXTER_HEALTH_ENABLED__ = true;`. Swap/reconciler flags unchanged from prior state.
- **Latest encrypted backup (pre-deploy for Signal + Health):** `C:\Users\user\nexter-backups\nexter-2026-12-24T23-56-06-950Z.dump.enc` (39,045,100 bytes; dump 39,045,065 bytes; dump SHA-256 `9b172d2357658077a147bf4f3a7166000b6052f180e8c4a3b5b6c1d68840205b`; encrypted SHA-256 `9e1818e10e124b1e442ce3220a27a8bea17154bb1739a85fc446df01b5cec249`). Verified by decrypt + `pg_restore --list` (646 entries / 94 TABLE DATA) and restore into a disposable PostgreSQL 18 cluster; every baseline count and sum matched.
- **Production verification for Signal + Health (2026-12-25):** `/health` 200 JSON for probes and 302 → `/health/nutrition` for browser HTML Accept; `/health/nutrition` 200 HTML; `/ready` 200 `database:ok`; `/ui-config.js` and `/theme.js` 200 `Cache-Control: no-store`; unauthenticated `/api/v1/health/status` and `/api/v1/dashboard/summary` 401; bundle contains `Здоровье`, tab labels, `health/nutrition`, `signal-rail`, `Signal Dark` (CSS: 436 `health-` matches). DB after deploy: 68 migrations, 87 tables, health tables empty, 4 habits with new columns non-null defaults; baseline invariants unchanged — users 1, accounts 8, assets 64, transactions 987, postings 4,052, lots 493, lot consumptions 584, trade groups 488, settings 1, watchlist 53, notes 32, tasks 878; realized `-720.57927663`, lots remaining `13182360.788957089969006274`, fees `0.75090767`; `audit_log` 13,900 → 13,912.
- CI run `51713979073` on `4b94c00` succeeded: gitleaks history scan, format, lint, typecheck, migrations, role provisioning, tests, build, backup restore drill, encrypted backup smoke, Playwright 38/38, migration runner, static/API smoke, Docker image build/run, dependency audits.

### Railway / backup access

- Railway CLI: `npx --yes @railway/cli@latest` (linked to project `170ffed0-1642-4cbb-92c1-16b9ddf54c60`, environment `production`, API service `8a8c7f14-c31c-4cc7-a55d-d71968eee9ae`, Postgres service `5b1bf1b7-6f1f-4b93-97fe-c856ef216c89`).
- Production DB access for verification: `railway connect postgres --tunnel-only -P 15432` in background (local PostgreSQL 18 client at `C:\Program Files\PostgreSQL\18\bin`; DB `railway`, user `postgres`, password from Postgres service variables `PGPASSWORD`). Older stale `ssh.exe` tunnel may hold port 15432 — kill it before re-opening.
- Backups stored in `C:\Users\user\nexter-backups\`. Pre-health local verification cluster/tunnel artifacts live under `C:\Users\user\AppData\Local\Temp\opencode\`; never commit plaintext dumps.

## Workspace state

### How to continue right now (fresh-agent handoff)

- **Current state: Signal + Health are deployed and verified in production** (`54780a0c-aca9-4b4c-8a18-895fe78cfc59`, main `b4e721e`, docs closeout commit on main). Feature branch `feat/signal-integration` is merged; worktree `C:\Users\user\.local\share\opencode\worktree\6dd11b\signal-integration`.
- **Known non-blocking follow-ups:** owner-timezone Health “today”, Finance legacy `[data-theme='dark']` CSS cleanup, neutral base CSS restoration, lazy Health bundle, Health E2E mock fidelity/direct `/health` browser test, measurement optional-field clearing. Details in `docs/context/known-issues.md` → Signal / Health rollout follow-ups.
- **Local artifacts intentionally untracked:** `design-preview/**` in the old worktree must never be committed or scanned. Temp screenshot/test files are outside the repo.
- **Verification for this batch:** web Vitest 106 files / 525 passed; API full CI 103 files / 603 passed + 3 skipped; contracts 10/70; DB 2/2; Playwright 38/38 on CI (local full 37/38 with `logo.spec.ts` flake passing on rerun); format/lint/typecheck/build/restore drill/backup smoke/Docker/smoke/audits green.
- **CI fixes discovered on branch:** main at `1cbb3cc` had pre-existing red CI — fixed by gitleaks allowlist for historical decisions prose (`20e6844`), guarded `0065_files` role grant for fresh DBs (`1358236`), restored robot token group policy + deterministic swap close-group order (`d5ba2e8`), and aligned 8 legacy Playwright specs (`4b94c00`). These are included in `b4e721e`.
- **Context Pool closeout is mandatory on every iteration:** see `docs/context/README.md` (iteration closeout checklist) and `AGENTS.md` Context Pool section.

## UI 2.0 rollout state

- **Themes (ADR 0115):** `Signal` (light, default; `data-design="signal"`, `data-theme="light"`, `data-ui="v2"`) and `Signal Dark` (`data-theme="dark"`, same design/scope) always run UI 2.0 regardless of stored `nexter-ui-version`/server kill switch. `Студия` remains with optional UI 2.0 toggle and server kill switch; legacy Studio is the rollback path. Classic Light, Dark and Financial themes are removed; stored legacy values migrate to Signal/Dark/Studio before paint.
- **Signal shell:** 84px dark icon rail (Dashboard, Trading, Finance, Workspace, Здоровье when enabled, Settings, logout) + 62px topbar (ticker, wallet, notifications, chain picker, Демо, live clock); mobile top nav scrolls horizontally and centers active item. Signal main padding `18px 28px 24px` (≤1360 `18/22/24`) keeps dashboard viewport-fit; Studio layout untouched.
- **Active scopes (`resolveUi2Scope`, mirrored in `theme.js` before paint):**
  - `settings-workspace`: `/settings*`, `/workspace*`, `/health*`.
  - `trading-finance`: `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/dashboard`, `/import`, `/finance`, `/finance/*`.
  - Auth/login/setup/2FA/recovery/reset and app lock remain outside UI 2.0 scopes.
- **Health (`/health` → `/health/nutrition`, when `HEALTH_ENABLED=true`):** tabs `Питание / Тренировки / Привычки / Статистика` with real API only; flag-off hides nav and shows disabled screen. API `GET /health` returns liveness JSON for probes and 302-redirects browser HTML requests to `/health/nutrition`.
- **Tokens:** `signal.css` (imported last) remaps `--nx-*` for Signal light/dark and provides shell/mobile/form rules; `ui-v2.css` retains UI 2.0 rules; Studio uses original tokens. `/theme.js` and `/ui-config.js` are `no-store`.

## Verified quality state (current batch — Signal + Health, deployed 2026-12-25)

- Local gates: `format:check`, `lint` (0 errors, 3 pre-existing unused `_` warnings in `public/theme.js`), `typecheck` all green; web **106 files / 525 tests**; web build green; API typecheck/build green.
- API/backend: full CI **103 test files / 603 passed / 3 skipped** (including DB-backed health e2e, token settings, swap, sandbox); targeted Health logic/unit, habit transaction spec, theme script spec, `app.e2e`, contracts 10/70, db 2/2 green.
- Playwright on rebuilt web/API + disposable DB: **38/38 passed on CI** (includes health 7, ui-v2 Signal/Studio, stage1, stage2, stage2b, trading overview, bots, sandbox V2, mobile, swap, files, phases 5/11, auth scene, logo).
- Restore drill / encrypted backup smoke / Docker build+run / static+API smoke / dependency audits all green in CI; production checks and DB invariant queries documented above.

## Domain state notes

- **Swaps**: Kyber build sends `enableGasEstimation: false`; first-time ERC-20 sell asks exact approval, then proceeds (ADR 0112, deployed `d2ef8d8`). Existing legacy orders (`LEGACY`) untouched. Full API `swap.e2e.spec.ts` has a pre-existing unrelated failure in `links a swap to selected close groups` (`closeGroupIds` ordering mismatch); targeted swap e2e 4/4.
- **Robots/Sandbox**: paper-only, isolated. Under UI 2.0 `/trading/sandbox` renders `SandboxV2Page` (Variant B: journal, wizard, report, action chart/decisions, strategies library/preset editor, token universe); legacy UI keeps `SandboxPage` with `Стратегии` + `Прогон` (deployed `141be0c3-90cd-4fa2-8b64-3cf29b221137`). Live/legacy tables dropped (ADR 0098). Never reintroduce live sandbox or `ИИ-торговля`.
- **Data**: 1 owner, finance accounts, import history and dormant `ai_*`/`bot_backtest_runs` tables remain in Postgres; do not drop without separate approval.
