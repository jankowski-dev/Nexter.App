# Current state

Updated: 2026-12-19 (Overview feedback polish + Orders/Tokens responsiveness deployed and verified).

## Production

- URL: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, region US West).
- **Current verified deployment (Overview feedback + Orders/Tokens responsiveness, 2026-12-19):** `0a32b0e5-84da-4012-a564-d7e077e766bb` (`SUCCESS`, created `2026-12-19T20:00:46.658Z`), code commit `2cbf78a`.
- **Current production web bundle:** `assets/index-PNZIbhyy.js` (1,875,032 bytes) / `assets/index-DooSwnWA.css` (440,831 bytes), served 200 `Cache-Control: public, max-age=31536000, immutable`.
- Rollback targets: `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`9f40979`), then `6e7f9504-041e-4484-9853-5e10d00c96e6` (`9a10470`, hybrid D), then `025e27c3-948c-41dc-880c-4a389e656a87` (`057045b`).
- Earlier rollback targets: `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (code `d2ef8d8`), bundle `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`; `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` before that.
- Schema: **67 migrations** in production (owner batch 2 applied additive `0066_owner_ui_finance`; no data rewrite).
- Flags: `UI_V2_ENABLED` unset in Railway (code default `true`); `/ui-config.js` returns `200`, `Cache-Control: no-store`, `window.__NEXTER_UI_V2_ENABLED__ = true;`. `SWAP_RECONCILER_ENABLED`/`SWAP_REPAIR_ENABLED` off, `SWAP_RECONCILER_DRY_RUN` on per earlier batch. `/health` and `/ready` 200 (`database: ok`).
- Latest encrypted backup (pre-deploy for Overview feedback + list responsiveness): `C:\Users\user\nexter-backups\nexter-2026-12-19T19-59-28-000Z.dump.enc` (119,671,401 bytes; plaintext 119,671,366 bytes; dump SHA-256 `9e47a0d6db27b9c843c0cafb04a8e4aae6a1b044884feeae73d5c492f5db115f`; encrypted SHA-256 `02e20d709e21e1a3c701e30602e10e159f3b9e7ec1c8fb5af7ba0ce9789090e4`; xz 29,456,516 bytes SHA-256 `345e2c86abb0908c9ba860e4e1a11e19a071406dc751ed18a33e6bc154976819`; createdAt `2026-12-19T19:59:50.475Z`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).
- Previous pre-deploy backup (Trading navigation performance): `C:\Users\user\nexter-backups\nexter-2026-12-19T18-01-11-000Z.dump.enc` (119,658,970 bytes; dump SHA-256 `364df03e67e711aa2bfbb880a2b2a97749fdcfc9df2b95e1001a2cfd6f255c7c`; encrypted SHA-256 `3b18b377fefea677a03c83b5c908ee79c2131de09d31194cf4b8602430344ed4`; xz 29,455,488 bytes SHA-256 `a65b668774c01920c1574425773a5d7ea43562cb9a0dfe96024d9b2ba10fc85d`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).
- Production verification for Overview feedback + list responsiveness: `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 checked routes 200, unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/portfolio/token-summaries` 401, migration count 67; JS markers (`market-change-scale`, `toc-market-scale`, `toc-order-pl`, `requestIdleCallback`, `prefetchInfiniteQuery`; `toc-spark`/`MarketSparkline` absent); CSS markers (`toc-market-scale`, `toc-pos-columns`, `toc-order-pl`, `content-visibility`; `toc-spark`/`toc-alloc-inline` absent); assets 200 immutable.

### Railway / backup access

- Railway CLI: `npx --yes @railway/cli@5.89.2` (linked to project/environment/production, service `@nexter/api`).
- SSH aliases in `~/.ssh/config`: `railway-postgres` (Postgres service) and `nexter-api` (API service), key `~/.ssh/id_ed25519`. Postgres container has `/usr/bin/pg_dump` (v18.7) and `/usr/bin/xz`; `pg_restore` exists locally at `C:/Program Files/PostgreSQL/18/bin/pg_restore.exe` (not on PATH).
- Backups stored in `C:\Users\user\nexter-backups\`. Helper scripts in `C:\Users\user\AppData\Local\Temp\opencode\`: `encrypt_backup.mjs` (reads `BACKUP_ENCRYPTION_KEY` from Railway variables via CLI, writes AES-256-GCM `NEXTER1` payload) and `verify_backup.mjs` (round-trip decrypt + hash check). See `runbook.md`.

## Workspace state

- Worktree: `C:\Users\user\.local\share\opencode\worktree\6dd11b\sandbox-live-cleanup`; branch `feature/sandbox-live-cleanup` tracking `origin/main`.
- HEAD at batch start: `d9a985e`; deployed code commits `9a10470` (hybrid D), `9f40979` (performance), `2cbf78a` (feedback + list responsiveness); docs commits `96057eb`, `5025127` and feedback docs follow.
- Uncommitted local mockups: `design-preview/` is intentionally untracked — never commit it or run root format/lint across it (it produces false failures).
- Trading Overview hybrid D (2026-12-19): full-width market tape, manual/bots cards, positions/orders table; polished after owner screenshots: 24h change scales in tiles, no allocation bar, compact aligned positions/order columns, per-order PL scales, fixed switch spacing.
- Trading navigation performance (2026-12-19): cached auth query, delayed route overlay, no pathname key, intent/idle prefetch, single Tokens fetch, gated TokenDrawer reports, Statistics animations off.
- Orders/Tokens responsiveness (2026-12-19): idle prefetch Tokens/Orders, batched watchlist chart history, cached Intl formatters, shared PriceFreshness clock, memoized rows, content-visibility, compact chart circles; see `docs/superpowers/plans/2026-12-19-overview-feedback-and-list-perf.md`.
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

## Verified quality state (current batch — Overview feedback + list responsiveness)

- Web unit tests: **469 passed / 99 files**; web/API/e2e typecheck; API build; web build green; API unit `market-data.service.spec.ts` + `chart-metrics.spec.ts` 12/12.
- Playwright (built web/API + local Postgres `nexter_test`): `ui-v2-trading-overview` (aligned order columns, per-order scales, no removed labels/bar, switch gap, 24h scales), `trading-navigation-performance` (idle/intent prefetch, zero `/auth/me`, cached revisits), `token-groups`, `phase5` 4/4; screenshots desktop/expanded/mobile reviewed.
- Earlier same day: hybrid D + navigation performance metrics (top-level transitions 1098–1585 ms -> 209–714 ms, median 1243 -> ~298 ms); current follow-up adds idle prefetch, batched history and render optimizations for Orders/Tokens.
- Changed-path ESLint/Prettier clean. Root `format:check`/`lint` still trip only on untracked `design-preview/`.

## Domain state notes

- **Swaps**: Kyber build sends `enableGasEstimation: false`; first-time ERC-20 sell asks exact approval, then proceeds (ADR 0112, deployed `d2ef8d8`). Existing legacy orders (`LEGACY`) untouched. Full API `swap.e2e.spec.ts` has a pre-existing unrelated failure in `links a swap to selected close groups` (`closeGroupIds` ordering mismatch); targeted swap e2e 4/4.
- **Robots/Sandbox**: paper-only, isolated. Sandbox only `Стратегии` + `Прогон`; live/legacy tables dropped (ADR 0098). Never reintroduce live sandbox or `ИИ-торговля`.
- **Data**: 1 owner, finance accounts, import history and dormant `ai_*`/`bot_backtest_runs` tables remain in Postgres; do not drop without separate approval.
