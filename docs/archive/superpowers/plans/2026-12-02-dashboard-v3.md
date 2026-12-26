> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Dashboard v3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the dashboard finance block use owner-selected accounts, show BYN equivalents from fresh NBRB rates, and fit the desktop viewport with four-row task/habit/notification/notes blocks plus expand/collapse.

**Architecture:** Add an additive `finance_dashboard_accounts` join table and settings/API selection; dashboard sums those accounts. Add a one-shot rates refresh. Keep the existing card components but add selected-account and expand/collapse props; use a viewport-bounded flex layout on `xl`, natural scrolling on mobile.

**Tech Stack:** TypeScript, NestJS/Fastify, Drizzle/PostgreSQL, Zod, React 19, TanStack Query, Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-dashboard-v3-design.md`

## Global Constraints

- Migration `0058` is additive; no existing table/column is dropped or rewritten. Backfill existing non-archived `card`/`cash` accounts into the selection.
- Dashboard sums exactly the selected accounts (no kind filter); empty selection = `0 BYN` with a settings hint.
- Rates auto-refresh once when missing/stale; failure keeps `—`, never invents a rate.
- Desktop `xl` dashboard has no page scroll by default; tablet/mobile scroll naturally. Expansion may scroll.
- Notifications/tasks/habits/notes show four rows; tasks/habits get `Развернуть` + hidden count when more, `Свернуть` when expanded; fewer rows keep the four-row parent height.
- Notifications on the dashboard hide `Открыть`; the main notifications page keeps it.
- Keep all existing task/habit/note/notification mutations, task/habit dialogs, owner scoping and audit.
- No sandbox, robot, swap, ledger or Stage 3 behavior change. UI Russian; identifiers English.
- `format:check`, `lint`, `typecheck`, `build`, web tests, focused e2e and migration/restore checks pass.

## Review Focus

1. **Selection ownership/audit** — only owner accounts; foreign ids rejected; before/after audit; archived accounts excluded from the picker.
2. **Default preservation** — migration backfills card+cash so the first dashboard load matches the old sum; empty selection is explicit 0, not all accounts.
3. **Rate refresh** — one attempt, no loop; stale-but-present rates are used; missing after refresh remains `—`.
4. **Height/limits** — no desktop scroll at 1440×900; four rows; hidden count; collapse restores fit; fewer rows stay four-row height.
5. **Shared notifications** — dashboard removes `Открыть`, main page keeps it; no auto-read.

---

### Task 1: Selection schema, contracts and API

**Files:**

- Modify: `packages/db/src/schema/index.ts`
- Generate: `packages/db/drizzle/0058_*.sql` + `meta/`
- Modify: `packages/contracts/src/finance.ts`
- Modify: `apps/api/src/modules/finance/finance.controller.ts`
- Modify: `apps/api/src/modules/finance/finance.service.ts`
- Modify: `apps/api/test/finance.e2e.spec.ts`

**Interfaces:**

- Add `financeDashboardAccounts` table: `userId`, `accountId`, `createdAt`, unique `(userId, accountId)`, index `userId`, cascades.
- Contracts:
  ```ts
  export const financeDashboardAccountsSchema = z.object({ accountIds: z.array(z.uuid()) });
  export const updateFinanceDashboardAccountsRequestSchema = z
    .object({ accountIds: z.array(z.uuid()).max(50) })
    .strict()
    .refine((v) => new Set(v.accountIds).size === v.accountIds.length);
  ```
- `FinanceService.getDashboardAccounts(userId): Promise<{ accountIds: string[] }>`
- `FinanceService.updateDashboardAccounts(userId, accountIds, meta): Promise<{ accountIds: string[] }>`
  - validate every non-empty id is an owner account; 404 otherwise;
  - replace rows in one transaction;
  - audit `finance.dashboard_accounts_updated`, entityType `finance_dashboard_accounts`, entityId userId, before/after ids.
- Controller:
  - `GET /finance/dashboard-accounts`
  - `PATCH /finance/dashboard-accounts` with Zod pipe.

- [ ] **Step 1: Write failing API tests**

In `finance.e2e.spec.ts` use the existing setup/account helpers:

- GET returns `{ accountIds: [] }` for a fresh owner before selection.
- PATCH with two owned account ids returns them in a stable order; GET matches; audit row has before/after.
- PATCH with a foreign/nonexistent UUID → 404 and leaves the selection unchanged.
- PATCH with duplicate ids → 400.
- No mutation of account balances.

- [ ] **Step 2: Run to verify failure**

Use a disposable PostgreSQL (Task 5 starts one on 55558; a local test DB is fine here):
`NEXTER_TEST_DB=1 ... npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/finance.e2e.spec.ts`
Expected: 404 for the new routes or missing schema table.

- [ ] **Step 3: Implement schema/migration/service/controller**

Add the table to the schema, run `npx pnpm@10.20.0 db:generate`, then append to the generated migration:

```sql
INSERT INTO "finance_dashboard_accounts" ("user_id", "account_id")
SELECT "user_id", "id"
FROM "finance_accounts"
WHERE "archived_at" IS NULL AND "kind" IN ('card', 'cash')
ON CONFLICT DO NOTHING;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "finance_dashboard_accounts" TO nexter_app;
  END IF;
END $$;
```

Use `db.transaction` for replacement and audit; keep the selected order deterministic by account id/name.

- [ ] **Step 4: Run the focused tests to pass**

Same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema/index.ts packages/db/drizzle packages/contracts/src/finance.ts apps/api/src/modules/finance apps/api/test/finance.e2e.spec.ts
git commit -m "feat(api): add dashboard finance account selection"
```

---

### Task 2: Settings finance dashboard card

**Files:**

- Modify: `apps/web/src/lib/api.ts`
- Modify: `apps/web/src/features/settings/finance-settings-page.tsx`
- Create: `apps/web/src/features/settings/finance-dashboard-accounts.ts`
- Create: `apps/web/src/features/settings/finance-dashboard-accounts.test.ts`

**Interfaces:**

- `fetchFinanceDashboardAccounts(): Promise<FinanceDashboardAccounts>`
- `updateFinanceDashboardAccounts(body): Promise<FinanceDashboardAccounts>`
- Pure helper `toggleAccountId(ids: string[], accountId: string): string[]` and `accountKindLabel` if useful.
- `Дашборд` `SettingsCard` under the existing rates card:
  - list all non-archived accounts (name, kind, currency, balance);
  - checkbox per account; archived hidden;
  - local draft initialized from GET; save via PATCH; `SettingsSaveBar`;
  - loading/error/empty states, hint “Выберите счета, которые учитываются в блоке «Финансы» на дашборде”;
  - invalidate `['finance-dashboard-accounts']`.

- [ ] **Step 1: Write failing helper test**

`finance-dashboard-accounts.test.ts` covers add/remove/duplicate preservation and labels. Run it; expect module missing.

- [ ] **Step 2: Implement API client, helper and card**

Use `useQuery(['finance-accounts'], fetchFinanceAccounts)` and `useQuery(['finance-dashboard-accounts'], ...)`; `useMutation`. No new dependency.

- [ ] **Step 3: Run web tests/typecheck**

`npx pnpm@10.20.0 --filter @nexter/contracts build`; focused Vitest; `--filter @nexter/web typecheck`. Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/lib/api.ts apps/web/src/features/settings
git commit -m "feat(web): select dashboard finance accounts"
```

---

### Task 3: Dashboard selected sum, rate refresh and BYN

**Files:**

- Modify: `apps/web/src/features/dashboard/dashboard-utils.ts`
- Modify: `apps/web/src/features/dashboard/dashboard-utils.test.ts`
- Modify: `apps/web/src/features/dashboard/dashboard-metrics.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-cards.test.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-page.tsx`

**Interfaces:**

- Replace `sumCardCashByn` with `sumSelectedAccountsByn(accounts)` that sums every provided `balanceBase` (selected list already filtered by the page); keep `sumCardCashByn` only if a caller still needs it, otherwise remove it and tests.
- Dashboard:
  - query `['finance-dashboard-accounts']`;
  - selected set; `selectedAccounts = accounts.filter(a => selected.has(a.id))`;
  - `financeByn = sumSelectedAccountsByn(selectedAccounts)`;
  - `FinanceCard` gets `emptySelection` and shows `0,00 BYN` + hint when selection is empty;
  - rate auto-refresh effect: if `rates.data` loaded and (`rates.data.rates.length===0` or `stale`) and not tried, call `refreshFinanceFxRates` mutation; on success set cache/refetch; no loop.
  - Finance card loading includes accounts + selection; error includes selection.

- [ ] **Step 1: Write failing tests**

- `sumSelectedAccountsByn` sums card/cash/investment/credit rows as provided, returns `'0.00'` for `[]`.
- `FinanceCard` with selected accounts shows their total and USD; empty selection shows `0,00` + hint and no `—` for the total.
- Existing missing-rate test still shows `—`.

- [ ] **Step 2: Run focused tests; expect failure.**

- [ ] **Step 3: Implement utilities/card/page wiring.**

- [ ] **Step 4: Run focused tests, web typecheck/build.**

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/dashboard
git commit -m "feat(web): use selected accounts and BYN rates on the dashboard"
```

---

### Task 4: Full-height layout and four-row expand/collapse

**Files:**

- Modify: `apps/web/src/features/notifications/notification-row.tsx`
- Modify: `apps/web/src/features/notifications/notification-row.test.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-feed.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-cards.test.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-page.tsx`

**Interfaces:**

- `NotificationRow` gains `showLink?: boolean` (default true); dashboard passes false.
- `NotificationsCard` limit 4; `NotesCard` limit 4; card `h-full`.
- Page state `tasksExpanded`, `habitsExpanded`; `openTasks.slice(0,4)` / `visibleHabits.slice(0,4)` when collapsed; all when expanded.
- Header actions:
  - tasks/habits: `Развернуть` + `(total-4)` when total > 4; `Свернуть` when expanded;
  - tasks keep `Все задачи`; habits keep archive/add.
- Layout:
  - outer `flex min-h-0 flex-col gap-6 xl:h-[calc(100dvh-10.5rem)] xl:overflow-hidden`; when any expansion `xl:h-auto xl:overflow-visible`.
  - grid `flex-1 min-h-0`; column wrappers `flex min-h-0 flex-col gap-4`; cards `h-full`, lists `min-h-0`.
  - left cards `flex-1`; center/right top+bottom `flex-1`. Fewer than four rows still fill the card.
- Mobile: remove the fixed height, keep order/scroll.

- [ ] **Step 1: Write failing tests**

- `NotificationRow` `showLink={false}` hides `Открыть`; default keeps it.
- `NotificationsCard` renders 4 rows from 5; `NotesCard` 4.
- Static/helper tests for hidden count and expand button labels if extracted.
- Run focused tests; expect failure.

- [ ] **Step 2: Implement components/page/layout.**

- [ ] **Step 3: Run focused tests/typecheck/build.**

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/features/notifications apps/web/src/features/dashboard
git commit -m "feat(web): fit the dashboard viewport with expandable lists"
```

---

### Task 5: E2E, docs and full verification

**Files:**

- Modify: `apps/e2e/tests/dashboard-aquarium.spec.ts`
- Modify: `docs/decisions.md`

Requirements:

- E2E creates two finance accounts, selects them in Settings, reloads dashboard, asserts their BYN total (not the old card+cash sum); selects one, asserts total changes.
- Assert capital/finance BYN is not `—` after rates refresh (or stub the rate fixture via DB if needed).
- Create 6 tasks and 5 habits; assert four rows, hidden count 2/1, `Развернуть` shows all, `Свернуть` returns to four.
- Assert notifications four rows and no `Открыть` text in the dashboard block; notes four.
- Desktop 1440×900: `scrollHeight <= innerHeight + 1`; mobile 390 still no horizontal overflow.
- Add `Dashboard v3 (2026-12-02, migration 0058; deployment pending)` to `docs/decisions.md`.
- Run full `test`, `format:check`, `lint`, `typecheck`, `build`, all Playwright; migration/restore check on a fresh dump.

- [ ] **Step 1: Update spec/docs.**
- [ ] **Step 2: Disposable PostgreSQL 18 on 55558; migrate/provision.**
- [ ] **Step 3: Run full checks and Playwright; fix branch-caused failures.**
- [ ] **Step 4: Commit.**
- [ ] **Step 5: PR (controller after review).**

---

## Self-Review

- **Spec coverage:** selection/audit, BYN/rates, empty selection, full-height, four-row limits, expand/collapse, notifications link removal, notes pinned, mobile.
- **Step scan:** each task has failing tests/verification, exact interfaces and a commit.
- **Type consistency:** `FinanceDashboardAccounts`, `fetchFinanceDashboardAccounts`, `sumSelectedAccountsByn`, `showLink`, `tasksExpanded`/`habitsExpanded` are consistent across tasks.
- **Review Focus:** owner/audit, default backfill, rate one-shot, viewport/limits, shared notifications each have tests.
