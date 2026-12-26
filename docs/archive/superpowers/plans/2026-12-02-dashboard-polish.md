> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Dashboard Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine the shipped aquarium dashboard into a compact, modern control center: no explanatory copy, green block icons, shared notification styling with per-type icons and clear, clickable notes in the edit drawer, five-row limits, and tighter redesigned aquarium/capital/finance cards.

**Architecture:** Frontend-only refinement of the existing dashboard. Extract a shared `NotificationRow`/`notificationVisual` used by both the notifications page and dashboard, add a small green `DashboardSectionTitle`, redesign the three left-column cards, and replace the row-stretched grid with tight flex columns plus mobile order classes. No API, schema, sandbox, robot, swap or ledger change.

**Tech Stack:** React 19, TanStack Query/Router, Tailwind 4, Decimal.js, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-dashboard-polish-design.md`

## Global Constraints

- Frontend-only: no API, database, migration, contract, sandbox, robot, swap or ledger change.
- Reuse existing endpoints and the existing `NoteDrawer`; no new dependency.
- Notifications remain read-only on the dashboard (no mark-read mutation); `Очистить` is the only dashboard notification mutation and uses the existing clear API + confirmation.
- Limits: notifications 5, tasks 5, notes 4; notes stay pinned-first from the API.
- Task aquarium still counts all today tasks; only the visible task list is capped at 5.
- Finance remains card+cash only; missing USD rate shows `—`.
- UI copy Russian; identifiers/comments English.
- Keep `role="progressbar"`, `aria-valuenow`, `data-band`, reduced motion.
- Use `npx pnpm@10.20.0`; `format:check`, `lint`, `typecheck`, `build`, web tests and focused Playwright must pass.

## Review Focus

1. **Notification read/clear semantics** — opening the dashboard must not mark notifications read; clear must confirm and clear through the existing API.
2. **Note editing** — clicking a dashboard note opens the shared `NoteDrawer` in edit mode; saving invalidates the dashboard notes query.
3. **Limits vs counts** — notifications/tasks/notes display limits must not change the aquarium denominator or unread count.
4. **Layout** — the left column must be tight (no stretched aquarium gap), and mobile order must be aquarium → capital → finance → notifications → tasks → notes → habits.
5. **Notification icons** — every known type maps to a distinct icon/tone; unknown types fall back safely without breaking the row.

---

### Task 1: Shared notification presentation

**Files:**

- Create: `apps/web/src/features/notifications/notification-row.tsx`
- Create: `apps/web/src/features/notifications/notification-row.test.tsx`
- Modify: `apps/web/src/features/notifications/notifications-page.tsx`

**Interfaces:**

- Produces:
  - `notificationVisual(type: string): { icon: ReactNode; tileClass: string; iconName: string }`.
  - `NotificationRow({ notification, compact }: { notification: Notification; compact?: boolean })`.
- `compact` reduces padding and icon tile from 10 to 9; content stays the same.
- Row shows: icon tile, title, `новое` badge when `readAt === null`, relative time, body head, `Открыть` link when `href`; unread rows keep the emerald surface.
- Icon mapping (`data-icon` attribute for tests):
  - `bot_trade_closed`, `bot_positions_closed` → `robot` (`NavIcon name="testing"`, emerald tile);
  - `trade_closed` → `trade` (`NavIcon name="portfolio"`, sky tile);
  - `bot_stopped` → `robot-off` (custom robot + red ban SVG, rose tile);
  - `viber_test`, `system`, `technical`, `long_operation` → `gear` (`NavIcon name="settings"`, amber/zinc tile);
  - everything else → `bell` (`NavIcon name="notifications"`, sky tile).
- Use `closedTradePnl`/`pnlTone` for the body as the notifications page does today.
- The notifications page replaces its inline row markup with `<NotificationRow notification={notification} />`; keep its auto-read effect and clear action.

- [ ] **Step 1: Write failing tests**

`notification-row.test.tsx` with `renderToStaticMarkup`:

- each type maps to the expected `data-icon` (`robot`, `trade`, `robot-off`, `gear`, `bell`);
- unread shows `новое`, read does not;
- a row with `href` contains that href;
- body P&L text is rendered with the existing tone class;
- compact mode is accepted.

- [ ] **Step 2: Run to verify failure**

`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/notifications/notification-row.test.tsx`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the shared row and refactor the notifications page**

Keep the main page's design and behavior; only move the presentation.

- [ ] **Step 4: Run to verify pass**

Same focused command plus `npx pnpm@10.20.0 --filter @nexter/web typecheck`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/notifications/notification-row.tsx apps/web/src/features/notifications/notification-row.test.tsx apps/web/src/features/notifications/notifications-page.tsx
git commit -m "feat(web): share notification rows and icons"
```

---

### Task 2: Dashboard feed cards

**Files:**

- Create: `apps/web/src/features/dashboard/dashboard-section-title.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-feed.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-cards.test.tsx`

**Interfaces:**

- Produces `DashboardSectionTitle({ icon, title, actions }: { icon: NavIconName; title: string; actions?: ReactNode })`: green icon tile + `CardTitle` + optional actions.
- `NotificationsCard` props gain `onClear: () => void`, `clearing?: boolean`; header shows a red `Очистить` button and `Все уведомления` link. Keep `onRetry`.
- `NotesCard` props gain `onOpen: (note: Note) => void`; rows are buttons, no excerpt; each shows title + `Последнее редактирование` + `formatDateTime(updatedAt)`; limit 4.
- `NotificationsCard` uses `<NotificationRow notification compact />`; limit 5.
- Use `DashboardSectionTitle` for both headers with `notifications`/`notes` icons.

- [ ] **Step 1: Write failing tests**

Update `dashboard-cards.test.tsx`:

- notifications render at most 5 rows from 6 inputs;
- the red `Очистить` button exists and `Все уведомления` link remains;
- notes render at most 4 rows from 5 inputs;
- a note row contains `Последнее редактирование` and the formatted updated date, and does **not** contain the body excerpt;
- the notes row is a `button` (click target), not a link;
- section icon titles render (at least the icon marker).

- [ ] **Step 2: Run to verify failure**

`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard/dashboard-cards.test.tsx`
Expected: FAIL for the new props/limits/copy.

- [ ] **Step 3: Implement the cards**

Keep `ErrorRow`, loading and empty states. The notifications clear button is presentational; the page owns the mutation.

- [ ] **Step 4: Run to verify pass**

Same focused command + web typecheck. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/dashboard/dashboard-section-title.tsx apps/web/src/features/dashboard/dashboard-feed.tsx apps/web/src/features/dashboard/dashboard-cards.test.tsx
git commit -m "feat(web): polish dashboard feed cards"
```

---

### Task 3: Aquarium and metric cards

**Files:**

- Modify: `apps/web/src/features/dashboard/task-aquarium.tsx`
- Modify: `apps/web/src/features/dashboard/task-aquarium.test.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-metrics.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-cards.test.tsx`

**Interfaces:**

- Consumes `DashboardSectionTitle` from Task 2.
- `TaskAquarium` keeps `{ total, done, percent, className? }`, `role="progressbar"`, `aria-valuenow`, `data-band`.
- New aquarium layout: green `dashboard` section header with `Задачи`, right `done/total`; large `percent%`; `Выполнено X из Y` or `Задач не было`; 120–140 px tank below. No text overlay inside the tank.
- `CapitalCard`: green `portfolio` header; large USD equity; BYN beneath; two mini-tiles plus/minus with USD + BYN.
- `FinanceCard`: green `finance` header + `Карта и наличные`; large BYN balance + USD; two mini-tiles average expense/income with BYN + USD.
- Missing rate still renders `—`; card+cash filter unchanged.

- [ ] **Step 1: Write failing tests**

- `TaskAquarium` 0/50/100 still contains `0%`/`50%`/`100%`, `Задач не было`/`Выполнено ...`, `data-band`, aria.
- `CapitalCard` static render contains the large USD value, BYN equivalent and the plus/minus mini-tile labels.
- `FinanceCard` static render still contains only card+cash total, averages and `—` when `usdRate={null}`.

- [ ] **Step 2: Run to verify failure**

`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard/task-aquarium.test.tsx src/features/dashboard/dashboard-cards.test.tsx`
Expected: FAIL for the new structure/copy.

- [ ] **Step 3: Implement the redesigned cards**

Keep the existing SVG wave/bubbles and reduced-motion CSS. No new dependency.

- [ ] **Step 4: Run to verify pass**

Same focused command + web typecheck/build. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/dashboard/task-aquarium.tsx apps/web/src/features/dashboard/task-aquarium.test.tsx apps/web/src/features/dashboard/dashboard-metrics.tsx apps/web/src/features/dashboard/dashboard-cards.test.tsx
git commit -m "feat(web): redesign dashboard aquarium and metrics"
```

---

### Task 4: Dashboard page wiring

**Files:**

- Modify: `apps/web/src/features/dashboard/dashboard-page.tsx`

**Interfaces:**

- Consumes: shared cards, `NoteDrawer`, `clearNotifications`, `useConfirm`.
- Produces the polished `/dashboard`.

Requirements:

- `PageHeader title="Дашборд"` with no subtitle.
- Layout: grid with three column wrappers; left wrapper `flex flex-col gap-4` (no stretched rows). On mobile wrappers use `contents` + order classes: aquarium 1, capital 2, finance 3, notifications 4, tasks 5, notes 6, habits 7. On `md` use two columns; on `xl` three columns.
- Fetch notes with `limit: 4`; notifications remain `fetchNotifications(5)`.
- Tasks card: `DashboardSectionTitle icon="tasks" title="Задачи на сегодня"` + `Все задачи` link on the right; no description; `openTasks.slice(0, 5)`; keep toggle/dialog/delete.
- Habits card: `DashboardSectionTitle icon="security" title="Привычки"` + archive/add actions; no description; keep all habit actions.
- Feed/title icons: aquarium `dashboard`, capital `portfolio`, finance `finance`, notifications `notifications`, notes `notes`.
- Notes state: `noteDrawer: Note | null`; `NotesCard onOpen={setNoteDrawer}`; render `<NoteDrawer note={noteDrawer} startInEdit onClose={...} onSaved={() => invalidate notes} onDeleted={...} />`.
- Notifications clear: `useConfirm` + `useMutation(clearNotifications)`; on success set `['dashboard-notifications']` to `{ data: [], unreadCount: 0 }` and invalidate `['notifications']`/`['notifications-unread-count']`; pass `onClear`/`clearing` to the card.
- Do **not** add a mark-read mutation.
- Remove task/notes/habit description copy and old row-start stretching.

- [ ] **Step 1: Rewrite the page wiring/layout**

Keep the existing query keys, poll intervals, task/habit mutations and dialogs.

- [ ] **Step 2: Run web typecheck, dashboard tests, build**

```bash
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/dashboard src/features/notifications
npx pnpm@10.20.0 --filter @nexter/web build
```

Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/features/dashboard/dashboard-page.tsx
git commit -m "feat(web): wire the polished dashboard"
```

---

### Task 5: Browser tests, docs and full verification

**Files:**

- Modify: `apps/e2e/tests/dashboard-aquarium.spec.ts`
- Modify: `apps/e2e/tests/phase5.spec.ts` only if a dashboard assertion breaks
- Modify: `docs/decisions.md`

Requirements:

- Dashboard spec: no subtitle under `Дашборд` (`getByText('Задачи, крипта, деньги и заметки на сегодня.')` has count 0); aquarium header `Задачи`/`percent%`/`Выполнено X из Y`; notifications `Очистить` button; `Все задачи` is scoped to the tasks block header; task list shows at most 5 rows; mobile order/overflow still passes.
- Create 6 tasks due today via the API; complete 3 → `50%`, then the remaining 3 → `100%`; assert the task card renders at most 5 rows.
- Create one note via `POST /api/v1/notes` (`{ title: 'Dashboard note', body: '...' }`), click its dashboard row, assert the shared `NoteDrawer` opens in edit mode (the title input contains `Dashboard note`), then close it.
- Keep the 0→50→100 flow and note/limit assertions real; do not weaken.
- Add a `docs/decisions.md` entry `Dashboard polish (2026-12-02, no migration; frontend-only, deployment pending).` covering the compact layout, shared notification icons/clear, clickable note editor, limits and redesign.
- Run full `test`, `format:check`, `lint`, `typecheck`, `build`, and all Playwright specs on a disposable PostgreSQL 18.

- [ ] **Step 1: Update the Playwright spec and docs**

- [ ] **Step 2: Start a disposable PostgreSQL 18 on port 55543, migrate, provision**

```bash
PG_BIN="/c/Program Files/PostgreSQL/18/bin"
DATA="/c/Users/user/AppData/Local/Temp/opencode/nexter-dashboard-polish-pg"
PORT=55543
rm -rf "$DATA"; mkdir -p "$DATA"
"$PG_BIN/initdb.exe" -D "$DATA" -A trust -U postgres --no-locale --encoding=UTF8
"$PG_BIN/pg_ctl.exe" -D "$DATA" -l "$DATA/postgres.log" -o "-p $PORT -c listen_addresses=127.0.0.1" start
"$PG_BIN/createdb.exe" -h 127.0.0.1 -p $PORT -U postgres nexter_test
export DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/nexter_test"
npx pnpm@10.20.0 db:migrate
APP_DB_USER=nexter_app APP_DB_PASSWORD=ci-app-password-0123456789 npx pnpm@10.20.0 db:provision-app
```

- [ ] **Step 3: Run full checks**

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/nexter_test" npx pnpm@10.20.0 test
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 --filter @nexter/contracts build
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 build
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/nexter_test" npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test
```

Expected: all pass; stop the cluster and remove the data dir after.

- [ ] **Step 4: Commit**

```bash
git add apps/e2e/tests/dashboard-aquarium.spec.ts apps/e2e/tests/phase5.spec.ts docs/decisions.md
git commit -m "test: cover the polished dashboard and document it"
```

- [ ] **Step 5: Open the PR (controller after review)**

Do not push/merge/deploy from implementation tasks.

---

## Self-Review

- **Spec coverage:** each of the seven owner points has a task: subtitle removal, block icons, notification design/clear/icons, task link/limits, clickable notes, icon/title copy, aquarium/metrics/layout, habit copy.
- **Step scan:** each task has a failing test (or explicit typecheck/build gate), implementation, passing run and commit. Task 4 is the only wiring task.
- **Type consistency:** `NotificationRow`/`notificationVisual`, `DashboardSectionTitle`, `NotificationsCard` `onClear/clearing`, `NotesCard` `onOpen`, `TaskAquarium` and `NoteDrawer` props match across tasks.
- **Review Focus:** notification read/clear, note edit invalidation, limits vs counts, tight layout/mobile order, icon mapping each have a test or explicit check.
- **Proportion:** interfaces and exact values are pinned; bodies are left to the implementer.
