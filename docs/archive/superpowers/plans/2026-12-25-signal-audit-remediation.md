> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Signal / Health audit remediation implementation plan

Status (2026-12-26): **deployed**. Implemented on `fix/signal-audit-remediation` (`3e2e6ec` + fixes `79b399c`, `47043a7`), PR #417 CI `51865806548` green (Playwright 39/39), squash-merged as `87c303c`, Railway deployment `55b02464-c97d-456b-98a5-5e4e35a21fbc` `SUCCESS`; pre-deploy backup `nexter-2026-12-25T22-52-19-000Z.dump.enc` verified; production remains 68 migrations.

> **For agentic workers:** This plan is executed by a small team of subagents on disjoint file scopes, coordinated by the lead. Each task ends with tests and a short evidence note; the lead integrates and runs the full gates. Steps use checkbox (`- [ ]`) syntax.

**Goal:** fix every actionable defect and mock-fidelity gap found in the 2026-12-25 Signal/Health audit while keeping real data, owner scoping, auditability, Russian UI copy, Studio branch and the 68-migration production schema untouched.

**Architecture:** additive contract/API fields (`HealthStatus.today/timezone`, `equitySeriesRangeSchema` week/quarter, `FinanceSummary.todayExpenseBase`) consumed by the web app; Health service guards and statistics fixes; Signal UI fidelity fixes and client-side appearance preferences; CSS/doc cleanup. No destructive migration and no fake data.

**Tech Stack:** NestJS/Fastify + Drizzle + Zod (`@nexter/contracts`), React 19 + TanStack Query/Router + Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md` (mock port; source of truth is the untracked local mock `design-preview/ui-v3/airy-signal/*` in worktree `sandbox-live-cleanup`), ADR 0114 (Health), ADR 0115 (Signal theme), `AGENTS.md`, `docs/context/known-issues.md`.

## Decisions locked before implementation

Findings from the audit that are **not** defects after checking current contracts; no code change except a regression test/doc clarifications where noted:

- **`/health` route:** browsers send `Accept: text/html` and production returns `302 -> /health/nutrition`; `*/*` probes get liveness JSON by design (`apps/api/src/modules/health/health.controller.ts:14-24`). Add an explicit API e2e assertion for the HTML redirect; no route change.
- **Theme list:** current contract is Signal Light (default), Signal Dark, Studio only (ADR 0115, `AGENTS.md:14`). Do not restore classic light/dark/Financial.
- **Secrets «Заблокировать»:** present in the approved mock (`WORKSPACE_BRIEF.md:41`) and restored by the literal port; keep it. Historical AGENTS entries about its removal are stale.
- **Buy/Sell ticket presentation:** the accepted literal-port spec lists "token/trade/journal drawers" and production uses `TokenTradeDrawer` (`features/trade/token-trade-drawer.tsx:1589`). Keep the drawer; record this in the spec instead of switching to a centered modal.
- **Notes default view:** list matches the mock's notes page (`workspace-notes.js`); keep list.
- **Bot form «Демо-режим»:** paper robots are demo/paper by definition; keep the badge.
- **Dashboard market tile count:** keeps 7 (`NOTES.md`) even though `pages-dashboard.js:25` slices 8; add a brief comment/test.
- **Mock stale docs:** code values `#0b7359`/`#b9334b`, 84px rail, polyline sparkline, no inspector/context bar are canonical; no code change. Record in spec.

## Global Constraints

- No destructive migrations; no schema change required for this batch. Do not add migrations. Existing production DB is 68 migrations.
- Every mutation keeps `audit_log` writes with `executor: tx, strict: true` inside the transaction; all queries filter by `userId`.
- UI copy Russian; code identifiers/comments English. Keep `autoComplete="off"` on all form/OTP fields.
- Real API data/mutations only; never embed mock fixture numbers or demo labels in product code.
- Studio branch (`useSignalDesign() === false` / `html[data-design='studio']`) and Health flag-off behaviour must stay working.
- Do not touch real production data or deploy; this branch is local remediation for owner review.
- Subagents edit disjoint scopes, do not commit or push; lead commits and runs final full gates.
- Editing the untracked mock is not allowed; read it only.

## Review focus

- A browser HTML request to `/health` still redirects; a probe `*/*` still gets liveness JSON.
- Health completion/reroll around owner-timezone midnight and with two users (no cross-owner read/write).
- Clearing a stored optional measurement field actually clears it; omitting a field keeps it.
- Equity ranges week/quarter return plausible points and do not break existing day/month consumers.
- Settings appearance preferences survive reload, apply before paint, and reset cleanly; Signal Dark and Studio remain unaffected.

---

## Team A — Backend & contracts (`packages/contracts`, `apps/api`)

### Task A1: Health status exposes owner-local today/timezone

**Files:** `packages/contracts/src/health-data.ts`, `packages/contracts/src/health-data.test.ts`, `apps/api/src/modules/health-data/health-status.controller.ts`, `apps/api/src/modules/health-data/health-data.module.ts` (if DI needed), `apps/api/test/health-data.e2e.spec.ts`.
**Interfaces:** `healthStatusSchema = { enabled: boolean; version: string; today: string /* ISO date */; timezone: string /* IANA */ }`, `fetchHealthStatus()` returns it.

- [ ] Inject DB + authenticated user into `HealthStatusController` (follow existing controller auth decorator/helper usage) and call `resolveOwnerToday(this.db, userId)`; return `{ enabled, version, today, timezone }`. Keep it reachable with `HEALTH_ENABLED=false` and no data leak beyond today/timezone.
- [ ] Contract tests assert shape; API e2e asserts authenticated status fields and anonymous 401.
- [ ] Run contracts tests + targeted API tests.

### Task A2: Health input precision + measurement PATCH/clear/race semantics

**Files:** `packages/contracts/src/health-data.ts`, `packages/contracts/src/health-data.test.ts`, `apps/api/src/modules/health-data/health-profile.service.ts`, `health-measurements.service.ts`, their specs/e2e.

- [ ] Add `multipleOf(0.1)` to profile `sleepHours`; add `multipleOf(0.01)` to DB-rounded measurement/profile decimal fields (`weightKg`, `sleepHours` in measurements, circumferences, `weightGoalKg`, `startWeightKg`) so silent DB rounding is impossible; keep `.nullable().optional()` semantics.
- [ ] `PATCH /health/measurements/:date`: same-date PATCH on a missing row must return 404 (`HEALTH_MEASUREMENT_NOT_FOUND`), not insert; move path already 404s on missing source. PUT remains upsert. Make `saveAt` use transactional `onConflictDoUpdate` on `(user_id, measured_on)` to avoid 500 on concurrent PUT; add `userId` to the move-delete predicate.
- [ ] Explicit `null` for optional fields clears the stored value; omitted fields stay unchanged (verify `saveAt` handling and tests).
- [ ] Add tests for validation (`7.25` profile rejected), PATCH 404, clearing vs omitting, and transactional upsert (where unit-testable).

### Task A3: Guard reroll/preset on completed or skipped days; future checklist

**Files:** `apps/api/src/modules/health-data/health-workouts.service.ts`, `health-nutrition.service.ts`, `apps/api/src/modules/health-data/health-logic.spec.ts` / `health-data.e2e.spec.ts`.

- [ ] `rerollDay` and `setPreset` reject when stored `status` is `done` or `skipped` with `ConflictException` code `HEALTH_WORKOUT_LOCKED` (same message as the existing lock); no state/audit write.
- [ ] `rerollSlot` and nutrition `rerollDay` reject when the slot/day is `done` or `skipped` with conflict code `HEALTH_MEAL_LOCKED` (message: «Приём пищи уже отмечен — изменение недоступно»); add the code handling to web error mapping in Task B2.
- [ ] `toggleItem` rejects items checked on a future date with `BadRequestException` `HEALTH_WORKOUT_FUTURE_DATE` (reuse existing message).
- [ ] Tests for each guard (done/skipped reroll rejected; planned still works; audit unchanged on rejection).

### Task A4: Health statistics + bounded history

**Files:** `apps/api/src/modules/health-data/health-statistics.logic.ts` (or actual file), `health-statistics.service.ts`, `health-nutrition.service.ts`, `health-workouts.service.ts`, `health-logic.spec.ts`.

- [ ] Workout completion numerator counts only planned dates (rest-day done rows do not exceed denominator); remove misleading cap or keep safety clamp after fixing data.
- [ ] Weight progress supports gain and loss goals: when `startW <= goalW` use `(currentW - startW) / (goalW - startW)`, clamp 0..1; when losing keep existing direction; tests both.
- [ ] Nutrition average semantics stay documented as logged meals; expose/add label basis only if contract change is trivial; do not invent intake.
- [ ] Bound `loadHistoryPlan` (nutrition) to the last 14 days before date; bound statistics rows for non-`all` ranges to range start minus the needed history window (workouts 4 days, habits/measurements by period start; keep `all` intact). Tests pass.
- [ ] Export pure helpers as needed for tests; cover `year` and `90d` periods if present in period enum.

### Task A5: Health backend test gaps + docs

- [ ] Add cross-owner e2e isolation (second user gets 404/no rows for first user's habit PATCH/log PUT, meal slot PATCH, workout item PATCH, measurement PATCH) and owner-timezone midnight unit test using a non-UTC timezone.
- [ ] Add API e2e for `/health` with `Accept: text/html` → 302 `/health/nutrition` and `*/*` → 200 liveness JSON (if not already present).
- [ ] Docs: append to `docs/adr/0114-health-section.md` that Health habits share the Dashboard `habits` table (Health edits propagate); note health metrics appear in audit payloads in `docs/project/security.md`. Do not edit `docs/context` yet (lead final docs).
- [ ] Leave redundant indexes (`health_measurements_user_date_idx`, `health_meal_plan_entries_user_date_idx`) unchanged to avoid a migration; mention as future cleanup. Path-param validation is optional; only do it if using an existing Zod param pipe pattern without broad refactor.

### Task A6: Equity ranges + finance today expense

**Files:** `packages/contracts/src/portfolio.ts`, `packages/contracts/src/ux-batch.test.ts`, `packages/contracts/src/finance.ts` (+ tests), `apps/api/src/modules/accounting/reporting.service.ts` + its spec, `apps/api/src/modules/finance/finance.service.ts` + its spec.
**Interfaces:**

- `equitySeriesRangeSchema = z.enum(['hour','week','day','quarter','month'])`; `equitySeriesSchema.granularity = z.enum(['hour','day','month'])`.
- `financeSummarySchema.todayExpenseBase: z.string()` (2-decimal decimal string, BYN base).
- [ ] Implement `week` (last 7 days UTC) and `quarter` (last 90 days) in `equitySeries`: daily snapshots, `granularity: 'day'`, notes «Ежедневные снимки капитала за последние 7/90 дней.»; existing `day` (30d) / `month` (12 months grouped) / `hour` unchanged.
- [ ] Compute `todayExpenseBase` in `FinanceService.summary` for the owner-local today (same owner timezone helper as elsewhere): sum expense transactions on today + credit repayments on today; 2-decimal string `0.00` when none. Additive only.
- [ ] Tests: contract parsing of new ranges; reporting service returns points for week/quarter; finance summary today value includes today's expense/repayment (unit with stubs if DB e2e not local).

---

## Team B — Health frontend (`apps/web/src/features/health`, router, health E2E)

### Task B1: Owner-timezone today + status query

**Files:** `health-api.ts`, `health-queries.ts`, `health-dates.ts`, `health-frame.tsx` or new `health-today.tsx`, `health-nutrition.tsx`, `health-workouts.tsx`, `health-habits.tsx`, `health-statistics.tsx`, `health-ui.tsx`.

- [ ] Add `fetchHealthStatus()` using `healthStatusSchema`; query with `['health-status']`, staleTime long, refetch on window focus.
- [ ] Provide today/timezone via context/hook from status (fallback to browser `todayIso` only while loading/error). Replace `todayIso()` calls in page components with the hook; pass explicit today into pure helpers. Max measurement date = owner today.
- [ ] Keep UI functional when status fails (fallback) and tests deterministic with provider.

### Task B2: Keep controls mounted while queries load; error mapping; per-action busy

- [ ] Queries for adjacent day/week/period use `placeholderData: (previous) => previous`; refactor nutrition/workouts/statistics render so header + day/week/period navigation always render and only the content area shows `LoadingRows` on first load. No focus loss on Prev/Next/period.
- [ ] Map `HEALTH_MEAL_LOCKED` in error messages to its Russian message; ensure reroll buttons show error inline and are disabled/hidden for done/skipped days if state is known.
- [ ] Replace whole-day `dayBusy` disabling with per-slot/action pending state (or keep anti-double-submit guard only for the pending action) so logging meal A does not lock meal B; keep tests.

### Task B3: Health display fidelity

**Files:** `health-statistics.tsx`, `health-nutrition.tsx`, `health-habits.tsx`, `health-workouts.tsx`, `health.css`, `health-format.ts`, `health-ui.tsx`, `health-helpers.test.ts`.

- [ ] Measurements table renders newest first (`b.date.localeCompare(a.date)`), all ranges.
- [ ] Define and apply progress tones: nutrition protein sage, fats peach/warning, carbs lavender/primary distinct; best-streak bars use matching `tone`; workout progress uses mock peach; align CSS variables to mock hues where practical. Add CSS for every tone used.
- [ ] Circumference KPI uses `formatCm` (one decimal when needed) + delta with ` см` unit; range labels include year on cross-year ranges (`21 дек 2025 — 20 дек 2026`) and «Данные с 20 декабря 2026» full date.
- [ ] Fix Russian plurals: `plural(weekPlanned, 'тренировка', 'тренировки', 'тренировок')`, exercise `'упражнение','упражнения','упражнений'`; audit remaining `plural` calls in health UI for wrong one-forms.
- [ ] Nutrition average KPI label reflects logged-meal basis (e.g. «Среднее по внесённым приёмам» / mock sub wording) without changing numbers.
- [ ] Add/extend unit tests in `health-helpers.test.ts` for date labels, cm formatting, plurals, order helper, habit goal/date validation.
- [ ] Optional spec/catalog safety: avoid hard-coded light activity IDs failing silently — fall back gracefully if catalog IDs missing (test).

### Task B4: Lazy Health chunk + E2E fidelity

- [ ] Replace static `HealthPage` import in `apps/web/src/app/router.tsx` with a lazy route/component (TanStack `lazyRouteComponent` or React.lazy) so `health.css` and Health code load only on `/health*`; verify build output has a separate Health chunk and flag-off navigation hides entry.
- [ ] Update `apps/e2e/tests/health.spec.ts` route mocks to match real server statistics/rest-day formulas and new `/health/status` response; add browser test for direct `/health` → `/health/nutrition` and flag-off/hidden nav if feasible with existing harness.
- [ ] Meal optional field clearing: measurement form sends explicit `null` when a previously stored optional value is cleared; omission still keeps; update UI copy if needed.
- [ ] Update `docs/context/known-issues.md` residual notes only if lead asks; leave final docs to lead.

---

## Team C — Dashboard, Trading & related API UI

### Task C1: Dashboard fixes

**Files:** `features/dashboard/signal-dashboard.tsx`, `dashboard-page.tsx`, `signal-dashboard.test.tsx`, `apps/web/src/features/dashboard/*` tests, relevant CSS if needed.

- [ ] «Прочитать все» calls read-all (`POST /api/v1/notifications/read-all` via existing `readAllNotifications` in `lib/api.ts`), clears unread count/invalidates queries, no confirm. Keep destructive clear only on the notification panel/bell with its existing confirm. Rename pending state «Отмечаю…»; tests.
- [ ] Range tabs: `7д / 30д / 90д / 1г` mapped to `week/day/quarter/month`, default `day`; `rangeLabel` texts «за 7 / 30 / 90 дней»/«за год». Use `EquitySeriesRange` type.
- [ ] Finance card: show `Сегодня потрачено X BYN · до конца месяца N дн.` using `finance.todayExpenseBase` (fallback 0 only if missing); show income/expense values with mock precision (0 decimals for finance card/month flow) while keeping signed formatter consistent; add tests.
- [ ] First open task gets « · следующая» marker in meta line; tests.
- [ ] `equityUsd` fallback: while loading/no summary do not show `0,00 $`; show `—` or skeleton/error-safe value; `computeCapitalTotals` still uses numeric.
- [ ] Confirm market tile count 7 and comment/test.

### Task C2: Trading tab counts and market-today consistency

**Files:** `features/trading/signal-overview-page.tsx`, `trading-overview-command.tsx`, `signal-trading-ui.tsx`, `features/orders/signal-orders-page.tsx`, `features/journal/signal-journal-page.tsx`, `features/watchlist/watchlist-page.tsx`, `features/testing/testing-page.tsx`, `features/sandbox/sandbox-v2-page.tsx`, `sandbox-v2-journal.tsx`, relevant tests/helpers.

- [ ] Add a shared lightweight counts hook or per-page counts so top tabs show counts where mock does: tokens (accurate total, not first 50), orders (active), journal (all operations), robots (total/active per mock), sandbox (replays/runs). Counts must come from real data with no extra heavy request if page already has it; otherwise reuse cached queries. Verify tab-bar DOM and `aria-current` unchanged.
- [ ] Make `Рынок сегодня` consistent with mock and Dashboard: favorites in watchlist order, first 7, no client-side 24h sorting in Trading overview. Update tests (Dashboard and Trading show same tokens).
- [ ] Remove dead Signal-only `st-*` branches/layout code in `trading-section-layout.tsx`, `trading-overview-command-cards.tsx`, `trading-overview-command-positions.tsx`, `testing-page.tsx` where unreachable under Signal; verify no `st-*` selectors/spec tests depend. Update spec wording to remove `st-*`.
- [ ] Verify minus glyph rendering from `formatSignedUsd` uses same visible U+2212 as mock; add pure formatter test if sign differs; normalize only display sign, not numbers.
- [ ] Sandbox sub-tabs: make them URL-addressable (search param or hash) so back/forward switches sub-screens; add journal count; keep existing Signal styling/tests.

### Task C3: Finance Signal UI fixes

**Files:** `features/finance/signal-finance-overview.tsx`, `signal-finance-journal.tsx`, `signal-finance-accounts.tsx`, `signal-finance-statistics.tsx`, `signal-finance-*.tsx` modals/shared, tests.

- [ ] Show all active categories including zero amount (remove `> 0` filters in lists/breakdown as mock does).
- [ ] Accounts list selection: local `selectedAccountId` state default first active; click selects row (visual `.selected`, `aria-pressed`/`aria-current` as appropriate); double-click/`Открыть счета` action navigates; tests.
- [ ] Journal: remove extra fifth «Отменённые» pill to match mock's four filters while keeping cancelled rows reachable under «Все» (or correct filter semantics per mock); replace row `div role="button"` nesting buttons with valid sibling button markup preserving row click + edit/cancel actions and keyboard access; tests.
- [ ] Statistics: for month-bucket presets (`year`/`all`/`ytd` where `bucketKind==='month'`) show «Средний доход / месяц» / «Средний расход / месяц» computed from totals over buckets; daily presets keep `/ день`; replace raw ISO range sub on «Операций» with formatted Russian range or transfer count if already available; add tests.
- [ ] Category modal hint matches mock meaning («категорию можно архивировать без удаления истории»); show transfer-type hints from mock in operation modal where type selected; keep production copy no demo wording.
- [ ] Optional: finance journal extra row edit buttons are real feature — keep.

---

## Team D — Settings, Auth, Shell & CSS cleanup

### Task D1: Settings → Interface preference rows

**Files:** `features/settings/interface-settings-page.tsx`, `src/lib/ui-preferences.ts`, `public/theme.js`, `src/app/signal-shell.tsx`/`components/header-ticker.tsx`, new/extended CSS (`signal-mock-overrides.css` or `signal-preferences.css`), tests (`ui-preferences.test.ts`, settings tests).

- [ ] Add client prefs with localStorage keys and pre-paint application: `nexter-signal-density` (`comfortable|standard|dense`, default `comfortable`), `nexter-signal-accent` (`cobalt|sage|rose|amber`, default `cobalt` with mock palette base/deep/soft/ice), `nexter-signal-ticker` (`on|off`, default on), `nexter-signal-live` (`on|off`, default on — controls header ticker auto refetch), `nexter-signal-motion` (`reduce|normal`, default normal). Emit preference events; subscribe hook for React.
- [ ] Interface page Signal branch adds SetRows matching mock copy/order: Плотность segmented, Акцент swatches with labels, Тикер в шапке switch, Автообновление котировок switch (real: ticker polling), Уменьшить анимации switch, and «Сбросить оформление» action resetting theme to Signal Light, density/accent/prefs and accent colors to defaults. Keep existing theme tiles (Signal/Signal Dark/Studio), positive/negative color pickers, UI 2.0, wallet network, polling rows.
- [ ] `theme.js` applies density/accent/motion/ticker attrs before paint; CSS implements density spacing/card padding/row height using Signal mock equivalents under `html[data-design='signal'][data-density=...]`, accent vars override `--fa-accent`/`--cobalt` variables, `data-motion='reduce'` disables transitions/animations, `data-ticker='off'` hides ticker. Studio unaffected.
- [ ] HeaderTicker `refetchInterval` respects live pref (0/false when off); SignalShell hides ticker when off (or CSS) and honors reduce-motion for refresh logo if applicable.
- [ ] Tests: read/write/normalize prefs, reset; component test asserts rows present and toggles update localStorage; E2E check maybe existing studio rollback unaffected.

### Task D2: Auth copy + OTP autocomplete

- [ ] Replace English UI strings: `setup-page.tsx` «Setup token» → «Токен настройки», «Сохраните recovery codes» → «Сохраните коды восстановления»; `recovery-page.tsx` / `reset-password-page.tsx` «Recovery code» → «Код восстановления». Keep 12-character password copy (backend rule).
- [ ] Set 2FA code input `autoComplete="off"` per AGENTS; run auth tests/e2e if any.

### Task D3: Shell + Finance/CSS cleanup

- [ ] Remove unconditional `<span className="signal-demo-pill">Демо</span>` from `apps/web/src/app/signal-shell.tsx`; update tests/screenshots expecting it; keep no demo labels in production shell.
- [ ] Remove legacy `[data-theme='dark'] .finance-workspace` block from `features/finance/finance.css` (~line 2140 to end of block) because no current theme uses dark finance-workspace (Signal Dark surfaces are overridden by mock CSS); run Studio + Signal Dark visual/E2E regression.
- [ ] Restore neutral base rules in `styles.css` that were trimmed with classic dark (root/body bg + color, antialiasing, global selection, base focus-visible) using variables safe for Signal/Studio; verify auth, app-lock, import and Signal/Dark/Studio pages.
- [ ] Add focused tests or snapshot checks for DOM markers removed; no dead CSS classes left for removed demo pill.

---

## Lead integration tasks

- [ ] Run `pnpm --filter @nexter/contracts build` after Team A; run contracts tests.
- [ ] Run full workspace `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (or per-package if root scripts differ; use `npx pnpm@10.20.0` if needed).
- [ ] Playwright targeted: health, dashboard, trading, finance, settings/studio rollback, auth, mobile 390 on local stack if DB available; otherwise report skipped with reason.
- [ ] Update docs: `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md` (decisions withdrawn/kept + mock canonical notes), ADR 0114/0115 as needed, `docs/project/api.md`, `docs/project/data-model.md` if needed, `docs/context/known-issues.md` (close fixed items, keep residual), `docs/context/changelog.md`, `current-state.md`, `AGENTS.md`.
- [ ] Review diff for secrets, fixtures, cross-owner gaps, un-audited mutations; commit(s) on `fix/signal-audit-remediation`; no push/deploy without owner approval.
