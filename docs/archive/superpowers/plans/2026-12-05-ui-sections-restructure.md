> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI Sections Restructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current feature-oriented shell with six domain sections — Dashboard, Trading, Finance, Workspace, Secure, Settings — move notifications into a header panel, and give Finance both operational and statistics views.

**Architecture:** Keep the existing page bodies and queries, but make section tabs path-based and render each tab as a focused component. The shell owns the section header and tab row; page bodies become embedded content. No schema changes and no trading/accounting logic changes.

**Tech Stack:** React 19, TanStack Router/Query, Tailwind, Vitest, Playwright, NestJS/Fastify API.

**Spec:** `docs/superpowers/specs/2026-12-05-ui-sections-restructure-design.md`

## Global Constraints

- UI copy is Russian; code identifiers and comments are English.
- No database migrations and no new finance/trading/task/note/vault API endpoints.
- Removed routes are not redirected. Internal links and backend notification/data-quality hrefs must be updated in the same change that removes them.
- Reuse existing pages, queries and shared UI components; do not rewrite business logic.
- Every mutation and existing audit behavior stays unchanged.
- `format:check`, `lint`, `typecheck`, `test`, and `build` must pass before a task is considered complete.
- The owner does not want subagents; execute this plan natively with `superpowers:executing-plans`.

## Review Focus

- Direct loading of a nested tab URL (`/trading/tokens`, `/finance/statistics?view=crypto`) must work without visiting the section root first.
- The notification panel must render a sensible empty state and not crash when there are zero notifications or the unread count is zero.
- Crypto statistics must handle a custom period with no data and an invalid date range without blanking the page.
- The mobile navigation must show all six long labels and remain horizontally scrollable at 390px.
- A removed route such as `/portfolio` must show the app's not-found state, not silently render the dashboard.

---

### Task 1: Navigation config and section tabs

**Files:**

- Create: `apps/web/src/app/navigation.ts`
- Create: `apps/web/src/app/navigation.test.ts`
- Create: `apps/web/src/components/section-tabs.tsx`
- Create: `apps/web/src/components/section-tabs.test.tsx`
- Modify: `apps/web/src/lib/i18n.ts`
- Modify: `apps/web/src/components/nav-icon.tsx`

**Interfaces:**

- Consumes: `NavIconName` from `@/components/nav-icon`, `SegmentedControl` and `PageHeader`.
- Produces:
  - `export type MainRoute = '/dashboard' | '/trading' | '/finance' | '/workspace' | '/secure' | '/settings';`
  - `export interface MainNavigationItem { to: MainRoute; label: string; icon: NavIconName; }`
  - `export const mainNavigation: readonly MainNavigationItem[]` — exactly six entries in the order Dashboard, Trading, Finance, Workspace, Secure, Settings.
  - `export interface SectionTabOption<T extends string> { value: T; label: ReactNode; }`
  - `export function SectionTabs<T extends string>(props: { title: string; subtitle?: string; actions?: ReactNode; ariaLabel: string; value: T; tabs: ReadonlyArray<SectionTabOption<T>>; onChange: (value: T) => void; }): JSX.Element`

- [ ] **Step 1: Write the failing navigation test**

Create `apps/web/src/app/navigation.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { mainNavigation } from './navigation';

describe('mainNavigation', () => {
  it('exposes the six domain sections in order', () => {
    expect(mainNavigation.map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/workspace',
      '/secure',
      '/settings',
    ]);
    expect(mainNavigation.map((item) => item.label)).toEqual([
      'Дашборд',
      'Трейдинг',
      'Финансы',
      'Рабочее пространство',
      'Хранилище',
      'Настройки',
    ]);
  });
});
```

- [ ] **Step 2: Write the failing SectionTabs test**

Create `apps/web/src/components/section-tabs.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SectionTabs } from './section-tabs';

describe('SectionTabs', () => {
  it('renders the section title and marks the active tab', () => {
    const html = renderToStaticMarkup(
      <SectionTabs
        title="Трейдинг"
        ariaLabel="Разделы трейдинга"
        value="overview"
        tabs={[
          { value: 'overview', label: 'Обзор' },
          { value: 'tokens', label: 'Токены' },
        ]}
        onChange={() => undefined}
      />,
    );

    expect(html).toContain('Трейдинг');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('Обзор');
    expect(html).toContain('Токены');
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/app/navigation.test.ts src/components/section-tabs.test.tsx`
Expected: FAIL — `navigation.ts` and `section-tabs.tsx` do not exist.

- [ ] **Step 4: Implement the navigation config and section tabs**

Add `messages.nav.trading = 'Трейдинг'`, `workspace = 'Рабочее пространство'`, `secure = 'Хранилище'` in `apps/web/src/lib/i18n.ts`. Keep the existing keys used by settings and other copy.

Create `apps/web/src/app/navigation.ts` with the `MainRoute`, `MainNavigationItem`, and `mainNavigation` exports above. Use icons:

- `dashboard`
- `crypto` for Trading
- `finance`
- `tasks` for Workspace (or add a `workspace` icon if you prefer; keep the type valid)
- `vault` for Secure
- `settings`

Create `apps/web/src/components/section-tabs.tsx` that renders `PageHeader` and `SegmentedControl` with `role="tablist"`, passing `ariaLabel`, `value`, `tabs`, `onChange`, and the optional `actions` through to `PageHeader`. No routing logic in this component.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/app/navigation.test.ts src/components/section-tabs.test.tsx`
Expected: PASS (2 files, 2 tests).

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/app/navigation.ts apps/web/src/app/navigation.test.ts apps/web/src/components/section-tabs.tsx apps/web/src/components/section-tabs.test.tsx apps/web/src/lib/i18n.ts apps/web/src/components/nav-icon.tsx
git commit -m "feat: add section navigation primitives"
```

---

### Task 2: Trading section and operational overview

**Files:**

- Create: `apps/web/src/features/trading/trading-tabs.ts`
- Create: `apps/web/src/features/trading/trading-tabs.test.ts`
- Create: `apps/web/src/features/trading/trading-page.tsx`
- Create: `apps/web/src/features/trading/trading-overview.tsx`
- Create: `apps/web/src/features/finance/statistics/crypto-statistics.tsx`
- Modify: `apps/web/src/features/testing/testing-page.tsx`
- Modify: `apps/web/src/app/router.tsx`

**Interfaces:**

- Consumes: `SectionTabs` from Task 1; `PortfolioTokenRow`, `TokenTradeDrawer`, `SwapReviewPanel`, `SwapRecoveryPanel`, `WatchlistPage`, `OperationsPage`, `SandboxPage`, `TestingPage`, `ReportsPage`, `PortfolioEquityCard`, `fetchPositions`, `fetchPortfolioTokenSummaries`, `fetchReports`, `fetchDashboardSummary`.
- Produces:
  - `export type TradingTab = 'overview' | 'tokens' | 'operations' | 'robots' | 'sandbox';`
  - `export const tradingTabs: ReadonlyArray<{ value: TradingTab; label: string; icon: NavIconName }>;`
  - `export function TradingPage({ tab }: { tab: TradingTab }): JSX.Element`
  - `export function TradingOverview(): JSX.Element`
  - `export function CryptoStatistics(): JSX.Element`

- [ ] **Step 1: Write the failing trading tabs test**

Create `apps/web/src/features/trading/trading-tabs.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { tradingTabs } from './trading-tabs';

describe('tradingTabs', () => {
  it('contains the five operational tabs and no Orders or Statistics tab', () => {
    expect(tradingTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'tokens',
      'operations',
      'robots',
      'sandbox',
    ]);
    expect(tradingTabs.map((tab) => tab.label)).toEqual([
      'Обзор',
      'Токены',
      'Операции',
      'Роботы',
      'Песочница',
    ]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/trading/trading-tabs.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the Trading section**

Create `trading-tabs.ts` with the five entries. Use icons `dashboard`, `watchlist`, `operations`, `testing`, `sandbox`.

Create `trading-page.tsx`:

```tsx
export function TradingPage({ tab }: { tab: TradingTab }) {
  const navigate = useNavigate();
  const routeByTab: Record<
    TradingTab,
    '/trading' | '/trading/tokens' | '/trading/operations' | '/trading/robots' | '/trading/sandbox'
  > = {
    overview: '/trading',
    tokens: '/trading/tokens',
    operations: '/trading/operations',
    robots: '/trading/robots',
    sandbox: '/trading/sandbox',
  };

  return (
    <div className="space-y-6">
      <SectionTabs
        title="Трейдинг"
        ariaLabel="Разделы трейдинга"
        value={tab}
        tabs={tradingTabs.map((item) => ({
          value: item.value,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <NavIcon name={item.icon} className="h-4 w-4" />
              {item.label}
            </span>
          ),
        }))}
        onChange={(next) => void navigate({ to: routeByTab[next] })}
      />
      {tab === 'overview' ? <TradingOverview /> : null}
      {tab === 'tokens' ? <WatchlistPage embedded /> : null}
      {tab === 'operations' ? <OperationsPage embedded /> : null}
      {tab === 'robots' ? <TestingPage embedded /> : null}
      {tab === 'sandbox' ? <SandboxPage embedded /> : null}
    </div>
  );
}
```

Create `trading-overview.tsx` by moving the operational part of the current overview:

- `useQuery(['positions'], fetchPositions)` and `fetchPortfolioTokenSummaries`.
- `useWatchlistLogos`.
- `buyToken` / `sellGroups` state and the two `TokenTradeDrawer` renders.
- `openTradeGroup`: closed group navigates to `/trading/trades/$tradeId`; active group sets `sellGroups`.
- Render `SwapReviewPanel` and `SwapRecoveryPanel`.
- Render a compact one-line summary using `data.equityUsd` and `data.cashUsd`.
- Render the `Портфель по токенам` card with `PortfolioTokenRow`.
- Do **not** import or render `PortfolioEquityCard`, `StatCard`, `fetchReports` or `fetchDashboardSummary`.

Create `apps/web/src/features/finance/statistics/crypto-statistics.tsx` by moving the old overview statistics block into `CryptoStatistics`:

- Queries: `fetchPositions`, `fetchReports`, `fetchDashboardSummary`.
- Render the `PortfolioEquityCard` and the four `StatCard`s (`Стоимость позиций`, `Капитал`, `Профит-фактор`, `Мои инвестиции`).
- Render `<ReportsPage embedded />` below.
- Handle positions pending/error with `LoadingRows` / `ErrorState`.

Modify `testing-page.tsx` to accept `{ embedded = false }` and hide its `PageHeader` when embedded, matching `OperationsPage` and `SandboxPage`.

- [ ] **Step 4: Add the Trading routes**

In `apps/web/src/app/router.tsx`, import `TradingPage` and add routes that render it with the correct tab:

- `/trading` and `/trading/overview` → `overview`
- `/trading/tokens` → `tokens`
- `/trading/operations` → `operations`
- `/trading/robots` → `robots`
- `/trading/sandbox` → `sandbox`
- `/trading/trades/$tradeId` → `TradeDetailPage`

Keep all existing routes untouched in this task. Add the new routes to the `routeTree` children.

- [ ] **Step 5: Run the tests and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/trading/trading-tabs.test.ts`
Expected: PASS.

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/trading apps/web/src/features/finance/statistics/crypto-statistics.tsx apps/web/src/features/testing/testing-page.tsx apps/web/src/app/router.tsx
git commit -m "feat: add trading section and operational overview"
```

---

### Task 3: Finance section with operational and statistics tabs

**Files:**

- Create: `apps/web/src/features/finance/finance-tabs.ts`
- Create: `apps/web/src/features/finance/finance-tabs.test.ts`
- Create: `apps/web/src/features/finance/finance-overview.tsx`
- Create: `apps/web/src/features/finance/finance-operations.tsx`
- Create: `apps/web/src/features/finance/finance-statistics.tsx`
- Modify: `apps/web/src/features/finance/finance-view-model.ts`
- Modify: `apps/web/src/features/finance/finance-view-model.test.ts`
- Modify: `apps/web/src/features/finance/finance-page.tsx`
- Modify: `apps/web/src/app/router.tsx`
- Reuse: `apps/web/src/features/finance/finance-visuals.tsx` (`FinanceAccountsBlock`, `FinanceCategoriesBlock`, `FinanceMonthsBlock`). Move the local `Kpi` helper from `finance-page.tsx` into `finance-visuals.tsx` and export it; do not duplicate it.
- Reuse: `apps/web/src/features/finance/statistics/crypto-statistics.tsx` from Task 2

**Interfaces:**

- Consumes: `SectionTabs`; `fetchFinanceAccounts`, `fetchFinanceCategories`, `fetchFinanceJournal`, `fetchFinanceSummary`, `fetchFinanceFxRates`; `FinanceOperationDialog`, `FinanceCreditDialog`, `FinanceAccountDialog`, `FinanceCategoryDialog`.
- Produces:
  - `export type FinanceTab = 'overview' | 'operations' | 'accounts' | 'categories' | 'statistics';`
  - `export const financeTabs: ReadonlyArray<{ value: FinanceTab; label: string }>;`
  - `export interface FinanceJournalRow { id: string; type: 'income' | 'expense' | 'transfer'; date: string; title: string; subtitle: string; amount: string; currency: FinanceCurrency; baseAmount: string; transaction?: FinanceTransaction; transfer?: FinanceTransfer; archived: boolean; }`
  - `export function financeJournalRows(journal: FinanceJournalResponse, accountById: Map<string, FinanceAccountWithBalance>, categoryById: Map<string, FinanceCategory>): FinanceJournalRow[]`
  - `export function FinancePage({ tab }: { tab: FinanceTab }): JSX.Element`
  - `export function FinanceOverview(props: { accounts: FinanceAccountWithBalance[]; recent: FinanceJournalRow[]; onEdit: (row: FinanceJournalRow) => void; onNewIncome: () => void; onNewExpense: () => void; onTransfer: () => void; }): JSX.Element`
  - `export function FinanceOperations(props: { accounts: FinanceAccountWithBalance[]; categories: FinanceCategory[]; onEdit: (row: FinanceJournalRow) => void; }): JSX.Element`
  - `export function FinanceStatistics(props: { accounts: FinanceAccountWithBalance[]; categories: FinanceCategory[]; }): JSX.Element`

- [ ] **Step 1: Write the failing finance tabs test**

Create `apps/web/src/features/finance/finance-tabs.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { financeTabs } from './finance-tabs';

describe('financeTabs', () => {
  it('contains the five finance tabs in order', () => {
    expect(financeTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'operations',
      'accounts',
      'categories',
      'statistics',
    ]);
    expect(financeTabs.map((tab) => tab.label)).toEqual([
      'Обзор',
      'Операции',
      'Счета',
      'Категории',
      'Статистика',
    ]);
  });
});
```

- [ ] **Step 2: Write the failing journal row test**

Add to `apps/web/src/features/finance/finance-view-model.test.ts` a test for `financeJournalRows`:

- one transaction with `kind: 'expense'`, a known account and category;
- one transfer with `kind: 'transfer'`, known from/to accounts;
- assert the returned rows contain the joined subtitle and the transaction/transfer references.

Use the existing fixture helpers in that test file where possible; otherwise construct `FinanceTransaction` and `FinanceTransfer` literals with the required contract fields.

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/finance/finance-tabs.test.ts src/features/finance/finance-view-model.test.ts`
Expected: FAIL — `finance-tabs` and `financeJournalRows` do not exist.

- [ ] **Step 4: Extract the journal row builder and implement the Finance section**

Move the current `journalRows()` body from `finance-page.tsx` into `financeJournalRows` in `finance-view-model.ts`. Keep the same row shape and ordering (transactions then transfers, archived filter handled by the caller). Export the row type.

Create `finance-tabs.ts` and `finance-overview.tsx`:

- Overview shows a quick-action row (`Доход`, `Расход`, `Перевод`), a compact accounts card with each account's balance and a link/button to `/finance/accounts`, and a `Последние операции` card with up to five rows from the `recent` prop. Each operation is a button that calls `onEdit(row)` for transactions/transfers.
- No KPI grid, no category block and no monthly chart in Overview.

Create `finance-operations.tsx`:

- Own `period`, `journalFilter`, and the `fetchFinanceJournal` query.
- Render the existing period selector, filter buttons, table, edit/cancel actions, and loading/error states.
- Call `onEdit(row)` for edit; keep archive mutations inside this component and invalidate `finance-journal`, `finance-summary`, `finance-accounts`.

Create `finance-statistics.tsx`:

- Own `view: 'finance' | 'crypto'` (default `finance`), `period`, `summary`, `fxRates`.
- Initialize `view` from `new URLSearchParams(window.location.search).get('view')`; `crypto` selects the crypto sub-tab, anything else selects finance. On change, update state and `window.history.replaceState(null, '', `/finance/statistics?view=${next}`)` so the sub-tab is deep-linkable.
- Render a `SegmentedControl` for `Финансы` / `Крипта` with `role="tablist"`.
- Finance view: move the existing six KPI cards, `FinanceAccountsBlock`, `FinanceCategoriesBlock`, and `FinanceMonthsBlock` from the old Finance Overview; keep the existing period selector and invalid-period handling. Move the local `Kpi` helper into `finance-visuals.tsx` and import it here.
- Crypto view: `<CryptoStatistics />`.
- Use the existing `finance-visuals` blocks and `finance-view-model` helpers.

Refactor `finance-page.tsx`:

- Accept `tab: FinanceTab`.
- Query `accounts`, `categories`, `fxRates`, and `recent` (`fetchFinanceJournal({ limit: 5 })`).
- Keep the account/category/credit/operation dialog state and mutations in `FinancePage`.
- Render `SectionTabs title="Финансы"` with a `Новая операция` action that opens the operation dialog, and switch:
  - `overview` → `FinanceOverview` with `onEdit` opening the operation dialog for transaction/transfer rows
  - `operations` → `FinanceOperations`
  - `accounts` → existing accounts JSX
  - `categories` → existing categories JSX
  - `statistics` → `FinanceStatistics`
- Remove the old global `summary`-based loading/error gate; each tab handles its own loading/error.
- Remove the old analytics JSX from the `overview` branch after moving it to `FinanceStatistics`.
- Keep the operation, credit, account and category dialogs at the page level and pass `onEdit`/quick-action callbacks down.

- [ ] **Step 5: Add the Finance routes**

In `apps/web/src/app/router.tsx`, import `FinancePage` (already imported) and add:

- `/finance` → `FinancePage tab="overview"`
- `/finance/overview` → `FinancePage tab="overview"`
- `/finance/operations` → `FinancePage tab="operations"`
- `/finance/accounts` → `FinancePage tab="accounts"`
- `/finance/categories` → `FinancePage tab="categories"`
- `/finance/statistics` → `FinancePage tab="statistics"`

Keep the existing `/finance` route conflict-free: replace the old single route with the new set, or use a child route. Add the new routes to the route tree.

- [ ] **Step 6: Run the tests and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/finance/finance-tabs.test.ts src/features/finance/finance-view-model.test.ts`
Expected: PASS.

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/features/finance apps/web/src/app/router.tsx
git commit -m "feat: split finance into operations and statistics"
```

---

### Task 4: Workspace section

**Files:**

- Create: `apps/web/src/features/workspace/workspace-tabs.ts`
- Create: `apps/web/src/features/workspace/workspace-tabs.test.ts`
- Create: `apps/web/src/features/workspace/workspace-page.tsx`
- Modify: `apps/web/src/features/tasks/tasks-page.tsx`
- Modify: `apps/web/src/features/notes/notes-page.tsx`
- Modify: `apps/web/src/app/router.tsx`

**Interfaces:**

- Consumes: `SectionTabs`, `TasksPage`, `NotesPage`.
- Produces:
  - `export type WorkspaceTab = 'tasks' | 'notes';`
  - `export const workspaceTabs: ReadonlyArray<{ value: WorkspaceTab; label: string }>;`
  - `export function WorkspacePage({ tab }: { tab: WorkspaceTab }): JSX.Element`
  - `TasksPage({ embedded = false }: { embedded?: boolean })`
  - `NotesPage({ embedded = false }: { embedded?: boolean })`

- [ ] **Step 1: Write the failing workspace tabs test**

Create `apps/web/src/features/workspace/workspace-tabs.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { workspaceTabs } from './workspace-tabs';

describe('workspaceTabs', () => {
  it('contains Tasks and Notes', () => {
    expect(workspaceTabs.map((tab) => tab.value)).toEqual(['tasks', 'notes']);
    expect(workspaceTabs.map((tab) => tab.label)).toEqual(['Задачи', 'Заметки']);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/workspace/workspace-tabs.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement embedded modes and the Workspace page**

Modify `TasksPage` and `NotesPage`:

- Add `{ embedded = false }: { embedded?: boolean } = {}` parameters.
- Wrap the existing `PageHeader` in `{embedded ? null : ...}`. Keep all other content and actions.

Create `workspace-page.tsx`:

```tsx
export function WorkspacePage({ tab }: { tab: WorkspaceTab }) {
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <SectionTabs
        title="Рабочее пространство"
        ariaLabel="Разделы рабочего пространства"
        value={tab}
        tabs={workspaceTabs}
        onChange={(next) =>
          void navigate({ to: next === 'tasks' ? '/workspace/tasks' : '/workspace/notes' })
        }
      />
      {tab === 'tasks' ? <TasksPage embedded /> : null}
      {tab === 'notes' ? <NotesPage embedded /> : null}
    </div>
  );
}
```

- [ ] **Step 4: Add Workspace routes**

In `router.tsx`, add:

- `/workspace` → `WorkspacePage tab="tasks"`
- `/workspace/tasks` → `WorkspacePage tab="tasks"`
- `/workspace/notes` → `WorkspacePage tab="notes"`

Keep `/tasks` and `/notes` until Task 8 removes them.

- [ ] **Step 5: Run the test and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/workspace/workspace-tabs.test.ts`
Expected: PASS.

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/workspace apps/web/src/features/tasks/tasks-page.tsx apps/web/src/features/notes/notes-page.tsx apps/web/src/app/router.tsx
git commit -m "feat: add workspace section"
```

---

### Task 5: Secure section

**Files:**

- Create: `apps/web/src/features/secure/secure-tabs.ts`
- Create: `apps/web/src/features/secure/secure-tabs.test.ts`
- Create: `apps/web/src/features/secure/secure-page.tsx`
- Modify: `apps/web/src/features/vault/vault-page.tsx`
- Modify: `apps/web/src/app/router.tsx`

**Interfaces:**

- Consumes: `SectionTabs`, `VaultPage`.
- Produces:
  - `export type SecureTab = 'passwords';`
  - `export const secureTabs: ReadonlyArray<{ value: SecureTab; label: string }>;`
  - `export function SecurePage({ tab }: { tab: SecureTab }): JSX.Element`
  - `VaultPage({ embedded = false }: { embedded?: boolean })`

- [ ] **Step 1: Write the failing secure tabs test**

Create `apps/web/src/features/secure/secure-tabs.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { secureTabs } from './secure-tabs';

describe('secureTabs', () => {
  it('contains the Passwords tab', () => {
    expect(secureTabs.map((tab) => tab.value)).toEqual(['passwords']);
    expect(secureTabs.map((tab) => tab.label)).toEqual(['Пароли']);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/secure/secure-tabs.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the Secure section**

Modify `VaultPage`:

- Add `{ embedded = false }: { embedded?: boolean } = {}`.
- Wrap its `PageHeader` in `{embedded ? null : ...}`. Keep the unlock form and all vault behavior unchanged.

Create `secure-page.tsx`:

```tsx
export function SecurePage({ tab }: { tab: SecureTab }) {
  return (
    <div className="space-y-6">
      <SectionTabs
        title="Хранилище"
        ariaLabel="Разделы хранилища"
        value={tab}
        tabs={secureTabs}
        onChange={() => undefined}
      />
      {tab === 'passwords' ? <VaultPage embedded /> : null}
    </div>
  );
}
```

Do not add a Files tab or placeholder in this phase.

- [ ] **Step 4: Add Secure routes**

In `router.tsx`, add:

- `/secure` → `SecurePage tab="passwords"`
- `/secure/passwords` → `SecurePage tab="passwords"`

Keep `/vault` until Task 8.

- [ ] **Step 5: Run the test and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/secure/secure-tabs.test.ts`
Expected: PASS.

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/secure apps/web/src/features/vault/vault-page.tsx apps/web/src/app/router.tsx
git commit -m "feat: add secure section"
```

---

### Task 6: Notification bell and panel

**Files:**

- Create: `apps/web/src/features/notifications/notifications-panel.tsx`
- Create: `apps/web/src/features/notifications/notifications-panel.test.tsx`
- Create: `apps/web/src/features/notifications/notifications-panel-context.tsx`
- Create: `apps/web/src/features/notifications/notification-bell.tsx`
- Modify: `apps/web/src/app/root-layout.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-feed.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-page.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-cards.test.tsx`

**Interfaces:**

- Consumes: `NotificationRow` (`compact`), `fetchNotifications`, `markAllNotificationsRead`, `clearNotifications`, `fetchNotificationUnreadCount`, `useConfirm`.
- Produces:
  - `export function NotificationsPanelContent(props: { notifications: Notification[]; isPending: boolean; isError: boolean; onRetry: () => void; onClear: () => void; onMarkAll: () => void; onNavigate: () => void; }): JSX.Element`
  - `export function NotificationsPanelProvider({ children }: { children: ReactNode }): JSX.Element`
  - `export function useNotificationsPanel(): { open: () => void }`
  - `export function NotificationBell({ unreadCount }: { unreadCount: number }): JSX.Element`

- [ ] **Step 1: Write the failing panel test**

Create `apps/web/src/features/notifications/notifications-panel.test.tsx` using `renderToStaticMarkup`:

- Render `NotificationsPanelContent` with one unread notification; assert the title, body, `новое` badge, `Прочитать все` and `Очистить`.
- Render with an empty array; assert `Уведомлений пока нет`.

Use a `Notification` fixture like the existing `notification-row.test.tsx`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/notifications/notifications-panel.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the panel and provider**

`NotificationsPanelContent`:

- Header row: `Уведомления`, optional unread count, `Прочитать все`, `Очистить`.
- Body: `LoadingRows` when pending, `ErrorState` when error, empty card when no rows, otherwise a `space-y-2` list of `<NotificationRow compact ... />`.
- Use `onNavigate` after a row link click (the row itself owns the link; attach `onClick={onNavigate}` on the wrapper).
- The `Очистить` action is disabled when there are no rows.

`NotificationsPanelProvider`:

- Context with `open: () => void`.
- Holds `open` state.
- When open, query `fetchNotifications(8)`; use `useMutation` for mark-all and clear.
- On data load with `unreadCount > 0`, call mark-all once. Guard with a `useRef(false)` reset when the panel closes.
- Render `{children}` and, when open, a fixed panel:
  ```tsx
  <div className="fixed inset-x-2 top-16 z-50 w-auto rounded-xl border border-zinc-200 bg-white shadow-2xl md:inset-x-auto md:right-6 md:w-[380px]">
    <NotificationsPanelContent ... />
  </div>
  ```
- Outside click and Escape close the panel. Use a `useEffect` with `mousedown`/`keydown` listeners.
- Invalidate `['notifications']` and `['notifications-unread-count']` after mark-all/clear.

`NotificationBell`:

- Button with `NavIcon name="notifications"`, `aria-label="Уведомления"`.
- Badge with `unreadCount` when greater than zero (`99+` cap).
- `onClick={() => openNotifications()}`.

Modify `root-layout.tsx`:

- Wrap the app shell in `NotificationsPanelProvider`.
- Add `<NotificationBell unreadCount={unreadCount} />` before the theme group.
- Keep the existing sidebar notifications link until Task 8.

Modify `dashboard-feed.tsx`:

- `NotificationsCard` accepts `onOpenAll?: () => void`; replace the `/notifications` Link with a button calling it.
- `NotesCard` link becomes `/workspace/notes`.
- `DashboardPage` passes `onOpenAll={openNotifications}` from `useNotificationsPanel()`.
- `dashboard-page.tsx` "Все задачи" link becomes `/workspace/tasks`.
- Update `dashboard-cards.test.tsx` expected hrefs.

- [ ] **Step 4: Run the tests and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/notifications/notifications-panel.test.tsx src/features/dashboard/dashboard-cards.test.tsx`
Expected: PASS.

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/notifications apps/web/src/app/root-layout.tsx apps/web/src/features/dashboard
git commit -m "feat: add notification bell and panel"
```

---

### Task 7: Backend hrefs for new routes

**Files:**

- Modify: `apps/api/src/modules/notifications/trading-notifications.service.ts`
- Modify: `apps/api/src/modules/notifications/trading-notifications.spec.ts`
- Modify: `apps/api/src/modules/accounting/capital-alert.service.ts`
- Modify: `apps/api/src/modules/pending-orders/order-protection-runner.service.ts`
- Modify: `apps/api/src/modules/swap/swap-accounting-repair.service.ts`
- Modify: `apps/api/src/modules/swap/swap-reconciler.service.ts`
- Modify: `apps/api/src/modules/system/data-quality.service.ts`

**Interfaces:**

- Consumes: the new canonical routes from the design.
- Produces: notification and data-quality `href` values that resolve under the new shell.

- [ ] **Step 1: Update the expected hrefs in the existing notification spec**

In `trading-notifications.spec.ts`, change:

- `/trades/group-1` → `/trading/trades/group-1`
- `/portfolio#robots` → `/trading/robots`

- [ ] **Step 2: Run the spec to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/notifications/trading-notifications.spec.ts`
Expected: FAIL — service still returns old hrefs.

- [ ] **Step 3: Update all backend hrefs**

Apply the mapping:

- `/portfolio#overview` → `/trading`
- `/portfolio#tokens` → `/trading/tokens`
- `/portfolio#robots` → `/trading/robots`
- `/portfolio#orders` → `/trading`
- `/trades/` → `/trading/trades/`
- `/portfolio` generic → `/trading`
- `/operations` in data-quality → `/trading/operations`

Update `capital-alert.service.ts`, `order-protection-runner.service.ts`, `swap-accounting-repair.service.ts`, `swap-reconciler.service.ts`, and the SQL literals in `data-quality.service.ts`.

- [ ] **Step 4: Run the API tests**

Run: `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/notifications/trading-notifications.spec.ts`
Expected: PASS.

Run: `npx pnpm@10.20.0 --filter @nexter/api typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/notifications apps/api/src/modules/accounting/capital-alert.service.ts apps/api/src/modules/pending-orders/order-protection-runner.service.ts apps/api/src/modules/swap/swap-accounting-repair.service.ts apps/api/src/modules/swap/swap-reconciler.service.ts apps/api/src/modules/system/data-quality.service.ts
git commit -m "fix: point backend links at new section routes"
```

---

### Task 8: Switch navigation, remove old routes, and clean up links

**Files:**

- Modify: `apps/web/src/app/root-layout.tsx`
- Modify: `apps/web/src/app/router.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-feed.tsx`
- Modify: `apps/web/src/features/dashboard/dashboard-page.tsx`
- Modify: `apps/web/src/features/notifications/notification-row.test.tsx`
- Delete: `apps/web/src/features/portfolio/portfolio-page.tsx`
- Delete: `apps/web/src/features/portfolio/portfolio-tabs.ts`
- Delete: `apps/web/src/features/portfolio/portfolio-tabs.test.ts`
- Delete: `apps/web/src/features/notifications/notifications-page.tsx`
- Possibly modify: any file with stale `/portfolio`, `/watchlist`, `/operations`, `/sandbox`, `/statistics`, `/reports`, `/trades`, `/tasks`, `/notes`, `/notifications`, `/vault` links.

**Interfaces:**

- Consumes: `mainNavigation` from Task 1; all new routes from Tasks 2–5; `NotificationBell`/provider from Task 6.
- Produces: the six-item shell, no old routes, all internal links on canonical paths.

- [ ] **Step 1: Switch the root layout to `mainNavigation`**

In `root-layout.tsx`:

- Remove `cryptoPaths`, `topNavigation`, `afterCryptoNavigation`, and the `cryptoActive` special case.
- Render `mainNavigation` in the desktop and mobile nav.
- Mark an item current when `pathname === item.to || pathname.startsWith(item.to + '/')`, so `/trading/tokens` keeps the Trading item active and `/finance/statistics` keeps Finance active. Apply the same active class and `aria-current="page"` used by the current crypto link.
- Remove the sidebar unread badge block; the bell owns it.
- Add the notification bell/provider from Task 6 if not already added.
- Keep the footer lock/logout actions.

- [ ] **Step 2: Remove old routes and add the complete new route tree**

In `router.tsx`:

- Delete imports and route definitions for `/portfolio`, `/watchlist`, `/operations`, `/sandbox`, `/statistics`, `/reports`, `/trades` (list), `/tasks`, `/notes`, `/notifications`, `/vault`.
- Keep `/trades/$tradeId`? No — replace it with `/trading/trades/$tradeId` (Task 2 already added it). Delete the old detail route.
- Keep `/finance` as `FinancePage tab="overview"` and add `/finance/overview`, `/finance/operations`, `/finance/accounts`, `/finance/categories`, `/finance/statistics`.
- Add `/workspace`, `/workspace/tasks`, `/workspace/notes`.
- Add `/secure`, `/secure/passwords`.
- Keep `/import`, `/swap`, `/settings/*`.
- Update `/swap`'s redirect from `/portfolio` to `/trading`.
- Remove the deleted pages from the route tree.

- [ ] **Step 3: Delete obsolete page files and fix internal links**

Delete `portfolio-page.tsx`, `portfolio-tabs.ts`, `portfolio-tabs.test.ts`, and `notifications-page.tsx`.

Run `rg -n "'/portfolio|'/watchlist|'/operations|'/sandbox|'/statistics|'/reports|'/trades|'/tasks|'/notes|'/notifications|'/vault" apps/web/src` and update every remaining internal link:

- dashboard notes → `/workspace/notes`
- dashboard tasks → `/workspace/tasks`
- `trade-detail-page.tsx` back link → `/trading`
- notification test hrefs → `/trading/robots`
- any `Link` to a removed route → the equivalent new route or a button that opens the notification panel.

Run `npx pnpm@10.20.0 --filter @nexter/web typecheck`; TanStack's typed links will fail for any missed stale route.

- [ ] **Step 4: Run web unit tests and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web test`
Expected: all existing web tests pass (update the dashboard href expectations).

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web/src
git commit -m "feat: switch shell to six domain sections"
```

---

### Task 9: E2E updates and final verification

**Files:**

- Modify: `apps/e2e/tests/phase5.spec.ts`
- Modify: `apps/e2e/tests/swap.spec.ts`
- Modify: `apps/e2e/tests/mobile.spec.ts`

**Interfaces:**

- Consumes: the new shell and routes.
- Produces: E2E coverage for the six sections, notifications panel, statistics split, workspace, secure, mobile nav, and removed routes.

- [ ] **Step 1: Update `phase5.spec.ts` URLs and tab assertions**

Replace:

- `/operations` → `/trading/operations`
- `/statistics` → `/finance/statistics?view=crypto`
- `/sandbox` → `/trading/sandbox`
- `/portfolio` → `/trading`
- `/watchlist` → `/trading/tokens`

Remove the old `/trades` redirect assertion. Remove the Orders tab block and instead assert:

```ts
await expect(page.getByRole('tab', { name: 'Ордера' })).toHaveCount(0);
```

Update headings:

- `Трейдинг` is the section title; the Overview tab is active.
- The `Профит-фактор` assertion moves to the crypto statistics view.
- The watchlist `Токены` page is embedded; assert the `Токены` tab is selected and `token-block-XNY` is visible, not a standalone heading.

Add shell assertions near the start of the portfolio block:

```ts
const nav = page.getByRole('navigation', { name: 'Основная навигация' });
for (const label of [
  'Дашборд',
  'Трейдинг',
  'Финансы',
  'Рабочее пространство',
  'Хранилище',
  'Настройки',
]) {
  await expect(nav.getByRole('link', { name: label })).toBeVisible();
}
await expect(nav.getByRole('link', { name: 'Уведомления' })).toHaveCount(0);
await expect(nav.getByRole('link', { name: 'Задачи' })).toHaveCount(0);
await expect(nav.getByRole('link', { name: 'Заметки' })).toHaveCount(0);
```

Add a notification panel block:

- Click the header bell (`getByRole('button', { name: 'Уведомления' })`).
- Expect `Уведомления` panel content and, if the fixture has notifications, at least one row; otherwise the empty state.
- Close with Escape.

Add a Finance statistics block:

- `page.goto('/finance/statistics?view=crypto')`
- Expect the `Крипта` sub-tab active and the P&L chart.
- Click `Финансы` and expect the finance KPI cards.
- Select `Свой период`, set the start date after the end date, and expect `Дата начала не может быть позже даты конца.` while the page remains usable.

Add direct nested-route checks:

- `page.goto('/trading/tokens')`; expect the `Токены` tab to have `aria-selected="true"`.
- `page.goto('/finance/statistics?view=crypto')`; expect the `Крипта` sub-tab to have `aria-selected="true"`.

Add Workspace:

- `page.goto('/workspace/tasks')`; expect the `Задачи` tab active and the tasks content.
- Click `Заметки`; expect the notes content.

Add Secure:

- `page.goto('/secure/passwords')`; expect the `Пароли` tab active and the vault unlock form.

Add removed route:

- For each of `/portfolio`, `/statistics`, `/tasks`, load the path and expect `Страница не найдена`.

- [ ] **Step 2: Update `swap.spec.ts`**

- `/watchlist` → `/trading/tokens`
- `/operations` → `/trading/operations`
- `/portfolio#orders` → `/trading`
- Keep the buy drawer and no-scroll assertions.

- [ ] **Step 3: Update `mobile.spec.ts`**

- The mobile nav link is `Трейдинг`, not `Крипта`.
- Clicking it goes to `/trading`.
- Statistics is no longer a Trading tab; navigate to `/finance/statistics?view=crypto` directly.
- `/operations` → `/trading/operations`.
- `/watchlist` → `/trading/tokens`.
- `/swap` still redirects to `/trading`.
- The nav should contain the six new labels and no `Уведомления`, `Задачи`, `Заметки`.

- [ ] **Step 4: Run the E2E suite**

Run:

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:55574/nexter_test" npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/phase5.spec.ts tests/swap.spec.ts tests/mobile.spec.ts
```

Expected: all pass.

- [ ] **Step 5: Run the full verification**

Run:

```bash
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 test
npx pnpm@10.20.0 --filter @nexter/api build
npx pnpm@10.20.0 --filter @nexter/web build
```

Expected: all exit 0; the full test suite reports the same or greater pass count and no failures.

- [ ] **Step 6: Commit**

```bash
git add apps/e2e/tests
git commit -m "test: cover six-section shell and notification panel"
```

---

## Self-review checklist

- Spec coverage: six-section shell, Trading without Orders/Statistics, Finance statistics split, Workspace, Secure passwords, notification panel, route removal, backend hrefs, E2E.
- Type consistency: `TradingTab`, `FinanceTab`, `WorkspaceTab`, `SecureTab`, `financeJournalRows`, and the section route maps match the task interfaces.
- No redirects: old routes are deleted, and the E2E test asserts the not-found state.
- No schema or API business-logic changes: only href strings and frontend composition.
- Review Focus tests: Task 9 covers direct nested routes, crypto invalid period, mobile nav, and removed routes; Task 6 covers the notification panel empty state.
