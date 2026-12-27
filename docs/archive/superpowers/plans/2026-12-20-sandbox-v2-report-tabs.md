> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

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

## Second owner feedback — compact hero + one wide metrics board + richer UI (local, not deployed)

Owner screenshot feedback after the tabs/equal-height pass: (1) tabs are good; (2) hero chart + left summary take too much space — make more compact; (3) the eight metric cards are oversized/redundant — make one wide block with parameters; overall add a bit more UI because the overview feels flat and poor.

- **Compact hero:** grid columns changed to `minmax(220px, 0.62fr) minmax(0, 1.38fr)` (tighter left column, wider chart), padding 11/14/10, return 27px, chart panel padding 6/9/5 and chart height 100px (was 156), tighter chart head/axis, badges margin 6. Added a subtle layered radial+linear gradient, 3px token gradient accent line (`::before`, primary → primary/success mix), and three compact `.sandbox-v2-hero-facts` tiles (`Капитал`, `PL` semantic tone, `Старт`) replacing the loose inline line.
- **One wide metrics board:** replaced the 8 `MetricCard`s (`sandbox-v2-metrics-grid`/`metric-card`) with one `section.sandbox-v2-stats-board`: slim header (icon glyph + «Показатели прогона» + subtitle + `90 дней · 1h` pill) and a hairline-divided `.sandbox-v2-stats-grid` of 8 `StatCell`s (`OmIcon` tone icon tile + label + 16px mono value + 11px sub). 8 columns in a single row at ≥1400px (compact ribbon at 1440), 4 columns below 1400, 2 columns ≤1020/mobile; removed old metric CSS.
- **Richer panels:** added compact glyph icon tiles to «По токенам» (`portfolio`, primary), «По стратегии» (`testing`, success) and «Заметка и вердикт» (`notes`, primary) via `.sandbox-v2-panel-title-row` / `.sandbox-v2-panel-glyph`; cards remain equal height (`align-items: stretch`).
- **Tests:** `sandbox-v2-report.test.tsx` additionally asserts `sandbox-v2-hero-facts`, `sandbox-v2-stats-board`, exactly 8 `sandbox-v2-stat-cell`, absence of old `metric-card`, and panel glyphs. E2E unchanged and green.
- **Verification:** `@nexter/web` typecheck + build green; full web Vitest **500 passed / 105 files**; Playwright `sandbox-v2.spec.ts` 1/1 green; ESLint/Prettier clean; screenshots refreshed (`10-report-overview.png`, `15-mobile-report.png`) and reviewed at 1440/390. No API/schema/accounting changes; 67 migrations unchanged. Local only — not pushed/deployed, awaiting owner review.

## Third owner feedback — no blue stripe, clean UI-kit hero, two-tier metrics panel, screenshots in Studio + UI 2.0 (local, not deployed)

Owner feedback on round 2 preview: (1) why is there some blue stripe; (2) hero UI is bad; (3) the metrics list is a chaotic enumeration of parameters — make it more compact and beautiful; and why are screenshots made in the old design style when we work under the new UI Kit?

- **Screenshots:** E2E `sandbox-v2.spec.ts` now enables `Студия` + UI 2.0 (so `html[data-ui='v2'][data-design='studio']`, matching the owner's workspace with the 84px icon rail) and runs the desktop flow at 1920×1080 (mobile still 390). Mobile/narrow layout still verified.
- **Removed the blue stripe / loud hero decoration:** deleted the 3px `::before` primary→success accent line and layered radial gradient. Hero is now a clean white UI-kit card (`--nx-surface`, `--nx-border`, `--nx-shadow-card`, radius 16) with two inner surfaces: tinted `--nx-primary-soft` summary panel (eyebrow, 27px return, inline `Капитал / PL / Старт` line without boxed tiles, badges) and a `--nx-surface-2` chart panel (92px chart, compact head/axis). Grid `minmax(250px, 0.66fr) minmax(0, 1.34fr)`, 10px gap/padding.
- **Metrics panel rebuilt with hierarchy:** removed the 8 icon cells, header gradient and per-cell icon noise. One `Card.sandbox-v2-metrics-panel` with slim header (title `Показатели прогона`, subtitle, shared `Badge` `90 дней · 1h`), then a 4-column primary row (21px mono values: Итоговый капитал, Доходность, Макс. просадка, Profit factor with sub lines) and a 4-column secondary row on `--nx-surface-2` (inline label + 14px value + sub: Win rate, Сделки, Комиссии, Время в рынке). Hairline 1px borders via grid gap; at ≤1020px both rows collapse to 2 columns. Shared `Card`/`Badge` primitives, `--nx-*` tokens only, font sizes 11px+.
- **Kept from round 1/2:** header `Tabs` (liked), no sidebar, equal-height token/strategy cards, panel glyphs in «По токенам» / «По стратегии» / «Заметка и вердикт», non-completed state header with back button/name.
- **Tests:** report overview test asserts hero summary/facts, metrics panel, 4 `metric-main` + 4 `metric-mini(?!-line)` cells, absence of old stats board/metric cards, and panel glyphs. E2E asserts `data-ui=v2` + `data-design=studio`; screenshots refreshed at 1920 (desktop) and 390 (mobile).
- **Verification:** web typecheck + build green; full web Vitest **500 passed / 105 files**; Playwright `sandbox-v2.spec.ts` 1/1; e2e typecheck; ESLint/Prettier clean. No API/schema/accounting changes; 67 migrations unchanged. Local only, not pushed/deployed.

## Deployment (2026-12-20)

- Owner approved the final variant and requested production deploy. Pre-deploy encrypted backup `nexter-2026-12-20T13-35-59-000Z.dump.enc` round-trip verified (xz 29,467,184 bytes SHA-256 `61e22ff36d67403df4ac05577e5e63c212626576e949920fd57229d320f6fccb`; dump 120,593,363 bytes SHA-256 `4c1bf847ef12a00c448cbac298d1e10822f6edf4cbe93ae5121cb4b5a8fddb35`; encrypted 120,593,398 bytes SHA-256 `ecf3ea89fdde362a6f9edd06d9969484f210a12e003daf628cbfa33ee6b883f4`; `pg_restore --list` 646 lines / 94 TABLE DATA).
- Commits `34ab9af`, `ae92c43`, `f61847e`, docs `5010e95`, `959b9ac` pushed to `origin/main`; Railway deployment `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` reached `SUCCESS` (created `2026-12-20T13:37:33.820Z`, commit `959b9ac`). Production bundle `assets/index-BMsE2_5K.js` (1,927,491 bytes) / `assets/index-Bbq6yNjj.css` (542,305 bytes), 200 immutable.
- Production verified: `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated settings/dashboard/token-summaries/finance-summary 401, migration count 67, JS markers (`sandbox-v2-report-tabs`, `sandbox-v2-report-bar`, `sandbox-v2-metrics-panel`, `sandbox-v2-hero-summary`, `sandbox-v2-metric-main`, `sandbox-v2-metric-mini-line`, `sandbox-v2-panel-glyph`) present and old `sandbox-v2-metrics-grid`/`sandbox-v2-metric-card`/`sandbox-v2-stats-board`/`sandbox-v2-report-nav` absent; CSS markers (`sandbox-v2-report-tabs`, `sandbox-v2-metrics-panel`, `sandbox-v2-metrics-primary`, `sandbox-v2-metrics-secondary`, `sandbox-v2-hero-summary`, `sandbox-v2-panel-glyph`) present and old classes absent.
- Rollback target: `141be0c3-90cd-4fa2-8b64-3cf29b221137` (`09f1f22`) or UI 2.0 toggle off / `UI_V2_ENABLED=false`; no schema/data rollback (67 migrations unchanged). Status: **deployed**.

## Post-deploy follow-up — return to the runs journal (local, not deployed)

Owner screenshot from production: after entering the report summary there was no visible way back to the list of runs (the only back controls were the footer «Готово» below the fold and the browser history).

- `sandbox-v2-report.tsx`: added a ghost `Button` (shared UI Kit, `.sandbox-v2-back-btn.sandbox-v2-report-back`, `ChevronLeftIcon`, label `К журналу`, title `Вернуться к списку прогонов`) as the first child of `.sandbox-v2-report-bar` for completed reports, calling `onBack` (`closeReport` → journal). Non-completed states already had the «Журнал» back button; footer «Готово» remains as a second return path.
- `sandbox-v2.css`: `.sandbox-v2-report-back { margin-top: 0; flex: none; }`; tabs keep `flex: 1 1 620px`.
- Tests: report overview test asserts the back control and labels; E2E asserts `.sandbox-v2-report-bar .sandbox-v2-back-btn` visible + `К журналу`, and at mobile 390 clicks `К журналу` after opening the report and asserts the `Журнал экспериментов` heading is visible again.
- Verification: web typecheck + build green; full web Vitest **500 passed / 105 files**; Playwright `sandbox-v2.spec.ts` 1/1; e2e typecheck; ESLint/Prettier clean. Screenshot `10-report-overview.png` refreshed with the button. Local commit `927d84b` — **not pushed/deployed**; production remains `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48`. Plan status: deployed + local follow-up.
