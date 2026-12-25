# Airy Signal page-level redesign (2026-12-25)

Status: deployed and verified in production (2026-12-25, PR #415, main `8f7f346`, Railway deployment `db8f53a3-9932-44f4-9016-8558fa5583bb`, bundles `assets/index-JPHDg5tY.js` / `assets/index-DrVblT5c.css`, 68 migrations unchanged).

## Trigger

The first Signal + Health rollout (`b4e721e`) integrated the shell and tokens, but the pages below the shell still used the old UI 2.0 markup and hard-coded styling. The owner rejected the result («дизайн ... практически остаётся прежним») and explicitly asked to redo and deploy every visible page against the approved Airy Signal mock.

## Scope

- **Source of truth:** `design-preview/ui-v3/airy-signal/*` and `mock-shots/*` (never committed; preview only).
- **Pages:** Dashboard; Trading frame + Overview, Tokens, Orders, Journal, Statistics, Robots, Sandbox and token/trade/journal drawers; Finance Overview, Journal, Accounts, Statistics; Workspace Tasks (calendar/list), Notes, Secrets, Files; Settings (grouped sidebar, frame, airy panels, theme preview tiles); Auth (split brand + form layout, 2FA, setup, recovery, reset).
- **Unchanged:** Health (already matched the mock), backend, contracts, DB schema/migrations, real API data/mutations/audit, Studio path (`html[data-design='studio']` / `useSignalDesign() === false` keeps legacy markup), Russian copy and existing accessible names/test hooks.
- **No fixtures or demo data** were added to product code.

## Implementation

- New page CSS, each imported by its feature and scoped under `html[data-design='signal']` / Signal shell classes, using `--nx-*` and `--signal-*` tokens (light + dark):
  - `apps/web/src/features/dashboard/signal-dashboard.css` (+ `signal-dashboard.tsx`)
  - `apps/web/src/features/trading/signal-trading.css` (+ `signal-trading-overview.tsx`)
  - `apps/web/src/features/finance/signal-finance.css`
  - `apps/web/src/features/workspace/signal-workspace.css`
  - `apps/web/src/features/settings/signal-settings.css` (+ `signal-settings-frame.tsx`)
  - `apps/web/src/app/signal-auth.css` (+ `signal-auth-layout.tsx`, `AuthLayout`, `LoginPage`)
- New shared `SettingsRouteFrame` wraps all settings routes; Signal redirects `/settings` to `/settings/interface` and renders the grouped sidebar + panel, while Studio still receives the legacy hub/pages. Theme tiles are previewed surfaces (`sig-theme-tile`); a hover exception keeps the selected cobalt border intact.
- Trading frame keeps `TradingSectionLayout` hooks (`[data-trading-tabs-row]`, `[data-trading-content]`, `.trading-section-layout`) with a Signal eyebrow `Trading` + 32px thin display `h1` per tab; vertical rhythm in the new layout is 32px above and below the tabs row.
- Overview: white capital card + ice manual trading card + lavender bots card (tinted backgrounds distinct in light/dark), positions table columns `Актив / Количество / Средняя / Текущая / Стоимость / PL / Доля`, Signal position filters `Все / Прибыльные / Убыточные` (default `Все`), `Рынок сегодня` tile tape (7/4/3/2 columns responsive) and journal operations panel. Expanded order action right edge is aligned with the row-level close button (`toc-order-actions` padding override).
- Tokens: airy table with column headers, blue `Купить` pill action (`.ui2-token-buy.st-token-buy`, 28px high, radius 8, min-width 72) opening the existing order drawer; token add/edit/group drawers use `st-drawer-form`/`st-token-drawer` overrides and dark-safe tokens.
- Finance/Workspace markup keeps functional hooks (`capital-card`, `quick-row`, `.journal-row`, `.account-cell`, `.toc-*` where tests rely on them); new airy classes (`sf-*`, `ws-*`) carry the mock layout.
- Journals share soft-field controls: 34px high, 10px radius, 12.5px search text and 12px sort text (Finance uses `.sf-search`/soft trigger; Trading journal toolbar aligned via scoped CSS in `signal-trading.css`).
- Mobile: trading tabs scroll horizontally inside the tabs row; no horizontal document overflow at 390px on every checked page.
- Studio remains unaffected; `ui-v2-stage1` and `ui-v2-stage2` keep verifying the Studio legacy rollback and dark tokens.

## Tests and verification

- Web Vitest: 107 files / 536 tests passed (dashboard, trading overview positions, token block, bot card, trades panel updated tests).
- Full workspace `pnpm test`: API 390 passed / 219 skipped, contracts 70, sandbox-core 294, strategies 54, db 2, web 536.
- `pnpm format:check`, `pnpm lint` (0 errors), `pnpm typecheck` green; `pnpm --filter @nexter/web build` green.
- Playwright acceptance (dedicated `nexter_e2e`, final build): **38/38 passed** (~9.5 min). Acceptance tests updated to the approved page structure rather than weakened: auth scene split layout + Studio legacy click-to-reveal kept; logo canvas threshold for compact 36px brand logo; Settings/Workspace/Finance/Trading style assertions use the new airy tokens and selectors; the 27 specs that pre-clicked the old Studio auth scene button no longer do so in Signal.
- Fresh pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-25T14-10-21-000Z.dump.enc` (115,215,285 bytes; dump 115,215,250 bytes; dump SHA-256 `ffb5b632bef7a5d1179534a1eb534127a53196c4687af52f1088e0860b630822`; encrypted SHA-256 `7b27a5e3cc5a417d065d8448cdad0b5b713cbe11e4dca9cd0870bf91f19f2502`). `pg_restore --list`: 674 lines, 99 `TABLE DATA`; `verify_backup.mjs` round-trip true; local restore into a temporary DB verified 87 tables, 68 migrations, 1 user, 8 accounts, 987 transactions, 488 trade groups, 493 lots.
- Deployment and post-deploy production checks: recorded in `docs/context/changelog.md` / `docs/context/current-state.md` after the rollout.

## Rollback

- Code: Railway image rollback to the previous deployment `54780a0c-aca9-4b4c-8a18-895fe78cfc59` (`b4e721e`), or revert this PR.
- No migration or schema change belongs to this batch; the backup above is the safety net for unrelated data incidents.
