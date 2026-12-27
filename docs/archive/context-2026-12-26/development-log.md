> **ARCHIVED (2026-12-27): HISTORICAL, NOT CURRENT.** Документ перенесён из `docs/context/` (upstream-срез 2026-12-26) для истории; актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Development log

Append-only engineering journal (newest first). Each entry: date, batch, what was investigated/changed, verification, lessons/follow-ups.

## 2026-12-26 — Signal P0: order ticket modal + Workspace tasks invariant (local, review PASS, NOT deployed)

**Trigger:** owner reported production `/workspace` «Задачи 92» showing only 2 tasks in the December 2026 calendar and asked Backend to verify tasks API/contracts/tests plus audit the Signal order-modal backend requirements; Lead tasked Backend with the full Signal mock → production parity checklist (`docs/superpowers/plans/2026-12-26-signal-mock-parity-checklist.md`). Review found P0-A (Buy→Sell leaked delayed/automation; sell button could become «Создать отложенную покупку») and P1 items.

**Diagnosis:**

- `GET /api/v1/tasks` without filters returns all non-archived statuses/dates (`open/done/cancelled`, old/future/`dueAt=null`); 92 ≤ limit 500; backend correct. Frontend Signal regression: default `filter='open'` passed `visibleRows` to `TaskCalendar` (dropping `done`), calendar skipped `dueAt=null` and showed only current month; tab counter 92 was non-archived total.
- Order-modal backend audit: preview/quote/build/approvals/ready/signing/cancel/recover/resolve/config/balances/protection/pending-orders/manual covered; limits: balances USDC/USDT + connected wallet only, delayed buy only with no auto-execution, TP/SL notification-only, manual sell without TP/SL; web API helper types lacked optional `accountId`/`stopLossPct`/`takeProfitPct`/`closeGroupIds`. No backend changes needed.

**Changes (local uncommitted; Frontend owns web, Backend tests/docs):**

- Backend/contracts: tests only — `packages/contracts/src/tasks.test.ts` (list query defaults/limits/statuses/dates), `apps/api/test/tasks-list.e2e.spec.ts` (all statuses/old dates/no-date/archive/filter/order). No API/schema/migration changes (68 migrations baseline).
- Frontend (uncommitted working tree on `fix/signal-shell-fidelity` over `45520be`): new Signal centered order ticket `apps/web/src/features/trade/signal-order-modal.tsx` / `.css`, reworked `token-trade-drawer.tsx` (Buy/Sell, manual, delayed, TP/SL, TOTP step-up, FIFO lots informational `.m-lot-index`, summary/validation/success, Signal Dark/mobile, P0-A Buy→Sell reset, TOTP focus/Escape/inert background); `lib/api.ts` helper types; `lib/wallet-context.tsx` loopback-only E2E wallet stub (`127.0.0.1`/`localhost` + `window.__NEXTER_E2E_WALLET__`, `sendTransaction` throws, prod ignores); Workspace tasks invariant (`tasks-page.tsx`, `task-calendar.tsx`, `signal-tasks-fixes.css`): Signal default filter `'all'`, calendar gets all rows, `.ws-all-tasks` panel/summary/groups (today/overdue/nodate/done/cancelled), filter list-only, counter all non-archived, cancelled legend conditional.
- Tests/e2e updated/new: `apps/e2e/tests/signal-p0-order-tasks.spec.ts` (5 route-mocked tests with fixed clock `2026-12-26 12:00`), updated `swap.spec.ts`, `ui-v2-stage2b.spec.ts`, `ui-v2-trading-overview.spec.ts`, `manual-flows.spec.ts`, `phase5.spec.ts`, `phase11.spec.ts` without weakening important assertions (restored dark primary bg, listbox USDC/Escape, meaningful delayed min checks, `/swap/balances` mock, P0-A test, TOTP focus/error/success/dark, counter under «Открытые»). Parity checklist created with P0/P1/P2 matrix + Review accepted deviations (D-ORD-1/2, D-TASK-1/2/3) + test notes Done.
- Review: P0-A fixed; P1 closed; Review **PASS** on current diff (P2 docs/defensive).
- Docs: plan `docs/superpowers/plans/2026-12-26-signal-order-ticket-and-tasks.md`; checklist `docs/superpowers/plans/2026-12-26-signal-mock-parity-checklist.md`; context pool updated for local iteration.

**Verification (local, 2026-12-26; production untouched):**

- Environment: `nexter_test_pw` (68 migrations, disposable), API dist rebuilt from current HEAD, final local web build `assets/index-CJ_SDRfH.js` (2,524,341 B) / `assets/index-8ZpMTp0Q.css` (829,394 B); env `NEXTER_TEST_DB=1`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`.
- Contract/API: contracts 11 files / 76 passed (incl. `tasks.test.ts`); API `tasks-list.e2e.spec.ts` 1/1 passed.
- Web (Frontend reported): 113 files / 595 tests passed; typecheck, changed-path ESLint/Prettier clean, web build green.
- Baseline Playwright before fixes (web 14:15): 40/41 passed; only fail `ui-v2-trading-overview.spec.ts:494` stale `.drawer-panel` (clicking «Открыть карточку ордера» opens `.signal-order-modal` «Закрытие ордера»).
- Final full Playwright (`apps/e2e`, 30 spec files, **44/44 passed**, local `nexter_test_pw`): targeted 7 files/11 tests 11 passed (4.3m); 15 files/25 tests 25 passed (5.3m); 7 files/7 tests 7 passed (2.0m); `ui-v2-stage1.spec.ts` standalone 1 passed (38.1s). All requested specs green (`signal-p0-order-tasks` 5/5, `swap`, `ui-v2-stage2b`, `ui-v2-trading-overview`, `manual-flows`, `phase5`, `phase11`).
- Screenshots: `C:/Users/user/AppData/Local/Temp/opencode/signal-p0-shots/` (buy/sell 1920/1440/390 light, manual, sell-connected, TOTP dark, order dark, tasks panel/dark/390).
- Status: **local only — no commit/push/deploy; production remains `cc216e19-cf21-42bc-86de-1a550bc01e45` (`0a37b2b`), 68 migrations; awaits owner deploy approval.** Rollback for production is a no-op (current deployment stays); after future deploy rollback target is `cc216e19…` (`0a37b2b`), no migration rollback.

**Lessons:** route-mocked spec + fixed `page.clock.setFixedTime` removes time-of-day task seed flake; the loopback-only E2E wallet stub must never activate outside `127.0.0.1`/`localhost` and keeps `sendTransaction` throwing; `ui-v2-stage1` still must run standalone; build API+web before DB E2E.

## 2026-12-26 — Signal shell / mock fidelity fix (deployed)

**Trigger:** owner replied «деплой» after local fix and verification.

**Pre-deploy backup:** `C:\Users\user\nexter-backups\nexter-2026-12-26T01-17-15-681Z.dump.enc` (115,247,713 bytes; plaintext 115,247,678; dump SHA-256 `f8c7206acb73a7572d92cb4e6480ea85130fd9de4773cc949c738d9ec1cf63a6`; encrypted SHA-256 `983621e523ffb66ded51c4a3358ec41a7a87bf2973dd25f775bde2d9716b459f`; xz 28,475,900 bytes SHA-256 `7abdb40a8e92216e15cb904565bcfd773f4c8242a8e125b8380c8f33555825e3`; `pg_restore --list` 674 lines / 99 `TABLE DATA`; `verify_backup.mjs` round-trip true; remote/local plaintext cleaned).

**Deployment:** `0a37b2b` (code `8fd2634` + docs `0a37b2b`) pushed fast-forward to `origin/main` (`541f567..0a37b2b`); Railway deployment `cc216e19-cf21-42bc-86de-1a550bc01e45` `SUCCESS` (created 2026-12-26T01:18:11.330Z); service online.

**Production verification:** `/health` 200 JSON and HTML 302 `/health/nutrition`; `/health/nutrition` 200; `/ready` 200 `database:ok`; `/ui-config.js` and `/theme.js` 200 `no-store` (`UI_V2=true`, `HEALTH=true`); `/login` serves `assets/index-CZRou28S.js` (2,480,488 bytes; SHA-256 `e349892d375098cd29803f31027ecb3ef85004316a0f0037561fea835250aa8f`) / `assets/index-C60FRIoD.css` (815,479 bytes; SHA-256 `cf5972a9da65546a0e573b5f74aae41c8ea2a3e67729a6d8f905820b766048fb`), both 200 immutable and byte-identical to local build; Health lazy chunks `health-page-BAE-NQm6.js` / `health-page-B1_DsFVy.css` byte-identical; all 8 Inter/Inter Tight `.woff2` files 200 immutable and byte-identical; JS markers `fa-ticker-marquee`, `fa-ticker-item`, `data-trading-content`, `dashboard-read-all`; CSS markers `@font-face`, `/fonts/inter-latin.woff2`, `/fonts/inter-tight-latin.woff2`, `data-trading-content`, `overflow-y:auto`, white `#main` override and h1 `300!important`; absent `html[data-design=signal]{overflow:hidden}`, root `font-size:13.5px`, `fa-demo-pill`; 14 deep links 200; unauth settings/dashboard-summary/health-status 401; DB migrations 68. Rollback target `55b02464-c97d-456b-98a5-5e4e35a21fbc` (`87c303c`); no migration/schema/data rollback.

## 2026-12-26 — Signal shell / mock fidelity fix (local implementation, deployed later same day)

**Trigger:** owner opened `/trading` on the deployed audit remediation (`55b02464-c97d-456b-98a5-5e4e35a21fbc`) with a screenshot and reported: no scroll, wrong padding/backgrounds, large mismatch with the approved local Airy Signal mock (`design-preview/ui-v3/airy-signal/*`).

**Root causes:** `signal-mock.css` ported `html[data-design='signal'] { overflow: hidden }` from the mock workspace CSS while the production shell did not have the mock fixed `100dvh` `.app` + scrollable `.content`; the production `#main.signal-main` was painted `--bg` #f3f5f9 (and `ui-v2.css` forced `--nx-bg !important`), not the mock's white `.main`; Inter/Inter Tight were referenced but never bundled (Segoe UI fallback); root `html { font-size: 13.5px }` shrank all rem shell sizes; signal.css forced h1 400/1.12 instead of mock 300/1.05; `SignalPageFrame` wrapped blocks in `[data-trading-content]` without the mock 18px flex gap; desktop media queries reduced comfortable main padding at ≤1600/1360 though the mock's density selectors keep 24/28/34; HeaderTicker used Tailwind mono markup instead of mock `.fa-ticker-*` Inter classes.

**Changes (branch `fix/signal-shell-fidelity`, commit `8fd2634`):**

- Self-hosted Google-font subsets under `apps/web/public/fonts/` (`inter-*.woff2`, `inter-tight-*.woff2`; cyrillic-ext/cyrillic/latin-ext/latin) and declared matching `@font-face` blocks in `apps/web/src/styles.css` (no external runtime requests).
- `signal.css`: fixed `100dvh` `.signal-app/.signal-frame/.signal-column`, topbar/mobile-nav `flex:none`, `#main.signal-main` as the mock `.content` scroll region (`overflow-y:auto; overflow-x:hidden; min-height:0; overscroll-behavior:contain; scrollbar-width:thin`), white light / `--bg` dark canvas, h1 300/1.05, mock topbar media padding (20px ≤1600, 16px ≤1360), removed obsolete signal ticker mask CSS.
- `signal-mock.css`: removed root `overflow:hidden` leak and moved `font-size:13.5px` to `html[data-design='signal'] body`; added white/dark `#main.signal-main` `!important` overrides over `ui-v2.css`.
- `signal-preferences.css`: removed desktop main-padding reductions (comfort stays 24/28/34; mobile override kept), added `[data-trading-content]` flex column gap 18px.
- `header-ticker.tsx`: Signal branch renders mock `.fa-ticker-marquee/.fa-ticker-track/.fa-ticker-group/.fa-ticker-item/.fa-ticker-price/.fa-ticker-chg`, new `signalTickerPrice()` precision, ` $` suffix, pos/neg tones; Studio branch unchanged. `header-ticker.test.ts` covers price formatting.
- `ui-v2-trading-overview.spec.ts`: added shell fidelity assertions (16px root, 13.5px body, white main, main overflow auto, main padding 24/28/34, page/content gap 18px, heading 300/1.05, Inter + Inter Tight loaded, wheel scroll moves `#main`, ticker mock DOM/format/Inter price font); `ui-v2-stage1.spec.ts` / `ui-v2-stage2.spec.ts` h1 weight expectations updated from 400 to mock 300.

**Verification:** RED targeted E2E failed on html font-size 13.5 vs 16; diagnostics also showed main bg 243,245,249 / overflowY visible / title 400 / no loaded Inter / wheel scroll 0. After fix: `@nexter/web test` **113 files / 595 tests passed**; root `typecheck` green; `lint` 0 errors (3 pre-existing `public/theme.js` warnings); `format:check` green; `@nexter/web build` green (local `assets/index-CZRou28S.js` 2,480,490 B / `assets/index-C60FRIoD.css` 815,480 B; health lazy `health-page-BAE-NQm6.js` / `health-page-B1_DsFVy.css`); full Playwright **39/39 passed (16.0m)** against rebuilt web + `nexter_test_pw`. Visual mock comparison at 1440/1920 reviewed. Production untouched: remains `55b02464-c97d-456b-98a5-5e4e35a21fbc` (`87c303c`, 68 migrations); no production backup taken for this local-only fix. Next: owner approval → fresh encrypted backup → push/PR/merge → verify production → deploy docs. Rollback target remains `b442ca18-013c-48ae-a914-6937a8ec9636` (`d2f89b4`).

## 2026-12-26 — Signal / Health audit remediation (deployed)

**Trigger:** owner requested `деплой` after the local remediation and review. Followed runbook: fresh encrypted production backup + round-trip verification, PR #417 CI, squash merge to `main`, Railway deployment, production checks, docs closeout.

**Implementation commits:** `3e2e6ec` (audit remediation code + plan/docs), `a044e92` (local docs closeout), `79b399c` (Health cross-owner cleanup pauses `audit_log_no_mutation` only during fixture deletion and restores it), `47043a7` (scope Signal accent bridge to non-cobalt accents so default Signal/Signal Dark tokens stay exact). Squash-merged as **`87c303c`**.

**CI findings fixed before deploy:**

- Test step failure: new cross-owner Health e2e cleanup deleted the temporary second user, whose cascade `audit_log.user_id = null` was blocked by the append-only trigger. Test now disables only `audit_log_no_mutation` inside `finally`, deletes fixture, re-enables trigger and recreates `users_singleton_unique`; local targeted test passes; CI Test green.
- Playwright failure: `signal-preferences.css` overrode `--nx-primary-border` and dark primary for default cobalt. Fixed by matching only `:not([data-accent='cobalt'])`; rebuilt and reran `ui-v2-stage2b.spec.ts` 1/1; CI Playwright 39/39 and all 29 steps green (`51865806548`).
- Other validation: contract/API/web tests and local Playwright 38/39 before CSS fix (same single failure); no product logic changed by CSS fix.

**Pre-deploy backup:** `nexter-2026-12-25T22-52-19-000Z.dump.enc` (115,246,637 bytes; plaintext 115,246,602; dump SHA-256 `7852c0221d7493011ddb60e82f3b26423feb1c43cf8c953c24753a0660fd7a83`; encrypted SHA-256 `e9e2f6387d2ed1c0c35ae67f7dcef8b97abfc165d8e97da1e451edeab5af9a1f`; `pg_restore --list` 674 lines / 99 `TABLE DATA`; round-trip true; remote/local plaintext cleaned).

**Deployment/production (2026-12-26):** Railway deployment `55b02464-c97d-456b-98a5-5e4e35a21fbc` (`SUCCESS`, created 2026-12-25T23:58:14.802Z), commit `87c303c`. Assets `assets/index-B87ijqi9.js` (2,479,462 B, SHA-256 `c480cd6c…`) / `assets/index-BpNBZb6M.css` (813,982 B, SHA-256 `86f414fd…`) + Health lazy chunks `health-page-B9pCHWlc.js` / `health-page-B1_DsFVy.css`, byte-identical to local. `/health` 200 + HTML 302, `/ready` 200 `database:ok`, `/ui-config.js`/`/theme.js` no-store flags true, 14 deep links 200, unauth settings/dashboard-summary/health-status 401, DB migration count 68. Rollback: `b442ca18-013c-48ae-a914-6937a8ec9636` (`d2f89b4`), no migration.

## 2026-12-26 — Signal / Health audit remediation (local, not deployed)

**Trigger:** owner requested a full audit of the Signal design integration and the new Health backend against the local `airy-signal` mock; then instructed to fix all findings and use the existing team (`Backend`, `Frontend`, `Review`). Plan: `docs/superpowers/plans/2026-12-25-signal-audit-remediation.md`; spec addendum in `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md`.

**What changed (branch `fix/signal-audit-remediation`, commit `3e2e6ec`, worktree `signal-integration`):**

- **Contracts/API (no migration, 68 unchanged):** `HealthStatus` gets owner-local `today`/`timezone` (`resolveOwnerToday`); profile sleep `multipleOf(0.1)` and DB-rounded measurement/profile decimals `0.01`; measurement PATCH missing-date `404 HEALTH_MEASUREMENT_NOT_FOUND`, PUT transactional `onConflictDoUpdate`, explicit-null clearing + omitted-preserve; workout/nutrition reroll/preset guards on done/skipped (`409 HEALTH_WORKOUT_LOCKED`/`HEALTH_MEAL_LOCKED`), future workout-item date rejected; statistics rest-day numerator fix, gain-goal weight progress, bounded history; `equitySeriesRangeSchema` adds `week`/`quarter` (granularity day); `FinanceSummary.todayExpenseBase`; contract codes/errors registered. ADR 0114 notes shared habits/audit metrics; `docs/project/security.md` health audit note; `docs/project/api.md` updated.
- **Health UI:** `fetchHealthStatus`/`useHealthToday`/owner-today hook; `placeholderData` and non-unmounting day/week/period toolbars (week strip skeleton); newest-first measurements; CSS progress tones (warning/cobalt/rose/ice/tone/sage/peach/lavender); `formatCm` + « см» delta; cross-year ranges + full «Данные с …»; Russian plural fixes («1 тренировка», «1 упражнение»); locked reroll/preset UI + `HEALTH_MEAL_LOCKED` mapping; explicit `null` clearing on stored optional measurement fields (occupied-date new form preserves target); logged-meals average label; per-slot/per-item busy states; light-activity fallback helper; lazy `HealthPage`/`health.css` chunk; health E2E spec route mock updated.
- **Signal UI (Dashboard/Trading/Finance):** Dashboard «Прочитать все» uses `markAllNotificationsRead` (no destructive clear, no confirm, pending «Отмечаю…»); ranges `7д/30д/90д/1г`; finance card `Сегодня потрачено … BYN` from `todayExpenseBase` and 0-digit BYN flow; «следующая» task marker; safe capital fallback; shared market-today module (watchlist order, 7 tokens); Trading tab counts hook (accurate watchlist total, active orders, journal, bots, sandbox; cache reuse); dead `st-*` Signal branches removed; U+2212 display minus; sandbox hash subtabs (`#journal/#strategies/#wizard/#tokens/#report/<id>`); Finance zero categories, local account selection (`aria-pressed`, double-click), four journal filters with cancelled rows in «Все» and accessible row markup, month-aware averages/range sub, hints; Settings Signal preferences (density/accent/ticker/live/motion/reset) pre-paint + scoped CSS, Russian auth copy, 2FA `autoComplete="off"`, demo pill removed, legacy Finance dark CSS removed, neutral base rules restored.
- **Review follow-ups fixed:** `portfolio-equity-chart` week/quarter labels/bucketing; dead `.fa-demo-pill` CSS; `LEGACY_THEME_MAP` own-property guard; Signal attributes/vars removed in Studio (theme.js + applyDocumentAppearance); HeaderTicker live pref scoped to Signal; `rangeFor` sorted measurement dates; Finance journal `role=button` CSS removed; Russian Recovery/Setup error strings in security Settings/error-messages. E2E expectations updated for market order (`USDC` first by watchlist), auth copy, finance cancelled row, health status/locks.

**Verification (local):**

- Contracts: 10 files / 73 tests passed. API full suite: 77 files passed / 28 skipped, **409 passed / 222 skipped**; post-edit targeted health/equity/finance: 4 files / 28 tests passed.
- Web: 113 files / **594 tests passed**; `@nexter/web typecheck` passed; Health tests 5 files / 78 tests; web build green (split chunks `health-page-D_X91Gvd.js` 105.61 kB and `health-page-B1_DsFVy.css` 40.10 kB; `index-CQfjxdam.js` 2,479.46 kB).
- Root `format:check` / `typecheck` / `build` green; `lint` 0 errors (3 pre-existing unused `_` warnings in `public/theme.js`); `@nexter/e2e typecheck` green.
- Review verdict: **PASS WITH CHANGES** (read-only); all actionable findings fixed (except low-risk guard-before-transaction race documented as residual in known-issues).
- Playwright not executed locally (no test DB/server); run after approval. Production untouched; branch commit `3e2e6ec` local only.

**Lessons:** team sessions moved to another worktree need `.opencode/agents/*.md` definitions present there (copied and git-excluded); OpenCode Go 5h usage limit applies to team/subagents too and resets after midnight; common worktree with disjoint file ownership worked, but verify each team diff with our own tests.

## 2026-12-25 — Airy Signal literal mock port (deployed)

**Trigger:** owner rejected production PR #415 (`db8f53a3-9932-44f4-9016-8558fa5583bb`, `8f7f346`) after comparing it with the approved local mock: «на других страницах нечто похожее, не братан, давай делай как было изначально в локалке». Demand: literal mock, not inspired-by.

**What changed (branch `fix/signal-mock-fidelity`, worktree `6dd11b/signal-integration`):**

- Generated `apps/web/src/signal-mock.css` from the mock styles (`styles.css`, `styles-full.css`, `workspace.css`, `overrides.css`) scoped to `html[data-design='signal']`; imported after `signal.css` + `signal-mock-overrides.css` in `main.tsx`. Deleted the six invented page CSS files (`signal-dashboard.css`, `signal-trading.css`, `signal-finance.css`, `signal-workspace.css`, `signal-settings.css`, `signal-auth.css`) and their `toc-*`/`sf-*`/`st-*`/`sig-*` systems.
- Literal JSX rewrites by area: Dashboard (`features/dashboard/signal-dashboard.tsx`), Trading (`signal-trading-ui.tsx`, `signal-overview-page.tsx`, `orders/signal-orders-page.tsx`, `journal/signal-journal-page.tsx`, `statistics/signal-crypto-statistics-page.tsx`, Signal branches in `watchlist-page.tsx`, `token-drawer.tsx`, `testing-page.tsx`, `sandbox-v2-page.tsx`/`journal.tsx`), Finance (`signal-finance-shared/overview/journal/accounts/statistics/*-modal.tsx`, `finance-page.tsx`), Workspace (`workspace-header/toolbar/menu/page.tsx`, `tasks/*`, `notes/*`, `vault-page.tsx`, `files-page.tsx`, `signal-icons.tsx`, `signal-overlays.tsx`, `signal-utils.ts`), Settings/Auth (`signal-settings-frame.tsx`, `signal-settings-ui.tsx`, all 21 settings pages, `signal-auth-layout.tsx`, `auth-layout.tsx`).
- Fixed Trading top-tab double-active state with TanStack `Link activeOptions={{ exact: true }}`; real data/actions/audit untouched. Health unchanged; Studio legacy branches kept.
- E2E updated to mock DOM (`.fa-page`, `.fin-overview-top`, `.soft-card`, `.fa-pos-panel`, `.fa-list-row`, `.fa-pill`, `.ws-task-drawer`, `.ws-note-canvas`, etc.) across 27+ specs; old style tests rewritten for literal mock classes/dimensions while keeping real-flow and Studio/dark rollback coverage.

**Verification:** format:check, lint (0 errors; 3 pre-existing `public/theme.js` warnings), typecheck, build green; full `pnpm test` web 107 files/536 tests, API 75/390 passed + 219 skipped, contracts 10/70, sandbox-core 27/294, strategies 3/54, db 2/2. Final build: `assets/index-e5Z1XPh-.js` 2,585,344 / `assets/index-IbdFCAfU.css` 854,569. Playwright: full run 33 tests passed before the 600 s command cap killed the run; rerun of remaining 5 UI specs (`ui-v2-stage1/2/2b/trading-overview/ui-v2`) passed 5/5 → 38/38 on final build. Local visual review of Dashboard, Trading tabs/drawers, Finance tabs/modals, Workspace tasks/notes/secrets/files, Settings and Login matched mock screenshots at desktop/mobile.

**Backup:** fresh pre-deploy encrypted backup `nexter-2026-12-25T18-10-10-000Z.dump.enc` (115,222,255 bytes; dump SHA-256 `6025cbe…`, encrypted `8c6105…`; `pg_restore --list` 674 lines / 99 TABLE DATA; round-trip true; remote /tmp cleaned). PR #416 CI run `51830042336` green (29 steps), squash-merged to `main` as `d2f89b4`; Railway deployment `b442ca18-013c-48ae-a914-6937a8ec9636` reached `SUCCESS` at 2026-12-25T18:52:49Z. Production assets `assets/index-e5Z1XPh-.js` / `assets/index-IbdFCAfU.css` have SHA-256 `b4dd73291be9c52b83a6b208eb42295c0714812bace72e818819e09ab1e98847` / `83cab81d24f985f31aad4820b7f6bb6a20a933fcea0da6955bf11757209b96ea`, byte-identical to the local final build; `/health`, `/ready`, flags, asset immutability, 14 deep links and unauth 401 checks passed.

## 2026-12-25 — Airy Signal page-level redesign (deployed)

**Trigger:** owner feedback that the first Signal rollout left pages with old UI 2.0 styling; explicit instruction to re-vert every page against the approved Airy Signal mock and deploy.

**What changed:** kept work/backend unchanged and split page-level work across three writers in one worktree with disjoint ownership:

- Dashboard: `signal-dashboard.tsx` (hero equity/capital, 4 mini-stats + quick actions with `ManualOperationDialog`, tinted Portfolio & Finance block, market tiles, notifications, today tasks, finance bars, notes, habits) + `signal-dashboard.css` + 4-file dashboard test updates (`57563ac`).
- Trading: `signal-trading.css`, `signal-trading-overview.tsx`, `trading-overview-command*` Signal branches; frame eyebrow `Trading` + 32px thin tab `h1`, 32px vertical gaps, closed tabs scrolling on mobile; overview 3 tinted summary cards + positions table columns/filters + market tape (7/4/3 cols) + journal operations; tokens table with blue `Купить` pills; orders/journal airy rows; robots 4 KPI + 2-col cards; statistics CSS cockpit; sandbox/library/wizard surface alignment; token/group/edit drawers restyled with `st-drawer-form`/`st-token-drawer` (`a1c81e6`, `6ec573b`, `e66f96f`, `07f5551`, `de474db`, `cc7ed4b`, `df52c00`, `1bba256`).
- Finance/Workspace: new `signal-finance.css` (`.sf-*`) + `signal-workspace.css` (`.ws-*`); Finance 4 tabs + modals, Workspace header in one line with filter pills/sort/view/search, fixed out-of-month calendar cells (bug `dragOver===null===key`), task rows, notes gallery, secrets stage, files tiles; Studio guarded (`983506a`).
- Settings/Auth: `signal-settings-frame.tsx` + `signal-settings.css` (grouped sidebar, all 21 sections, `/settings` redirect in Signal, tile theme pickers with previews, selected-tile hover fix, ruled airy `.ui-card` groups), `signal-auth-layout.tsx` + `signal-auth.css` split brand/form with `NexterLogo` canvas (`auth-logo`), `LoginPage` field labels only in Signal (`e544817` + follow-up in `fd61c82`).
- E2E/Lead: updated 27 specs to stop clicking the removed Studio auth button in Signal; rewrote `auth-scene.spec.ts` for split Signal/Studio legacy scene; refreshed `ui-v2-stage1/2`, `ui-v2-trading-overview`, `finance`, `owner-batch`, `phase5`, `mobile`, `studio-design`, `logo` assertions to the approved design (`.ws-cal-card`, `.ws-search`, `.ws-note-card`, `.sig-theme-tile`, new overview top grid/filters/tokens buy pill, journal soft-field alignment, etc.); aligned Trading journal toolbar to Finance 34px/10px soft fields; fixed expanded-order close action 18px misalignment in Signal CSS (`fd61c82`).
- **Bugs caught in review:** theme tile selected cobalt border lost on hover while pressed (fixed hover selector `:not([aria-pressed='true'])`); Settings card look previously inherited old `.ui-card` rounded shadow (replaced by ruled groups); Trading overview metric clipping/overlap from old ui-v2 margins (resolved by new overview cards); journal-to-journal control equality failed because wrappers differed (fixed CSS + test helper measures visual surface); logo canvas now 36px compact (updated pixel threshold).

**Verification:** `format:check`, `lint` (0 errors), `typecheck`, web build green; full `pnpm test` green — web 107 files / 536 tests, API 75/390 passed + 219 skipped, contracts 10/70, sandbox-core 27/294, strategies 3/54, db 2/2; Playwright **38/38 locally** (~9.5 min, `nexter_e2e`) and **38/38 on CI** run `51797727460`. Screenshots reviewed light/dark/320–1920 for all sections; 390px overflow 0.

**Backup/deploy:** pre-deploy in-container dump → xz (28,461,736 bytes) → `nexter-2026-12-25T14-10-21-000Z.dump.enc` (115,215,285 bytes; dump SHA-256 `ffb5b632...`, encrypted `7b27a5e3...`; 674 `pg_restore --list` lines / 99 TABLE DATA; round-trip true; local restore 87 tables / 68 migrations / users 1 / accounts 8 / tx 987 / groups 488 / lots 493). PR #415 squash-merged `8f7f346`; Railway `db8f53a3-9932-44f4-9016-8558fa5583bb` online; bundle `assets/index-JPHDg5tY.js` (2,213,290 B) / `assets/index-DrVblT5c.css` (823,800 B); `/health`, `/ready`, `/ui-config.js`, `/theme.js`, 14 deep links, unauth 401 and DB counts verified. **Lesson:** a theme rollout limited to tokens/shell reads as “unchanged” to the owner — page-level layout must ship in the same pass, and journals/toolbars need one shared soft-field spec.

## 2026-12-25 — Signal theme + Health section deployed

**Trigger:** owner approved integrating the local Airy Signal template into the real app, keeping only Signal light/dark + Studio, adding the real «Здоровье» section with backend/DB allowed, and delegated autonomous staged deployment without risking production data.

### What changed

- Signal theme foundation (`777266c`): default `signal`, `signal-dark`, `studio`; legacy stored themes migrate; Signal forced UI 2.0; new `SignalShell` + `signal.css`; classic Light/Dark/Financial removed (ADR 0115).
- Health backend (`ca8b9c9`, docs `0003111`): `/api/v1/health/*` module, static catalog (50 recipes/14 presets), additive migration `0067_health_section` (5 tables + 5 `habits` columns, constraints/grants), `HEALTH_ENABLED` default false, owner-scoped audited transactions, real-data stats (ADR 0114).
- Health frontend (`d45412f`): flag-gated `Здоровье` nav, 4 tabs with real API only, nutrition/workout/habit/statistics UI, recipe/workout/habit/measurement/goal drawers, SVG charts, mobile nav horizontal scroll/active centering, `health-helpers` unit tests + route-mocked `health.spec.ts`.
- Playwright specs updated for Signal / Signal Dark / Studio (`345d26e`, later `4b94c00` aligned 8 legacy specs to current UI and fixed real Signal CSS issues).

### Review findings and fixes

- Independent review PASS first failed on 2 High: `/health` liveness JSON collided with SPA `/health`; habit create/update + audit were not one transaction. Fixed in `96c2af0`: `/health` 302 → `/health/nutrition` for HTML Accept while probes still get JSON; habits use one `db.transaction` with `audit.log({ executor: tx, strict: true })`; `/theme.js` `no-store`; future `done`/`skipped` rejected with `HEALTH_WORKOUT_FUTURE_DATE` / `HEALTH_MEAL_FUTURE_DATE`; docs corrected.
- Frontend hardening `91d423c`: `dayBusy` serializes all day mutations, recipe drawer inline errors + disabled picks, archived habit edit stays in Archive, future controls disabled with hint, measurement overwrite warning, mobile centering rect fix, e2e expectations corrected (Studio toolbar button 36px; Signal borderless field border transparent).
- Reviewer re-review verdict PASS; final review of `d5ba2e8` + `4b94c00` PASS (docs line about `robotGroupId` fixed in closeout).

### CI stabilization (pre-existing red main)

- `gitleaks` flagged a pre-existing generic-api-key false positive on prose in historical `docs/decisions.md` commit `f955e9e`; narrow allowlist in `.gitleaks.toml` (`20e6844`).
- Fresh CI DB failed at `0065_files` unguarded `GRANT ... TO nexter_app`; guarded behind role existence (`1358236`), verified fresh PG18 cluster with no role applies all 68 migrations (production skips applied 0065).
- Full API CI then failed 3 deterministic pre-existing tests (`swap.e2e` closeGroupIds order; two `token-settings` robot-group rejections), reproduced on base `1cbb3cc`: restored robot token group policy (TokenSettingsService injection, membership join, existing-bot + duplicate exceptions) and preserved caller order for close groups in `swap.service.ts` (`d5ba2e8`); targeted 70/70 pass.
- Full Playwright exposed 8 outdated/regressing specs; `4b94c00` fixed tests and real Signal issues: `.signal-main` padding 18/24 so dashboard fits 100dvh; trade-detail mobile overflow via `min-w-0`/wrapping; plus test alignment for finance close animation, current close-order button, current Overview sections, Sandbox V2 wizard, tab transition wait, mobile robots link wrap. Final Playwright locally 37/38 with one flaky `logo.spec` pass-on-rerun; CI 38/38.

### Verification

- Local: format/lint (0 errors, 3 existing `_` warnings)/typecheck green; web 106 files / 525 tests; web build green; targeted API tests + DB Health e2e; Playwright full 38/38 on CI.
- Production backup `C:\Users\user\nexter-backups\nexter-2026-12-24T23-56-06-950Z.dump.enc` (39,045,100 bytes; dump SHA-256 `9b172d2357658077a147bf4f3a7166000b6052f180e8c4a3b5b6c1d68840205b`; encrypted SHA-256 `9e1818e10e124b1e442ce3220a27a8bea17154bb1739a85fc446df01b5cec249`) decrypted, `pg_restore --list` 646 entries / 94 TABLE DATA, restored to disposable PG18: all baseline counts/sums matched.
- CI run 51713979073 on `4b94c00`: success (secret scan, format, lint, typecheck, migrations, provision, tests, build, restore drill, backup smoke, browser E2E, migration re-run, static/API smoke, Docker build/run, audits).

### Deployment and production verification

- PR #414 squash-merged as `b4e721e`; Railway deployment `54780a0c-aca9-4b4c-8a18-895fe78cfc59` succeeded; bundle `assets/index-BxV5r-5n.js` (2,116,396 bytes) / `assets/index-B3YBn2kx.css` (600,496 bytes).
- `/health` 200 JSON for probes and 302 → `/health/nutrition` for HTML Accept; `/health/nutrition` 200; `/ready` 200; `/ui-config.js` and `/theme.js` 200 `no-store` with both flags true; unauth health status/dashboard 401; bundle markers present (`Здоровье`, tabs, `health/nutrition`, `signal-rail`, `Signal Dark`).
- DB: 68 migrations, 87 tables (+5 health tables, all empty), 4 existing habits with default new columns; every baseline count/sum unchanged (users 1, accounts 8, assets 64, transactions 987, postings 4,052, lots 493, lot consumptions 584, trade groups 488, settings 1, watchlist 53, notes 32, tasks 878; realized `-720.57927663`, lots remaining `13182360.788957089969006274`, fees `0.75090767`); `audit_log` 13,900 → 13,912.
- Rollback target: previous deployment `96a9ecc4-72bc-4a6f-b1eb-53f1fe32ac01`; additive tables may stay dormant; `HEALTH_ENABLED=false` hides Health.

### Lessons / follow-ups

- Browser-local Health “today” vs owner timezone, Finance legacy dark CSS leftovers, neutral base CSS restoration, eager Health bundle, E2E mock stats fidelity/direct `/health` browser test and optional measurement field clearing remain non-blocking follow-ups in `known-issues.md`.

## 2026-12-20 — Sandbox V2 report return control deployed

**Trigger:** owner command "деплой" for the `‹ К журналу` report back control.

### Deployment

- Pushed `927d84b` (code) + `4dfa25b` (docs) to `origin/main`; Railway deployment `0effa325-87c6-43d4-8bc3-9e7c0e790f12` reached `SUCCESS` (created `2026-12-20T14:16:41.988Z`, commit `4dfa25b`); previous `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` (`959b9ac`) is rollback target; `141be0c3-90cd-4fa2-8b64-3cf29b221137` (`09f1f22`) second rollback target.
- Pre-deploy encrypted backup `nexter-2026-12-20T14-15-26-000Z.dump.enc` round-trip verified (xz 29,447,684 bytes SHA-256 `74b461fd8d3c37fcd26686b96afab21604aed1feccf48b62ec30098fb4fd98c4`; dump 120,538,920 bytes SHA-256 `9c1deb74575e6d5f7e0502629db868283ff437a2ab7f522b85dfa1eb8c811250`; encrypted 120,538,955 bytes SHA-256 `3778f5599e18f226c7ec61ab57595ee6e8434860e69733bcfd498287fbfdbbe6`; `pg_restore --list` 646 lines / 94 TABLE DATA); temporary dumps/chunks removed.
- Production bundle `assets/index-CRPkERX0.js` (1,927,676 bytes) / `assets/index-Cuw2FBGL.css` (542,400 bytes), 200 immutable.

### Production verification

- `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated `/api/v1/settings`/`/api/v1/dashboard/summary`/`/api/v1/portfolio/token-summaries`/`/api/v1/finance/summary` 401, migration count 67 (`psql`), assets 200 immutable.
- JS markers present: `sandbox-v2-report-back`, `К журналу`, `Вернуться к списку прогонов`, `sandbox-v2-report-tabs`, `sandbox-v2-metrics-panel`, `sandbox-v2-hero-summary`, `sandbox-v2-metric-main`, `sandbox-v2-panel-glyph`, `Журнал экспериментов`; old `sandbox-v2-metrics-grid`/`sandbox-v2-metric-card`/`sandbox-v2-stats-board`/`sandbox-v2-report-nav` absent. CSS marker `sandbox-v2-report-back` present alongside report tabs/metrics/hero/glyph markers; old classes absent.
- Docs updated: `changelog.md` release entry, `current-state.md` (deployment/bundle/rollback/backup/verification/handoff), `decisions.md`, `plans-index.md`, `prompt-log.md`, `AGENTS.md`, `index.json` (`production`/`currentBatch`; `localFollowUp` cleared).

## 2026-12-20 — Sandbox V2 report return control «К журналу» (local, not deployed)

**Trigger:** owner opened a production report summary and could not find a way back to the runs list (the report header breadcrumb had been removed in the redesign; only the footer «Готово» below the fold remained).

### What changed

- `sandbox-v2-report.tsx`: completed report `.sandbox-v2-report-bar` now starts with a shared UI Kit ghost `Button` (`.sandbox-v2-back-btn.sandbox-v2-report-back`) with `ChevronLeftIcon`, visible label `К журналу`, title `Вернуться к списку прогонов`, calling `onBack` → `closeReport` → journal. Non-completed states already show the «Журнал» back button; footer «Готово» still returns to the journal.
- `sandbox-v2.css`: `.sandbox-v2-report-back { margin-top: 0; flex: none; }`.
- Tests: `sandbox-v2-report.test.tsx` asserts `sandbox-v2-report-back`, `К журналу`, title; `sandbox-v2.spec.ts` asserts the back button visible in `.sandbox-v2-report-bar` and clicks `К журналу` on mobile after opening the report, expecting `Журнал экспериментов` heading again.

### Verification

- `@nexter/web` typecheck + build green; full web Vitest **500 passed / 105 files**; Playwright `sandbox-v2.spec.ts` 1/1 (Studio + UI 2.0 1920×1080 + 390 mobile, screenshot `10-report-overview.png` shows `‹ К журналу` left of the tabs); e2e typecheck; ESLint/Prettier clean.
- Local commit `927d84b`; not pushed/deployed. Production remains `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` (`assets/index-BMsE2_5K.js` / `assets/index-Bbq6yNjj.css`).

## 2026-12-20 — Sandbox V2 report polish deployed (header tabs, clean hero, two-tier metrics panel)

**Trigger:** owner approved the final local report variant ("По дизайну песочницы - ок, последний вариант устраивает более-менее, давай в продакшн его") after three feedback rounds.

### Deployment

- Pushed `34ab9af`, `ae92c43`, `f61847e`, `5010e95`, `959b9ac` to `origin/main` (docs-only commit `959b9ac` included the report-polish code changes since `334da5b`; Railway watched files triggered).
- Pre-deploy encrypted backup `nexter-2026-12-20T13-35-59-000Z.dump.enc` round-trip verified (xz 29,467,184 bytes SHA-256 `61e22ff36d67403df4ac05577e5e63c212626576e949920fd57229d320f6fccb`; dump 120,593,363 bytes SHA-256 `4c1bf847ef12a00c448cbac298d1e10822f6edf4cbe93ae5121cb4b5a8fddb35`; encrypted 120,593,398 bytes SHA-256 `ecf3ea89fdde362a6f9edd06d9969484f210a12e003daf628cbfa33ee6b883f4`; `pg_restore --list` 646 lines / 94 TABLE DATA); temporary dumps/chunks removed.
- Railway deployment `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` reached `SUCCESS` (created `2026-12-20T13:37:33.820Z`, commit `959b9ac`); previous `141be0c3-90cd-4fa2-8b64-3cf29b221137` (`09f1f22`) is rollback target.
- Production bundle `assets/index-BMsE2_5K.js` (1,927,491 bytes) / `assets/index-Bbq6yNjj.css` (542,305 bytes), 200 immutable.

### Production verification

- `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated `/api/v1/settings`/`/api/v1/dashboard/summary`/`/api/v1/portfolio/token-summaries`/`/api/v1/finance/summary` 401, migration count 67 (`psql`), assets 200 immutable.
- JS markers present: `sandbox-v2-report-tabs`, `sandbox-v2-report-bar`, `sandbox-v2-metrics-panel`, `sandbox-v2-hero-summary`, `sandbox-v2-metric-main`, `sandbox-v2-metric-mini-line`, `sandbox-v2-panel-glyph`, `Журнал экспериментов`, `Библиотека стратегий`, `Токены и покрытие истории`; old `sandbox-v2-metrics-grid`, `sandbox-v2-metric-card`, `sandbox-v2-stats-board`, `sandbox-v2-report-nav` absent. CSS markers present: `sandbox-v2-report-tabs`, `sandbox-v2-metrics-panel`, `sandbox-v2-metrics-primary`, `sandbox-v2-metrics-secondary`, `sandbox-v2-hero-summary`, `sandbox-v2-panel-glyph`, `--nx-primary`, `trading-finance`, `sandbox-v2-verdict-segmented`; old `sandbox-v2-report-nav`, `sandbox-v2-report-layout`, `sandbox-v2-metrics-grid`, `sandbox-v2-stats-board`, `sandbox-v2-metric-card` absent.
- Docs updated: `changelog.md` release entry, `current-state.md` (deployment/bundle/rollback/backup/verification/handoff), `decisions.md`, `plans-index.md` (report plan now `deployed`), `prompt-log.md`, `AGENTS.md`, `index.json` (`production`/`currentBatch`/`localFollowUp`).

## 2026-12-20 — Context Pool closeout rule made mandatory on every iteration

**Trigger:** owner asked to remember and explicitly note that every iteration of changes must write to the journals so that after context compression or an agent switch the next agent knows everything without the owner re-explaining.

### What changed

- `AGENTS.md` → Context Pool section: added **MANDATORY — closeout on EVERY iteration** block requiring journal updates before replying, including local-only design feedback loops and undepoyed commits; points to the full checklist.
- `docs/context/README.md`: added **"Iteration closeout — mandatory"** section with a 9-point checklist (development-log, prompt-log, plans-index + plan doc, current-state, decisions, index.json, AGENTS current state, relevant architecture/known-issues/ui-kit-rules/runbook, commit docs with code).
- `docs/context/current-state.md`: added **"How to continue right now (fresh-agent handoff)"** at the top of Workspace state — current local report commits `34ab9af`/`ae92c43`/`f61847e`, docs `5010e95`, preview path, exact next steps if deploy is approved (backup → push → Railway monitor → production verification → docs), rollback target, verification summary.
- `docs/context/index.json`: `currentBatch`/`localFollowUp` were already synced in `5010e95`; bumped `updatedAt` and README entry summary.
- This entry + `prompt-log.md` + `decisions.md` record the owner instruction itself.

### Verification

- Docs-only change; Prettier check on edited context/AGENTS files; no code/API/schema changes, production unchanged (`141be0c3-90cd-4fa2-8b64-3cf29b221137`). Local commit only (not pushed/deployed).

## 2026-12-20 — Sandbox V2 report feedback round 3: clean UI-kit hero, two-tier metrics panel, Studio + UI 2.0 screenshots (local, not deployed)

**Trigger:** owner rejected the round-2 blue hero accent line, called the hero UI bad, called the 8-cell metrics ribbon a chaotic enumeration of parameters, and asked why screenshots look like the old design instead of the new UI Kit.

### What changed

- **Screenshots in the owner's actual UI:** `sandbox-v2.spec.ts` now clicks `Студия` then `Включить UI 2.0` (asserts `data-ui="v2"` and `data-design="studio"`; icon-rail shell like the owner's workspace) and uses 1920×1080 for the desktop flow (390 for mobile). The old screenshots were default classic light shell (wide dark sidebar) — not the owner's Studio + UI 2.0 setup.
- **Hero (`sandbox-v2-report.tsx` / `.css`):** removed the `::before` gradient stripe and radial-gradient decoration. Outer hero is a plain UI-kit card (`--nx-surface`, `--nx-border`, `--nx-shadow-card`, radius 16, 10px padding/gap, grid `minmax(250px,0.66fr) minmax(0,1.34fr)`). Left `.sandbox-v2-hero-summary` is a tinted `--nx-primary-soft` panel with `--nx-primary-border`, 27px return, inline `Капитал / PL / Старт` facts (no boxed tiles), badges. Right chart panel is `--nx-surface-2` with 92px chart and tighter head/axis.
- **Metrics panel:** removed round-2 stats board (`StatCell`, icons, header gradient, 8-column ribbon). One shared `Card.sandbox-v2-metrics-panel` with header (title/subtitle + shared `Badge` `90 дней · 1h`), primary 4-column row (21px values: Итоговый капитал / Доходность / Макс. просадка / Profit factor), secondary 4-column row on `--nx-surface-2` with inline label + 14px value + sub (Win rate / Сделки / Комиссии / Время в рынке), 1px hairline grid; 2 columns at ≤1020px. Shared Card/Badge, `--nx-*` tokens only, font sizes ≥11px.
- Kept: header tabs, no sidebar, equal-height cards, panel glyphs, non-completed state header.
- Tests updated (`sandbox-v2-report.test.tsx`: hero summary/facts, metrics panel, 4 metric-main + 4 metric-mini, no stats board/metric cards, glyphs).

### Verification

- `@nexter/web` typecheck + build green; full web Vitest **500 passed / 105 files**; Playwright `sandbox-v2.spec.ts` 1/1; e2e typecheck; ESLint/Prettier clean.
- Screenshots refreshed in Studio + UI 2.0: 1920px overview (clean compact hero ~170px, two-tier metrics panel), chart tab, 390px mobile; preview `design-preview/sandbox-lab/shots/report-followup/index.html` reloaded.
- Local only; not pushed/deployed. Production remains `141be0c3-90cd-4fa2-8b64-3cf29b221137`.

## 2026-12-20 — Sandbox V2 report feedback round 2: compact hero, wide metrics board, UI polish (local, not deployed)

**Trigger:** owner approved the header tabs, then asked to compact the hero (section 2: chart + left info take too much space), replace the eight oversized metric cards (section 3) with one wide block with parameters, and add a little UI because the overview felt flat/poor.

### What changed

- `sandbox-v2-report.tsx`: added `StatCell` (replacing `MetricCard`) with `OmIcon` tone tile; hero left now renders three compact `.sandbox-v2-hero-facts` tiles (`Капитал`, `PL` with tonal class, `Старт`); eight metrics now live in one `section.sandbox-v2-stats-board` with header glyph/title/subtitle/period pill and `.sandbox-v2-stats-grid`; report panels («По токенам», «По стратегии», «Заметка и вердикт») got glyph icon tiles via `.sandbox-v2-panel-title-row`.
- `sandbox-v2.css`: hero columns `minmax(220px, 0.62fr) minmax(0, 1.38fr)`, padding 11/14/10, return 27px, chart height 100px (was 156), chart panel padding 6/9/5; layered radial+linear gradient background and 3px `::before` primary→success accent line; compact hero fact tiles; new stats board/header/glyph/cell/icon-tone CSS with hairline 1px grid (`gap:1px; background: var(--nx-border)`); `@media (min-width:1400px)` switches stats grid to 8 columns (single compact row), ≤1020px to 2 columns; old metrics-grid/metric-card CSS removed; panel glyph CSS added. All colors are `--nx-*` tokens or token `color-mix`; no hex/rgb.
- `sandbox-v2-report.test.tsx`: overview test asserts hero facts, one stats board, 8 stat cells, no old metric cards, panel glyphs.

### Verification

- `@nexter/web` typecheck + build green; full web Vitest **500 passed / 105 files**; sandbox report tests 7/7; Playwright `sandbox-v2.spec.ts` 1/1; ESLint/Prettier clean.
- Screenshots refreshed and reviewed: desktop 1440 compact hero (~180px, was ~240px) + one-row 8-cell metrics board (~113px, was ~190px of 8 cards) + equal-height glyph-headed panels; mobile 390 2-column stats grid with no horizontal overflow.
- Local only; not pushed/deployed. Production remains `141be0c3-90cd-4fa2-8b64-3cf29b221137`.

## 2026-12-20 — Sandbox V2 report feedback: header tabs + equal-height cards (local, not deployed)

**Trigger:** owner reviewed the deployed report screenshot and asked (1) to replace the breadcrumb/run-name header (section 1) with the section switcher from the left sidebar (section 2) and remove the sidebar, (2) to make the two side-by-side overview cards («По токенам» / «По стратегии», section 3) equal height; implement locally first, deploy after approval.

### What changed

- `sandbox-v2-report.tsx`: extracted the right-side `reportActions`; completed reports render `.sandbox-v2-report-bar` with shared `Tabs` (`aria-label="Разделы отчёта"`, section icons, counts as `sandbox-v2-report-tab-count`) instead of `.sandbox-v2-report-head` breadcrumb/title/meta; removed the `.sandbox-v2-report-layout` + sidebar `<nav>` wrapper so report content is single-column. Non-completed states (queued/running/failed/cancelled and loading error) keep the old compact header with back button/name/meta. Tabs show for `completed` immediately (even while report data loads) to avoid a title flash.
- `sandbox-v2.css`: removed sidebar-nav/title CSS; added `.sandbox-v2-report-bar`, `.sandbox-v2-report-tabs`, `.sandbox-v2-report-tab-label`, `.sandbox-v2-report-tab-count` (+ active pill via primary-soft/primary-strong); actions keep right alignment with `margin-left: auto`, wrap; ≤720px tabs take a full row with tighter gap and actions align left. `.sandbox-v2-two-col` changed to `align-items: stretch`.
- Tests: `sandbox-v2-report.test.tsx` asserts shared `Tabs`/no old sidebar/breadcrumb/title on completed report (removed assertions that expected run name/status from the deleted header); E2E waits for the report `tablist`, verifies the `overview` tab is selected and `.sandbox-v2-report-bar` has no back button or `h2`; mobile report flow asserts selected overview tab + no horizontal overflow.
- Preview: `design-preview/sandbox-lab/shots/report-followup/index.html` (untracked) with refreshed 1440px overview/chart and 390px mobile screenshots.

### Verification

- `@nexter/web` typecheck green; web build green (local `assets/index-DbGEg81s.js` / `assets/index-D79VttDC.css`).
- Web Vitest: full suite **500 passed / 105 files**; `src/features/sandbox` 21 files / 125 tests; `sandbox-v2-report.test.tsx` 7/7.
- Playwright `tests/sandbox-v2.spec.ts` 1/1 pass (screenshots reviewed: new tab bar, clean single-column overview, equal-height cards, mobile tabs wrap without overflow).
- ESLint/Prettier on changed files clean; e2e typecheck green. No API/schema/accounting changes; 67 migrations unchanged. Not committed to `origin/main`, not deployed.

## 2026-12-20 — Sandbox UI 2.0 Variant B «Эксперимент» (local implementation, not deployed)

**Scope:** owner reviewed four local Sandbox concepts (`design-preview/sandbox-lab/index.html`, untracked) and approved Variant B «Эксперимент» for product integration under UI Kit 2.0; Dashboard concepts remain local-only pending owner decision.

### What changed

- **New UI-2.0-only Sandbox page:** `sandbox-v2-page.tsx` orchestrates `journal | wizard | report | tokens | library` inside `TradingSectionLayout` (via `TradingPage` when `ui2 && tab === 'sandbox'`); legacy `SandboxPage` remains the UI 2.0-off path. No backend, contract schema, ledger, engine or report-hash changes; existing sandbox API/hooks reused.
- **Journal landing** (`sandbox-v2-journal.tsx`): KPI cards (`Всего прогонов`, `В работе`, `Средняя доходность`, `Лучший результат`); filter tabs `Все / Завершённые / В работе / Ошибки / Избранные`; archive switch; search; sort menu (`Сначала новые / По доходности / По просадке`); per-row favorite bookmark button and verdict select; failed-run error line; row click or chevron button opens the report; empty/loading/error states (`Сбросить фильтры` resets filter, search, sort and archive). The journal list requests up to 100 runs and has no separate pagination; long report/decisions journals paginate 20 rows + «Ещё».
- **4-step wizard** (`sandbox-v2-wizard.tsx`): `Стратегия → Токены → Период и капитал → Издержки и запуск`; editable default params prefill per strategy; right-hand «Паспорт эксперимента» with facts/warnings and run action; strategy guide drawer; step 1 «Готовые пресеты» cards load a saved preset (with loading/error/retry states) and inline preset creation; token selection (≤3) with coverage/preflight (missing history blocks, partial coverage requires explicit confirmation); token universe detour (`sandbox-v2-tokens.tsx`) preserves wizard state on return (back button reads «К эксперименту»); launch confirm for shortened window calls create with exact prefix window and `allowPartial: true`; a preset link (`presetId`) is sent only while strategy/params still match the preset and cleared on edits.
- **Report** (`sandbox-v2-report.tsx`): section navigation `Сводка / Карта действий / Позиции / Сделки / Журнал интентов / Контрфакты / Конфиг`; header actions favorite bookmark, `Заметка`, `Повторить`, `Отменить`, `В архив`, `PDF`, `JSON`, and footer `В Файлы PDF/JSON`; layout for queued/running/failed/cancelled states (queued/running poll, failed/cancelled never fetch partial report); cancel/archive confirmations; PDF/JSON downloads and save-to-files with progress, error retry (`Повторить`) and stale notices cleared across actions; note/verdict/favorite drawer via existing PATCH (verdict uses shared `SegmentedControl` with danger tone for «Отклонён»); repeat replay prefill from frozen strategy params + settings and restored preset link/source name; report tables paginate 20 rows + «Ещё».
- **Action chart + decisions** (`sandbox-v2-chart.tsx`): SVG evaluation-window close line with action markers (visible focus ring for every marker kind) and selected marker details; all-decisions drawer using `GET /sandbox/replays/:id/decisions` with token/reason/search filters (240px search field in the portalled drawer, 100% on ≤720px), 20-row «Ещё» pagination, strategy display names from registry.
- **Strategies library + preset editor** (`sandbox-v2-presets.tsx`): owner presets list with `Прогон / Изменить / В роботы / В архив`, archive switch, `Новый пресет`; create/edit drawer validated against registry params; presets/strategies error states with retry and danger-toned action errors. Built-in strategies are presented in wizard step 1 and the strategy guide drawer, not as library cards.
- **Helpers/UI:** `sandbox-v2-helpers.ts` (journal filters/counts/KPIs, sorting/search, repeat/preset form mapping, param formatting, verdict/section metadata), `sandbox-v2-ui.tsx` (shared param fields, token chip/monogram, state icons, notices, area chart), `sandbox-v2.css` (2916 lines, scoped `html[data-ui='v2'][data-ui-scope='trading-finance']`, `--nx-*` tokens only, no hard-coded hex/rgb, responsive at 390px).
- **Contract-facing change:** `sandboxReplayCreatePayload` accepts optional `presetId` (existing `SandboxReplayCreateRequest` field, already persisted by the API) and tests cover it; `useSandboxStrategies` hook wraps existing `fetchBotStrategies`.

### Bugs found and fixed during verification

- Wizard default strategy params needed an effect keyed to the selected strategy/registry load so the form starts with registry defaults rather than stale/empty params.
- Partial coverage badge days computed from `available - prefixBars` (not total days) to match the actual shortened window shown in the confirm dialog.
- SVG chart labels/lines blocked marker clicks; set `pointer-events: none` on text/grid elements and adjusted bottom padding so min/max labels do not collide.
- Decisions drawer initially showed raw strategy keys; wired `strategyNames` map from the registry with fallback.
- E2E mock summary typing (`replaySummary` returns `Record<string, unknown>`) and `prefer-const` lint error fixed.

### Independent review fixes (PASS WITH CHANGES, no Critical)

- **UI Kit:** favorite star in journal/report switched to shared `Button variant="ghost" className="p-0"` + `BookmarkIcon` (32×32 kit control); removed local star/verdict-trigger/launch-button size overrides and dead `h-8`/`h-9`/`text-xs` classes on kit buttons; note-drawer verdict picker replaced with shared `SegmentedControl` (`stretch`, `tone: 'danger'` option → `data-tone="danger"` + shared UI 2.0 danger active rule).
- **Wizard validation routing:** new `sandboxV2ValidationStep` classifies setting-label messages (e.g. «Экспозиция на токен») as step 4 before token keyword checks; `validationForStep` and submit use the owning-step mapping, eliminating wrong step 2 jumps.
- **Repeat preset link:** `sandboxV2RepeatPreset` restores `presetId`/preset name from `detail.presetId`; page loads presets (`includeArchived: true`) to resolve the source name shown in the passport; link still clears on strategy/param edits.
- **States/retry:** wizard presets error notice + retry; library strategies error notice + retry; promote/archive errors in danger tone with auto-dismiss only for success; tokens attention no longer flags enabled tokens when coverage is absent; report download/save errors get «Повторить» (last failed format remembered) and opposite notices are cleared on attempts/successes.
- **A11y/UX nits:** journal card no longer `role="button"` with nested controls (explicit chevron open button + row click); chart markers get a focus-ring circle for every marker kind; tokens back label «К эксперименту» from wizard; guide strategy kind in Russian; «Сбросить фильтры» resets archive; duplicate `.sandbox-v2-drawer-form` removed; `CopyableValue` only shows copied on success; decisions-drawer search sized inside the portal; E2E vacuous assertion replaced with failed-run visibility + repeat preset source assertion.

### Verification (local, pre-deploy)

- Web Vitest: **500 passed / 105 files**; targeted sandbox suites `21 files / 125 tests`; root workspace typecheck, web + e2e typecheck green; web build green; changed-path ESLint/Prettier clean.
- Playwright (`nexter_test`, rebuilt web): `sandbox-v2.spec.ts` 1, `sandbox-factory.spec.ts` 1 (legacy), `trading-navigation-performance.spec.ts` 1, `ui-v2-remaining.spec.ts` 1, `phase5.spec.ts` 1, `mobile.spec.ts` 1 — all green after the review fixes and rebuild (sandbox-v2 from the updated bundle; 5 regression specs on the updated bundle).
- Screenshots (`C:\Users\user\AppData\Local\Temp\opencode\sandbox-v2-shots`): `01-journal` … `15-mobile-report` reviewed (journal, library, tokens, wizard steps 1–4, preflight gap state, partial confirm, queued report, completed report overview/chart/decisions, note drawer, mobile journal/report). Full-page screenshot of the confirm dialog dims only the viewport; sticky wizard footer below the fold is a full-page screenshot artifact, not a z-index bug.
- Local commit `6f62a08` (`feat(sandbox): integrate UI 2.0 Variant B experiment workflow`) + docs `09f1f22` pushed to `origin/main` after explicit owner approval ("деплай").
- Pre-deploy encrypted backup `nexter-2026-12-20T06-24-05-000Z.dump.enc` round-trip verified (xz 29,543,464 bytes SHA-256 `598cc89096c1ac831c5b431322d6b969b3731c3fbb5a106d8b345141bfb23e04`; dump 120,998,997 bytes SHA-256 `0009a66b0f0e549cd1c95f89ed9fbf9d1db625fdd407205409d32fdc086f7e4e`; encrypted 120,999,032 bytes SHA-256 `16556b748f1f3ac73f8925c57b013ca5912c7e48c0d24a9946f8ccd1ab614053`; `pg_restore --list` 646 lines / 94 TABLE DATA).
- Railway deployment `141be0c3-90cd-4fa2-8b64-3cf29b221137` reached `SUCCESS` (created `2026-12-20T06:25:04.353Z`, commit `09f1f22`); earlier `bc446939-a61a-4fec-800f-e35901dff9a6` (`73f5e8a`) remains rollback target.
- Production bundle `assets/index-DJa7X_aT.js` (1,925,332 bytes) / `assets/index-CY0Ri7WC.css` (539,417 bytes), 200 immutable. `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated `/api/v1/settings`/`/api/v1/dashboard/summary`/`/api/v1/portfolio/token-summaries`/`/api/v1/finance/summary` 401, migration count 67, assets 200 immutable. Markers verified in served JS (`sandbox-v2`, `Журнал экспериментов`, `Библиотека стратегий`, `Токены и покрытие истории`, `Готовые пресеты`, `Проверить и запустить`, `sandbox-v2-launch`, `sandbox-v2-report-layout`, `sandbox-v2-wizard`, `sandbox-v2-chart-marker-ring`, `К эксперименту`, `Повторить` + legacy `trading-section-layout`, `data-trading-content`, `toc-market-tape`, `robot-sheet`) and CSS (`sandbox-v2`, `sandbox-v2-kpis`, `sandbox-v2-report-layout`, `sandbox-v2-chart-marker-ring`, `sandbox-v2-verdict-segmented`, `--nx-primary`, `trading-finance`, `ui-segmented-option[data-tone=danger]`).

## 2026-12-20 — Robot sheets Variant A + manual-trading footer

**Scope:** owner reviewed three local concepts (`design-preview/robot-modals/index.html`, untracked) and approved Variant A «Диспетчерская»; also requested the cramped manual-trading footer be restructured.

### What changed

- **Robot detail** (`bot-detail-drawer.tsx`) rebuilt as the approved right-side dispatcher sheet: `Drawer size="lg"` with `.robot-sheet.robot-detail-sheet`, header avatar/title/status/strategy/AI badges, relative tick (`formatRelativeTime`) + uptime + PF meta, shared `Switch` for start/stop, underline `Tabs` (`Обзор`, `Ордера`, `Журнал` with counts). Overview has 4 hero KPI cards, restyled `BotEquityChart` (SegmentedControl periods, live value/delta), two-column strategy/tokens cards, collapsible `Настройки`, restyled `BotStatsPanel`, and recent events preview. Orders tab keeps open/closed segmented tabs, tables, badges and pagination; Journal tab renders tokenised event rows with pagination. Footer keeps `Удалить` (blocked while positions > 0), `Закрыть позиции` (only when positions exist), `Телеметрия`, `Дублировать`, `Изменить`.
- **Robot create/edit** extracted to `bot-form-drawer.tsx` (`BotFormDrawer`, `BotFormState`): sections `Основное`, `Токены` (search, `TokenGroupTabs`, 2-column cards, selected strip), `Стратегия` (description, «Что это?», `StrategyParamInputs variant="sheet"`), `Риск и исполнение` (locked/formatted budget, limits, fees, summary). New robots now default to `token_settings.robotGroupId` via `useTokenSettings` (fixes/keeps `token-settings.spec.ts` behavior). Budget loaded from API is normalized with `Decimal.toFixed()` so disabled edit input shows `1000`, not `1000.00000000`.
- **Manual footer** (`CommandTradingCard`): replaced inline capital/deposit text with `.toc-capital-line` strip of two `.toc-capital-fact` groups separated by a border, icon tiles (`--nx-primary-soft` for capital), stacked labels/values and `.toc-capital-delta` pill with semantic success/danger tones.
- **CSS/UI Kit:** extended shared `.ui-tabs`, `.ui-filter-tabs`/`.ui-filter-tab`/`.ui-filter-count`, `.ui-segmented` rules to `.drawer-panel`; added shared `.ui2-unit-input`, `.ui2-icon-select`, `.ui2-danger-ghost` helpers. Added `.robot-*` styles on `.drawer-panel.robot-sheet` with a `:not([data-ui='v2'])` light/dark token fallback block and ≤720px responsive rules. Specificity was raised via repeated `.robot-sheet` class because shared drawer rules use `:is(#main, .drawer-panel)` (ID specificity) and `!important`.

### Lessons / bugs fixed during verification

- Bot detail/edit initially rendered unstyled on legacy tests because `.robot-*` rules were gated to `data-ui=v2`; added legacy token fallback + unscoped sheet selectors so both UI 2.0 and rollback render cleanly.
- Shared UI 2.0 input padding (`!important`, ID specificity) hid leading icons/units and overlapped placeholder text in UI 2.0; fixed with shared `.ui2-icon-input`, `.ui2-unit-input`, `.ui2-icon-select` helpers and shared `.ui2-danger-ghost`.
- Edit budget arrived as `1000.00000000`; normalized in `openEditBot`/`openDuplicateBot` with `Decimal.toFixed()`.
- Token-settings Playwright initially failed because new robot dialog defaulted to `Избранное`; wired `useTokenSettings().robotGroupId` into token-group selection init and waited for `tokenSettings.isPending`.

### Verification

- Web Vitest: **468 passed / 99 files**; root workspace typecheck, web typecheck, e2e typecheck green; web build green; changed-path ESLint/Prettier clean.
- Playwright (rebuilt web, `nexter_test`): `bots.spec.ts` 1 (legacy + UI 2.0 flows, start/stop switch, tabs, locked budget, duplicate, telemetry, mobile 390 overflow), `ui-v2-remaining.spec.ts` 1, `trading-navigation-performance.spec.ts` 1, `token-settings.spec.ts` 1, `ui-v2-trading-overview.spec.ts` 1.
- Screenshots reviewed: `robot-create.png`, `robot-detail-overview.png`, `robot-detail-orders.png`, `robot-edit.png`, `robot-duplicate.png`, `robot-detail-mobile.png`, `robot-edit-mobile.png`, `robot-detail-ui2.png`, `robot-detail-ui2-bottom.png`, `robot-edit-ui2.png`, `robot-edit-ui2-risk.png`, `trading-overview-command-light.png` footer crop.
- Pre-deploy encrypted backup `nexter-2026-12-19T21-51-21-000Z.dump.enc` round-trip verified (dump SHA-256 `e803fd4ab8049a39029513dd2bfafb4fc6bb94715cf2e58aa887f2b84182008a`, encrypted SHA-256 `224e31ac2b5e5b2c4fdc6bff791e3889abcd0e605c6beea8fed08764f6e19f5b`).

### Deployment and production verification

- Code commit `73f5e8a` pushed to `origin/main`; Railway deployment `bc446939-a61a-4fec-800f-e35901dff9a6` reached `SUCCESS` (created `2026-12-19T21:57:25.009Z`).
- Production bundle `assets/index-CYB9ygTS.js` (1,888,950 bytes) / `assets/index-C9iz_4J4.css` (474,045 bytes), both 200 immutable; `/health`/`/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated settings/dashboard/token-summaries/finance-summary 401, migration count 67; JS/CSS markers present (`robot-sheet`, `robot-detail-sheet`, `robot-edit-sheet`, `robot-hero-grid`, `toc-capital-line`, `toc-capital-fact`, `toc-capital-delta`, `к пополнению`, etc.), `toc-alloc-inline`/`toc-command-actions` absent.
- Rollback target: `48cae2d7-c6ab-4751-bad0-b00d51ae113a` (`c19a299`) or UI 2.0 toggle off / `UI_V2_ENABLED=false`. No schema/data rollback.

## 2026-12-19 — Market tiles: remove scales, top 7

Owner rejected the 24h scale in market tiles; removed `MarketChangeScale` and CSS, and changed `marketTodayRows` limit 6 -> 7 + `Топ-7 из Избранного` + 7-column grid. Updated unit/e2e seeds (added USDC as 7th watchlist token with quote). Web 468/99 tests; Playwright overview + trading-navigation-performance 2/2; screenshots desktop/mobile (7 tiles fit one row at 1440, 3 columns at 1280, 2 at mobile). Deployed `c19a299` / `48cae2d7-c6ab-4751-bad0-b00d51ae113a` (`SUCCESS`, created `2026-12-19T20:25:47.573Z`), bundle `assets/index-kC2xx0S8.js` / `assets/index-BHPsVjP1.css`, backup `nexter-2026-12-19T20-24-46-000Z.dump.enc` (dump SHA-256 `25fb40d69623ea8bb6ea3021c5926fde55db391a222416e6bc69c12fed68d9d7`), rollback `0a32b0e5-84da-4012-a564-d7e077e766bb` (`2cbf78a`).

## 2026-12-19 — Owner feedback: Overview polish + Orders/Tokens responsiveness

**Scope:** follow-up owner screenshot review after hybrid D + first performance pass. UI fixes: removed unlabeled manual allocation bar; removed misleading 90-day sparkline from 24h market tiles (now 24h change scale); added forgot-toggle gap; removed Token/PL column labels; compact shared parent/order/header grid with restored per-order PL scale.

**Orders/Tokens performance:** idle prefetch Tokens/Orders after Trading opens; backend `getCachedPriceHistories` batches chart-history lookup for the watchlist; `format.ts` caches all `Intl.NumberFormat`/`Intl.DateTimeFormat` instances (hundreds of constructors per render before); `PriceFreshness` shared 30s store (one interval instead of per-row intervals); memoized TradeGroupBlock and WatchlistTokenRow with stable callbacks; Orders `live=false` skips 2 LiveValue effects per row; `content-visibility:auto` for long rows; compact MiniLineChart omits point circles.

**Verification:** web Vitest 469/99 files; web/API/e2e typecheck; API unit 12/12; Playwright overview + trading-navigation-performance + token-groups + phase5 4/4; screenshots desktop/expanded/mobile. Backup `nexter-2026-12-19T19-59-28-000Z.dump.enc` round-trip verified (dump SHA-256 `9e47a0d6db27b9c843c0cafb04a8e4aae6a1b044884feeae73d5c492f5db115f`). Deployed `2cbf78a` / `0a32b0e5-84da-4012-a564-d7e077e766bb` (`SUCCESS`, created `2026-12-19T20:00:46.658Z`), bundle `assets/index-PNZIbhyy.js` (1,875,032 bytes) / `assets/index-DooSwnWA.css` (440,831 bytes), 67 migrations; rollback `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`9f40979`).

## 2026-12-19 — Trading navigation performance

**Scope:** second item after Overview hybrid D deployment. Baseline profile with temporary seeded Playwright script (12 top-level tab transitions, CDP Performance metrics, request log).

### Findings

- `RouteLoadingOverlay` kept a blocking spinner for at least 1000 ms after navigation; top-level wall time was 1098–1585 ms while JS task work was 96–286 ms.
- `appLayoutRoute.beforeLoad` called `/api/v1/auth/me` on every navigation (12/12) even though RootLayout already queries `me`; page wrapper had `key={pathname}` replaying 180 ms `page-enter` fade.
- Tokens first visit made two `/api/v1/watchlist` calls (initial null group + default group effect) and TokenDrawer queried `/api/v1/reports` with no open entry.
- Statistics lazy chunk loaded only on first render and Recharts animated for 550 ms; inner tabs fetched only on click.

### Changes

- Shared `QueryClient` (`apps/web/src/lib/query-client.ts`); router `beforeLoad` uses `fetchQuery(['me'], staleTime 30_000)` and forces refetch when cached `me` has `requires2fa`/`requires2faSetup` (so 2FA login is not stuck on stale cache); RootLayout `fetchMe` shares key; logout/unauthorized clear remains.
- `RouteLoadingOverlay` shows only after 150 ms pending and hides immediately; removed pathname key wrapper so animation only runs on initial mount.
- `Tabs`/`FilterTabs` gained optional `onIntent`; `TradingPage` prefetches Tokens (groups + default watchlist), Orders, Journal, Statistics chunk/query on hover/focus; idle Statistics chunk preload; Statistics period/Journal tabs/token group pills prefetch on intent; `WatchlistPage` uses single `effectiveGroupId` and memoized search/sort; TokenDrawer reports `enabled: Boolean(entry)`; Recharts animations disabled.

### Verification

- Final local seeded Playwright: top-level transitions 209–714 ms (median ~298 ms vs baseline 1243 ms), cached revisits 209–332 ms with 0 API requests, 0 `/auth/me` on 12 tab clicks; first Tokens 358 ms (was 1431), Statistics 714 (was 1030), Statistics period 452 (was 618), Journal deposit 231, Orders filter 147 (was 179).
- New `trading-navigation-performance.spec.ts` passed with `auth.spec.ts` (2/2); `ui-v2-trading-overview`/`token-groups`/`auth`/`ui-v2-remaining` 4/4; `phase5`/`mobile`/`manual-flows`/`ui-v2`/`dashboard-aquarium` 5/5.
- Web Vitest 469/99 files; web + e2e typecheck; web build; changed-path ESLint/Prettier clean.
- Pre-deploy encrypted backup `nexter-2026-12-19T18-01-11-000Z.dump.enc` round-trip verified (dump SHA-256 `364df03e67e711aa2bfbb880a2b2a97749fdcfc9df2b95e1001a2cfd6f255c7c`).
- Deployed as `9f40979` / deployment `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`SUCCESS`, created `2026-12-19T18:04:26.507Z`), bundle `assets/index-PrTWxvTz.js` (1,874,763 bytes) / `assets/index-CXnYzcjM.css` (440,656 bytes), 67 migrations; production `/health`/`/ready` 200, `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated settings/dashboard/token-summaries 401, assets 200 immutable, JS markers verified (`requestIdleCallback`, `prefetchInfiniteQuery`, `crypto-statistics`, `toc-market-tape`, `toc-stat-strip`, no `toc-scale`). Rollback target `6e7f9504-041e-4484-9853-5e10d00c96e6` (`9a10470`).

## 2026-12-19 — Trading Overview hybrid D (owner-approved)

**Scope:** `Trading → Обзор` under UI 2.0 only. No API/schema/accounting changes; legacy/Studio/Financial overview untouched.

### What changed

- **Market tape on top:** `CommandMarketCard` moved above the summary grid in `trading-overview-command.tsx`; `.toc-market-tape` renders six `.toc-market-tile` cards (token icon/symbol/name, `+` buy button, price/change row, full-width sparkline). Sorting `Растущие/Падающие`, top-6, token drawer and quick buy behavior preserved.
- **Manual trading card:** removed the wide PL scale and old six metric tiles. Hero now has PL value with an inline `.toc-pl-pill` percent (aligned baseline), today PL box, calm `.toc-stat-strip--3` hairline grid (6 cells) and footer with active token chips plus capital/deposits/allocation inline bar.
- **Automatic trading card:** simplified to today PL + PF pill, all-time PL line, capital box, compact budget usage bar, `.toc-stat-strip--4` (4 cells) and footer with position token chips + active orders/running robots facts. Added model aggregates `allTime`, `capital`, `budget`, `positionsValue`, `budgetUsedPct`, `profitFactor` (sum gross profit / sum gross loss; null when no losses).
- **Layout/CSS:** `toc-summary-grid` is 1.75fr manual / 1fr bots with 16px gap; `toc-summary-card` class restored on all three cards. Removed the global `[data-metric-block]` card rule in `ui-v2.css` that was boxing inline facts and forcing 76px min-height strip cells, removed the obsolete market-card `.ui-segmented` 26px `!important` override (shared 28px kit control restored), mapped new inner radii to `--nx-radius-md` (12px), labels to `--nx-fs-micro` (11px), and buy hover to `--nx-text-inverse`; consolidated the duplicate position-grid definition. `PF` uses `formatRatio` and gets positive/negative pill tone. Responsive: market tape 3 columns ≤1360px / 2 columns ≤640px, bots strip 2×2 ≤1400px, market tape 2 columns and both strips 2 columns ≤640px, summary stacks ≤1180px. Bots 4-column labels wrap with reserved two-line label height above 1400px.
- **Tests:** updated `trading-overview-command-cards.test.tsx` (split 4 strip cells + 2 footer facts, PF formatting/tone) and `trading-overview-command-model.test.ts` (aggregate math, empty bots, budget clamp); added geometry/full-width/PF/1280px assertions to `ui-v2-trading-overview.spec.ts` and aligned `ui-v2-stage2.spec.ts` metric assertion with the new 12px strip + surface-2 cells.

### Review outcome

Independent review found no Critical issues; Important finding fixed: obsolete market `.ui-segmented` shrink override removed (restored shared kit 28px scale). Minors addressed: PF Russian formatting/tone, dead mobile/capital/market selectors, kit radius/font tokens, responsive breakpoints for tape and bots strip, stronger test assertions. Pre-existing nested market-tile button markup was noted and left untouched.

### Verification (before deploy)

- Web Vitest **469 passed / 99 files**; full workspace typecheck green; web build green.
- Playwright (rebuilt web + API, local test DB): `ui-v2-trading-overview.spec.ts` 1 (including market-above-cards/full-width/one-row tiles, manual-left-of-bots geometry, inline pill `-7,35%`, no manual scale, 6/4-cell strips, budget bar, footer facts, PF `PF —`, 1280px 3-column tape / 2×2 bots strip without truncation, existing filters/forget/orders/mobile), `manual-flows.spec.ts` + `phase5.spec.ts` + `mobile.spec.ts` 3, `ui-v2-stage2.spec.ts` 1, `ui-v2-remaining.spec.ts` 1. One transient stage2 run hit `Cannot GET /finance/journal`; clean rerun passed.
- Changed-path ESLint/Prettier clean; screenshots reviewed desktop 1440 and mobile 390.
- Pre-deploy encrypted backup `nexter-2026-12-19T16-43-20-000Z.dump.enc` taken and round-trip verified (dump SHA-256 `b5eeefc829e58271c59fb1d3b71c52104de33887a81120c8053d9bb1051a113e`).

### Deployment and production verification

- Code commit `9a10470` pushed to `origin/main`; Railway deployment `6e7f9504-041e-4484-9853-5e10d00c96e6` reached `SUCCESS` (created `2026-12-19T17:08:27.357Z`).
- Production bundle `assets/index-m8Dlwg6r.js` (1,872,992 bytes) / `assets/index-CXnYzcjM.css` (440,656 bytes), both 200 immutable. `/health`/`/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 checked routes 200, unauthenticated settings/dashboard/token-summaries 401, migration count 67. JS/CSS markers verified (market tape, stat strips, budget bar, pl pill, kit tokens, breakpoints; market segmented override absent; JS no `toc-scale`).
- Rollback target `025e27c3-948c-41dc-880c-4a389e656a87` (`057045b`).

## 2026-12-19 — Follow-up: «Забыть» switch uses shared UI Kit Switch

- Owner rejected the custom `.toc-forget-toggle` (26×15 homemade track + amber/brown enabled state) as off-kit. Replaced it with the shared `Switch` primitive (`components/ui/switch.tsx`, `.ui-switch` 40×24, primary violet checked state under UI 2.0) plus visible label text `Забыть`; removed custom `.toc-forget-track`/`.toc-forget-knob`/amber CSS; click/keydown events stopped on a wrapper span so toggling does not expand the row.
- Added mandatory Context Pool rules in `docs/context/ui-kit-rules.md` (+ README/index/architecture/project-brief/AGENTS): all design changes use shared UI Kit 2.0 primitives and tokens, no one-off controls/sizes/colours.
- Verified: `ui-v2-trading-overview.spec.ts` (forget/unforget via shared switch), web typecheck/build. Deployed as `057045b` / `025e27c3-948c-41dc-880c-4a389e656a87` (created `2026-12-19T15:13:39Z`), bundle `assets/index-CBjr54iE.js` / `assets/index-Bg_aIf1a.css`; `/health`/`/ready` 200, unauthenticated settings 401, 67 migrations, JS/CSS markers include `ui-switch`, CSS `toc-forget-track` absent.

## 2026-12-19 — Owner batch (Trading/Finance cleanup, forget positions, capital accounts, modal redesign)

**Scope:** second owner batch after UI 2.0 finalization. Spec `docs/superpowers/specs/2026-12-19-owner-ui-finance-batch-design.md`, plan `docs/superpowers/plans/2026-12-19-owner-ui-finance-batch.md`. Owner delegated all follow-up confirmations.

### What changed

- **Schema/contracts/ADR 0113:** additive migration `0066_owner_ui_finance`: `trade_groups.hidden_at timestamptz NULL`, `finance_accounts.include_in_capital boolean NOT NULL DEFAULT true`. Contracts: `TradeGroupSummary.hiddenAt`, `PortfolioTokenSummariesResponse.hidden`, `tradeGroupVisibilityRequest/Response`, `FinanceAccount.includeInCapital`, account update request `includeInCapital`.
- **API:** `PATCH /api/v1/trade-groups/visibility` `{ assetId, hidden }` hides/unhides all non-closed groups of the asset with strict audit `accounting.trade_group_visibility_updated` (404 unknown asset, 400 missing hidden). `PortfolioService.tokenSummaries` returns `{ data: active summaries, hidden: forgotten summaries }` via `splitTokenSummaries`; `aggregateTokenSummaries` remains active-only. Finance `updateAccount` persists/audits `includeInCapital`; `summary` computes assets/liabilities/netWorth only from `includeInCapital` accounts while accounts array/journal/statistics stay complete.
- **Trading Overview cleanup:** removed `TradingCommandStrip` (duplicate capital strip) and `CommandOperationsCard` (recent operations). Tests updated. `TradingCommandStrip` markup/imports removed; old CSS remains harmless.
- **Forget positions UI:** `CommandPositionsCard` filter order `Все / Активные / Убыточные / Прибыльные`, default `Активные`; `Активные`/`Убыточные`/`Прибыльные` use only active summaries, `Все` merges hidden summaries; hidden rows dimmed/dashed with `data-hidden="true"`; each row has accessible switch `Забыть позицию {symbol}` before Buy/Close calling the visibility mutation and invalidating summaries; subtitle shows `Забытых: N`; error alert. Overview summary cards use active summaries only, so forgotten groups vanish from manual/bots KPIs while Statistics/Orders/Tokens/Journal keep all data.
- **Journal entry drawer:** `JournalEntryDrawer` rebuilt with tone-tinted header/hero (turnover sum, posting count, fees), posting rail card, info grid, linked-trade card with `Открыть ордер`, and swap execution card (pair hero, metrics grid, route/wallet/tx hash with explorer link). All prior data/actions preserved.
- **Journal asset picker:** `ManualOperationDialog` replaces native asset `<select>` with `JournalAssetPicker`: pill trigger with token icon/symbol, popover searchable list (role=listbox/option, search input `Поиск актива: {ariaLabel}`, check, empty state, Escape closes popover only, outside click), accessible trigger labels `Отдаю`/`Получаю`/`Актив`; tests updated to click trigger+option.
- **Finance cleanup:** removed `Новая операция` from Finance header on all tabs (overview uses quick `Доход/Расход/Перевод`); removed FX note and centered quick buttons; removed Overview totals strip and recent operations card; removed Journal summary strip and bottom info note; removed Accounts top summary block. Cleaned unused queries/props/imports.
- **Capital settings:** added `CapitalAccountsCard` in Settings → Finance with a `Switch` per active account (`Учитывать счёт {name} в капитале`), immediate `PATCH /api/v1/finance/accounts/:id` with invalidation of accounts/summary and error notice; shows included count. Finance Overview composition and summary exclude non-included accounts.
- **Finance modal redesign (approved Variant A "Воздушный лист"):** added `finance-modal-kit.tsx` (`FinanceModalHead`, `FinanceModalError`, `FinanceModalFooter`) and `.fin-*` styling in `finance.css` with high-specificity UI 2.0 overrides targeting `:is(#main, .drawer-panel).fin-modal` only (avoid leaking into Finance journal search fields). Rewrote `FinanceOperationDialog` (type tabs, amount hero with quick chips, category quick chips, filterable category picker, soft selects, date/title grid, comment), `FinanceAccountDialog` (borderless name, visual kind grid, currency tabs, balance hero, date/rate, credit limit), `FinanceCreditDialog` (existing/new cards, credit summary banner, amount hero, quick destination cards, optional foreign-currency destination amount), `FinanceCategoryDialog` (type tabs, live preview, name, swatch/colour dropdown, icon input, preview row). Restyled picker/account-option components. Existing validation, labels and API calls preserved; date range/currency `Select` keyboard behavior preserved.
- **Tests:** new `apps/e2e/tests/owner-batch.spec.ts` (UI 2.0 Finance modals, capital settings, journal cleanup, Journal entry drawer, asset picker, mobile modal overflow); updated `finance.spec.ts` (capital toggle UI, removed blocks/button, currency tabs), `ui-v2-trading-overview.spec.ts` (removed strip/ops assertions, active default, forget/unforget round trip), `manual-flows`/`phase5` (custom asset picker), `ui-v2-stage2.spec.ts` (Variant A modal styles, no Finance new-operation button, dark positive colour check), web fixtures include `includeInCapital`; API tests extended.

### Issues found while executing

- Playwright runs against `apps/api/dist` as well as `apps/web/dist`: after adding `includeInCapital` the UI switch initially did nothing until `pnpm --filter @nexter/api build` was rerun. Always rebuild API and web before E2E.
- Forgetting a row while on `Все` keeps it visible dimmed by design; the test was corrected to switch to `Активные` before asserting disappearance.
- UI 2.0 shared rules use `:is(#main, .drawer-panel)` with ID specificity, so modal input overrides initially leaked into `#main` inputs (Finance journal search field became 44px). Ruling: target `:is(#main, .drawer-panel).fin-modal` compound (gains ID specificity without matching `#main`), and use `html[data-ui='v2']` specificity overrides in `finance.css`. Also beat shared `.drawer-panel` border-radius/date-button rules for `.drawer-panel.fin-modal`.
- Amount input hover briefly showed a filled surface due UI 2.0 hover rule; added hover/focus transparent overrides for `.fin-amount-hero`/`.fin-balance-hero` inputs.

### Verification

- Web: 466 passed / 99 files; typecheck green; build green.
- Contracts: 66 passed / 9 files; API typecheck green; API build green.
- API targeted: finance capital e2e 1/1, accounting visibility/token summaries e2e 1/1, `token-summaries.spec.ts` 2/2.
- Playwright: finance 1, owner-batch 1, ui-v2-trading-overview 1, manual-flows + phase5 + mobile 3, ui-v2-stage2 1, ui-v2-stage1 standalone 1, ui-v2-stage2b 1, ui-v2-remaining 1.
- Changed-path ESLint/Prettier clean.

### Deployment and production verification

- Code+docs commit `873f868` pushed to `origin/main`; Railway deployment `e889f6f9-da3f-4ca7-ba4f-68a2a9ca319c` reached `SUCCESS` (created `2026-12-19T13:23:55Z`). Applied additive migration `0066_owner_ui_finance` on boot → production migration count **67**; verified via SQL `trade_groups.hidden_at` exists and `finance_accounts.include_in_capital` is `boolean NOT NULL DEFAULT true`.
- Production bundle `assets/index-qrbbG4Ql.js` (1,871,460 bytes) / `assets/index-NgMzIoA3.css` (442,188 bytes); `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, HTML includes `/ui-config.js`; 17 routes 200; unauthenticated `/api/v1/settings`, `/api/v1/finance/summary`, `/api/v1/portfolio/token-summaries` 401; JS/CSS marker checks passed (`fin-modal`, `fin-amount-hero`, `fin-kind-grid`, `fin-seg-card`, `fin-cat-preview`, `journal-entry-drawer`, `om-asset-popover`, `toc-forget-toggle`, `Забыть позицию`, `Учитывать счёт`, `Топ-6 из Избранного`; removed `toc-command-actions`, `toc-ops-card`, `recent-card` absent); assets 200 immutable.
- Rollback target: `e9dcb655-8ab7-4286-a158-2a592d8ae507` (`8f239ca`); no destructive schema/data change; columns may remain dormant if rolling back.

### Follow-ups / notes

- Legacy `FinanceTransactionDialog`/`FinanceTransferDialog` exports remain unused and old-styled; active Finance flows use `FinanceOperationDialog`, `FinanceAccountDialog`, `FinanceCreditDialog`, `FinanceCategoryDialog`.
- Date picker trigger in Finance modals shows a subtle border in UI 2.0 despite soft-field rules; cosmetic follow-up if owner wants it fully borderless (screenshot review looked acceptable).

## 2026-12-19 — UI Kit 2.0 finalization, Journal modal, remaining pages, Context Pool

**Scope:** owner batch after the Trading Overview command center + ZEC approval fix. Plan: `docs/superpowers/plans/2026-12-19-ui-kit-finalization-and-context-pool.md`. No API/schema/accounting changes.

### What changed

1. **Shared Trading frame (`TradingSectionLayout`)** — new `apps/web/src/features/trading/trading-section-layout.tsx`: `PageHeader title="Trading"` → tabs row (`data-trading-tabs-row`, underline `Tabs` + `tabActions`) → optional filters row (`data-trading-filters`) → content (`data-trading-content`), all inside `space-y-4` (16px gaps), title row `min-height: 36px`. Adopted in UI 2.0 branches of `trading-page.tsx` (Overview, Statistics), `watchlist-page.tsx`, `orders-page.tsx`, `journal-page.tsx`, `testing-page.tsx` (Robots), `sandbox-page.tsx`; legacy branches untouched. Unified geometry verified across `/trading`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`.
2. **Overview cleanup** — removed quick `Купить`/`Закрыть` actions from `TradingCommandStrip` (3-column command strip now lets `В работе` occupy the space; removed `toc-command-actions` responsive rules); removed per-bot rows/helpers from `CommandBotsCard` (aggregate metrics only); removed `Журнал` link from `CommandPositionsCard` header; Market Today top 6 / `Топ-6 из Избранного` in command card and legacy `marketTodayRows`; deleted unused `pickQuickTradeTargets`/`QuickTradeTargets` and its tests from `trading-overview-command-model.ts` (+ container handlers/query).
3. **Tokens plus button** — `token-block.tsx` uses `useUi2Scope()`: under UI 2.0 renders a 28×28 `.ui2-token-buy` plus icon button (accessible name `Купить {symbol}`, stops propagation) in a 44px cell; legacy keeps the text `Купить` Button. Styled with `--nx-primary*` tokens, hover fill, focus ring.
4. **Borderless Notes/Tasks** — root cause: `.ui-input`/`.ui-textarea` UI 2.0 rules use `border: 1px ... !important` and focus rules set border/shadow, while `.ui2-borderless-*` only zeroed color/shadow. Fix: rules now include default + `:hover:not(:disabled)` + `:focus` + `:focus-visible`, set `border: 0 !important`, `border-color: transparent !important`, `border-radius: 0`, transparent background, no shadow/outline in `#main` and `.drawer-panel`.
5. **Journal modal redesign** — `ManualOperationDialog` (`apps/web/src/features/operations/manual-operation-dialog.tsx`) rebuilt inside `Drawer` with `om-journal-modal`: header avatar/`Новая операция`/mode subtitle, single 4-tab segmented control (`Обмен`, `Пополнение`, `Вывод`, `Корректировка`; removed the old extra adjustment button), wallet selector card, stacked amount cards with token labels and highlighted receive card, single-mode amount card + labeled USD value / reason fields, date + comment 2-col grid, footer with error `StatusNotice`, `Отмена` and primary Save. Base styles `.om-journal-modal .jop-*` appended to `styles.css`; UI 2.0 refinements appended to `ui-v2.css` (4 equal tabs, uppercase micro wallet label, 40px meta fields, primary-soft receive card, footer button layout, 2-col tabs on mobile).
6. **Remaining pages in UI 2.0 scope** — `isUi2TradingFinancePath` and `theme.js` prepaint now include `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/dashboard`, `/import`. CSS additions: Trading frame header min-height, token buy button, `[data-section-icon]` violet chip styling on Dashboard, UI 2.0 file inputs and violet `/dashboard` link for Import. Robots/Sandbox/Dashboard/Trade detail/Import visual checks passed (see below). Auth scene remains separate.
7. **Tests** — updated unit tests (`trading-overview-command-model.test.ts` removed quick-target suite; command cards/positions/cards tests assert no actions/bot rows/journal link and top 6), `ui-preferences.test.ts` new scope routes; `ui-v2-trading-overview.spec.ts` unified geometry across 7 tabs, removed quick-action steps, added no-action/top-6/no-bot-rows/no-journal-link/plus-button assertions; `ui-v2-stage1.spec.ts` border-width assertion + dashboard scope; `ui-v2-stage2.spec.ts` remaining routes in scope; `ui-v2-remaining.spec.ts` new suite covers Dashboard, Notes/Tasks borderless hover+focus computed styles, Robots + create drawer, Sandbox, Import, trade detail, Journal modal 4 tabs/deposit tone/reason field, mobile 390 overflow for new pages, screenshots.
8. **Context Pool** — created `docs/context/` (README, project-brief, architecture, current-state, known-issues, runbook, changelog, development-log, prompt-log, plans-index, index.json) and referenced it from `AGENTS.md`.

### Bugs / lessons encountered

- **Playwright serves built assets:** after editing layout data attributes, the E2E geometry test failed (`[data-trading-content]` null) until `pnpm --filter @nexter/web build` was rerun. Always rebuild web before running Playwright.
- **Test nullable gap:** `nextTop` was `null` when the tabs row had no sibling before content; added `data-trading-*` hooks and assert `nextTop` non-null / `nextLeft` aligned / gap 16.
- **Computed border-color with `border: 0`:** `border-color` computes to `currentColor` (rgb(27,24,41)) even at width 0; stage1 test expected transparent color. Added explicit `border-color: transparent !important` and border-width assertions.
- **Stage1 timing flake:** `/workspace/tasks` evaluation ran while the page was still loading (screenshot showed spinner). Added explicit `expect(#main .studio-workspace).toBeVisible()` before evaluate; passes standalone.
- **E2E seed prerequisite:** buying via API requires the asset in the watchlist buy group (`TradePolicyService.assertBuyAssetAllowed`), otherwise `403 TRADE_ASSET_NOT_ALLOWED` / `No buy group is available`. Added watchlist POST before the buy in `ui-v2-remaining.spec.ts`.
- **`ui2-remaining` screenshots review:** Dashboard icon chips now violet; Import file inputs styled; Journal modal clean; mobile Dashboard has no horizontal overflow (Notes/Habits tall whitespace noted in `known-issues.md`).

### Verification (before deploy)

- Web Vitest: 467 passed / 99 files (reduced from 470 by removed quick-target tests); web typecheck, e2e typecheck green; web build green.
- Playwright (rebuilt web, local Postgres `nexter_test`): `ui-v2-trading-overview` 1; `ui-v2-stage1` 1 standalone; `ui-v2-stage2` 1; `ui-v2-stage2b` 1; `ui-v2-remaining` 1; `phase5` + `mobile` + `manual-flows` 3; `ui-v2` + `studio-design` + `token-groups` + `dashboard-aquarium` 4.
- Changed-path ESLint/Prettier clean; root commands only trip on untracked `design-preview/`.
- Pre-deploy encrypted backup taken and verified (see changelog).

### Deployment and production verification

- Pushed code+docs commit `1f9c208` to `origin/main`; Railway deployment `e55179c4-785d-4be1-99b4-bf99bb1149d4` reached `SUCCESS` (created `2026-12-18T23:51:45Z`). Verification showed dead `.toc-command-actions`/`.toc-cmd-btn` CSS rules still present in the production CSS even though the markup, model helper and responsive overrides had been removed.
- Removed the dead rules from `apps/web/src/ui-v2.css` (Prettier-formatted), rebuilt web, reran `ui-v2-trading-overview.spec.ts` (passed), committed `8f239ca` (`chore(web): drop unused overview command action styles`) and pushed to `origin/main`; final deployment `e9dcb655-8ab7-4286-a158-2a592d8ae507` reached `SUCCESS` (created `2026-12-18T23:58:40Z`).
- Final production verification (2026-12-19T00:00:42Z): bundle `assets/index-XJA4H3D6.js` (1,866,419 bytes) / `assets/index-gGHBS8EL.css` (393,836 bytes); `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `Cache-Control: no-store` `window.__NEXTER_UI_V2_ENABLED__ = true;`, HTML includes `src="/ui-config.js"`; 21 routes 200 (auth, dashboard, all Trading tabs incl. robots/sandbox/statistics, placeholder trade detail, import, finance tabs, workspace, settings interface); unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/reports/statistics` 401; DB migration count 66; JS/CSS marker checks passed (`trading-section-layout`, `data-trading-tabs-row`, `data-trading-content`, `Топ-6 из Избранного`, `ui2-token-buy`, `om-journal-modal`, `jop-tabs`, `jop-meta-grid`, `data-section-icon`, `trading/trades/`, `ui2-borderless-input`; CSS `border-color:transparent`, `input[type=file]`, `data-ui-scope=trading-finance`, `--nx-primary`; `toc-command-actions` absent from both; `pickQuickTradeTargets` absent from JS); assets 200 `immutable`. Backup round-trip verified and plaintext temp dump deleted.
- Rollback target remains `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (code `d2ef8d8`); no schema/data rollback needed.

### Follow-ups

- Visual mobile polishing of Dashboard cards (optional, cosmetic).
- Stage 4 removal of legacy CSS/components only after owner confirms UI 2.0 for 1–2 weeks.

## Earlier entries (condensed from AGENTS.md / docs/decisions.md)

- **2026-12-19 — ZEC first-time ERC-20 approval fix:** root cause Kyber build `enableGasEstimation: true` reverting before `APPROVAL_REQUIRED`; set false + gasUsd fallback; tests and production verification; pre-existing full swap e2e ordering failure left untouched.
- **2026-12-19 — Overview indent parity:** removed `#main:has(.toc-page)` padding override and `.toc-page`; Overview uses `PageHeader` + tabs + `space-y-4`; geometry regression vs Tokens at 1440/390; compact market header.
- **2026-12-18 — Overview command center:** ported concept A, command strip/cards/positions/operations, real data, drawers, mobile stacking; deployed `fb6cfc8`.
- **2026-12-17 — UI 2.0 stages 0/1/2A+2C/2B + underline tabs + Finance redesign:** token layer + switch/kill switch; shared primitives scoped; Finance redesign/stats; `.om-modal` trade drawers; `Tabs` underline; backups/deploys verified.
- **2026-12-16 — Filter tabs, closed Orders, statistics cockpit, statistics polish/app-lock scene, order/journal modal redesign:** shared FilterTabs, `/trading/statistics` reports API/Recharts, `.om-modal` + `StatusNotice`, compact amounts/TOTP portal fix.
- **2026-12-15 — Auth scene, unified trade drawer, automatic dust cleanup:** atmospheric auth scene with morphing logo; single control row trade drawer; dust policy `auto-dust:{groupId}` with audited adjustments.
- **2026-12-14 — Trade drawer redesign, market ranking/logo:** collapsible blocks, onchain/manual toggle, market top-7 ranking, morphing canvas logo.
- **2026-12-07…13 — Robots UX, calendar, workspace/files, themes:** robot cards/detail/orders merge/stats table, task simplification/copy, files `0065`, Studio/Financial themes, accents.
