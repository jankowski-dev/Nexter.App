> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Signal P0: order ticket modal + Workspace tasks invariant (2026-12-26)

Status: **in-flight — implemented locally, review PASS, awaiting deploy approval (NOT deployed, NOT committed)**.
Branch: `fix/signal-shell-fidelity` @ `45520be` + uncommitted local working tree.
Production remains: Railway deployment `cc216e19-cf21-42bc-86de-1a550bc01e45` (`0a37b2b`, code `8fd2634`), 68 migrations, Signal default (ADR 0115).
Parity checklist: [`docs/superpowers/plans/2026-12-26-signal-mock-parity-checklist.md`](2026-12-26-signal-mock-parity-checklist.md).

## Trigger

- Owner reported production `/workspace`: tab «Задачи 92» showed only 2 tasks in the December 2026 calendar (24 Dec). Asked Backend to verify tasks API/contracts/tests and audit the Signal order modal requirements (quote preview, balances, buy/sell, TP/SL, delayed, manual).
- Diagnosis complete: backend `GET /api/v1/tasks` is correct; frontend Signal filter/calendar regression caused the missing tasks. Order-modal backend/contracts coverage was audited and reported to Frontend/Lead.
- Owner/Lead requested a mandatory full Signal mock → production parity checklist; created as `docs/superpowers/plans/2026-12-26-signal-mock-parity-checklist.md` (P0/P1/P2, matrix, accepted deviations, E2E/screenshot set).
- Review found a **P0-A blocker** in the first local implementation (Buy→Sell leaked delayed/automation state; the sell button could become «Создать отложенную покупку») plus **P1** items (Escape with DatePicker/listbox, TOTP autofocus, open-filter counter). Frontend fixed P0-A + P1 + P2 review items, rebuilt web, and expanded E2E.

## Diagnosis (baseline)

- **Tasks API (verified, no backend fix needed):** `GET /api/v1/tasks` (`apps/api/src/modules/tasks/tasks.service.ts:157-190`, contract `packages/contracts/src/tasks.ts:52-72`) returns all non-archived tasks of every status and date when no filters are passed; ordering open-first, `dueAt ASC NULLS LAST`, `createdAt DESC`; `limit` default 200 / max 500; 92 non-archived ≤ 500. New tests added: `packages/contracts/src/tasks.test.ts`, `apps/api/test/tasks-list.e2e.spec.ts`.
- **Tasks UI root cause:** `tasks-page.tsx` default `filter='open'` built `visibleRows` dropping `done`; Signal calendar received `visibleRows` instead of all `rows`; `task-calendar.tsx` skipped `dueAt=null` and only showed the current month; the tab counter was computed from `fetchTasks({limit:500})` filtered by `!archivedAt` (92).
- **Order ticket audit:** backend/contracts cover `POST /swap/preview`, `POST /swap/quote` (`closeGroupIds`, `stopLossPct`/`takeProfitPct`), `POST /swap/build`, approvals/ready/signing/cancel/recover/resolve, `GET /swap/config`, `GET /swap/balances` (USDC/USDT only, connected wallet), `PATCH /trade-groups/:id/protection`, `GET/POST/PATCH /pending-orders` (delayed buy; runner only `proposed` + notification, no auto-execution), manual `POST /transactions`. Frontend helper types in `apps/web/src/lib/api.ts` were missing optional `accountId`/`stopLossPct`/`takeProfitPct`/`closeGroupIds`; preview does not validate close groups/TP-SL/balance (preflight only through real quote).
- **Baseline E2E before fixes:** 40/41 passed on web build 14:15; the only failure was the stale `.drawer-panel` locator in `ui-v2-trading-overview.spec.ts:494` after the order modal switched to `.signal-order-modal`.

## Implemented locally (uncommitted, no commit/push/deploy)

### Frontend (`apps/web/**`)

- **Signal order ticket modal:** new `apps/web/src/features/trade/signal-order-modal.tsx` / `signal-order-modal.css`, wired through `token-trade-drawer.tsx`:
  - centered Airy Signal modal (`size-xl`, 18px radius, Inter Tight display title/30px amount inputs, ticket summary, footer primary/ghost, light + Signal Dark, 1920/1440/390 with internal body scroll);
  - Buy/Sell tabs, on-chain + `Ручной учёт` modes, source stablecoin cards with balances, sync amount inputs, `Сводка ордера` / `Сводка продажи`, reference-rate/price-impact/gas/min-receive, TP/SL (`Автоматика`, range validation), delayed buy (`Отложенная`, shift chips + trigger), FIFO lots surface, TOTP step-up, validation/error/success;
  - **P0-A fixed:** switching Buy→Sell resets buy-only delayed/automation state; sell tab never shows delayed controls/button; submit runs real `POST /swap/quote` → `POST /swap/build` (never `/pending-orders` in sell flow);
  - TOTP modal autofocus on code input, stacked Escape closes only step-up, inert background `#root`, validation error/success; FIFO lots are informational `.m-lot` + `.m-lot-index` (misleading checkbox-like semantics removed);
  - `apps/web/src/lib/api.ts`: helper types extended for optional preview/quote fields;
  - `apps/web/src/lib/wallet-context.tsx`: loopback-only E2E wallet stub (`window.__NEXTER_E2E_WALLET__` only on `127.0.0.1`/`localhost`, `sendTransaction` throws, production hosts ignore it), used only by route-mocked `signal-p0-order-tasks.spec.ts`; server-side swap gates unchanged.
- **Workspace tasks invariant:** `features/tasks/tasks-page.tsx`, `task-calendar.tsx`, `signal-tasks-fixes.css`:
  - Signal default filter `'all'`; calendar receives all task rows (not `visibleRows`); completed/cancelled/overdue tasks stay visible in calendar, filter affects only the grouped list;
  - `.ws-all-tasks` panel («Все задачи по срокам») + summary strip + groups today/overdue/nodate/done/cancelled; `dueAt=null` tasks reachable; tab count equals total non-archived tasks; open-filter count invariant (`13`) verified; calendar legend adds «Отменённые» only when cancelled tasks exist.
- **Tests updated/new:** `apps/e2e/tests/signal-p0-order-tasks.spec.ts` (5 tests, route-mocked API + fixed clock `2026-12-26 12:00`: order ticket visual/data/dark/mobile/balances; P0-A reset + quote/build + 0 `/pending-orders`; TOTP focus/validation/cancel/success; TOTP dark/Escape; tasks all statuses/counter/filter/dark/mobile); `swap.spec.ts` (real listbox/Esc/USDC sell scenario, meaningful delayed min-receive checks, source-card aria), `ui-v2-stage2b.spec.ts` (new modal geometry/styles/dark primary background), `ui-v2-trading-overview.spec.ts` (`.signal-order-modal` order ticket check), `manual-flows.spec.ts`, `phase5.spec.ts`, `phase11.spec.ts` (calendar done-chip visible, default all-tasks, list filter still asserted). Important assertions preserved/strengthened.

### Backend / contracts

- **No backend/contract/API/schema changes.** Only tests added: `packages/contracts/src/tasks.test.ts`, `apps/api/test/tasks-list.e2e.spec.ts`. 68 migrations unchanged.

## Review

- Independent Review found P0-A blocker + P1 items; after fixes Review returned **PASS** on the current diff (P0/P1 closed; P2 only docs/defensive).
- Accepted deviations recorded in parity checklist appendix: D-ORD-1 (FIFO lots informational; per-lot selection would need backend ADR), D-ORD-2 (terminal success without return-to-edit), D-TASK-1 (cancelled legend when present), D-TASK-2 (list view toggle retained, owner decision pending/recommendation (a)), D-TASK-3 (default all + all-tasks panel, owner requirement).

## Verification (local, 2026-12-26)

- **Environment:** local disposable DB `nexter_test_pw` (68 migrations; production not touched), API dist rebuilt from current HEAD backend (`apps/api/dist`), final local web build `assets/index-CJ_SDRfH.js` (2,524,341 bytes) / `assets/index-8ZpMTp0Q.css` (829,394 bytes), env `NEXTER_TEST_DB=1`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`.
- **Web unit/build:** reported by Frontend: 113 files / 595 tests passed, root typecheck green, changed-path ESLint/Prettier clean, web build green.
- **Contracts:** `packages/contracts` 11 files / 76 passed (including `tasks.test.ts`).
- **API e2e:** `apps/api/test/tasks-list.e2e.spec.ts` 1/1 passed (previous targeted run).
- **Full Playwright (`apps/e2e`, 30 spec files, 44 tests): 44 passed / 0 failed:**
  - targeted 7 files / 11 tests (`signal-p0-order-tasks` 5, `swap`, `ui-v2-stage2b`, `manual-flows`, `phase5`, `phase11`, `ui-v2-trading-overview`): 11 passed (4.3m);
  - remaining 15 files / 25 tests (`auth-scene`, `auth`, `bots`, `dashboard-aquarium`, `files`, `finance`, `imports`, `logo`, `health`, `mobile`, `owner-batch`, `sandbox-factory`, `sandbox-v2`, `statistics`, `studio-design`): 25 passed (5.3m);
  - remaining 7 files / 7 tests (`task-copy`, `token-groups`, `token-settings`, `trading-navigation-performance`, `ui-v2-remaining`, `ui-v2-stage2`, `ui-v2`): 7 passed (2.0m);
  - `ui-v2-stage1.spec.ts` standalone: 1 passed (38.1s).
- **Screenshots (Frontend):** `C:/Users/user/AppData/Local/Temp/opencode/signal-p0-shots/` — buy/sell 1920/1440/390 light, manual, sell-connected, TOTP dark, order dark, tasks panel/dark/390.
- **Production:** untouched — still `cc216e19-cf21-42bc-86de-1a550bc01e45` (`0a37b2b`, 68 migrations, existing backup `nexter-2026-12-26T01-17-15-681Z.dump.enc`). No deploy.

## Open items / rollback / next step

- **Not deployed:** awaits owner deploy approval. Next steps: approval → fresh encrypted production backup → commit/push/merge → Railway deploy → production smoke (`/health`, `/ready`, flags, deep links, 401, migrations) → changelog/current-state production closeout.
- **Rollback:** nothing to roll back in production; current production deployment `cc216e19…` stays. After a future deploy, rollback target is `cc216e19-cf21-42bc-86de-1a550bc01e45` (`0a37b2b`); no migration/schema rollback needed.
- **P1 backlog remains** per parity checklist: Health `hs-*`, token modal, order detail, journal new-op modal, robots detail/form, Import, 4/5 Sandbox, Lock screen, command palette/search (+ Details drawer/profile popover).
- **Accepted/known caveats:** E2E TOTP uses the loopback-only frontend wallet stub and route-mocked API; real server step-up/allowlist/simulation gates are unchanged and covered by existing API tests/DB specs. New tests are route-mocked for the ticket; full DB-backed specs pass on real API.
