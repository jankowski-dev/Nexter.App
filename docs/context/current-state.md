# Current state

Updated: 2026-12-25 (Airy Signal page-level redesign deployed and verified).

## Production

- URL: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, Postgres service `Postgres`).
- **Current verified deployment:** `db8f53a3-9932-44f4-9016-8558fa5583bb` (`SUCCESS`, created 2026-12-25 around 14:29 UTC), main commit **`8f7f346`** (squash of PR #415).
- **Current production web bundle:** `assets/index-JPHDg5tY.js` (2,213,290 bytes) / `assets/index-DrVblT5c.css` (823,800 bytes), served 200 immutable.
- **Rollback target:** previous deployment `54780a0c-aca9-4b4c-8a18-895fe78cfc59` (`b4e721e`; bundles `assets/index-BxV5r-5n.js` / `assets/index-B3YBn2kx.css`). No migration or schema change belongs to the page redesign; the prior `0067` additive objects remain valid.
- **Schema:** **68 migrations** in production (unchanged by the page redesign; last migration `0067_health_section`: 5 health tables + 5 additive `habits` columns). 87 public tables.
- **Flags:** `UI_V2_ENABLED` unset (code default `true`, still controls Studio UI 2.0/kill switch); `HEALTH_ENABLED=true` in Railway API service variables; `/ui-config.js` returns 200 `no-store` with `window.__NEXTER_UI_V2_ENABLED__ = true;` and `window.__NEXTER_HEALTH_ENABLED__ = true;`. Swap/reconciler flags unchanged.
- **Latest encrypted backup (pre-deploy for page redesign):** `C:\Users\user\nexter-backups\nexter-2026-12-25T14-10-21-000Z.dump.enc` (115,215,285 bytes; dump 115,215,250 bytes; dump SHA-256 `ffb5b632bef7a5d1179534a1eb534127a53196c4687af52f1088e0860b630822`; encrypted SHA-256 `7b27a5e3cc5a417d065d8448cdad0b5b713cbe11e4dca9cd0870bf91f19f2502`). Source: in-container `pg_dump --format=custom` piped to `xz -9` (28,461,736 bytes, SHA-256 `99b3af70ec384bb524e499063f3801007028e663aec14dc19129d2d1de4ab9a9`). Verified: `pg_restore --list` 674 lines / 99 `TABLE DATA`; `verify_backup.mjs` round-trip true; restore into a disposable local DB gave 87 tables, 68 migrations, 1 user, 8 accounts, 987 transactions, 488 trade groups, 493 lots.
- **Production verification for page redesign (2026-12-25):** `/health` 200 JSON for probes and 302 → `/health/nutrition` for browser HTML Accept; `/health/nutrition` 200 HTML; `/ready` 200 `database:ok`; `/ui-config.js` and `/theme.js` 200 `Cache-Control: no-store`; `/login` serves `assets/index-JPHDg5tY.js` and `assets/index-DrVblT5c.css` (200 `immutable`, contain `sig-settings-panel`, `sig-auth-page`, `st-ov-top`, `sf-top-grid`, `ws-cal-card`, `sig-theme-tile`, `st-overview`, `st-journal-panel`, `st-token-row`, `st-bots-grid`); deep links `/login`, `/dashboard`, `/trading`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/import`, `/finance`, `/workspace/tasks`, `/settings/interface`, `/health/nutrition` return 200 with the SPA root; unauthenticated `/api/v1/settings` and `/api/v1/dashboard/summary` return 401. DB after deploy: 68 migrations, 87 tables, users 1, accounts 8, transactions 987, trade groups 488, lots 493 — matches the backup restore counts.
- CI run `51797727460` on `fd61c82` succeeded (gitleaks history scan, format, lint, typecheck, migrations, role provisioning, tests, build, backup restore drill, encrypted backup smoke, Playwright 38/38, migration runner, static/API smoke, Docker image build/run, dependency audits); PR #415 squash-merged to main as `8f7f346`.

### Railway / backup access

- Railway CLI: `npx --yes @railway/cli@latest` (linked to project `170ffed0-1642-4cbb-92c1-16b9ddf54c60`, environment `production`, API service `8a8c7f14-c31c-4cc7-a55d-d71968eee9ae`, Postgres service `5b1bf1b7-6f1f-4b93-97fe-c856ef216c89`).
- Production DB access for verification: `railway connect postgres --tunnel-only -P 15434` in background (tunnel ports `15432`–`15434` go stale between sessions; pick a free port). Local PostgreSQL 18 client at `C:\Program Files\PostgreSQL\18\bin`, DB `railway`, user `postgres`, password from Postgres service variables `PGPASSWORD`; never print secrets.
- Production backups: prefer the in-container SSH dump method in `docs/context/runbook.md` (alias `railway-postgres`) — the local `pg_dump` over `railway connect` tunnel failed mid-copy during the 2026-12-25 run. Backups live in `C:\Users\user\nexter-backups\`; delete plaintext temp dumps/chunks after verification.
- Local artifacts intentionally untracked: `design-preview/**` in the old worktree must never be committed or scanned. Temp screenshot/test files are outside the repo.

## Workspace state

### How to continue right now (fresh-agent handoff)

- **Current state: Airy Signal page-level redesign is deployed and verified in production** (`db8f53a3-9932-44f4-9016-8558fa5583bb`, main `8f7f346`, PR #415). Branch `feat/signal-page-redesign` is merged; worktree `C:\Users\user\.local\share\opencode\worktree\6dd11b\signal-integration`.
- **What shipped:** Dashboard, Trading (frame + Overview, Tokens, Orders, Journal, Statistics, Robots, Sandbox, token/trade/journal drawers), Finance (4 tabs + modals), Workspace (Tasks calendar/list, Notes, Secrets, Files), Settings (grouped sidebar frame, airy ruled panels, preview theme tiles, `/settings` → `/settings/interface` in Signal), Auth split brand/form layout. Studio/Health/backend/DB untouched; no new migration.
- **Tests/verification for this batch:** `pnpm format:check`, `lint` (0 errors, 3 pre-existing unused-`_` warnings), `typecheck`, `build` green. Full `pnpm test`: web **107 files / 536 tests**; API **390 passed / 219 skipped**; contracts 10/70; sandbox-core 27 files / 294; strategies 3/54; db 2/2. Playwright on the final build with `nexter_e2e`: **38/38 passed** locally (~9.5 min) and **38/38 on CI**. Visual review of light/dark/390 screenshots for every section against the mock; all 38 E2E specs updated where the approved design changed headings/layout hooks, with Studio/dark rollback still covered.
- **Known non-blocking follow-ups:** owner-timezone Health “today”, Finance legacy `[data-theme='dark']` CSS cleanup (legacy block remains beneath `signal-finance.css`), neutral base CSS restoration, lazy Health bundle, Health E2E mock fidelity/direct `/health` browser test, measurement optional-field clearing. Details in `docs/context/known-issues.md`.
- **Spec:** `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md`.
- **Previous rollout (still relevant):** Signal theme + Health section (`b4e721e`, deployment `54780a0c-aca9-4b4c-8a18-895fe78cfc59`, 68 migrations) remains the schema/Health baseline; its backups and verification are recorded in `docs/context/changelog.md` and `docs/decisions.md`.
- **Context Pool closeout is mandatory on every iteration:** see `docs/context/README.md` and `AGENTS.md` Context Pool section.

## UI 2.0 rollout state

- **Themes (ADR 0115):** `Signal` (light, default; `data-design="signal"`, `data-theme="light"`, `data-ui="v2"`) and `Signal Dark` (`data-theme="dark"`, same design/scope) always run UI 2.0 regardless of stored `nexter-ui-version`/server kill switch. `Студия` remains with optional UI 2.0 toggle and server kill switch; legacy Studio is the rollback path. Classic Light, Dark and Financial themes are removed; stored legacy values migrate to Signal/Dark/Studio before paint.
- **Signal shell:** 84px dark icon rail (Dashboard, Trading, Finance, Workspace, Здоровье when enabled, Settings, logout) + 62px topbar (ticker, wallet, notifications, chain picker, Демо, live clock); mobile top nav scrolls horizontally and centers active section.
- **Signal page layer (PR #415, 2026-12-25):** new scoped CSS imported per feature (`features/dashboard/signal-dashboard.css`, `features/trading/signal-trading.css`, `features/finance/signal-finance.css`, `features/workspace/signal-workspace.css`, `features/settings/signal-settings.css`, `app/signal-auth.css`) restyles every page under `html[data-design='signal']` with `--nx-*`/`--signal-*` tokens (light + dark). Key entry components: `signal-dashboard.tsx`, `signal-trading-overview.tsx`, `signal-settings-frame.tsx` (`SettingsRouteFrame` wraps all settings routes), `signal-auth-layout.tsx` (Signal split layout; Studio keeps the legacy click-to-reveal scene). Studio markup/tokens are preserved behind `useSignalDesign()`/legacy branches.
- **Active scopes (`resolveUi2Scope`, mirrored in `theme.js` before paint):**
  - `settings-workspace`: `/settings*`, `/workspace*`, `/health*`.
  - `trading-finance`: `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/dashboard`, `/import`, `/finance`, `/finance/*`.
  - Auth/login/setup/2FA/recovery/reset and app lock remain outside UI 2.0 scopes (Signal auth still styles them via `sig-auth-*` classes).
- **Health (`/health` → `/health/nutrition`, when `HEALTH_ENABLED=true`):** tabs `Питание / Тренировки / Привычки / Статистика` with real API only; flag-off hides nav and shows disabled screen. API `GET /health` returns liveness JSON for probes and 302 → `/health/nutrition` for browser HTML; `GET /ready` reports DB readiness. See `docs/adr/0114-health-section.md` and `docs/context/changelog.md`.
- **Tokens:** `signal.css` (imported last) remaps `--nx-*` for Signal light/dark and provides shell/mobile/form rules; page-level CSS layers are additive; `ui-v2.css` retains UI 2.0 rules; Studio uses original tokens. `/theme.js` and `/ui-config.js` are `no-store`.

## Verified quality state (current batch — Airy Signal page redesign, deployed 2026-12-25)

- Local gates: `format:check`, `lint` (0 errors, 3 pre-existing unused `_` warnings in `public/theme.js`), `typecheck` all green; web **107 files / 536 tests**; web build green.
- API/backend/contracts: full `pnpm test` API **75 files / 390 passed, 219 skipped**; contracts 10 files / 70; sandbox-core 27 / 294; strategies 3 / 54; db 2 / 2. No backend code, contracts or migrations changed in this batch.
- Playwright on rebuilt web + disposable `nexter_e2e`: **38/38 passed locally** and **38/38 on CI** (every section: Dashboard, Trading overview/tokens/orders/journal/statistics/robots/sandbox, Finance, Workspace tasks/notes/vault/files, Settings/Auth, Health, mobile, Studio rollback, dark themes, swap, imports, bots).
- Backup/restore: encrypted backup taken, `pg_restore --list` + round-trip + local restore verified (counts above); CI restore drill and encrypted backup smoke green; production checks and DB counts documented above.

## Domain state notes

- **Swaps**: Kyber build sends `enableGasEstimation: false`; first-time ERC-20 sell asks exact approval, then proceeds (ADR 0112). Existing legacy orders (`LEGACY`) untouched. Full API `swap.e2e.spec.ts` has a pre-existing unrelated failure in `links a swap to selected close groups` (`closeGroupIds` ordering mismatch); targeted swap e2e passes.
- **Robots/Sandbox**: paper-only, isolated. Under UI 2.0 `/trading/sandbox` renders `SandboxV2Page` (Variant B: journal, wizard, report, action chart/decisions, strategies library/preset editor, token universe); legacy UI keeps `SandboxPage` with `Стратегии` + `Прогон`. Live/legacy sandbox tables dropped (ADR 0098). Never reintroduce live sandbox or `ИИ-торговля`.
- **Data**: 1 owner, finance accounts, import history and dormant `ai_*`/`bot_backtest_runs` tables remain in Postgres; do not drop without separate approval.
