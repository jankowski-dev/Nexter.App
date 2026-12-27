> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Finance redesign — design and integration

Date: 2026-12-17
Status: implemented, verified locally (deployment evidence added after rollout)

## Owner approval and final feedback

The owner reviewed the local interactive mockup (`design-preview/finance/`, `ARCHITECTURE.md`) and approved production integration with two final adjustments:

1. **Shared controls keep the app-wide layout.** Search, sorting and `Новая операция` must sit where they sit on Trading/Workspace pages. Finance uses `PageHeader` (sort + search in the header on Journal), a section-tabs row with `Новая операция` on the right, and shared `FilterTabs` for data filters. Filter dropdowns are not used.
2. **No circular category charts.** The donut/ring charts were removed from category expenses in Overview and Statistics. Expenses are rendered as ranked lists with share bars; the only chart is the income/expense bar chart.

The rest of the approved mockup (light cards, violet accent, green income/rose expense, mono figures, capital strip, journal drawer, account/category cards, statistics cockpit) is implemented.

## Information architecture

```
Finance
├── Обзор       /finance                 (alias /finance/overview)
├── Журнал      /finance/journal         (/finance/operations → redirect)
├── Счета       /finance/accounts        (internal FilterTabs «Счета / Категории»;
│                                         /finance/categories → accounts?section=categories)
└── Статистика  /finance/statistics      (?view=crypto → /trading/statistics)
```

- Top-level tabs: `Обзор`, `Журнал`, `Счета`, `Статистика`.
- Categories are managed inside `Счета` with shared `FilterTabs` (counts in chips).
- Legacy `/finance/operations` and `/finance/categories` redirect to the new routes. The old Finance → Statistics `Крипта` sub-view is removed; Trading → Statistics is the single crypto statistics source and the old URL redirects there.
- `Новая операция` opens the existing operation drawer (transaction/transfer); no accounting behavior changed.

## Screens

### Обзор

- **Капитал**: net worth in BYN, assets/liabilities, asset composition bar (cash/cards, FX accounts, investments), quick actions `Доход / Расход / Перевод`, FX rates note. Data comes from `/finance/accounts` + `/finance/summary`.
- **Движение денег**: month stepper (`‹ Декабрь 2026 ›`), 4 metrics (income, expenses including credit repayment, net flow, savings rate), grouped SVG bar chart for the last 8 months with hover tooltip, legend with credit repayment note. Selected month updates metrics/chart/categories; capital/accounts stay current.
- **Расходы по категориям**: ranked category list (top 6 + `Прочие (N)`) with amounts, counts, share and progress bars; button opens `Счета → Категории`. No donut.
- **Счета**: compact tiles for active accounts with kind icon, currency/rate and balance (BYN equivalent for FX), dashboard marker; totals strip; `Управлять` and empty state.
- **Последние операции**: 6 recent active rows with direction icon, amount and BYN equivalent; click opens the operation drawer; `Весь журнал` opens Journal.

### Журнал

- `PageHeader` actions: sort menu (`По дате / По сумме`) + search (same styling/placement as Trading Journal).
- Section-tabs row: top tabs + `Новая операция` on the right.
- Shared `FilterTabs`: `Все / Доходы / Расходы / Переводы / Отменённые` with counts; month stepper on the right.
- Month summary strip from `/finance/summary` (income, expenses, net flow, savings rate).
- Rows grouped by day (date heading, operation count, day net); amount sort switches to a flat list. Each row has edit and reversible archive actions; clicking opens the existing operation drawer. Search filters by title/subtitle/amount/date; archived rows are shown only in `Отменённые` and can be restored.
- Month range is sent to `/finance/journal` with `includeArchived=true`; active/cancelled views are filtered locally and summary remains based on active operations.

### Счета и Категории

- Internal `FilterTabs` with counts; toolbar actions differ by sub-view.
- **Счета**: totals (assets, liabilities, net worth, FX accounts in BYN), 3-column account cards with kind icon, currency/fx rate, balance in account currency, BYN equivalent, dashboard toggle chip (`На дашборде / Не на дашборде`, calls `PATCH /finance/dashboard-accounts` and invalidates dashboard queries), edit/archive/restore actions, `Получить кредит` and `Новый счёт` buttons, add-account tile. Credit accounts are styled as liabilities.
- **Категории**: two columns `Расходы / Доходы` with `InfoHint` (`Категории для операций.`), usage totals from `/finance/summary?all=true` (operation count + amount for all time), color dot, edit/archive/restore icon actions, `+ Категория` per column and `Новая категория` in the toolbar. Transfer categories stay hidden from this list (system transfer kinds are chosen in the operation drawer).

### Статистика

- Shared `FilterTabs` periods: `Сегодня / Неделя / Месяц / Текущий год / Последний год / Всё время`; range is shown next to tabs, comparison label on the right.
- 4 KPI cards with deltas: income, expenses (inverse tone), net flow, savings rate (percentage points). `all` shows `весь период` chips; periods without income show `—` for savings rate.
- 8 metric cells: average income/day, average expense/day, operations (with active days as the sub-label), largest expense, largest income, categories count, credit repaid, average expense.
- `Доходы и расходы` SVG bar chart with buckets: day = one bar, week = 7 days, month = calendar week ranges (1–7, 8–14, 15–21, 22–end), ytd/year/all = months. Hover tooltip shows income/expense/net.
- `Структура расходов`: ranked category list with bars (no donut), top 6 + rest.
- `Детализация по периодам`: table by bucket (`Период / Доходы / Расходы / Сальдо / Норма`) with totals footer.
- `Источники дохода`: income categories with count, share and amount, plus accounting note (transfers are not income/expense; credit repayment is an expense but does not change net worth).
- Default preset is `month` (calendar month-to-date ending at the browser's local today; previous period is the full previous calendar month). Trading Statistics keeps its own presets.

## API: `GET /api/v1/finance/statistics`

Added contracts in `packages/contracts/src/finance.ts`:

- `financeStatisticsQuerySchema`: `preset` (`day | week | month | ytd | year | all`, default `month`) and optional `anchor` date (`YYYY-MM-DD`; web sends its local today to avoid server timezone drift).
- `financeStatisticsResponseSchema`: `preset`, `bucketKind` (`day | month`), `from/to`, `previousFrom/previousTo`, `totals`, `previous`, `buckets`, `expenseCategories`, `incomeCategories`, and `metrics` (`days`, averages, active days, largest expense/income, categories count, average expense, credit repaid).

Implementation:

- Pure aggregator `apps/api/src/modules/finance/finance-statistics.ts` (`resolveFinanceStatisticsRange`, `buildFinanceStatistics`) with unit tests.
- `FinanceService.statistics` loads active accounts/transactions/transfers/categories and delegates to the pure aggregator; controller route `@Get('statistics')`.
- Accounting rules are reused without changes: only non-archived records; transfer to a credit account from a non-credit account is a principal repayment and counts as an expense/category `Погашение кредита`; other transfers are ignored in income/expense; categories without a category become `Без категории`; all amounts use `Decimal`; no tax logic.
- Known limitation preserved: finance transactions store date only (`occurredOn`) and there are no historical balance snapshots, so statistics v1 shows cash flow/categories/savings, not a net-worth history line.

## Files

- API: `packages/contracts/src/finance.ts`, `apps/api/src/modules/finance/finance-statistics.ts` (+ spec), `finance.service.ts`, `finance.controller.ts`, `apps/api/test/finance.e2e.spec.ts`.
- Web: `apps/web/src/app/router.tsx`, `lib/api.ts`, `features/finance/*` — new `finance-icons.tsx`, `finance-ui.tsx`, `finance-accounts.tsx`, `finance-journal.tsx`, `finance.css`; rebuilt `finance-page.tsx`, `finance-overview.tsx`, `finance-statistics.tsx`, `finance-view-model.ts` (+ helpers tests), `finance-tabs.ts`; removed old `finance-operations.tsx` and dead `finance-visuals.tsx` + test.
- E2E updated for new UI/routes: `finance.spec.ts`, `mobile.spec.ts`, `phase5.spec.ts`, `studio-design.spec.ts` (redirect checks, new Finance flows, shared filter-tab assertions; no acceptance coverage removed).
- Local mockup/spec docs: `design-preview/finance/` (untracked), `docs/superpowers/plans/2026-12-17-finance-redesign.md`.

## Verification

- API unit: `finance-statistics.spec.ts` 4/4.
- API e2e: `test/finance.e2e.spec.ts` 10 passed / 1 skipped (includes new statistics assertions for November 2026 and credit repayment).
- Web: 435 passed in 94 files (new helpers 7 tests; updated tabs test; old visuals test removed with deleted component).
- Playwright: `finance.spec.ts` (including mobile Journal actions/overflow check), `mobile.spec.ts`, `phase5.spec.ts`, `studio-design.spec.ts` green; screenshots reviewed at 1440 and 390 (desktop overview/journal/accounts/categories/statistics, drawer, mobile overview/statistics; 0 horizontal overflow).
- `format:check`, `lint` (0 errors; only pre-existing untracked `design-preview/` warnings), `typecheck`, `build` green.
- Root `pnpm test` full run: packages + web green; API 354 passed / 210 skipped, with pre-existing `test/app.e2e.spec.ts` `beforeAll` hook timing out under full-suite load when the local default database is unreachable. That file passes isolated (2 passed / 1 skipped); the Finance API e2e and unit specs pass separately.
- Independent review found 3 Important issues; all fixed in the follow-up pass: mobile Journal layout/actions (explicit cell hiding, visible edit/cancel actions), keyboard semantics of Journal rows (removed nested `role="button"`), dark-theme contrast (violet/link/chip/delta tokens and chart CSS variables with dark overrides). Minor copy/state issues fixed too: expense KPI count pluralization, income-source subtitle range, `нет данных` delta label when previous income is absent, clamped partial-year month buckets, dashboard-toggle disabled until loaded, dashboard cache invalidation after Journal actions, recent operations loading/error state, capital composition parity with summary, account count includes archived cards, truncation notice at 500 rows, and removal of orphaned old crypto statistics component. Deferred minor: pruning unused mockup CSS blocks and legacy helper exports.

## Rollout / rollback

- Deployed commit `6c43925`; Railway deployment `e14e1d46-b87a-475c-b3d7-1372e5fab4f9` reached `SUCCESS` (build 02:17:19, deploy 02:17:46, success 02:18:12 local).
- Pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-16T22-52-36-483Z.dump.enc` (40,216,295 bytes; plaintext dump SHA-256 `81a98498467edfa85b739436cb720460d705607184c436734a71ac9e81d970a5`, encrypted SHA-256 `4b65e4d5a98f5b177f113f9ac8d9915818d5fcad33ef66888bda10a0c6d1f591`, createdAt `2026-12-16T22:53:45.252Z`).
- Baseline before deploy: commit `3a9fee2`, deployment `1dee1a14-136a-4aec-bc2e-c181fa2286c1`, `/health`/`/ready` 200, bundle `assets/index-BUqln7Cq.js` / `assets/index-_NY2dJP1.css`.
- Production verification: `/health` 200, `/ready` 200 (`database: "ok"`), `/finance`, `/finance/journal`, `/finance/accounts`, `/finance/statistics`, `/finance/operations`, `/finance/categories`, `/finance/statistics?view=crypto`, `/trading/statistics`, `/login` all 200 serving new bundle `assets/index-3hjBVsaQ.js` / `assets/index-BtQZmNdP.css` (contains `finance/journal` and `finance-workspace`); unauthenticated `/api/v1/finance/statistics?preset=month` and `/api/v1/finance/summary` return 401.
- Migrations: unchanged at 66; no schema/data migration.
- Rollback: redeploy previous image `1dee1a14-136a-4aec-bc2e-c181fa2286c1` (commit `3a9fee2`) in Railway and verify `/health`, `/ready` and old bundle. The additive `/finance/statistics` endpoint is backward compatible and requires no data rollback. The old route redirects remain in the new bundle; rolling back restores the old five-tab UI and old API behavior.

## Post-rollout fix: shared control typography

Owner feedback after the first deploy: the Finance inner-card typography was intentionally enlarged, but section tabs, `Новая операция`, sort/search and inputs must stay at the same size as everywhere else in the app. Root cause: the scoped mockup CSS included `button, input, select, textarea { font: inherit; }` and `button { cursor: pointer; }` resets inside `.finance-workspace`, overriding Tailwind text-size utilities on shared controls. Fix `6cb38c6` removes those resets (custom Finance classes keep cursor feedback) and adds a Playwright regression comparing the computed style of Finance Journal controls with Trading Journal controls. Deployed as `f4366692-9ffa-45ee-92f5-1620d53edfd3`; production bundle `assets/index-BP03Ah_j.js` / CSS `assets/index-h6DsjWPD.css`; `/health`/`/ready` 200. Local UI-kit inventory lives untracked in `design-preview/ui-kit/`.
