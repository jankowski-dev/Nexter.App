# Current state

Updated: 2026-12-19 (Trading Overview hybrid D + Trading navigation performance deployed and verified).

## Production

- URL: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, region US West).
- **Current verified deployment (Trading navigation performance, 2026-12-19):** `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`SUCCESS`, created `2026-12-19T18:04:26.507Z`), code commit `9f40979`.
- **Current production web bundle:** `assets/index-PrTWxvTz.js` (1,874,763 bytes) / `assets/index-CXnYzcjM.css` (440,656 bytes), served 200 `Cache-Control: public, max-age=31536000, immutable`.
- Rollback targets: `6e7f9504-041e-4484-9853-5e10d00c96e6` (`9a10470`, hybrid D), then `025e27c3-948c-41dc-880c-4a389e656a87` (`057045b`), then `e889f6f9-da3f-4ca7-ba4f-68a2a9ca319c` (`873f868`).
- Earlier rollback targets: `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (code `d2ef8d8`), bundle `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`; `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` before that.
- Schema: **67 migrations** in production (owner batch 2 applied additive `0066_owner_ui_finance`; no data rewrite).
- Flags: `UI_V2_ENABLED` unset in Railway (code default `true`); `/ui-config.js` returns `200`, `Cache-Control: no-store`, `window.__NEXTER_UI_V2_ENABLED__ = true;`. `SWAP_RECONCILER_ENABLED`/`SWAP_REPAIR_ENABLED` off, `SWAP_RECONCILER_DRY_RUN` on per earlier batch. `/health` and `/ready` 200 (`database: ok`).
- Latest encrypted backup (pre-deploy for Trading navigation performance): `C:\Users\user\nexter-backups\nexter-2026-12-19T18-01-11-000Z.dump.enc` (119,658,970 bytes; plaintext 119,658,935 bytes; dump SHA-256 `364df03e67e711aa2bfbb880a2b2a97749fdcfc9df2b95e1001a2cfd6f255c7c`; encrypted SHA-256 `3b18b377fefea677a03c83b5c908ee79c2131de09d31194cf4b8602430344ed4`; xz 29,455,488 bytes SHA-256 `a65b668774c01920c1574425773a5d7ea43562cb9a0dfe96024d9b2ba10fc85d`; createdAt `2026-12-19T18:01:30.812Z`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).
- Previous pre-deploy backup (Overview hybrid D): `C:\Users\user\nexter-backups\nexter-2026-12-19T16-43-20-000Z.dump.enc` (119,741,096 bytes; plaintext 119,741,061 bytes; dump SHA-256 `b5eeefc829e58271c59fb1d3b71c52104de33887a81120c8053d9bb1051a113e`; encrypted SHA-256 `e40e7db347c2651c41739741ac5c0ae3ee4a4bcdb354a1fcda6a22a49a877cad`; xz 29,461,540 bytes SHA-256 `338ca12a45211773799c12e58b26293043e467151b2c3360543089b00a7abd95`; `pg_restore --list` 646 lines / 631 objects / 94 TABLE DATA; round-trip verified).
- Production verification for Trading navigation performance: `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 checked routes 200, unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/portfolio/token-summaries` 401, migration count 67; JS markers (`toc-market-tape`, `toc-stat-strip`, `toc-budget-track`, `requestIdleCallback`, `prefetchInfiniteQuery`, `crypto-statistics`; `toc-scale` absent); CSS `assets/index-CXnYzcjM.css` unchanged (tokens/tape/strip markers present); assets 200 immutable.

### Railway / backup access

- Railway CLI: `npx --yes @railway/cli@5.89.2` (linked to project/environment/production, service `@nexter/api`).
- SSH aliases in `~/.ssh/config`: `railway-postgres` (Postgres service) and `nexter-api` (API service), key `~/.ssh/id_ed25519`. Postgres container has `/usr/bin/pg_dump` (v18.7) and `/usr/bin/xz`; `pg_restore` exists locally at `C:/Program Files/PostgreSQL/18/bin/pg_restore.exe` (not on PATH).
- Backups stored in `C:\Users\user\nexter-backups\`. Helper scripts in `C:\Users\user\AppData\Local\Temp\opencode\`: `encrypt_backup.mjs` (reads `BACKUP_ENCRYPTION_KEY` from Railway variables via CLI, writes AES-256-GCM `NEXTER1` payload) and `verify_backup.mjs` (round-trip decrypt + hash check). See `runbook.md`.

## Workspace state

- Worktree: `C:\Users\user\.local\share\opencode\worktree\6dd11b\sandbox-live-cleanup`; branch `feature/sandbox-live-cleanup` tracking `origin/main`.
- HEAD at batch start: `d9a985e` (`docs: record UI Kit switch follow-up and design rules`); code commits `9a10470` (hybrid D) and `9f40979` (performance) deployed; docs commits `96057eb` and performance docs follow.
- Uncommitted local mockups: `design-preview/` is intentionally untracked — never commit it or run root format/lint across it (it produces false failures).
- Trading Overview hybrid D (deployed 2026-12-19): full-width 6-tile market tape above 1.75fr/1fr manual+bots cards, unchanged positions/orders table, kit-token CSS and responsive breakpoints; see `development-log.md`, `changelog.md`, spec Hybrid D section.
- Trading navigation performance (deployed 2026-12-19): shared cached `['me']` auth query, delayed/immediate route overlay, no pathname wrapper remount, intent prefetch for Trading tabs/sub-tabs, single Tokens fetch, gated TokenDrawer reports query, Statistics animations off; median top-level transition 1243 -> ~298 ms; see `docs/superpowers/plans/2026-12-19-trading-navigation-performance.md`.
- Owner batch 2 (deployed 2026-12-19): Overview cleanup + forgotten positions, Finance cleanup + capital accounts, Finance modal Variant A, Journal entry drawer/asset picker, migration 0066 (see `development-log.md`, `changelog.md`, ADR 0113).

## UI 2.0 rollout state

- Local opt-in: `localStorage['nexter-ui-version']` = `legacy` (default) or `v2`; toggle in `Настройки → Интерфейс → UI 2.0 (эксперимент)`. Choosing any of `Светлая / Тёмная / Студия / Финансовый` writes `legacy` instantly. Server kill switch `UI_V2_ENABLED=false` forces legacy.
- Active scopes (`resolveUi2Scope`, mirrored in `theme.js` before paint):
  - `settings-workspace`: `/settings*`, `/workspace*`;
  - `trading-finance`: `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/dashboard`, `/import`, `/finance`, `/finance/*`.
  - Auth scene/login/setup/2FA/recovery/reset and app-lock remain outside UI 2.0 scope by design.
- Every Trading tab uses `TradingSectionLayout` under UI 2.0: `PageHeader` (min-height 36px) → tabs row → optional filters → content with 16px gaps. Overview hybrid D: top full-width `Рынок сегодня` tape (6 tiles, top 6 `Топ-6 из Избранного`), below two cards (`Ручная торговля` with inline PL percent pill + hairline 3×2 strip + capital footer; `Автоматическая торговля` with PF pill + all-time PL + budget bar + 4-cell strip + footer facts), then `Позиции и ордера` (no Journal header link). No command strip/recent operations. Tokens rows use a 28×28 plus button (`.ui2-token-buy`) instead of the text pill under UI 2.0.
- Notes/Tasks title/body fields are borderless in all states (`.ui2-borderless-input` / `.ui2-borderless-textarea`, `border: 0`, transparent color, no shadow/outline across default/hover/focus/focus-visible).
- Journal `Новая операция` modal redesigned app-wide (`om-journal-modal`, `.jop-*`): four equal mode tabs (`Обмен`, `Пополнение`, `Вывод`, `Корректировка`), wallet row, stacked amount cards with highlighted receive card, labeled USD/reason fields, date/note grid, pinned footer + error `StatusNotice`.
- Remaining pages: Dashboard icon chips violet (`[data-section-icon]`), robots/sandbox share Trading frame, trade detail and import restyled under `trading-finance` (file inputs, dashboard link).
- Legacy UI remains default and untouched when UI 2.0 is off; Stage 4 (removing legacy duplicate CSS/components) is not started and needs owner confirmation after 1–2 weeks of UI 2.0 use.

## Verified quality state (current batch — Overview hybrid D + navigation performance)

- Web unit tests: **469 passed / 99 files**; web + e2e typecheck; web build green.
- Playwright (built web + local Postgres `nexter_test`): new `trading-navigation-performance.spec.ts` + `auth.spec.ts` 2/2 (zero per-tab `/auth/me`, single `/watchlist`, no eager `/reports`, cached revisits < 900 ms with zero API); `ui-v2-trading-overview`/`token-groups`/`auth`/`ui-v2-remaining` 4/4; `phase5`/`mobile`/`manual-flows`/`ui-v2`/`dashboard-aquarium` 5/5; Overview hybrid D previously verified with `ui-v2-overview`/`stage2`/`manual-flows`/`phase5`/`mobile`.
- Performance (local seeded Playwright): top-level Trading transitions **1098–1585 ms -> 209–714 ms** (median **1243 -> ~298 ms**, ~4.2x); cached revisits 209–332 ms with 0 API requests; Tokens first visit 1431 -> 358 ms; Statistics first visit 1030 -> 714 ms; period switch 618 -> 452 ms.
- Independent review (hybrid D): PASS WITH CHANGES; no Critical; Important off-kit market segmented override fixed; minors addressed.
- Changed-path ESLint/Prettier: clean. Root `format:check`/`lint` still trip only on untracked `design-preview/`.

## Domain state notes

- **Swaps**: Kyber build sends `enableGasEstimation: false`; first-time ERC-20 sell asks exact approval, then proceeds (ADR 0112, deployed `d2ef8d8`). Existing legacy orders (`LEGACY`) untouched. Full API `swap.e2e.spec.ts` has a pre-existing unrelated failure in `links a swap to selected close groups` (`closeGroupIds` ordering mismatch); targeted swap e2e 4/4.
- **Robots/Sandbox**: paper-only, isolated. Sandbox only `Стратегии` + `Прогон`; live/legacy tables dropped (ADR 0098). Never reintroduce live sandbox or `ИИ-торговля`.
- **Data**: 1 owner, finance accounts, import history and dormant `ai_*`/`bot_backtest_runs` tables remain in Postgres; do not drop without separate approval.
