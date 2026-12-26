> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Dashboard aquarium and daily control center — design

Status: draft for owner approval (2026-12-01)
Scope: `/dashboard` frontend only; no API, schema, sandbox, robot or ledger changes.

## Intent

The dashboard is the first screen the owner sees. It should answer four questions at a glance: how much of today's work is done, what the crypto portfolio is worth, how much real money is on cards and in cash, and what needs attention today (notifications, tasks, notes, habits).

The owner supplied a block sketch, not a visual design. The implementation must use the existing Nexter design system: light cards, thin zinc borders, emerald accents, compact mono values, the existing task/habit/notification/note components, and the Russian UI copy. The one deliberately expressive element is the task-completion aquarium.

## Goals

- Rebuild `/dashboard` in the three-column layout from the sketch.
- Show today's task completion as an aquarium with a rising, gently moving liquid.
- Show capital and unrealized P&L in USD with a BYN equivalent.
- Show "Финансы" as **only** money on card and cash accounts, in BYN with a USD equivalent.
- Add a notifications block and a notes block; keep today's tasks and habits blocks.
- Keep existing task toggle/open, habit create/edit/reset/archive, and notification/note navigation working.
- Stay responsive and accessible; respect `prefers-reduced-motion`.
- Reuse existing API endpoints and polling settings. No new backend aggregate.

## Non-goals

- No new database table, migration, API endpoint or contract change.
- No websockets or real-time push; polling stays as configured.
- No habit check-in model change; habits remain "days since start date".
- No change to task, note, notification or finance semantics.
- No Phase 2/3 token work, sandbox, robot, swap or ledger changes.
- No new animation library, canvas or WebGL.

## Anti-goals

- A decorative animation that hides or misstates the completion percentage.
- Auto-marking notifications as read on the dashboard (the notifications page already does that; the dashboard must not).
- Including bank, savings, investment or credit accounts in "Финансы".
- Hardcoding values or showing placeholder numbers when a query fails.
- Turning the dashboard into a wall of equal stat cards; the sketch's grouped cards are intentional.

## Decisions already made

- The aquarium is **SVG + CSS**, not canvas and not a flat fill.
- Zero tasks: empty aquarium, `0%` and the label `Задач не было`.
- Completion is `done / total` for tasks due up to the end of today, including overdue, excluding cancelled.
- Color bands: `1–33%` rose, `34–66%` sky, `67–99%` teal/emerald-400, `100%` emerald-600.
- "Финансы" = card + cash accounts only. Bank, savings, investment and credit are excluded.
- Average expense/income stay **per day** for the current month, as on the current dashboard.
- Capital = crypto equity from `dashboard/summary` (`equityUsd`), not finance accounts.
- USD equivalents use the USD NBRB/manual rate from `GET /finance/rates`; when it is unavailable, show BYN only and `—` for USD. A present rate is used even when the response is marked stale.
- "Финансы" reads account kinds from `GET /finance/accounts`; `finance/summary` is used only for the month income/expense totals and daily averages.

## Data sources and calculations

All amounts are decimal strings; use `Decimal` for conversions and only format at the end.

### Tasks and aquarium

`fetchTasks({ to: endOfTodayIso(), limit: 500 })` returns open and done tasks due up to the end of today. The aquarium and the task list share this query.

- Exclude `status === 'cancelled'`.
- The denominator must not grow with historical completed tasks. Include:
  - every **open** task due up to the end of today (including overdue);
  - every **done** task due today, or completed today (even if it was due earlier).
- Exclude done tasks from previous days that were also completed before today.
- `total` = that filtered set; `done` = its `status === 'done'` rows.
- `percent = total === 0 ? 0 : Math.round((done / total) * 100)`.
- If `total === 0`, render an empty tank with `0%` and `Задач не было`.
- The visible task list shows only `status === 'open'` from the same set, in API order; completed tasks leave the list but stay counted in the percentage.
- Toggling a task calls the existing `updateTask` mutation and invalidates `['tasks']` and `['dashboard-tasks']`.
- Opening a task keeps the existing `TaskDialog`.

### Capital and unrealized P&L

The sketch replaces the month P&L card with capital and unrealized rows. Use `fetchDashboardSummary`:

- Capital: `summary.equityUsd`; BYN = `equityUsd * usdRate`.
- Plus unrealized: `summary.positiveUnrealizedUsd`; BYN = value * rate.
- Minus unrealized: `summary.negativeUnrealizedUsd`; BYN = value * rate.
- If the rate is missing, show the USD value and `—` for BYN.

### Finance

Use three queries:

- `fetchFinanceSummary({ month: currentMonth, months: 1 })` for the month income/expense totals;
- `fetchFinanceAccounts()` for the account list (`GET /finance/accounts` returns the full account, including `kind` and `archivedAt`; `financeSummary.accounts` only has ids and balances and must not be used here);
- `fetchFinanceFxRates()` for the USD rate.

Calculations:

- `cashAccounts = accounts.filter(account => !account.archivedAt && (account.kind === 'card' || account.kind === 'cash'))`.
- `financeByn = sum(cashAccounts.balanceBase)` (already BYN; account balances are current, not month-scoped).
- `financeUsd = usdRate ? financeByn / usdRate : null`.
- Average expense/day = `summary.expenseBase / elapsedDays`; average income/day = `summary.incomeBase / elapsedDays`; show both in BYN and USD equivalent.
- If rates are unavailable, show BYN and `—` for USD. A present rate is used even when `stale: true`; staleness is surfaced in Settings, and suppressing a real rate would make the dashboard look broken.

### Notifications

`fetchNotifications(5)`, refetched at `notificationsPollSeconds`:

- Show the latest five, unread highlighted with the existing "новое" badge.
- Do **not** call `markAllNotificationsRead` or `clearNotifications`.
- A row with `href` opens that link; the card header links to `/notifications`.

### Notes

`fetchNotes({ limit: 5 })`, refetched at `dashboardPollSeconds * 6` (at least 60 s):

- Pinned notes first (API order), then the latest.
- Row shows title, a one-line text excerpt (plain text, no markdown rendering), and the updated date.
- Clicking a row or the header goes to `/notes`; no note drawer is added to the dashboard.

### Habits

`fetchHabits()`; active habits only:

- Row shows the habit name, the day count since `startedOn`, and the start date.
- Keep the existing add/edit/reset/archive actions and drawer.
- The archived view is not part of the new dashboard sketch; keep the current archive toggle? Decision: keep the "Архив" toggle in the habits card so existing functionality is not lost. It does not change the block's data.

## Aquarium component

`TaskAquarium` is presentational: `{ total, done, percent }`.

- A rounded glass tank: light zinc border, subtle inner highlight, faint background; dark theme uses the existing surface variables.
- Water fill height = `percent%`, anchored to the bottom.
- Surface is an SVG wave path, slightly wider than the tank, animated horizontally with a slow CSS transform (6–8 s linear infinite).
- A few small bubbles rise with long, staggered CSS animations.
- The fill color and glow use CSS variables set by the color band; the height and color transition smoothly (~600–700 ms).
- Centered content: `%` in the existing font-mono, plus `Выполнено X из Y` below it. At zero: `0%` and `Задач не было`.
- Accessibility: `role="progressbar"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={percent}`, `aria-label="Выполнение задач на сегодня"`; the visible text is not the only cue.
- `prefers-reduced-motion: reduce`: no wave transform, no bubbles, no height transition; the fill is static.
- The card is about 190–220 px tall and fills the left column width.

## Layout

Desktop (≥ 1280 px): three columns, `300px minmax(0, 1.15fr) minmax(0, 1fr)`, gap 16 px.

- Left column: `TaskAquarium`, `CapitalCard`, `FinanceCard`.
- Center column: `NotificationsCard`, `NotesCard` (fills the remaining height).
- Right column: `TasksCard`, `HabitsCard`.

Tablet (768–1279 px): two columns, `280px minmax(0, 1fr)`. Left column keeps the aquarium/capital/finance; right column stacks notifications, tasks, notes, habits.

Mobile (< 768 px): one column in this order: aquarium, capital, finance, notifications, tasks, notes, habits.

Cards use the existing `Card`/`CardTitle`/`CardDescription`; grouped metric rows use a new small presentational `MetricCard` rather than `StatCard` (the sketch shows one card with several labeled rows, not eight equal stat cards). The page header stays `Дашборд` with a short subtitle.

## Files

- `apps/web/src/features/dashboard/dashboard-page.tsx` — layout, queries, mutations, drawers.
- `apps/web/src/features/dashboard/task-aquarium.tsx` — new SVG/CSS aquarium.
- `apps/web/src/features/dashboard/dashboard-metrics.tsx` — capital and finance grouped cards.
- `apps/web/src/features/dashboard/dashboard-feed.tsx` — notifications and notes cards.
- `apps/web/src/features/dashboard/dashboard-utils.ts` — pure calculations (task progress, color band, card/cash sum, USD conversion, daily averages).
- `apps/web/src/features/dashboard/dashboard-utils.test.ts` — unit coverage.
- `apps/web/src/features/dashboard/task-aquarium.test.tsx` — static render/aria coverage.
- `apps/e2e/tests/dashboard-aquarium.spec.ts` — browser flow.
- `docs/decisions.md` — one entry for the dashboard redesign (no migration).

## Tests

- Unit: task progress with 0 tasks, partial, full, cancelled rows, and old completed tasks excluded from the denominator; color bands at 0/1/33/34/66/67/99/100; card+cash sum excludes bank/savings/investment/credit; USD conversion with and without a rate; daily average division by elapsed days.
- Static render: `TaskAquarium` at 0 shows `Задач не было`, at 50 shows `50%`, at 100 shows `100%`; `role="progressbar"` and `aria-valuenow`.
- Playwright: create two tasks due today via API, open `/dashboard`, assert empty aquarium `0%` and the `Задач не было` state before tasks exist? The tasks exist, so 0%; complete one via the task row, assert `50%`; complete the second, assert `100%` and the green state; assert the notifications and notes headings and the finance/capital labels. Use the existing setup/2FA helpers.
- Run `format:check`, `lint`, `typecheck`, `build`, the web unit tests and the focused Playwright spec. No DB migration.

## Risks and mitigations

- **Task count includes done and overdue:** one shared query; the list filters open, the aquarium counts all non-cancelled. Covered by unit tests.
- **Polling overwrites the optimistic toggle:** rely on the existing invalidation; the percentage is derived, so no separate state.
- **Missing FX rate:** render BYN and `—` for USD; never invent a rate.
- **Notifications auto-read:** the dashboard uses `fetchNotifications` only and never calls the mark-read mutation.
- **Dark theme and motion:** use existing CSS variables; test both themes visually; honor `prefers-reduced-motion`.
- **Animation cost:** one SVG wave and 3–4 CSS bubbles; no canvas or JS animation loop.
- **Large task lists:** limit 500, matching the API maximum; the visible list shows open tasks only.

## Rollback

Frontend-only change. Revert the PR; no schema, data or API rollback is needed. The previous dashboard remains the rollback state.
