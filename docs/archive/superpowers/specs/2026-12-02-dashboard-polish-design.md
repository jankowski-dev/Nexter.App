> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Dashboard polish — design

Status: approved in conversation on 2026-12-02 (owner answered the only open placement question).
Scope: `/dashboard` frontend only; no API, schema, sandbox, robot, swap or ledger change.

## Intent

The first aquarium dashboard shipped but is visually unfinished. The owner wants a compact, modern control center: no explanatory copy, clear block icons, shared notification styling, clickable notes, five-row limits, and metric cards that actually look designed. The layout must stop stretching the left column to the height of the taller feed cards.

## Goals

- Remove the page subtitle and the task/habit/notes descriptions.
- Add the main-menu icon in green beside every block title.
- Make the dashboard notifications look like the main notifications page, with per-type icons and a red `Очистить` action.
- Put `Все задачи` in the tasks block header, at the same visual position as `Все уведомления` in the notifications block.
- Limit notifications and tasks to 5 rows; notes to 4, pinned first.
- Open an existing note in the shared `NoteDrawer` in edit mode.
- Redesign `TaskAquarium`, `CapitalCard`, `FinanceCard` into modern, compact cards with prominent values.
- Remove the large vertical gap between the left-column cards.

## Non-goals

- No backend/API/contract/migration change.
- No new chart or animation library.
- No change to task, note, notification, finance or habit semantics.
- No new global navigation item or icon system.

## Approaches

- **A (chosen): refine the existing dashboard components and extract one shared notification row.** It keeps the current API layer, design tokens and tests, and fixes the visual problems without a rewrite.
- **B: build a new dashboard component set from scratch.** More freedom, but duplicates working logic and risks the same visual issues; rejected.
- **C: add a backend dashboard aggregate.** Unnecessary; the eight existing queries already cover the page; rejected.

## Design

### Page and layout

- `PageHeader title="Дашборд"` with no subtitle.
- A single grid with three column wrappers:
  - left: aquarium, capital, finance, tightly stacked with `flex flex-col gap-4`;
  - center: notifications, notes;
  - right: tasks, habits.
- On tablet the wrappers become two columns; on mobile `display: contents` wrappers plus explicit order classes produce: aquarium → capital → finance → notifications → tasks → notes → habits.
- Remove the current per-card `xl:row-start-*` stretching, which is what creates the empty space under the aquarium.

### Block titles

A small `DashboardSectionTitle` component renders a green icon tile and `CardTitle`:

- aquarium `dashboard`;
- capital `portfolio`;
- finance `finance`;
- notifications `notifications`;
- tasks `tasks`;
- notes `notes`;
- habits `security`.

### Notifications

- Extract `NotificationRow` and `notificationVisual` from the notifications page into `features/notifications/notification-row.tsx`; the main page and the dashboard use the same row.
- The row keeps the main-page look: Card-like border/surface, icon tile, title, `новое` badge, time, body head, `Открыть` link. The main page keeps its absolute date/time; the compact dashboard variant shows relative time with the absolute value in the hover title. Unread rows use the existing emerald surface.
- Icons by `notification.type`:
  - `bot_trade_closed`, `bot_positions_closed` → robot (`testing`), emerald;
  - `trade_closed` → portfolio, sky;
  - `bot_stopped` → custom robot-off icon (robot + red ban), rose;
  - `viber_test`, `system`, `technical` and unknown technical types → settings gear, zinc/amber;
  - fallback → notifications bell, sky.
- Dashboard header: red `Очистить` (confirm dialog, existing clear API, updates the dashboard query cache) and `Все уведомления`.
- Limit 5; the unread count badge stays.

### Tasks

- Header: `Задачи на сегодня` + `Все задачи` link on the right, same position as `Все уведомления`.
- No description.
- Show first 5 open tasks from the existing today query; the aquarium still counts all.
- Keep `TaskCompactRow`, toggle, dialog and delete.

### Notes

- Header: `Заметки` + `Все заметки`.
- Limit 4, API order is pinned-first.
- Each row is a button: title, `Последнее редактирование` and `formatDateTime(updatedAt)`; no excerpt or description.
- Clicking opens the shared `NoteDrawer` with `startInEdit`; on save invalidate notes, on close clear the state.

### Habits

- Header: `Привычки` + archive/add actions; no description.
- Keep existing day counts, reset/edit/archive/restore and drawer.

### Aquarium, capital, finance

- `TaskAquarium`: compact card with header (`dashboard` icon + `Задачи` + `done/total`), large `percent%`, `Выполнено X из Y` / `Задач не было`, then a 120–140 px tank with the existing SVG wave and bubbles. Keep `role="progressbar"`, `aria-valuenow`, `data-band`, reduced motion.
- `CapitalCard`: header with icon; large equity in USD, BYN beneath; two colored mini-tiles for plus/minus unrealized (emerald/rose) with USD + BYN. No three equal plain rows.
- `FinanceCard`: header with icon and `Карта и наличные`; large BYN balance + USD beneath; two mini-tiles for average expense/income with BYN + USD. Missing rate shows `—`.
- Cards use existing `Card`, `Badge`, `Button`, `NavIcon`, formatting helpers; no new dependency.

## Testing

- Update `dashboard-utils` tests if any helper changes (no behavior change expected).
- Update `TaskAquarium` static tests for the new header/counter and keep 0/50/100 + ARIA.
- Add `NotificationRow` tests for type icons and read/unread state.
- Update dashboard Playwright: no subtitle, limits, note drawer opens in edit, task link placement, notification clear, mobile order/no overflow.
- Run `format:check`, `lint`, `typecheck`, `build`, web tests and focused/all e2e.

## Rollback

Frontend-only; revert the PR. No schema or data rollback.
