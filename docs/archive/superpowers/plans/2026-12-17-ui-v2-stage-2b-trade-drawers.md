> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI 2.0 Stage 2B — Trade Drawers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the UI 2.0 design system to trade drawers (`.om-modal`) inside the Trading + Finance scope while leaving legacy UI, Dashboard, Robots, Sandbox and Auth untouched.

**Architecture:** Add a scoped override layer at the end of `apps/web/src/ui-v2.css` under `html[data-ui='v2'][data-ui-scope='trading-finance']` that remaps `.om-modal` CSS variables to `--nx-*` tokens and restyles its surface, header, body, footer, controls, cards, notices and manual-operation forms. Add only marker classes needed for portals (TOTP step-up modal). No API, accounting or migration changes.

**Tech Stack:** React 19, Tailwind v4, scoped CSS in `apps/web/src/ui-v2.css`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`

## Global Constraints

- UI 2.0 remains opt-in and scoped: rules only apply under `html[data-ui='v2'][data-ui-scope='trading-finance']`; legacy `.om-modal` styles in `styles.css` stay untouched.
- No migrations, no API/accounting/transaction logic changes.
- Dashboard, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, Auth and Stage 3 surfaces remain untouched.
- UI copy stays Russian; code identifiers/comments English.
- `format:check`, `lint`, `typecheck`, `build` and web unit tests must pass.

## Review Focus

1. Dark theme surfaces/text/primary buttons inside `.om-modal` must use `--nx-*` tokens with no hardcoded light backgrounds or unreadable text.
2. Rollback: toggling UI 2.0 off or choosing any legacy theme must restore the legacy modal (`Exo` font, 28px radius, old gradient primary) instantly.
3. Manual operation dialog (`/trading/journal` → `Новая операция`) and step-up TOTP overlay must inherit the same UI 2.0 surface even though they are rendered through `Drawer`/portals.
4. Currency dropdown menu, automation/delayed panels, status notices and manual order form must remain readable and aligned inside the 768px drawer, including error/success tones.
5. The buy drawer must stay within 1440×900 without body scroll and mobile 390px without horizontal overflow.

---

### Task 1: Stage 2B scoped modal styles

**Files:**

- Modify: `apps/web/src/ui-v2.css` (append `UI 2.0 Stage 2B — Trade drawers` section)
- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx` (marker class on step-up TOTP overlay/dialog)
- Test: `apps/e2e/tests/ui-v2-stage2b.spec.ts`

**Interfaces:**

- Consumes: existing `.om-*` class names, tokens `--nx-surface`, `--nx-border`, `--nx-primary`, semantic families (`success`, `warning`, `danger`), shared `.drawer-overlay`/`.drawer-panel` surface rules.
- Produces: scoped selectors `html[data-ui='v2'][data-ui-scope='trading-finance'] .om-overlay …` / `.om-modal …`; marker classes `.om-totp-overlay`, `.om-totp-modal`.

- [x] **Step 1: Write failing Stage 2B Playwright test** creating `apps/e2e/tests/ui-v2-stage2b.spec.ts`:
  - setup owner, enable UI 2.0, mock swap config/preview, create watchlist token `BASED` and price `0.5`, open `/trading/tokens`, click `Купить`.
  - assert `.om-modal` computed `border-radius` 16px, `background-color` `rgb(255, 255, 255)`, `border-color` `rgb(231, 230, 239)`, font family contains `Inter`.
  - assert header title `18px/600`, primary button `rgb(91, 76, 240)` + 40px height + 12px radius, receive card uses `rgb(241, 239, 255)`/`rgb(216, 209, 255)`, footer border-top color `rgb(231, 230, 239)`.
  - assert no body scroll at 1440×900; open manual mode and assert manual fields use 36px/12px UI 2.0 primitives; close drawer.
  - open Journal `Новая операция` dialog and assert `.om-modal` surface + segmented tab active style + wallet card UI 2.0 tokens.
  - dark theme: enable `Тёмная`, open buy drawer, assert modal `rgb(26, 24, 35)`, border `rgb(46, 43, 59)`, text `rgb(244, 243, 248)`, receive card/dark surface and primary button.
  - rollback: choose `Светлая` (legacy), open buy drawer, assert modal font contains `Exo` and border-radius is not 16px / background legacy; legacy primary is gradient (`linear-gradient`).
  - capture optional screenshots via `UI2_SHOTS_DIR`.
- [x] **Step 2: Run failing test** `pnpm --filter @nexter/e2e exec playwright test tests/ui-v2-stage2b.spec.ts` and confirm assertions fail against current legacy modal (expected).
- [x] **Step 3: Implement scoped CSS** in `ui-v2.css`:
  - remap `.om-modal` variables to `--nx-*`; semantic tone classes (buy/exchange/adjust primary, sell/withdrawal danger, deposit success); 16px radius, 1px border, surface background, overlay shadow, Inter font.
  - header/body/footer UI 2.0 spacing, borders, title 18/600, sub 12px, icon buttons 32px, close button 32px.
  - segmented controls, toggle pills, amount cards, amount values, currency pills/menu, details strip, summary/position/protection cards, panels, TP/SL success/danger families, range slider, chips, notices, buttons (solid tone primary 40px/12px/13px, ghost secondary), manual-order/journal forms (36px/12px controls), date card.
  - style `.om-totp-overlay`/`.om-totp-modal` to UI 2.0 surface; add these classes to `token-trade-drawer.tsx` step-up portal/dialog.
  - preserve mobile breakpoints and reduced motion.
- [x] **Step 4: Run test + regressions**:
  - `ui-v2-stage2b.spec.ts`, `swap.spec.ts`, `manual-flows.spec.ts`, `ui-v2-stage1.spec.ts`, `ui-v2-stage2.spec.ts`.
  - web unit tests, `typecheck`, `lint`, `format:check`, `build`.
- [x] **Step 5: Commit** `feat(web): apply UI 2.0 to trade drawers` (docs commit separate).

### Task 2: Documentation and rollout record

**Files:**

- Modify: `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`
- Modify: `docs/decisions.md`
- Modify: `AGENTS.md`

- [x] Record Stage 2B local verification and production deployment evidence (`fe75d0c` / `d06dac23-6256-445f-8545-1cc2bfab6ad1`, backup `nexter-2026-12-17T19-57-48-276Z.dump.enc`, rollback `9e1acb71-ca8b-4d1e-8339-b3607cd0b192` / `caf8c84`); no migration.
