> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI sections restructure — design

- Status: accepted, 2026-12-05.
- Owner request: replace the current eight-item sidebar and seven crypto tabs with
  six domain sections; move notifications into a header popover; combine tasks
  and notes into Workspace; separate Finance operations from financial and
  crypto statistics; prepare Secure for passwords and documents.

## Intent

The current shell has grown around features rather than domains. The sidebar
contains Dashboard, Notifications, Tasks, Notes, Crypto, Finance, Vault and
Settings. Crypto alone has seven tabs, including Orders and Statistics, while
Finance mixes account management, transaction entry and analytics on one page.

The target is a stable six-section shell:

1. Dashboard — unchanged in this phase; a separate redesign follows.
2. Trading — operational crypto work.
3. Finance — money operations and all statistics.
4. Workspace — tasks and notes.
5. Secure — passwords now, documents in a later phase.
6. Settings — unchanged.

The change is primarily information architecture and routing. It reuses the
existing pages and queries instead of rewriting business logic.

## Goals

- Six sidebar items, each a domain rather than a feature.
- Notifications become a header popover with an unread badge; the notifications
  page and sidebar item disappear.
- Trading contains only operational screens: Overview (consolidated token rows
  with inline orders), Tokens, Operations, Robots, Sandbox.
- Trading has no Orders tab and no Statistics tab.
- Finance contains operational screens plus one Statistics area with two
  sub-tabs: Finance and Crypto.
- Workspace contains Tasks and Notes as two tabs.
- Secure is the section for Passwords and, later, Files.
- All internal links and notification hrefs point to the new canonical URLs.
- No schema change and no accounting, trading, bot or sandbox logic change in
  this phase.

## Non-goals

- Dashboard redesign. It stays as-is until a separate design.
- Secure document storage, upload, encryption format, quotas and
  "Save to Secure" actions. That is a separate project with its own spec.
- Visual redesign of tables, cards, charts or forms beyond what the new shell
  requires.
- New API endpoints for trading, finance, tasks, notes or vault.
- Reworking the notification delivery model or Viber integration.
- Real-money trading, new swap flows or changes to wallet execution gates.

## Anti-goals

- Creating wrapper pages that only add a click and duplicate a title.
- Hiding critical actions, such as creating a finance operation, behind an
  extra section.
- Leaving internal links or notification hrefs pointing at removed routes.
- Keeping a dead "Files" tab with no explanation in phase 1.
- Turning Trading Overview back into a statistics dashboard.

## Current state

- Sidebar: Dashboard, Notifications, Tasks, Notes, Crypto, Finance, Vault,
  Settings.
- Crypto tabs: Overview, Tokens, Orders, Operations, Robots, Sandbox,
  Statistics.
- Finance tabs: Overview, Operations, Accounts, Categories. The Overview holds
  six KPI cards, account/category blocks and a monthly chart.
- Vault is passwords-only: client-side encrypted JSON items, ciphertext stored
  in `vault_items`; there is no binary document storage.
- Notifications are a page. The header has no bell; the sidebar item carries the
  unread count.
- Notes attachments are base64 images up to 1.5 MB; they are not a document
  store.

## Approaches considered

### A. Flat tabs inside each section (chosen)

- Each section has a section header and one row of `SegmentedControl` tabs.
- Reuses the current page bodies and queries.
- Cost: Trading and Finance each have five tabs; a small amount of routing and
  header refactoring.
- Benefit: fastest, lowest-risk route to the new IA; familiar interaction.

### B. Section landing page with grouped navigation

- Trading landing groups "Portfolio", "Operations" and "Automation"; Finance
  landing groups "Money", "Journal" and "Statistics".
- Benefit: scales if tabs grow.
- Cost: new landing pages, an extra click for every task, more design work.
- Rejected for this phase because the current tab sets are still small.

### C. Dashboard or command-center shell

- A widget-heavy dashboard plus a command palette, with sections as secondary
  destinations.
- Rejected: the owner already considers the dashboard overloaded, and this
  would increase the dependency on it.

## Target information architecture

### Sidebar

| Order | Label (Russian UI)   | Route        | Icon            |
| ----- | -------------------- | ------------ | --------------- |
| 1     | Дашборд              | `/dashboard` | dashboard       |
| 2     | Трейдинг             | `/trading`   | crypto/trading  |
| 3     | Финансы              | `/finance`   | finance         |
| 4     | Рабочее пространство | `/workspace` | workspace/tasks |
| 5     | Хранилище            | `/secure`    | vault           |
| 6     | Настройки            | `/settings`  | settings        |

The unread notification badge moves from the sidebar to the header bell. The
mobile navigation shows the same six items in a horizontal scroll row.

### Header

- Existing ticker, theme, user, wallet and chain controls stay.
- Add a bell button with an unread count badge before the theme controls.
- Clicking the bell opens a popover with the latest eight notifications and
  `Прочитать все` / `Очистить` actions.
- On viewports below `md`, the same content opens as a full-width sheet
  anchored below the header instead of a clipped popover.
- Opening the panel marks all notifications read, matching the current
  Notifications page behavior. The badge disappears after the panel loads.
- Clicking a notification follows its `href` and closes the panel.
- The standalone notifications route is removed. The dashboard's
  `Все уведомления` button opens the same header panel.

### Trading

Route: `/trading`.

| Tab       | Route                             | Content                                                                                                                                                                                              | Reuse                                                                                                   |
| --------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Обзор     | `/trading` or `/trading/overview` | Operational portfolio: consolidated token rows with inline orders, `Купить`, bulk close, swap review/recovery panels, compact one-line capital/free-cash summary. No equity chart, no KPI card grid. | `PortfolioPage` overview content plus `SwapReviewPanel` and `SwapRecoveryPanel` from the old Orders tab |
| Токены    | `/trading/tokens`                 | Token base, favorites, contract search, token detail                                                                                                                                                 | `WatchlistPage embedded`                                                                                |
| Операции  | `/trading/operations`             | Crypto operations journal                                                                                                                                                                            | `OperationsPage embedded`                                                                               |
| Роботы    | `/trading/robots`                 | Paper robots                                                                                                                                                                                         | `TestingPage`                                                                                           |
| Песочница | `/trading/sandbox`                | Sandbox strategies and replays                                                                                                                                                                       | `SandboxPage embedded`                                                                                  |

Removed from Trading:

- Orders tab. Active orders live inside consolidated token rows. Closed trade
  detail remains available at `/trading/trades/:id` for notifications and
  stored links; there is no global orders list. The old Orders tab's
  `SwapReviewPanel` and `SwapRecoveryPanel` move to Trading Overview; its
  `TradesPanel` list is removed.
- Statistics tab. Crypto statistics move to Finance → Statistics → Crypto,
  together with the current portfolio equity chart and capital KPI cards.

Trading header: title `Трейдинг` and the five tabs. Page bodies do not render
their own `PageHeader` when embedded.

### Finance

Route: `/finance`.

| Tab        | Route                             | Content                                                                                                                            |
| ---------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Обзор      | `/finance` or `/finance/overview` | Operational money landing: account balances, last five operations, quick actions `Доход`, `Расход`, `Перевод`. No analytics chart. |
| Операции   | `/finance/operations`             | Existing journal, filters, edit/cancel                                                                                             |
| Счета      | `/finance/accounts`               | Existing accounts management                                                                                                       |
| Категории  | `/finance/categories`             | Existing categories management                                                                                                     |
| Статистика | `/finance/statistics`             | Two sub-tabs: `Финансы` and `Крипта` (`?view=finance\|crypto`, default `finance`)                                                  |

Statistics sub-tabs:

- **Финансы** — the analytics currently in Finance Overview: six KPI cards,
  account/category blocks and the monthly income/expense chart. The existing
  month/period selector moves here or is repeated in the sub-tab.
- **Крипта** — the current `ReportsPage` (realized P&L, gross profit/loss,
  profit factor, net deposits, transaction count, monthly table) plus the
  portfolio equity chart and capital KPI cards moved out of Trading Overview.

Each sub-tab owns its period control because the finance month presets and the
crypto date ranges are different. The page-level Finance period selector moves
into the Operations tab; Overview uses current balances and the latest
operations, and Statistics owns both period controls.

### Workspace

Route: `/workspace`.

| Tab     | Route              | Content             |
| ------- | ------------------ | ------------------- |
| Задачи  | `/workspace/tasks` | Existing Tasks page |
| Заметки | `/workspace/notes` | Existing Notes page |

`TasksPage` and `NotesPage` gain an `embedded` mode that hides their own
`PageHeader`; the section header and tabs provide context. Default tab: Tasks.

### Secure

Route: `/secure`.

Phase 1 ships the section with the `Пароли` tab only:

| Tab    | Route               | Content                                                               |
| ------ | ------------------- | --------------------------------------------------------------------- |
| Пароли | `/secure/passwords` | Existing vault page with master-password unlock and encrypted entries |

The `Файлы` tab is added in phase 2 together with its backend. It is not shown
as a dead placeholder in phase 1. The section route exists so the sidebar and
links are stable.

Phase 2 (separate spec) will cover:

- document-only MIME allowlist (no photos, video or audio);
- client-side encryption with the existing vault key model;
- size quotas and encrypted blob storage;
- upload flow and download;
- `Сохранить в хранилище` actions from Notes, Sandbox reports (PDF/JSON) and
  bot telemetry (JSON).

### Dashboard and Settings

- Dashboard keeps its current layout, including the tasks, notes, habits,
  notifications and finance blocks. Its redesign is a separate project.
- Settings keeps its current routes and tabs. Only links into moved sections
  need updating.

## Routing

Canonical tabs use path segments, not hashes. This keeps links from
notifications and dashboards predictable.

The new canonical routes are the ones listed in the section tables above:
`/trading/*`, `/finance/*`, `/workspace/*` and `/secure/*`. `/dashboard` and
`/settings/*` stay as they are.

The old routes are removed without compatibility redirects:

`/portfolio`, `/watchlist`, `/operations`, `/sandbox`, `/statistics`,
`/reports`, `/trades`, `/trades/:id`, `/tasks`, `/notes`, `/notifications`,
`/vault`.

The owner confirmed there are no saved links or bookmarks that depend on them.
Requests to these paths simply return the app's not-found state. All internal
links, tests and backend notification/data-quality hrefs are updated in the same
phase. `/finance` remains valid.

`/swap` and `/import` are technical legacy routes that are not in the navigation.
They keep their current behavior in this phase; a separate decision will decide
whether they move under Trading or disappear.

Backend notification `href` values are updated to the new routes:

- `/portfolio#overview` → `/trading`
- `/portfolio#tokens` → `/trading/tokens`
- `/portfolio#robots` → `/trading/robots`
- `/portfolio#orders` → `/trading`
- `/trades/:id` → `/trading/trades/:id`

Data-quality links to `/operations` become `/trading/operations`; generic
`/portfolio` links become `/trading`; `/trades/:id` links become
`/trading/trades/:id`.

## Component and code impact

- `root-layout.tsx`: new six-item navigation, mobile navigation, notification
  bell and panel; remove the old notifications/tasks/notes links and sidebar
  badge.
- `dashboard-feed.tsx` and `dashboard-page.tsx`: replace `Все уведомления`,
  `Все задачи` and `Все заметки` links with the new workspace routes and a
  button that opens the notification panel. A small
  `NotificationsPanelProvider` in the app layout exposes `open()` to the
  dashboard without coupling it to header internals.
- `router.tsx`: new section routes and child tab routes, trade detail route
  under Trading, workspace and secure routes; delete the old portfolio,
  watchlist, operations, sandbox, statistics, reports, standalone trades list,
  tasks, notes, notifications and vault routes.
- `portfolio-page.tsx`: split into a Trading section shell and tab content.
  The Overview loses the equity chart and KPI card grid; those move to the
  crypto statistics view. `SwapReviewPanel` and `SwapRecoveryPanel` move into
  Trading Overview; `TradesPanel` is no longer rendered.
- `finance-page.tsx`: split into a Finance section shell and tab content.
  Current Overview analytics move to a Finance statistics component; a new
  operational Overview is added.
- `tasks-page.tsx`, `notes-page.tsx`: add `embedded` support.
- `testing-page.tsx`: add `embedded` support so the Robots tab has one section
  header, not a second `Роботы` title.
- `vault-page.tsx`: add `embedded` support and Secure section header.
- New shared components:
  - `SectionTabs` or reuse `SegmentedControl` for section tabs;
  - `NotificationBell` / `NotificationsPanel` using `NotificationRow compact`;
  - `FinanceStatistics` and `CryptoStatistics` views.
- `messages.nav`: update labels and add workspace/secure/trading labels and
  icons.
- Backend notification and data-quality hrefs: update strings and tests.

## API and database impact

- No schema changes.
- No new finance, trading, task, note or vault API endpoints.
- Existing queries are reused; moving a component must not duplicate network
  requests. The finance overview can reuse the journal and accounts queries.
- Notification read behavior uses the existing `read-all` and `clear`
  endpoints.

## Phased delivery

1. **Shell and routing** — six sidebar items, section headers, path-based tab
   routes, removal of the old routes, mobile nav, notification bell/panel. No
   analytics moves yet.
2. **Section content moves** — Trading without Orders/Statistics, Finance
   Overview operational + Statistics sub-tabs, Workspace tabs, Secure passwords
   tab, backend href updates.
3. **Secure files** — separate spec: document encryption, storage, upload,
   save-to-secure integrations.
4. **Dashboard redesign** — separate spec.

Each phase must leave production usable. Removed routes are not redirected, so
internal links and backend hrefs must be updated in the same phase that removes
them.

## Testing

- Router/component tests for canonical section routes and removed routes.
- Component tests for section tabs and the notification panel.
- E2E:
  - six sidebar items and absence of Notifications/Tasks/Notes items;
  - notification bell opens the panel and marks items read;
  - Trading tabs; no Orders and no Statistics tabs;
  - consolidated token row still expands and sells inline;
  - Finance tabs and Statistics sub-tabs; finance and crypto views both load;
  - Workspace tasks/notes tabs;
  - Secure passwords tab;
  - removed routes are not reachable;
  - `/trading/trades/:id` opens the trade detail.
- Full `pnpm test`, format, lint, typecheck and build.

## Risks and trade-offs

- Removing the Orders tab also removes the only global list of closed trades.
  Trade detail pages remain reachable from notifications and stored links.
  If a history list is needed later, it should live inside Trading rather than
  return as a separate top-level section.
- Moving analytics out of Trading and Finance Overviews is more than a
  navigation change. It is deliberate: it keeps operational pages operational
  and gives statistics one home.
- Path-based tabs require touching the existing tab state and tests. Removed
  routes are intentionally not redirected, so any missed internal link or
  backend href becomes visible immediately in E2E.
- The notification popover changes read semantics; auto-marking on open
  preserves current behavior but means the badge clears when the panel is seen.

## Decisions

- Trading Overview is operational only. The current equity chart and KPI cards
  move to Finance → Statistics → Crypto.
- Finance Overview is operational only. The current KPI/category/monthly
  analytics move to Finance → Statistics → Финансы.
- Notifications mark all as read when the panel opens, as today.
- The Secure `Файлы` tab is not shown until phase 2.
- Sidebar labels are `Трейдинг`, `Рабочее пространство` and `Хранилище`.
- Tab URLs use path segments (`/trading/tokens`), not hashes.
- Old routes are removed without redirects; the owner confirmed no saved links
  depend on them.
