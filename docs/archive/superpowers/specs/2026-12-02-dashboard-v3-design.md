> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Dashboard v3 — finance selection, BYN equivalents and full-height layout

Status: approved in conversation on 2026-12-02 (dashboard v3 before the strategy factory).
Scope: `/dashboard`, settings `Финансы и курсы`, and one additive migration; frontend + settings API only. No real-money, sandbox, robot, swap or ledger behavior change.

## Intent

The aquarium dashboard is deployed, but the owner wants a tighter daily screen:

- capital/unrealized/finance values need BYN equivalents, not dashes;
- “Финансы” must sum accounts the owner chooses in settings, not a hardcoded card+cash set;
- the three left cards and the right/center blocks should fill the desktop viewport without a page scroll;
- tasks and habits show four rows, with an explicit “Развернуть” + hidden count when there are more, and a fixed four-row height when there are fewer;
- notifications show four rows, without the repeated “Открыть” links, and match the tasks block height;
- notes show four pinned-first rows and match the habits block height.

The first dashboard polish (#408) is deployed: subtitle/descriptions removed, green block icons, shared notification row, clickable notes, limits 5/5/4, compact cards. This v3 changes the remaining finance/layout behavior.

## Goals

- Auto-refresh USD/EUR/CNY NBRB rates from the dashboard when they are missing or stale, so BYN equivalents render without opening Settings.
- Add a settings block `Дашборд` under `Настройки → Финансы и курсы` with checkboxes for finance accounts; the dashboard sums exactly the selected accounts in BYN.
- Backfill the selection with the existing card+cash accounts, preserving today’s default sum.
- Render BYN equivalents for capital, plus/minus unrealized and average expense/income; USD equivalents for the latter too.
- Desktop (xl) dashboard fits the viewport with no page scroll by default.
- Tasks/habits: default four rows; `Развернуть` + hidden count if more; `Свернуть` after expansion; fixed four-row parent height if fewer. Expansion may grow the page and scroll.
- Notifications: four rows, no `Открыть`, same height as tasks; notes: four pinned-first rows, same height as habits.
- Keep all existing task/habit actions, note editor, notification clear and mobile behavior; mobile may scroll.

## Non-goals

- No live sandbox/factory work in this change.
- No new chart/analytics.
- No changes to finance transaction semantics or account balances.
- No deletion of finance accounts; archived accounts are excluded from the picker.
- No full-height layout on mobile; mobile keeps natural stacking and scrolling.

## Approaches

- **A (chosen): a small join table for selected accounts.** `finance_dashboard_accounts(user_id, account_id)` is additive, backfilled from card+cash, and lets the dashboard sum any selected accounts without changing account rows or kind semantics.
- **B: a boolean `dashboard_visible` on `finance_accounts`.** Simpler schema, but every account row and create/update path is affected and the default backfill would need a kind-dependent update; rejected.
- **C: local-only selection.** No server state, no cross-device consistency, no audit; rejected.

## Data model

Migration `0058` is additive.

### `finance_dashboard_accounts`

| Column       | Type / rule                      |
| ------------ | -------------------------------- |
| `user_id`    | uuid FK users cascade            |
| `account_id` | uuid FK finance_accounts cascade |
| `created_at` | timestamptz not null default now |

Primary key `(user_id, account_id)`; index on `user_id`. Grants follow the finance table pattern: `SELECT, INSERT, UPDATE, DELETE` for `nexter_app` (selection rows must be replaced).

Backfill:

```sql
insert into finance_dashboard_accounts (user_id, account_id)
select user_id, id
from finance_accounts
where archived_at is null and kind in ('card', 'cash')
on conflict do nothing;
```

Old card+cash accounts remain the default sum. New accounts are not selected until the owner checks them. A deleted account cascades out of the selection.

### API/contracts

- `financeDashboardAccountsResponseSchema = { accountIds: uuid[] }`.
- `updateFinanceDashboardAccountsRequestSchema = { accountIds: uuid[] }` (max 50, unique, owner-scoped).
- `GET /finance/dashboard-accounts` returns selected ids.
- `PATCH /finance/dashboard-accounts` validates every id is an owner account (404/400 otherwise), replaces the selection in one transaction, and writes `finance.dashboard_accounts_updated` with before/after account ids.
- No account row/contract changes.

## Dashboard finance behavior

- Fetch `fetchFinanceDashboardAccounts` alongside accounts/rates.
- The Finance card receives the selected accounts (filter the accounts list by id) and sums `balanceBase` with `Decimal`; it does not filter by kind. An empty selection shows `0,00 BYN` and a small `Выберите счета в настройках` hint.
- Capital and unrealized use `usdRate` as before; if the rate is missing, show `—`.
- Add a one-shot dashboard rate refresh: when `rates` is loaded and has no USD rate or is `stale`, call `refreshFinanceFxRates` once per mount, update the cache, and refetch. If the refresh fails, keep `—` and the existing retry affordance; do not loop.
- Average expense/income show BYN + USD; the USD value uses `bynToUsd`.

## Settings UI

`Настройки → Финансы и курсы` gets a `Дашборд` `SettingsCard`:

- lists all non-archived finance accounts with checkboxes, name, kind label, currency and current balance;
- a short hint: “Выберите счета, которые учитываются в блоке «Финансы» на дашборде”;
- one `SettingsSaveBar`; save replaces the selection;
- loading/error/empty states; archived accounts are hidden;
- audit is automatic through the API.

## Full-height layout

Desktop `xl` only; tablet/mobile keep natural height and scrolling.

- Page wrapper: column flex with `min-h-0`, no body scroll; a viewport-bounded height `calc(100dvh - header - page padding)`.
- Three columns: left aquarium/capital/finance, center notifications/notes, right tasks/habits; each is a `flex min-h-0 flex-col gap-4`.
- Top row notifications/tasks share a height; bottom row notes/habits share a height; left cards fill their column.
- Cards use `h-full` and internal `min-h-0` lists. Default lists show four rows. If fewer, a four-row minimum height preserves the layout; if more, only four are rendered until “Развернуть”.
- Notifications: four rows, `NotificationRow` with `showLink={false}`; same card height as tasks.
- Notes: four rows, pinned-first, same height as habits.
- Tasks/habits headers include `Развернуть` and the hidden count when `total > 4`; expanded shows all rows and `Свернуть`. Expansion switches the page from fixed-height to natural height and may scroll. Collapse returns to the viewport fit.
- The existing `Все задачи`/`Все уведомления`/`Все заметки` links remain in their block headers.
- Desktop acceptance: at 1440×900 and 1920×1080, `document.documentElement.scrollHeight <= innerHeight + 1` with no expansion.

## Testing

- Unit: selection API validates owner ids, replaces the set, audit before/after; dashboard sum uses selected accounts only; empty selection is 0; archived accounts excluded from the picker.
- Component: capital/finance BYN and USD equivalents; no `—` when rates exist; rates refresh once; notification 4 rows without `Открыть`; notes 4 pinned-first; tasks/habits expand/collapse and hidden count; fixed-height when fewer than four.
- E2E: settings checkboxes select two accounts, save, reload, dashboard shows their BYN total; capital BYN appears after rate refresh; tasks/habits expand/collapse; notifications show four rows and no `Открыть`; notes four; desktop no-scroll at 1440×900; mobile still usable.
- Full `format:check`, `lint`, `typecheck`, `build`, web tests, focused Playwright, and migration/restore drill.

## Migration and safety

- Additive migration `0058`; encrypted backup + restore check before deploy; rollback image; no Stage 3/sandbox change.
- `finance_dashboard_accounts` is owner-scoped; selection changes are audited; no financial amounts are modified.
- If the selection is empty, the dashboard shows 0 and the settings hint; it never silently falls back to all accounts.

## Rollout

1. Migration + contracts + `GET/PATCH /finance/dashboard-accounts` + audit.
2. Settings `Дашборд` card.
3. Dashboard selected-account sum, rate auto-refresh, BYN/USD equivalents.
4. Full-height layout, four-row limits, notifications/notes sizing, expand/collapse.
5. E2E/docs/full verification; independent review; backup; deploy.

No live sandbox/strategy-factory code is touched.
