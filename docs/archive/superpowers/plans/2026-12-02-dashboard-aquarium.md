> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Dashboard Aquarium Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/dashboard` as a three-column daily control center whose task-completion card is an aquarium with rising liquid, clear color bands, capital/finance summaries, notifications, today's tasks, notes and habits.

**Architecture:** Frontend-only. New pure dashboard utilities feed a presentational SVG/CSS `TaskAquarium`, grouped metric cards and feed cards; `dashboard-page.tsx` keeps the existing queries, task/habit mutations and drawers, and composes them in a responsive CSS grid. No API, schema, sandbox, robot, swap or ledger change.

**Tech Stack:** React 19, TanStack Query/Router, Tailwind 4, Decimal.js, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-dashboard-aquarium-design.md`

## Global Constraints

- No new API, database table, migration, contract change or backend aggregate.
- Reuse `dashboard/summary`, `finance/summary`, `finance/accounts`, `finance/rates`, `tasks`, `habits`, `notifications`, `notes`.
- Only `card` and `cash` finance accounts belong in the "Финансы" total; exclude `bank`, `savings`, `investment`, `credit` and archived accounts.
- Zero tasks: empty aquarium, `0%`, label `Задач не было`.
- Task denominator: open tasks due up to the end of today (including overdue) plus done tasks due today or completed today; exclude cancelled and older completed tasks.
- Color bands: `1–33%` rose, `34–66%` sky, `67–99%` teal, `100%` emerald; `0` is empty.
- USD equivalents use the USD rate from `GET /finance/rates`; a present rate is used even when `stale: true`; a missing rate shows `—`.
- Notifications are displayed but never marked read on the dashboard.
- Money stays decimal strings; use `Decimal` for calculations and format only at the end.
- UI copy is Russian; identifiers and comments are English.
- Respect `prefers-reduced-motion`; the aquarium exposes `role="progressbar"` with `aria-valuenow`.
- Use `npx pnpm@10.20.0`; `format:check`, `lint`, `typecheck`, `build`, unit tests and the focused Playwright spec must pass.

## Review Focus

1. **Zero tasks** — the dashboard must render an empty tank with `0%` and `Задач не было`, never `NaN%` or a full tank.
2. **Old completed tasks** — historical done tasks must not inflate today's denominator; only today's/overdue work counts.
3. **Finance scope** — savings, bank, investment and credit balances must never appear in `Финансы`; only card and cash.
4. **Missing/stale FX** — a missing rate must show BYN only and `—` for USD, never a fabricated conversion; a stale but present rate is still used.
5. **Notification read state** — opening the dashboard must not mark notifications read, and unread rows must stay highlighted.
6. **Motion and mobile** — reduced motion disables the wave/bubbles, and the one-column order must remain aquarium → capital → finance → notifications → tasks → notes → habits.

---

### Task 1: Dashboard calculations

**Files:**

- Create: `apps/web/src/features/dashboard/dashboard-utils.ts`
- Create: `apps/web/src/features/dashboard/dashboard-utils.test.ts`

**Interfaces:**

```ts
import type { FinanceAccountWithBalance, FinanceFxRate, Task, TaskStatus } from '@nexter/contracts';

export type TaskLike = Pick<Task, 'status' | 'dueAt' | 'completedAt'>;
export type AquariumBand = 'empty' | 'rose' | 'sky' | 'teal' | 'emerald';

export interface TaskProgress {
  total: number;
  done: number;
  percent: number;
}

export function startOfToday(now?: Date): Date;
export function endOfToday(now?: Date): Date;
export function endOfTodayIso(now?: Date): string;
export function isTaskInTodaySet(task: TaskLike, now?: Date): boolean;
export function taskProgress(tasks: TaskLike[], now?: Date): TaskProgress;
export function openTasksForToday(tasks: Task[], now?: Date): Task[];
export function aquariumBand(percent: number): AquariumBand;
export function sumCardCashByn(accounts: FinanceAccountWithBalance[]): string;
export function findUsdRate(rates: FinanceFxRate[] | null | undefined): string | null;
export function usdToByn(value: string, rate: string | null): string | null;
export function bynToUsd(value: string, rate: string | null): string | null;
export function averagePerDay(totalBase: string, elapsedDays: number): string;
export function noteExcerpt(body: string, maxLength?: number): string;
```

- `isTaskInTodaySet` returns false for `cancelled`; for `open`, requires a non-null `dueAt` at or before the end of today; for `done`, returns true when `dueAt` is today **or** `completedAt` is today, and false for an older done task.
- `taskProgress` filters with `isTaskInTodaySet`, counts `done`, and uses `Math.round(done / total * 100)` with `0` for an empty set.
- `openTasksForToday` returns the filtered open rows in their input order.
- `aquariumBand`: `percent <= 0` → `empty`; `<= 33` → `rose`; `<= 66` → `sky`; `<= 99` → `teal`; otherwise `emerald`.
- `sumCardCashByn` filters `!account.archivedAt && (account.kind === 'card' || account.kind === 'cash')`, sums `balanceBase` with `Decimal`, and returns a 2-decimal string (`'0.00'` for no accounts).
- `findUsdRate` returns the `USD` rate or `null`.
- `usdToByn` and `bynToUsd` return `null` for a missing/non-positive rate; otherwise 2-decimal strings using `Decimal`.
- `averagePerDay` divides by `Math.max(1, elapsedDays)` and returns 2 decimals.
- `noteExcerpt` collapses whitespace, trims, returns the body up to `maxLength` (default 120) with `…` when truncated.

- [ ] **Step 1: Write the failing tests**

Cover at least:

- `taskProgress([])` → `{ total: 0, done: 0, percent: 0 }`.
- Two tasks due today, one done → `50`.
- Three tasks due today, one done → `33`; two done → `67`.
- An overdue open task is included; an old done task (due yesterday, completed yesterday) is excluded.
- A done task due today but completed yesterday is included; a done task due yesterday but completed today is included.
- A cancelled task is excluded.
- `aquariumBand` at `0, 1, 33, 34, 66, 67, 99, 100`.
- `sumCardCashByn` with card `100.00`, cash `50.00`, savings `900.00`, credit `-20.00`, archived card `500.00` → `150.00`.
- `findUsdRate` with a USD rate; `usdToByn('10.00', '3.0000')` → `30.00`; `bynToUsd('30.00', '3.0000')` → `10.00`; missing rate → `null`.
- `averagePerDay('300.00', 10)` → `30.00`; `averagePerDay('300.00', 0)` → `300.00`.
- `noteExcerpt('  Hello\n\nworld  ')` → `Hello world`; a long body ends with `…`.

Use local `new Date(2026, 11, 2, 12)` fixtures so the test does not depend on UTC.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard/dashboard-utils.test.ts`
Expected: FAIL because `dashboard-utils.ts` does not exist.

- [ ] **Step 3: Implement `dashboard-utils.ts`**

Use `Decimal` from `decimal.js` for every money operation. Keep the helpers pure and free of React imports.

- [ ] **Step 4: Run the test to verify it passes**

Run the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/dashboard/dashboard-utils.ts apps/web/src/features/dashboard/dashboard-utils.test.ts
git commit -m "feat(web): add dashboard calculations"
```

---

### Task 2: Task aquarium

**Files:**

- Create: `apps/web/src/features/dashboard/task-aquarium.tsx`
- Create: `apps/web/src/features/dashboard/task-aquarium.test.tsx`
- Modify: `apps/web/src/styles.css`

**Interfaces:**

- Consumes: `AquariumBand`, `aquariumBand` from Task 1.
- Produces: `TaskAquarium({ total, done, percent, className }: { total: number; done: number; percent: number; className?: string })`.

Requirements:

- Render a `Card` with a tank about 200–220 px tall, rounded, clipped; the fill height is `percent%` anchored to the bottom.
- Use inline CSS variables for the band colors and a CSS class for the wave. Suggested palette:
  - rose water `#fda4af`, deep `#fb7185`;
  - sky water `#7dd3fc`, deep `#38bdf8`;
  - teal water `#5eead4`, deep `#2dd4bf`;
  - emerald water `#34d399`, deep `#10b981`;
  - empty: transparent water, faint rose bottom tint.
- The wave is an SVG path with `preserveAspectRatio="none"`, width `200%`, animated by a CSS class; 3 small bubbles use staggered CSS animations.
- Add `.aquarium-wave` / `@keyframes aquarium-wave` and `.aquarium-bubble` / `@keyframes aquarium-bubble` to `styles.css`. Under `@media (prefers-reduced-motion: reduce)`, disable both animations and the height transition.
- Centered content: `{percent}%` and `{total === 0 ? 'Задач не было' : `Выполнено ${done} из ${total}`}`. Place the text on a translucent white pill so it stays readable on every band.
- The tank wrapper has `role="progressbar"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={percent}`, `aria-label="Выполнение задач на сегодня"`, and `data-band={band}` for stable test/theme hooks.
- At `percent === 0`, the water layer is hidden or height `0`; the empty tint remains.

- [ ] **Step 1: Write the failing test**

`task-aquarium.test.tsx` uses `renderToStaticMarkup`:

- `total={0} done={0} percent={0}` contains `Задач не было`, `0%`, `aria-valuenow="0"` and `role="progressbar"`.
- `total={2} done={1} percent={50}` contains `50%` and `Выполнено 1 из 2`.
- `total={2} done={2} percent={100}` contains `100%` and `Выполнено 2 из 2`.
- `data-band="emerald"` appears for 100; `data-band="empty"` for 0.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard/task-aquarium.test.tsx`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the component and CSS**

Keep the wave decorative (`aria-hidden="true"`); the visible percentage and the progressbar role carry the meaning. Do not use canvas or a JS animation loop.

- [ ] **Step 4: Run the test to verify it passes**

Run the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/dashboard/task-aquarium.tsx apps/web/src/features/dashboard/task-aquarium.test.tsx apps/web/src/styles.css
git commit -m "feat(web): add the task aquarium"
```

---

### Task 3: Metric and feed cards

**Files:**

- Create: `apps/web/src/features/dashboard/dashboard-metrics.tsx`
- Create: `apps/web/src/features/dashboard/dashboard-feed.tsx`
- Create: `apps/web/src/features/dashboard/dashboard-cards.test.tsx`

**Interfaces:**

- Consumes: `sumCardCashByn`, `usdToByn`, `bynToUsd`, `averagePerDay`, `noteExcerpt`.
- Produces:
  - `CapitalCard({ equityUsd, positiveUnrealizedUsd, negativeUnrealizedUsd, usdRate, loading?, error?, onRetry? })`.
  - `FinanceCard({ accounts, incomeBase, expenseBase, elapsedDays, usdRate, loading?, error?, onRetry? })`.
  - `NotificationsCard({ notifications, unreadCount, loading?, error?, onRetry })`.
  - `NotesCard({ notes, loading?, error?, onRetry })`.

Requirements:

- `CapitalCard` is one `Card` with three rows: `Капитал`, `Плюс в нереализованном`, `Минус в нереализованном`. Each row shows the USD value from `formatUsd` and the BYN equivalent from `usdToByn` (or `—`).
- `FinanceCard` is one `Card` with three rows: `Финансы`, `Средний расход`, `Средний доход`. `Финансы` uses `sumCardCashByn(accounts)`; the averages use `averagePerDay(incomeBase|expenseBase, elapsedDays)`. Show BYN via `formatByn` and USD via `bynToUsd` (or `—`). Add a small caption `Карта и наличные` to `Финансы`.
- `NotificationsCard` shows up to five rows with title, body head, relative time, and a `новое` badge for `readAt === null`; the header shows `N новых` when `unreadCount > 0`, a row with `href` is a link to that href, and the header links to `/notifications` with `Все уведомления`. Empty state: `Уведомлений нет`.
- `NotesCard` shows up to five rows with title, `noteExcerpt(body)`, and `formatDate(updatedAt)`; a row links to `/notes`, and the header links to `/notes` with `Все заметки`. Empty state: `Заметок нет`.
- Every card accepts a compact `error` string; when `onRetry` is provided, render a small retry button. Do not blank the rest of the dashboard.
- Use `Card`, `CardTitle`, `CardDescription`, `Badge`, `Button`, `Link` and existing formatting helpers; no new dependency.
- If `renderToStaticMarkup` of `Link` needs a router context, mock `@tanstack/react-router` in the test so `Link` renders an `<a>`; keep the production `Link` component.

- [ ] **Step 1: Write the failing test**

`dashboard-cards.test.tsx` with `renderToStaticMarkup`:

- `FinanceCard` with a card `100.00 BYN`, cash `50.00 BYN`, savings `900.00 BYN`, credit `-20.00 BYN`, archived card `500.00 BYN`, `usdRate="3.0000"` contains `150,00` and `50,00`, and does **not** contain `1 050`/`1,050`, `900,00` or `-20,00`.
- `CapitalCard` shows the USD capital and its BYN equivalent.
- `NotificationsCard` renders `новое` for an unread row, not for a read row, and the `Все уведомления` link.
- `NotesCard` shows a note title and a collapsed excerpt, and `Все заметки`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard/dashboard-cards.test.tsx`
Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement the components**

Keep them presentational; no `useQuery` inside. Format money only in the view layer.

- [ ] **Step 4: Run the test to verify it passes**

Run the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/dashboard/dashboard-metrics.tsx apps/web/src/features/dashboard/dashboard-feed.tsx apps/web/src/features/dashboard/dashboard-cards.test.tsx
git commit -m "feat(web): add dashboard metric and feed cards"
```

---

### Task 4: Dashboard page layout and wiring

**Files:**

- Modify: `apps/web/src/features/dashboard/dashboard-page.tsx`

**Interfaces:**

- Consumes: `TaskAquarium`, `CapitalCard`, `FinanceCard`, `NotificationsCard`, `NotesCard`, all Task 1 helpers.
- Produces: the `/dashboard` page.

Requirements:

- Queries (all owner-scoped, existing functions):
  - `fetchDashboardSummary` at `dashboardPollSeconds`;
  - `fetchFinanceSummary({ month: currentMonthKey(), months: 1 })`, `fetchFinanceAccounts`, `fetchFinanceFxRates` at `dashboardPollSeconds * 6`;
  - `fetchTasks({ to: endOfTodayIso(), limit: 500 })` at `dashboardPollSeconds * 3`;
  - `fetchHabits()` at `dashboardPollSeconds * 6`;
  - `fetchNotifications(5)` at `notificationsPollSeconds`;
  - `fetchNotes({ limit: 5 })` at `Math.max(60_000, dashboardPollSeconds * 6)`.
- Remove the old `fetchDashboardPnl` query and the `StatCard` grid; the sketch replaces the month P&L card.
- Derive `taskRows`, `progress = taskProgress(taskRows)`, `openTasks = openTasksForToday(taskRows)`, `usdRate = findUsdRate(fx.data?.rates)`, and `cashAccounts = accounts.data?.accounts ?? []`.
- Keep the existing task toggle mutation, task dialog, habit create/edit/reset/archive mutations, habit drawer and confirm dialog; keep `invalidateTasks` and `invalidateHabits`. The task list uses `openTasks`.
- Layout: desktop three columns (`300px minmax(0,1.15fr) minmax(0,1fr)`), left stack `TaskAquarium`/`CapitalCard`/`FinanceCard`, center `NotificationsCard`/`NotesCard`, right tasks card/habits card. Tablet two columns (left metrics + right stacked feeds/tasks/habits). Mobile one column with the order from the spec.
- Page header stays `Дашборд` with a short subtitle such as `Задачи, крипта, деньги и заметки на сегодня.`
- Task card title `Задачи на сегодня`, description `Открытые задачи со сроком до конца сегодняшнего дня, включая просроченные.`; habit card title `Привычки`.
- Per-card loading/error states: pass `loading`/`error` to the cards; the page must not blank all blocks when one query fails. Keep a retry action on each failed card.
- Preserve the existing task/habit dialogs and controls; do not change their behavior.

- [ ] **Step 1: Rewrite the page and wire the queries**

Use the existing imports for mutations and formatting; delete the unused `fetchDashboardPnl` and `StatCard` imports. Keep the page readable by extracting the task card and habit card into local components in the same file only if needed; do not create a second state owner.

- [ ] **Step 2: Run web typecheck and unit tests**

```bash
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard
```

Expected: PASS.

- [ ] **Step 3: Run a production build**

`npx pnpm@10.20.0 --filter @nexter/web build`
Expected: success.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/features/dashboard/dashboard-page.tsx
git commit -m "feat(web): rebuild the dashboard layout"
```

---

### Task 5: Browser test, docs and full verification

**Files:**

- Create: `apps/e2e/tests/dashboard-aquarium.spec.ts`
- Modify: `docs/decisions.md`

**Interfaces:**

- Consumes: the `/dashboard` page and the existing task API.

Requirements:

- Playwright spec follows the auth/2FA setup in `apps/e2e/tests/bots.spec.ts`; skip unless `NEXTER_TEST_DB === '1'`; truncate auth tables in `beforeAll`.
- Create two tasks due today via `POST /api/v1/tasks` with the CSRF cookie and a due time today at 23:00 local (23:00 is still "today" if the test runs late; it may be overdue but open tasks remain in today's set). Reload `/dashboard`.
- Assert `role="progressbar"` with `aria-valuenow="0"`, `0%` and `Выполнено 0 из 2`; click `Завершить задачу` on the first task row, wait for `50%` and `aria-valuenow="50"`; click the remaining task, assert `100%`, `aria-valuenow="100"` and `Выполнено 2 из 2`.
- Assert the headings `Уведомления`, `Задачи на сегодня`, `Заметки`, `Привычки`, `Капитал`, `Финансы`.
- Assert the `Все уведомления`/`Все заметки` links exist.
- Add a mobile viewport check (`page.setViewportSize({ width: 390, height: 844 })`) and assert the aquarium is visible and the page has no horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
- Add one `docs/decisions.md` entry: `Dashboard aquarium (2026-12-02, no migration; frontend-only, deployment pending).` Mention the three-column layout, task percentage/color bands, card+cash-only finance, notifications not marked read, notes list, and the existing APIs reused. No ADR.

- [ ] **Step 1: Write the Playwright spec against the completed dashboard**

Use the existing setup helpers and API request pattern. The page is already implemented in Task 4; this spec is the integration gate.

- [ ] **Step 2: Prepare a disposable PostgreSQL 18 on port 55540 and run the focused spec**

```bash
PG_BIN="/c/Program Files/PostgreSQL/18/bin"
DATA="/c/Users/user/AppData/Local/Temp/opencode/nexter-dashboard-pg"
PORT=55540
rm -rf "$DATA"; mkdir -p "$DATA"
"$PG_BIN/initdb.exe" -D "$DATA" -A trust -U postgres --no-locale --encoding=UTF8
"$PG_BIN/pg_ctl.exe" -D "$DATA" -l "$DATA/postgres.log" -o "-p $PORT -c listen_addresses=127.0.0.1" start
"$PG_BIN/createdb.exe" -h 127.0.0.1 -p $PORT -U postgres nexter_test
export DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/nexter_test"
npx pnpm@10.20.0 db:migrate
APP_DB_USER=nexter_app APP_DB_PASSWORD=ci-app-password-0123456789 npx pnpm@10.20.0 db:provision-app
npx pnpm@10.20.0 build
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/nexter_test" npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/dashboard-aquarium.spec.ts
```

Expected: PASS.

- [ ] **Step 3: Run the full checks with the same test database**

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/nexter_test" npx pnpm@10.20.0 test
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 --filter @nexter/contracts build
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 build
```

Expected: all pass. Any branch-caused failure is fixed; unrelated environmental failures are reported with evidence, not hidden.

- [ ] **Step 4: Commit**

```bash
git add apps/e2e/tests/dashboard-aquarium.spec.ts docs/decisions.md
git commit -m "test: cover the dashboard aquarium and document it"
```

- [ ] **Step 5: Open the PR (controller after review)**

Do not push/merge/deploy from the implementation tasks. The controller runs the final review, rebases on `main`, opens the PR and asks for owner approval. Frontend-only; no schema or deploy migration.

---

## Self-Review

- **Spec coverage:** layout, aquarium, task denominator, capital/finance, notifications, notes, habits, responsive order, reduced motion, tests and docs each have a task.
- **Step scan:** each task has failing tests, a failing run, exact interfaces/values, a passing run and a commit. Task 4 is the only integration task and has typecheck/build gates.
- **Type consistency:** `TaskLike`, `TaskProgress`, `AquariumBand`, `CapitalCard`, `FinanceCard`, `NotificationsCard`, `NotesCard` and `TaskAquarium` signatures match across tasks; `endOfTodayIso`, `findUsdRate`, `sumCardCashByn` and `averagePerDay` are consumed exactly as declared in Task 1.
- **Review Focus:** zero tasks, old done tasks, card/cash filtering, missing/stale FX, notification read state and mobile/reduced motion each have a test in the owning task.
- **Proportion:** the plan pins interfaces, values and test assertions; component bodies are left to the implementer.
