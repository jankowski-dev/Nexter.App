# Airy Signal page-level redesign (2026-12-25)

Status: deployed and verified in production (2026-12-25, PR #416, main `d2f89b4`, Railway deployment `b442ca18-013c-48ae-a914-6937a8ec9636`, bundles `assets/index-e5Z1XPh-.js` / `assets/index-IbdFCAfU.css`, 68 migrations unchanged). This literal mock port supersedes the rejected intermediate PR #415 (`8f7f346` / `db8f53a3-9932-44f4-9016-8558fa5583bb`).

## Trigger

The first Signal + Health rollout (`b4e721e`) integrated the shell and tokens but left pages on old UI 2.0 markup. PR #415 (`8f7f346`) attempted a page-level redesign, but the owner compared production against the approved local Airy Signal mock and rejected it as still the old design («нечто похожее», not literal). The approved source of truth is the local mock in `design-preview/ui-v3/airy-signal/*` (untracked preview only).

## Scope

- **Source of truth:** `design-preview/ui-v3/airy-signal/*` (`styles.css`, `styles-full.css`, `workspace.css`, `overrides.css`, `app.js`, pages and `mock-shots/*`), never committed.
- **Pages:** Dashboard; Trading frame + Overview, Tokens, Orders, Journal, Statistics, Robots, Sandbox and token/trade/journal drawers; Finance Overview, Journal, Accounts, Categories, Statistics and modals; Workspace Tasks (calendar/list), Notes, Secrets, Files and drawers; Settings (all sections) and Auth (login, setup, 2FA, recovery, reset). Health already matched and was left unchanged.
- **Unchanged:** backend, contracts, DB schema/migrations (68), real API data/mutations/audit, Russian copy/accessibility hooks, Studio branch (`html[data-design='studio']` / `useSignalDesign() === false` keeps legacy markup and its optional UI 2.0 toggle).
- **No fixtures, demo data, backend logic or migrations** were added.

## Implementation (literal mock port)

- **Global mock CSS:** `apps/web/src/signal-mock.css` concatenates the mock stylesheets verbatim under `html[data-design='signal']` (light + dark variables and mock component classes `.fa-*`, `.fin-*`, `.ws-*`, `.m-*`, `.modal`, `.soft-card`, `.panel`, `.fa-pill`, `.fa-tabs`, `.fa-btn`, etc.), imported in `main.tsx` after `signal.css`. `signal-mock-overrides.css` is a small Lead-owned responsive bridge; `signal-trading-fixes.css` and `signal-finance-extra.css` hold scoped layout fixes.
- **Removed invented page CSS:** deleted `features/dashboard/signal-dashboard.css`, `features/trading/signal-trading.css`, `features/finance/signal-finance.css`, `features/workspace/signal-workspace.css`, `features/settings/signal-settings.css`, `app/signal-auth.css` (and their `toc-*`, `sf-*`, `sig-*`, `st-*` bespoke systems).
- **Literal components:**
  - Dashboard: rewritten `features/dashboard/signal-dashboard.tsx` using `.fa-page` / `.view-head` / `.fa-dash-top` / `.fa-dash-stats` / `.fa-dash-actions` / finance block / `.fa-market-tile` tiles / notifications / tasks / notes with real queries and mutations; removed dashboard Habits/progressbar.
  - Trading: `features/trading/signal-trading-ui.tsx` (`SignalPageFrame`, top tabs as mock `.fa-tabs .fa-tab` links, eyebrow `Trading` + display `h1`, `.fa-btn`, `.fa-pill`, search/select/table helpers), `signal-overview-page.tsx` (capital + ice manual + lavender paper robots cards, positions panel with expandable orders/multi-close/forget, `Рынок сегодня` tiles, journal postings card), `features/orders/signal-orders-page.tsx`, `features/journal/signal-journal-page.tsx`, `features/statistics/signal-crypto-statistics-page.tsx`, plus Signal branches in `watchlist-page.tsx`, `token-drawer.tsx`, `testing-page.tsx`, `sandbox-v2-page.tsx`, `sandbox-v2-journal.tsx`, `trading-overview-command.tsx`; orders/tokens/journal filters are mock `.fa-pill` buttons with `aria-pressed`, top tabs are links (`aria-current`).
  - Finance: new `signal-finance-shared.tsx`, `-overview.tsx`, `-journal.tsx`, `-accounts.tsx` (accounts + categories), `-statistics.tsx`, `-operation-modal.tsx`, `-account-modal.tsx`, `-credit-modal.tsx`, `-category-modal.tsx`; `finance-page.tsx` routes the Signal branch to these with mock `.modal.fin-*` dialogs and real finance mutations.
  - Workspace: literal mock header/toolbar/menu/tabs/calendar/list cards/drawers across `workspace-header.tsx`, `workspace-toolbar.tsx`, `workspace-menu.tsx`, `workspace-page.tsx`, `tasks/*`, `notes/*`, `vault/vault-page.tsx`, `files/files-page.tsx`, plus `signal-icons.tsx`, `signal-overlays.tsx`, `signal-utils.ts`.
  - Settings/Auth: all 21 settings pages use mock `SignalPageFrame`/`.fa-page`/`.fa-settings-layout`/`.fa-set-nav`/`.fa-set-panel`/`.fa-set-row`/`.fa-theme-tile` rows via `signal-settings-frame.tsx` and `signal-settings-ui.tsx`; `app/signal-auth-layout.tsx` provides `.fa-auth*` split brand/form screens; `auth-layout.tsx` wraps pages in `DesignProvider`.
- **Links/scroll:** Trading/Finance/Workspace mock tab bars retain keyboard/focus behavior and router prefetch; `#main.signal-main` padding matches the mock at desktop/mobile; no horizontal document overflow at 390px on reviewed pages.
- **Studio untouched:** `useSignalDesign() === false` legacy branches remain for every rewritten feature; Studio UI 2.0 toggle and legacy theme path still work.

## Tests and verification (local, 2026-12-25)

- Web Vitest: **107 files / 536 tests** passed.
- Full workspace `pnpm test`: API **75 files / 390 passed, 219 skipped**; contracts 10/70; sandbox-core 27/294; strategies 3/54; db 2/2; web 107/536.
- `pnpm format:check`, `pnpm lint` (0 errors; 3 pre-existing `public/theme.js` warnings), `pnpm typecheck`, `pnpm --filter @nexter/web build` green. Final local bundle `assets/index-e5Z1XPh-.js` (2,585,344 bytes) / `assets/index-IbdFCAfU.css` (854,569 bytes).
- Playwright acceptance against rebuilt web + disposable `nexter_e2e`: **38/38 passed**; E2E rewritten/updated to the literal mock DOM while keeping real-flow assertions (Dashboard, auth, files, finance, owner-batch, manual-flows, token groups/settings, trading overview command center, sandbox factory/V2, statistics, studio rollback, stage1/stage2, navigation performance, mobile, phase5/11, health, imports, logo, swap, bot/task flows).
- Pre-deploy encrypted backup (2026-12-25): `C:\Users\user\nexter-backups\nexter-2026-12-25T18-10-10-000Z.dump.enc` (115,222,255 bytes; plaintext 115,222,220 bytes; xz 28,470,180 bytes; dump SHA-256 `6025cbe04388266ce65996d94430da776b3b21f84cee81e7688c9eec48a38bb8`; encrypted SHA-256 `8c61051842230fca0868ea60a7919391be4d71f444b0981288ab1c77159d367c`; `pg_restore --list` 674 lines / 99 TABLE DATA; round-trip true; remote temp files cleaned).

## Deployment and production verification

- PR #416 (`fix/signal-mock-fidelity`, head `57b69ee`) passed CI run `51830042336` (all 29 steps) and was squash-merged to `main` as **`d2f89b4`** (`d2f89b4d0144f96c1afb42e224d5da5dae1c17bb`). Railway deployed **`b442ca18-013c-48ae-a914-6937a8ec9636`** (`SUCCESS`, created 2026-12-25T18:50:55.836Z).
- Production serves **`assets/index-e5Z1XPh-.js`** (2,585,344 bytes, SHA-256 `b4dd73291be9c52b83a6b208eb42295c0714812bace72e818819e09ab1e98847`) and **`assets/index-IbdFCAfU.css`** (854,569 bytes, SHA-256 `83cab81d24f985f31aad4820b7f6bb6a20a933fcea0da6955bf11757209b96ea`) — byte-identical to the locally tested build. Assets return 200 with `Cache-Control: public, max-age=31536000, immutable`; the JS contains marker classes `fa-auth`, `fa-page`, `fin-overview-top`, `ws-cal-card`, `fa-theme-tile`, `fa-pos-panel`, `fa-pill`, and CSS contains `fa-page`, `fin-overview-top`, `ws-cal-card`.
- `/health` 200 JSON for probes and 302 → `/health/nutrition` for browser HTML; `/health/nutrition` 200; `/ready` 200 `database:ok`; `/ui-config.js` and `/theme.js` 200 `Cache-Control: no-store` with `UI_V2`/`HEALTH` flags true.
- Deep links `/login`, `/dashboard`, `/trading`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/import`, `/finance`, `/workspace/tasks`, `/settings/interface`, `/health/nutrition` return 200 SPA shell; unauthenticated `/api/v1/settings` and `/api/v1/dashboard/summary` return 401. No migration was run (68 migrations remain). Verification recorded in `docs/context/changelog.md`, `docs/context/current-state.md` and `AGENTS.md`.

## Rollback

- Code/UI: redeploy the prior Railway image `db8f53a3-9932-44f4-9016-8558fa5583bb` (main `8f7f346`, rejected intermediate design) or the last pre-page-level image `54780a0c-aca9-4b4c-8a18-895fe78cfc59` (`b4e721e`, Signal/Health rollout); no migration/schema change belongs to this batch. The encrypted backup `nexter-2026-12-25T18-10-10-000Z.dump.enc` (C:\Users\user\nexter-backups\nexter-2026-12-25T18-10-10-000Z.dump.enc) covers unrelated data incidents.
