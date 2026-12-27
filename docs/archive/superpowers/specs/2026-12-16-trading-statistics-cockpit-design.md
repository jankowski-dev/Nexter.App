> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trading → Статистика (Cockpit) — design and rollout

Date: 2026-12-16
Status: deployed (`2c6a736` / `1c13ca33-f88e-4b56-902d-849d4a33b965`)

## Goal

Add a dedicated statistics cockpit to `Trading` (`/trading/statistics`, tab `Статистика` after `Журнал`) using the owner-approved **A · Кокпит** mockup in `design-preview/crypto-statistics/` (local/untracked). The screen must use real FIFO report data, not mock data, and must not change accounting or tax logic.

## Backend

- Endpoint: `GET /api/v1/reports/statistics?preset=day|week|month|ytd|year|all` (default `all`, auth-protected, read-only, owner-scoped).
- Presets in the owner timezone (`settings.timezone`):
  - `day` — today, compared with yesterday;
  - `week` — last 7 days, compared with the previous 7 days;
  - `month` — last 30 days, compared with the previous 30 days;
  - `ytd` — Jan 1 to today, compared with the same dates last year (leap day clamped);
  - `year` — last 365 days, compared with the previous 365 days;
  - `all` — from the first transaction through today, no comparison.
- Current and previous periods call the existing `ReportsService.report`; no FIFO formulas or ledger rules are duplicated. `StatisticsService` adds:
  - summary extras: sales volume (`proceedsUsd`), average win/loss, expectancy, average holding days, active days, max drawdown (Decimal, from equity series), capital start/end, best/worst trade with return to cost basis;
  - comparison deltas: realized P&L, net P&L, volume, trades, win rate in pp, PF delta;
  - buckets: 4-hour blocks for `day`, days for `week`, ten 3-day blocks for `month`, months for `ytd`/`year`/`all` — with realized P&L, fees, gas, deposits, withdrawals, net P&L and trade count. Each trade group is attributed to its last disposal bucket so per-bucket trade counts sum to the period total;
  - equity series: hourly points for `day`; daily snapshots for `week`/`month`; snapshots collapsed to one point per month for `ytd`/`year`/`all`; equity-curve fallback plus live positions when snapshots are unavailable;
  - per-asset `sharePct` (share of absolute realized P&L) and `winRatePct`.
- Edge handling: empty periods return valid zero summaries with zeroed buckets and empty assets; `all` clamps future-only history and bypasses the 3660-day report range cap; snapshot dates use calendar-date semantics (not UTC-shifted labels); response bounds remain validated by Zod contracts.

## Frontend

- Files: `apps/web/src/features/statistics/` (`crypto-statistics-page.tsx`, `crypto-statistics-charts.tsx`, `crypto-statistics-chart-theme.ts`, `crypto-statistics-utils.ts` + tests).
- Layout matches Cockpit: sticky period bar with six pills, date range and comparison note; four KPI cards with delta chips and sparklines; eight-metric strip; Recharts capital / cumulative-P&L area chart with custom tooltip; result waterfall; Recharts realized-P&L bar chart with positive/negative gradient bars and custom tooltip; deal-quality donut/records; asset performance table; period detail table.
- Styling lives in scoped `.cs-*` rules in `styles.css` (light cards, violet accent, green/rose P&L, mono digits, responsive grids). Headings use `h2`, tables have captions/scoped headers, charts have `role="img"` descriptions, and contrast tokens were darkened.
- Period switches show `LoadingRows` (no stale preset data), background refresh is announced via `aria-busy`, empty periods show honest texts such as «За сегодня реализованных сделок не было».
- `recharts@3.11.3` is used only in a lazy-loaded chunk (`crypto-statistics-page-*.js`), keeping the main bundle size unchanged.
- `Finance → Статистика → Крипта` is untouched; `Trading` tabs gain only `Статистика`.

## Verification

- Web tests: `429 passed` (including new formatting/waterfall/chart-data tests).
- API accounting e2e: `22/22` (new statistics test covers empty day/all, all presets, comparisons, bucket sums, trade counts, records with return %, snapshots-backed monthly grouping and drawdown).
- Targeted API unit: `13/13` (`report-period.spec.ts` + date-stabilized `market-data.service.spec.ts`).
- Playwright: `statistics.spec.ts` `1/1` (positive/negative bars, six periods, comparison, cumulative PL, desktop/mobile no overflow), `phase5.spec.ts` + `studio-design.spec.ts` `2/2`.
- `format:check`, `lint` (0 errors; warnings only in untracked local `design-preview/`), `typecheck`, root `build` green.

## Production rollout

- Backup before deploy: encrypted dump `C:\Users\user\nexter-backups\nexter-2026-12-16T17-33-14-785Z.dump.enc` (40,241,333 bytes); plaintext dump SHA-256 `e4381bc7176f8650384c1f2daa6133893b2f862898a68f885397f2afc553d1db`; encrypted SHA-256 `23ab7ccd6c0fec5212305df460c8746b1ba1b436be955eaebaf0cefb3a2e3ae9`.
- Baseline before deploy: production commit `1a5fdc7`, deployment `91ef2c25-38e2-4788-b51a-3372b539ec23`, `/health`/`/ready` 200, bundle `assets/index-CB4T4yHK.js`, CSS `assets/index-gjdPaxWZ.css`.
- Deployed commit `2c6a736`; Railway deployment `1c13ca33-f88e-4b56-902d-849d4a33b965` reached `SUCCESS`.
- Post-deploy: `/health` 200, `/ready` 200 (`database: "ok"`), `/trading/statistics` 200 serving `assets/index-BfAyEPlU.js` and `assets/index-D_e9lU7K.css`; lazy chunk `assets/crypto-statistics-page-CF_Eb7yE.js` 200 (504,203 bytes); unauthenticated statistics endpoint 401; authenticated production requests to `/api/v1/reports/statistics` returned 200.
- Migrations: unchanged at 66; no schema or data migration.
- Rollback: redeploy previous image `91ef2c25-38e2-4788-b51a-3372b539ec23` (commit `1a5fdc7`) in Railway, verify `/health`, `/ready` and old bundle `assets/index-CB4T4yHK.js`. No database restore or migration reversal is required for this code-only change; the encrypted backup above is the fallback for unexpected data issues.
