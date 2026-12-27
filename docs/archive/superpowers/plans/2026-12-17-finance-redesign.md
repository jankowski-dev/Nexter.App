> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Finance redesign implementation plan

## Goal

Integrate the approved local Finance mockup into production: four top-level tabs (`Обзор`, `Журнал`, `Счета`, `Статистика`), categories nested under `Счета`, shared `FilterTabs` filter chips, shared header control placement (sort + search in `PageHeader`, `Новая операция` on the section-tabs row), no circular category charts, and accounting rules unchanged.

## Tasks

1. **Contracts + API statistics**
   - Add `financeStatisticsPresetSchema`, `financeStatisticsQuerySchema`, `financeStatisticsResponseSchema` and types.
   - Add pure `finance-statistics.ts` resolver/aggregator for day/week/month/ytd/year/all ranges, buckets, comparison totals, categories, and metrics (includes credit repayments in expenses, excludes transfers otherwise).
   - Add `GET /finance/statistics` controller/service endpoint.
   - Cover pure helper with unit tests and finance API e2e test.

2. **Web API + view-model helpers**
   - Add `fetchFinanceStatistics` to `lib/api.ts`.
   - Add formatting helpers: signed money, compact chart values, category colors, grouping top categories, stats range/comparison labels, period helpers.
   - Unit tests for pure helpers.

3. **Routing + tabs**
   - `FinanceTab = overview | journal | accounts | statistics`.
   - Add `/finance/journal`, keep `/finance/operations` redirect; categories redirect to `/finance/accounts?section=categories`; `?view=crypto` on statistics redirects to `/trading/statistics`.
   - Update `finance-tabs.test.ts`.

4. **Finance shell + Overview**
   - Rebuild `finance-page.tsx`: `PageHeader` with journal sort/search actions, section tabs row with `Новая операция` on the right, shared `FilterTabs` in child views.
   - Rebuild `finance-overview.tsx`: capital strip + quick actions, month flow card with SVG chart and tooltip, category list without donut, account tiles, recent operations.
   - Add scoped `finance.css` (mockup visual language, responsive, dark/studio/financial-safe).

5. **Journal**
   - Rebuild `finance-operations.tsx` as journal: shared `FilterTabs` with counts (`Все/Доходы/Расходы/Переводы/Отменённые`), month stepper, summary strip, grouped day list / amount sort, edit + reversible cancel actions.

6. **Accounts + Categories**
   - Build accounts/categories view in `finance-accounts.tsx` with internal shared `FilterTabs` `Счета/Категории`; account cards, totals, credit/new account buttons, dashboard-account chip toggle; category two-column usage lists with edit/archive.

7. **Statistics**
   - Rebuild `finance-statistics.tsx`: shared `FilterTabs` periods, range/comparison, KPI cards with deltas, 8-metric strip, SVG bar chart with tooltip, expense structure without donut, details table, income sources.

8. **E2E + docs + verification**
   - Update finance e2e and route-change assertions in phase5/mobile/studio tests without weakening coverage.
   - Update `docs/decisions.md`, API docs, add spec.
   - Run format, lint, typecheck, web/API tests, build; run available Playwright checks. Deploy only after checks green, with backup/rollback per runbook.
