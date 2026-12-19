# Current state

Updated: 2026-12-19 (Trading Overview hybrid D deployed and verified).

## Production

- URL: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, region US West).
- **Current verified deployment (Trading Overview hybrid D, 2026-12-19):** `6e7f9504-041e-4484-9853-5e10d00c96e6` (`SUCCESS`, created `2026-12-19T17:08:27.357Z`), code commit `9a10470`.
- **Current production web bundle:** `assets/index-m8Dlwg6r.js` (1,872,992 bytes) / `assets/index-CXnYzcjM.css` (440,656 bytes), served 200 `Cache-Control: public, max-age=31536000, immutable`.
- Rollback targets: `025e27c3-948c-41dc-880c-4a389e656a87` (`057045b`), then `e889f6f9-da3f-4ca7-ba4f-68a2a9ca319c` (`873f868`), then `e9dcb655-8ab7-4286-a158-2a592d8ae507` (`8f239ca`).
- Earlier rollback targets: `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (code `d2ef8d8`), bundle `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`; `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` before that.
- Schema: **67 migrations** in production (owner batch 2 applied additive `0066_owner_ui_finance`; no data rewrite).
- Flags: `UI_V2_ENABLED` unset in Railway (code default `true`); `/ui-config.js` returns `200`, `Cache-Control: no-store`, `window.__NEXTER_UI_V2_ENABLED__ = true;`. `SWAP_RECONCILER_ENABLED`/`SWAP_REPAIR_ENABLED` off, `SWAP_RECONCILER_DRY_RUN` on per earlier batch. `/health` and `/ready` 200 (`database: ok`).
- Latest encrypted backup (pre-deploy for Overview hybrid D): `C:\Users\user\nexter-backups\nexter-2026-12-19T16-43-20-000Z.dump.enc` (119,741,096 bytes; plaintext 119,741,061 bytes; dump SHA-256 `b5eeefc829e58271c59fb1d3b71c52104de33887a81120c8053d9bb1051a113e`; encrypted SHA-256 `e40e7db347c2651c41739741ac5c0ae3ee4a4bcdb354a1fcda6a22a49a877cad`; xz 29,461,540 bytes SHA-256 `338ca12a45211773799c12e58b26293043e467151b2c3360543089b00a7abd95`; createdAt `2026-12-19T16:43:40.324Z`; `pg_restore --list` 646 lines / 631 objects / 94 TABLE DATA; round-trip verified).
- Previous pre-deploy backup (owner batch 2): `C:\Users\user\nexter-backups\nexter-2026-12-19T13-15-30-000Z.dump.enc` (119,697,494 bytes; dump SHA-256 `29add47aa7511a422c6df5d93c9bc1c6982ffda418d9a6b18d0367b0dd7023c3`; encrypted SHA-256 `7bac7414dc9cf67e6197d204992ecb017ea6b10bf05b43e7066e18a160720234`; xz 29,454,100 bytes SHA-256 `9a1420eefd3617cef4972fc55cea77aee72fe183eb26f40f5de36550e521e4b8`; `pg_restore --list` 646 lines/631 objects/94 TABLE DATA; round-trip verified).
- Production verification for Overview hybrid D: `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`, 17 checked routes 200, unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/portfolio/token-summaries` 401, migration count 67; JS markers (`toc-market-tape`, `toc-market-tile`, `toc-stat-strip`, `toc-stat-strip--4`, `toc-budget-track`, `toc-pl-pill`, `toc-inline-facts`, `PF `; `toc-scale` absent); CSS markers (`toc-market-tape`, `toc-stat-strip`, `toc-budget-track`, `--nx-radius-md`, `--nx-text-inverse`, breakpoints `1360px`/`1400px`/`1180px`/`640px`; market `.ui-segmented` override and `toc-forget-track` absent); assets 200 immutable.

### Railway / backup access

- Railway CLI: `npx --yes @railway/cli@5.89.2` (linked to project/environment/production, service `@nexter/api`).
- SSH aliases in `~/.ssh/config`: `railway-postgres` (Postgres service) and `nexter-api` (API service), key `~/.ssh/id_ed25519`. Postgres container has `/usr/bin/pg_dump` (v18.7) and `/usr/bin/xz`; `pg_restore` exists locally at `C:/Program Files/PostgreSQL/18/bin/pg_restore.exe` (not on PATH).
- Backups stored in `C:\Users\user\nexter-backups\`. Helper scripts in `C:\Users\user\AppData\Local\Temp\opencode\`: `encrypt_backup.mjs` (reads `BACKUP_ENCRYPTION_KEY` from Railway variables via CLI, writes AES-256-GCM `NEXTER1` payload) and `verify_backup.mjs` (round-trip decrypt + hash check). See `runbook.md`.

## Workspace state

- Worktree: `C:\Users\user\.local\share\opencode\worktree\6dd11b\sandbox-live-cleanup`; branch `feature/sandbox-live-cleanup` tracking `origin/main`.
- HEAD at batch start: `d9a985e` (`docs: record UI Kit switch follow-up and design rules`); code commit `9a10470` (`feat(web): refine trading overview to approved hybrid D layout`) deployed; docs commit follows.
- Uncommitted local mockups: `design-preview/` is intentionally untracked — never commit it or run root format/lint across it (it produces false failures).
- Trading Overview hybrid D (deployed 2026-12-19): full-width 6-tile market tape above 1.75fr/1fr manual+bots cards, unchanged positions/orders table, kit-token CSS and responsive breakpoints; see `development-log.md`, `changelog.md`, spec Hybrid D section.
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

## Verified quality state (current batch — Overview hybrid D)

- Web unit tests: **469 passed / 99 files** (manual/bots card structure, split strip/footer facts, PF formatting/tone, bot aggregate math, empty bots, budget clamp).
- Full workspace typecheck: green. Web production build: green (local Windows hashes differ from production hashes).
- Playwright (built web + local Postgres `nexter_test`): `ui-v2-trading-overview.spec.ts` 1 (hybrid geometry/full-width/one-row tiles/manual-left-of-bots/pill/no scale/6+4 strips/budget/facts/PF/1280px no truncation + existing flows), `manual-flows.spec.ts` + `phase5.spec.ts` + `mobile.spec.ts` 3, `ui-v2-stage2.spec.ts` 1, `ui-v2-remaining.spec.ts` 1 — all passed.
- Independent code review: PASS WITH CHANGES; no Critical; Important off-kit market segmented override fixed; minors addressed.
- Changed-path ESLint/Prettier: clean. Root `format:check`/`lint` still trip only on untracked `design-preview/`.

## Domain state notes

- **Swaps**: Kyber build sends `enableGasEstimation: false`; first-time ERC-20 sell asks exact approval, then proceeds (ADR 0112, deployed `d2ef8d8`). Existing legacy orders (`LEGACY`) untouched. Full API `swap.e2e.spec.ts` has a pre-existing unrelated failure in `links a swap to selected close groups` (`closeGroupIds` ordering mismatch); targeted swap e2e 4/4.
- **Robots/Sandbox**: paper-only, isolated. Sandbox only `Стратегии` + `Прогон`; live/legacy tables dropped (ADR 0098). Never reintroduce live sandbox or `ИИ-торговля`.
- **Data**: 1 owner, finance accounts, import history and dormant `ai_*`/`bot_backtest_runs` tables remain in Postgres; do not drop without separate approval.
