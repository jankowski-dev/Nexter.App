> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI 2.0 Stage 2A + 2C — Trading and Finance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Apply the UI 2.0 design system to Trading Overview/Tokens/Orders/Journal/Statistics and all Finance tabs, while leaving `/trading/robots`, `/trading/sandbox`, trade drawers (2B), Auth and legacy mode unchanged.

**Architecture:** Extend `resolveUi2Scope` with `trading-finance` for the selected Trading/Finance paths (also pre-paint in `theme.js`). Broad the existing scoped UI 2.0 CSS to both Stage 1 and Stage 2 scopes so shared primitives/cards/inputs/buttons/chips/menus/segmented controls/drawers/alerts are reused. Add marker classes only where raw Trading/Finance markup needs UI 2.0 primitives, then map Finance's existing `--*` CSS variables and `.card`/`.btn` classes onto `--nx-*` tokens under scope.

**Tech Stack:** React 19, TypeScript, Tailwind v4 utilities plus scoped `apps/web/src/ui-v2.css`, TanStack Query/Router, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`

## Global Constraints

- UI copy Russian; code identifiers/comments English.
- No schema, API, accounting, trading, TOTP, quote or execution changes.
- Legacy UI remains default; every Trading/Finance page must still render legacy when UI 2.0 is off.
- `/trading/robots`, `/trading/sandbox`, `/dashboard`, `/settings/*`, `/workspace/*` keep their current scopes/legacy behavior; Stage 1 scope stays `settings-workspace`.
- Finance: keep shared control typography control sizes aligned with Trading (both use shared UI 2.0 primitives); preserve Finance inner-card typography scale and no-donut category rule.
- No new dependencies; do not modify acceptance tests except to reflect approved expanded scope (Stage 1 isolation route changes from `/trading` to an out-of-scope route).

## Review Focus

- Finance CSS variables are scoped on `.finance-workspace`; remapping them to `--nx-*` must work in light and dark themes and not affect legacy.
- Trading Excluded routes (`/trading/robots`, `/trading/sandbox`) must not receive `data-ui-scope="trading-finance"`.
- Semantic profit/loss colors use `--nx-success`/`--nx-danger` via scoped `--positive`/`--negative`, not user accent custom colors.
- Finance `.btn`/`.card`/custom chips need specificity above `finance.css` without `!important` wars breaking inner layout; shared controls keep 36px/13px UI 2.0 sizes.
- Mobile 390px on Trading Tokens/Finance Journal has no horizontal overflow; drawers/overlays remain usable.

## Tasks

### Task 1: Scope resolver + pre-paint route matching

**Files:** `apps/web/src/lib/ui-preferences.ts`, `tests`, `apps/web/public/theme.js`, `apps/web/src/lib/ui-v2.tsx` (no change expected), Stage 2 e2e.

- [x] Write failing unit tests for `resolveUi2Scope` on `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/finance*` and excluded `/trading/robots`, `/trading/sandbox`, `/trading/trades/...`.
- [x] Implement `Ui2Scope = 'settings-workspace' | 'trading-finance' | null` and `isUi2TradingFinancePath`; update `theme.js` pre-paint matching.
- [x] Update Stage 1 e2e isolation check to `/dashboard` (now `/trading` is Stage 2).

### Task 2: Broaden shared UI 2.0 CSS + add raw markers

**Files:**

- `apps/web/src/ui-v2.css`
- `apps/web/src/features/watchlist/token-groups.tsx`, `token-block.tsx`, `watchlist-page.tsx`
- `apps/web/src/features/trades/trades-panel.tsx`
- `apps/web/src/features/portfolio/portfolio-token-row.tsx`
- `apps/web/src/features/journal/journal-page.tsx`
- `apps/web/src/features/trading/trading-overview-cards.tsx`

- [x] Add failing Stage 2 e2e computed style checks for Trading screens (primary button violet 36, input 36/12, chips/segmented, token/order/journal row markers, Finance cards/buttons) and excluded routes.
- [x] Change shared UI 2.0 CSS scope selectors to `:is([data-ui-scope='settings-workspace'], [data-ui-scope='trading-finance'])` so shared primitives/cards/inputs/buttons/chips/menus/segmented controls/drawers/alerts/tables apply in Stage 2.
- [x] Add markers for raw Trading markup and scoped `--positive/--negative` mapping.
- [x] Verify shared primitives and base cards look right in Trading e2e.

### Task 3: Trading screens

**Files:** `ui-v2.css` + markers from Task 2, `crypto-statistics-page.tsx` if marker needed.

- [x] Style Overview cards (panel headers, metrics blocks, token chips, market rows, portfolio token rows/expanded order rows, progress scales).
- [x] Style Tokens rows/group chips/metrics header; Orders trade rows; Journal transaction rows; Statistics `.cs-*` token remap and card radii/shadows.
- [x] Verify `/trading`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics` in e2e; `/trading/robots` & `/trading/sandbox` remain out of scope.

### Task 4: Finance screens

**Files:** `apps/web/src/ui-v2.css` (plus markers if needed).

- [x] Remap `.finance-workspace` CSS variables to `--nx-*` under `trading-finance` scope; style `.card`, `.btn`, `.chip`, `.delta-chip`, `.icon-tile`, `.summary-strip`, `.account-tile`, `.account-card`, `.recent-row`, `.journal-row`, `.cat-row-track`, `.kpi-card`, `.stats-card`, chart/tooltip tokens; keep no-donut category rule.
- [x] Verify `/finance`, `/finance/journal`, `/finance/accounts` (+ categories), `/finance/statistics` in e2e; compare Finance/Trading shared control sizes in UI 2.0 mode; verify drawers/dialogs and dark theme.

### Task 5: Verification + docs

- [x] Run new `ui-v2-stage2.spec.ts` (light/dark, mobile 390 overflow, rollback, isolation/excluded routes), `ui-v2-stage1.spec.ts`, existing `finance.spec.ts`/`trading journal`/`phase5`/`studio-design` regressions as relevant.
- [x] Capture screenshots locally for Trading/Finance light/dark and review.
- [x] Run web tests, `format:check`, `lint`, `typecheck`, `build`; update spec/decisions/plan; commit locally (no production deploy without explicit approval).
