# Sandbox V2 report — tabs instead of breadcrumb/sidebar + equal-height cards

**Trigger:** owner screenshot feedback (2026-12-20): section 1 (breadcrumb «Журнал» + report name/badges/meta) is out of place and should be replaced by the section switcher currently rendered as the left sidebar (section 2); section 3 (cards «По токенам» and «По стратегии») must have equal height. Owner asked to implement locally first, review, then deploy.

## Changes

- **Report header (`apps/web/src/features/sandbox/sandbox-v2-report.tsx`):** for a completed report the old `.sandbox-v2-report-head` block (back breadcrumb, run name `h2`, status/strategy/archive badges, meta line) is replaced by `.sandbox-v2-report-bar` containing the shared UI Kit `Tabs` (`role="tablist"`, `aria-label="Разделы отчёта"`, `.ui-tabs`/`.ui-tab` underline style) with section icons and count chips, plus the unchanged right-side actions (`bookmark`, `Заметка`, `Повторить`, `Отменить`, `В архив`, `PDF`, `JSON`). Tabs appear as soon as the replay is completed so there is no title flash while report data loads.
- **Sidebar removed:** `.sandbox-v2-report-layout` / `.sandbox-v2-report-nav*` markup and CSS removed; report content (`.sandbox-v2-report-content`) is now a single full-width column. Counts stay on the tabs (`Позиции`, `Сделки`, `Журнал интентов`, `Контрфакты`).
- **Non-completed states keep their header:** queued/running/failed/cancelled replays have no section tabs, so the existing compact header with «Журнал» back button, run name and meta remains (including the load-error screen), preserving back navigation.
- **Equal-height overview cards (`apps/web/src/features/sandbox/sandbox-v2.css`):** `.sandbox-v2-two-col` changed from `align-items: start` to `align-items: stretch`, so «По токенам» and «По стратегии» always share the same outer height; `.sandbox-v2-two-col` still collapses to one column at ≤1020px.
- **Responsive:** `.sandbox-v2-report-bar` wraps; tabs get `flex: 1 1 620px` with 20px gap on desktop, and on ≤720px take a full row with tighter 16px gap, actions move below left-aligned. Verified no horizontal overflow at 390px.
- **Tests:** `sandbox-v2-report.test.tsx` asserts the shared `Tabs` markup in the completed report and absence of the old sidebar/breadcrumb/title classes; E2E `sandbox-v2.spec.ts` waits for the report `tablist`, asserts `overview` tab selected and no back button/h2 in `.sandbox-v2-report-bar`; mobile flow asserts the selected overview tab after opening the report. Non-completed queued screen back button remains covered by the existing flow.

## Verification (local, pre-deploy)

- `@nexter/web` typecheck green; web build green (local build `assets/index-DbGEg81s.js` / `assets/index-D79VttDC.css`).
- Web Vitest: full suite **500 passed / 105 files**; `src/features/sandbox` 21 files / 125 tests; `sandbox-v2-report.test.tsx` 7/7.
- Playwright `tests/sandbox-v2.spec.ts`: 1/1 pass; screenshots refreshed (`10-report-overview.png`, `11-report-chart.png`, `15-mobile-report.png`) and reviewed at 1440 and 390.
- ESLint/Prettier on changed files clean; e2e typecheck green.
- No API/schema/contracts/accounting/engine changes; 67 migrations unchanged. Not committed to `origin/main`, not deployed — awaiting owner review.

## Local preview

`design-preview/sandbox-lab/shots/report-followup/index.html` (untracked) with desktop overview, chart tab and mobile report screenshots.
