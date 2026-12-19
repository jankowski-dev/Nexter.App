# Current state

Updated: 2026-12-20 (Robot Modal Variant A + manual footer deployed and verified).

## Production

- URL: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, region US West).
- **Current verified deployment (Robot Modal Variant A + manual footer, 2026-12-20):** `bc446939-a61a-4fec-800f-e35901dff9a6` (`SUCCESS`, created `2026-12-19T21:57:25.009Z`), code commit `73f5e8a`.
- **Current production web bundle:** `assets/index-CYB9ygTS.js` (1,888,950 bytes) / `assets/index-C9iz_4J4.css` (474,045 bytes), served 200 `Cache-Control: public, max-age=31536000, immutable`.
- Rollback targets: `48cae2d7-c6ab-4751-bad0-b00d51ae113a` (`c19a299`), then `0a32b0e5-84da-4012-a564-d7e077e766bb` (`2cbf78a`), then `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`9f40979`), then `6e7f9504-041e-4484-9853-5e10d00c96e6` (`9a10470`).
- Earlier rollback targets: `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (code `d2ef8d8`), bundle `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`; `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` before that.
- Schema: **67 migrations** in production (owner batch 2 applied additive `0066_owner_ui_finance`; no data rewrite).
- Flags: `UI_V2_ENABLED` unset in Railway (code default `true`); `/ui-config.js` returns `200`, `Cache-Control: no-store`, `window.__NEXTER_UI_V2_ENABLED__ = true;`. `SWAP_RECONCILER_ENABLED`/`SWAP_REPAIR_ENABLED` off, `SWAP_RECONCILER_DRY_RUN` on per earlier batch. `/health` and `/ready` 200 (`database: ok`).
- Latest encrypted backup (pre-deploy for robot sheets + footer): `C:\Users\user\nexter-backups\nexter-2026-12-19T21-51-21-000Z.dump.enc` (119,563,250 bytes; plaintext 119,563,215 bytes; dump SHA-256 `e803fd4ab8049a39029513dd2bfafb4fc6bb94715cf2e58aa887f2b84182008a`; encrypted SHA-256 `224e31ac2b5e5b2c4fdc6bff791e3889abcd0e605c6beea8fed08764f6e19f5b`; xz 29,420,832 bytes SHA-256 `a860943cb7aa0d00faa4d283e5839db1dece2a8a37d3dad7afe6159d3744e1d0`; createdAt `2026-12-19T21:52:55.640Z`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).
- Previous pre-deploy backup (top-7 market tape): `C:\Users\user\nexter-backups\nexter-2026-12-19T20-24-46-000Z.dump.enc` (119,674,646 bytes; plaintext 119,674,611 bytes; dump SHA-256 `25fb40d69623ea8bb6ea3021c5926fde55db391a222416e6bc69c12fed68d9d7`; encrypted SHA-256 `3b2d38b617afbecda986624fd33fca7cd0b830e0abe18edae0172f916827db61`; xz 29,455,408 bytes SHA-256 `7b58ae50ca6ce4a558321d3390dfcf898c3c2edc5b75f50a468ba041788f6390`; createdAt `2026-12-19T20:25:04.581Z`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).
- Production verification for robot sheets + footer: `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 routes 200, unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/portfolio/token-summaries`, `/api/v1/finance/summary` 401, migration count 67; assets 200 immutable; JS markers present (`robot-sheet`, `robot-detail-sheet`, `robot-edit-sheet`, `robot-hero-grid`, `robot-token-option`, `robot-sheet-tabs`, `toc-capital-line`, `toc-capital-fact`, `toc-capital-delta`, `к пополнению`, `Что это?`, `ui2-icon-select`, `ui2-unit-input`); CSS markers present (`robot-sheet`, `robot-detail-sheet`, `robot-hero-grid`, `robot-token-option`, `robot-sheet-tabs`, `toc-capital-line`, `toc-capital-fact`, `toc-capital-delta`, `ui2-unit-input`, `ui2-icon-select`, `ui2-danger-ghost`, `drawer-panel.robot-sheet`); `toc-alloc-inline`/`toc-command-actions` absent from both.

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
- Robot Modal Variant A + manual footer (2026-12-20): owner approved Variant A «Диспетчерская» from `design-preview/robot-modals/index.html`; detail sheet now header switch + `Обзор / Ордера / Журнал` tabs, hero KPI cards, restyled chart, strategy/tokens cards, settings collapsible, stats, events; create/edit extracted to `bot-form-drawer.tsx` with searchable token cards and summary; manual-trading footer is a grouped capital strip with icons/delta pill/divider. Deployed `73f5e8a` / `bc446939-a61a-4fec-800f-e35901dff9a6`; backup `nexter-2026-12-19T21-51-21-000Z.dump.enc`; plan `docs/superpowers/plans/2026-12-20-robot-modal-dispatcher.md`. Local mockup stays untracked.
- Market tape follow-up (2026-12-19): removed market tile scale entirely; top 7 tokens (`Топ-7 из Избранного`, 7-column desktop grid) via `c19a299` / `48cae2d7-c6ab-4751-bad0-b00d51ae113a`; docs follow.
- Owner batch 2 (deployed 2026-12-19): Overview cleanup + forgotten positions, Finance cleanup + capital accounts, Finance modal Variant A, Journal entry drawer/asset picker, migration 0066 (see `development-log.md`, `changelog.md`, ADR 0113).

## UI 2.0 rollout state

- Local opt-in: `localStorage['nexter-ui-version']` = `legacy` (default) or `v2`; toggle in `Настройки → Интерфейс → UI 2.0 (эксперимент)`. Choosing any of `Светлая / Тёмная / Студия / Финансовый` writes `legacy` instantly. Server kill switch `UI_V2_ENABLED=false` forces legacy.
- Active scopes (`resolveUi2Scope`, mirrored in `theme.js` before paint):
  - `settings-workspace`: `/settings*`, `/workspace*`;
  - `trading-finance`: `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/dashboard`, `/import`, `/finance`, `/finance/*`.
  - Auth scene/login/setup/2FA/recovery/reset and app-lock remain outside UI 2.0 scope by design.
- Every Trading tab uses `TradingSectionLayout` under UI 2.0: `PageHeader` (min-height 36px) → tabs row → optional filters → content with 16px gaps. Overview hybrid D: top full-width `Рынок сегодня` tape (top 7 `Топ-7 из Избранного`, 7-column desktop grid, no scales), below two cards (`Ручная торговля` with inline PL percent pill + hairline 3×2 strip + grouped capital footer strip with icon tiles/delta pill/divider; `Автоматическая торговля` with PF pill + all-time PL + budget bar + 4-cell strip + footer facts), then `Позиции и ордера` (no Journal header link). No command strip/recent operations. Tokens rows use a 28×28 plus button (`.ui2-token-buy`) instead of the text pill under UI 2.0.
- Robot sheets under UI 2.0 (`trading-finance` scope on `/trading/robots`) use the approved Variant A `.drawer-panel.robot-sheet` layout: `robot-detail-sheet` (`Обзор / Ордера / Журнал`, hero KPI cards, live equity chart, strategy/tokens cards, collapsible settings/stats, events, footer actions) and `robot-edit-sheet` (basic, token search/tabs/cards, strategy params, risk/execution summary). Shared `.ui-tabs`, `.ui-filter-tab`, `.ui-segmented` rules apply inside `.drawer-panel`; legacy fallback token block keeps the sheets styled when UI 2.0 is off.
- Notes/Tasks title/body fields are borderless in all states (`.ui2-borderless-input` / `.ui2-borderless-textarea`, `border: 0`, transparent color, no shadow/outline across default/hover/focus/focus-visible).
- Journal `Новая операция` modal redesigned app-wide (`om-journal-modal`, `.jop-*`): four equal mode tabs (`Обмен`, `Пополнение`, `Вывод`, `Корректировка`), wallet row, stacked amount cards with highlighted receive card, labeled USD/reason fields, date/note grid, pinned footer + error `StatusNotice`.
- Remaining pages: Dashboard icon chips violet (`[data-section-icon]`), robots/sandbox share Trading frame, trade detail and import restyled under `trading-finance` (file inputs, dashboard link).
- Legacy UI remains default and untouched when UI 2.0 is off; Stage 4 (removing legacy duplicate CSS/components) is not started and needs owner confirmation after 1–2 weeks of UI 2.0 use.

## Verified quality state (current batch — Robot Modal Variant A + manual footer)

- Web unit tests: **468 passed / 99 files**; root workspace typecheck, web + e2e typecheck green; web build green; changed-path ESLint/Prettier clean (root `format:check`/`lint` still trip only on untracked `design-preview/`).
- Playwright: `bots.spec.ts` 1 (create/edit/duplicate, detail tabs, start/stop switch, locked budget, token search, telemetry download, desktop legacy + UI 2.0 screenshots, mobile 390 overflow in detail/edit), `ui-v2-remaining.spec.ts` 1, `trading-navigation-performance.spec.ts` 1, `token-settings.spec.ts` 1, `ui-v2-trading-overview.spec.ts` 1 — all green. Screenshots reviewed for legacy/UI 2.0 robot sheets and the manual footer capital strip.
- Previous batch (top-7 market tape, 2026-12-19): web 468/99, `ui-v2-trading-overview` + `trading-navigation-performance` green; hybrid D / navigation performance / feedback batches unchanged.

## Domain state notes

- **Swaps**: Kyber build sends `enableGasEstimation: false`; first-time ERC-20 sell asks exact approval, then proceeds (ADR 0112, deployed `d2ef8d8`). Existing legacy orders (`LEGACY`) untouched. Full API `swap.e2e.spec.ts` has a pre-existing unrelated failure in `links a swap to selected close groups` (`closeGroupIds` ordering mismatch); targeted swap e2e 4/4.
- **Robots/Sandbox**: paper-only, isolated. Sandbox only `Стратегии` + `Прогон`; live/legacy tables dropped (ADR 0098). Never reintroduce live sandbox or `ИИ-торговля`.
- **Data**: 1 owner, finance accounts, import history and dormant `ai_*`/`bot_backtest_runs` tables remain in Postgres; do not drop without separate approval.
