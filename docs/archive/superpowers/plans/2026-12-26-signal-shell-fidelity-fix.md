> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Signal shell / mock fidelity fix plan (2026-12-26)

Status: **deployed and verified** (2026-12-26, main `0a37b2b`, code `8fd2634`, Railway deployment `cc216e19-cf21-42bc-86de-1a550bc01e45` `SUCCESS`; rollback target `55b02464-c97d-456b-98a5-5e4e35a21fbc` / `87c303c`, 68 migrations unchanged).

## Trigger

After the 2026-12-26 audit-remediation deploy the owner opened the first page (`/trading`) and reported with a production screenshot: no page scroll, wrong paddings (отступы), wrong backgrounds, and a large mismatch with the approved local Airy Signal mock (`design-preview/ui-v3/airy-signal/*` in `sandbox-live-cleanup`, untracked).

## Root causes found

1. **Scroll disabled globally** — `signal-mock.css` ported `html[data-design='signal'] { overflow: hidden; }` from `workspace.css`, but the production shell did not use the mock's fixed `100vh` `.app` with `.content { overflow-y: auto }`; `#main.signal-main` stayed `overflow: visible`. Mouse-wheel/scroll in `#main` did nothing (`documentElement.scrollHeight` 1124 vs viewport 1080, `window.scrollY` stayed 0).
2. **Wrong page background** — `ui-v2.css` forced `#main { background-color: var(--nx-bg) !important; }` and `signal-mock.css` mapped `#main.signal-main` to `var(--bg)` (#f3f5f9), while the mock `.main` canvas is white (`var(--surface)`) and only cards/rail carry tints. Cards therefore read as grey blue dashboard tiles instead of the mock.
3. **Missing approved typography** — the mock loads Inter Tight 200–600 + Inter 300–600 from Google Fonts; production only bundled Exo and referenced Inter families as CSS names, so Windows rendered Segoe UI fallback and the heading/numbers/weights/spacings drifted.
4. **Root font-size set on `<html>`** — `html[data-design='signal'] { font-size: 13.5px; }` (ported from `body[data-fa-full='1']`) shrank every rem-based Tailwind size/gap in the shell (ticker 10.1px, icons/layout gaps scaled), unlike the mock's 16px root with 13.5px body.
5. **Heading weight/line-height wrong** — legacy `signal.css` forced `#main h1 { font-weight: 400; line-height: 1.12 }`; mock `.display-title` is `300 / 1.05`. Settings had a local override, Trading/Finance/Workspace did not.
6. **Vertical page rhythm broken inside `SignalPageFrame`** — the mock `.fa-page` applies a 18px flex gap between every page block; production wrapped all page children in `<div data-trading-content>` without flex/gap, removing the 18px gap before `Позиции и ордера` (panel started 20px too high at 1440).
7. **Desktop paddings differed at ≤1600px** — `signal-preferences.css` reduced main padding for comfortable density at 1600/1360 media queries, but in the mock the comfort/standard/dense selectors are more specific than its media block, so default comfort stays 24/28/34 at 1440/1920. Topbar also needed mock responsive padding (20px at ≤1600, 16px at ≤1360).
8. **Ticker markup/typography** — `HeaderTicker` used Tailwind `font-mono`/raw `formatPrice` without `$`; mock uses Inter tabular `.fa-ticker-*` classes, magnitude-based price precision, ` $` suffix and bracket change.

## Implementation (commit `8fd2634`)

- **Fonts:** self-hosted the same Google Fonts subsets under `apps/web/public/fonts/` (`inter-{cyrillic-ext,cyrillic,latin-ext,latin}.woff2`, `inter-tight-{...}.woff2`) with `@font-face` declarations in `apps/web/src/styles.css` (range 300–600 / 200–600, unicode ranges, `font-display: swap`). No external runtime requests.
- **Shell scroll/bg:** `apps/web/src/signal.css` gives `.signal-app/.signal-frame` fixed `height:100dvh; overflow:hidden`, `.signal-column` height `100dvh; min-height:0`, topbar/mobile nav `flex:none`, and makes `#main.signal-main` the mock `.content` scroll container (`min-height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color`), white in light / `--bg` in dark. Added `!important` Signal-scoped overrides in `signal-mock.css` over `ui-v2.css` `#main` bg.
- **Remove overflow leak:** deleted `html[data-design='signal'] { overflow: hidden; }` in `signal-mock.css`; body size rule moved from `html` to `html[data-design='signal'] body` so root stays 16px. Auth/lock pages scroll normally again.
- **Typography/spacing:** `signal.css` h1 override now `300 / 1.05 / -0.03em` matching mock; `signal-preferences.css` removes desktop media padding reductions (comfort stays mock 24/28/34; density values apply), adds `[data-trading-content] { display:flex; flex-direction:column; gap:18px; min-width:0 }`; `signal.css` adds mock topbar media padding 20px (≤1600) / 16px (≤1360).
- **Ticker:** `HeaderTicker` has a Signal branch using `.fa-ticker-marquee/.fa-ticker-track/.fa-ticker-group/.fa-ticker-item/.fa-ticker-price/.fa-ticker-chg`, new `signalTickerPrice()` (0 digits ≥100, 2 ≥0.01, 4+ up to 8 for small values, `ru-RU`), ` $` suffix and pos/neg class; Studio branch unchanged. Removed obsolete `.signal-ticker` mask/track CSS in `signal.css`.
- **Tests:** `ui-v2-trading-overview.spec.ts` adds shell fidelity assertions (html 16px, body 13.5px, white main, main overflow auto, main padding 24/28/34, page/content gap 18px, title 300/1.05, fonts loaded, wheel scroll moves `#main`, ticker mock DOM/price/pos class/Inter price font). Unit test `header-ticker.test.ts` covers `signalTickerPrice`. Updated `ui-v2-stage1`/`ui-v2-stage2` Signal h1 expectations from 400 to mock 300.

## Verification

- RED before fix: targeted `ui-v2-trading-overview.spec.ts` failed on `htmlFontSize` received `13.5px` vs expected `16px`; geometry probe before fix also showed `#main` bg `rgb(243,245,249)`, `overflowY: visible`, `titleWeight: 400`, no Inter fonts in `document.fonts`, wheel scroll 0.
- GREEN after fix: web `113 files / 595 tests`; `@nexter/e2e typecheck` + full workspace `typecheck` green; `lint` 0 errors (3 pre-existing `public/theme.js` warnings); `format:check` green; `@nexter/web build` green (final local `assets/index-CZRou28S.js` / `assets/index-C60FRIoD.css`, health chunk `health-page-BAE-NQm6.js`).
- Full Playwright acceptance: **39/39 passed** (16.0m) against rebuilt web + local disposable DB `nexter_test_pw`.
- Visual comparison at 1440x900 and 1920x1080 against the mock: white canvas, Inter/Inter Tight, 29px/300 heading, identical card/border/panel rhythm and ticker styling; dark-theme assertions in Playwright remain green.

## Deployment (2026-12-26)

- **Approval / backup:** owner replied «деплой». Pre-deploy encrypted backup `C:\Users\user\nexter-backups\nexter-2026-12-26T01-17-15-681Z.dump.enc` (115,247,713 bytes; plaintext 115,247,678; dump SHA-256 `f8c7206acb73a7572d92cb4e6480ea85130fd9de4773cc949c738d9ec1cf63a6`; encrypted SHA-256 `983621e523ffb66ded51c4a3358ec41a7a87bf2973dd25f775bde2d9716b459f`; xz 28,475,900 bytes; `pg_restore --list` 674 lines / 99 `TABLE DATA`; round-trip true; plaintext/remote temp cleaned).
- **Push / deploy:** `0a37b2b` (code `8fd2634` + docs) pushed fast-forward to `origin/main`; Railway deployment **`cc216e19-cf21-42bc-86de-1a550bc01e45`** reached `SUCCESS` (created 2026-12-26T01:18:11.330Z), service online.
- **Production verification:** `/health` 200 JSON + HTML 302 `/health/nutrition`; `/health/nutrition` 200; `/ready` 200 `database:ok`; `/ui-config.js` and `/theme.js` 200 `no-store` (`UI_V2=true`, `HEALTH=true`); served `assets/index-CZRou28S.js` (2,480,488 bytes, SHA-256 `e349892d375098cd29803f31027ecb3ef85004316a0f0037561fea835250aa8f`) / `assets/index-C60FRIoD.css` (815,479 bytes, SHA-256 `cf5972a9da65546a0e573b5f74aae41c8ea2a3e67729a6d8f905820b766048fb`), byte-identical local build, 200 immutable; Health chunk `health-page-BAE-NQm6.js` / CSS `health-page-B1_DsFVy.css` byte-identical; all 8 Inter/Inter Tight font files 200 immutable and byte-identical; CSS contains `@font-face`/`Inter Tight`/`data-trading-content`/`overflow-y:auto`/white `#main`/h1 `300!important`, no `html[data-design=signal]{overflow:hidden}`, root `13.5px` or `fa-demo-pill`; JS contains ticker mock classes, `data-trading-content`, `dashboard-read-all`; 14 deep links 200; unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/health/status` 401; DB migrations **68**.
- **Rollback:** redeploy previous Railway deployment `55b02464-c97d-456b-98a5-5e4e35a21fbc` (`87c303c`, bundles `assets/index-B87ijqi9.js` / `assets/index-BpNBZb6M.css`); no schema/data rollback.
