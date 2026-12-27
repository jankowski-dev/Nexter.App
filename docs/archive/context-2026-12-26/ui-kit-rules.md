> **ARCHIVED (2026-12-27): HISTORICAL, NOT CURRENT.** Документ перенесён из `docs/context/` (upstream-срез 2026-12-26) для истории; актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI Kit rules (non-negotiable for design changes)

Owner instruction (2026-12-19): **all application design changes must follow the existing UI Kit 2.0. No improvisation, no one-off controls, sizes or colours.**

## Hard rules

1. **Use shared primitives first.** Before creating any control, check the shared components in `apps/web/src/components/ui/` and reuse them as-is:
   - `Switch` (`components/ui/switch.tsx`, `.ui-switch`) — 40×24px track, 16px knob, checked state uses `--nx-primary` (violet) under UI 2.0; label sits outside the control as regular text.
   - `Button`, `Input`, `Textarea`, `Select`, `ExpressionInput`, `DatePicker`, `SegmentedControl`, `Tabs`, `FilterTabs`, `Badge`, `Card`, `Drawer`, `ConfirmDialog`, `StatusNotice`, `TokenIcon`, `InfoHint`.
   - Page frames: `TradingSectionLayout`, `PageHeader`, `SettingsCard`, `SettingsPageShell`.
2. **No custom clones of existing controls.** Do not re-implement a switch, checkbox, pill, tab, select or button with local CSS if a shared primitive exists. If the shared primitive lacks a needed feature, extend the primitive itself (with tests + UI 2.0 rules) and document it — never fork it inside a page/feature.
3. **Colours are semantic tokens only.** Use `var(--nx-*)`: primary violet for active/selected/checked states; success green for positive/income; danger rose for negative/expense/destructive; warning amber only when the meaning is warning (not for active toggles or decoration). No hard-coded hex/rgba values in component CSS unless they are part of an approved mockup gradient or a documented token fallback, and never amber/brown for an enabled switch.
4. **Sizes follow the kit scale.** Controls 32/36/40px, switch 40×24, filter chips 32px, segmented options 28–32px, radii 8/12/16px, font scale 11–32px. Match neighbouring controls in the same row; do not shrink a standard control to fit — widen the column or wrap the row.
5. **Approved mockups are the source of truth** when the owner has chosen a concept (e.g. Finance Variant A “Воздушный лист” in `design-preview/finance-modals/index.html`). Adapt it using kit primitives/tokens, not new ad-hoc styles. Local mocks stay untracked in `design-preview/`.
6. **Do not override kit styles with local hacks** in `styles.css`/`ui-v2.css` scoped to one widget. If a shared rule needs adjusting, fix the shared rule in `apps/web/src/ui-v2.css` under the correct `data-ui-scope`, or add a variant to the shared primitive. Watch specificity: shared UI 2.0 rules use `:is(#main, .drawer-panel, ...)`; narrow overrides must not leak into `#main`.
7. **Screenshot/visual check is mandatory** for any UI change: compare the rendered page/modal with the kit and neighbouring rows before claiming done. Capture review screenshots in the owner's UI 2.0 setup — **Studio + UI 2.0** (`html[data-ui='v2'][data-design='studio']`), desktop 1920×1080 and mobile 390 — not the default classic light shell (wide dark sidebar + emerald active pill), which reads as the old design.
8. **Clean kit surfaces over decoration.** Use shared `Card`/`Badge`/`Tabs`/`Button` and tokens; no decorative accent stripes/gradients, no cramped ribbons of tiny icon cells. Prefer clear typographic hierarchy and hairline-divided panels (e.g. 4 headline metrics + 4 compact secondary rows) over noisy icon grids. Font sizes stay in the kit scale (11–32px).

## Incident log

- **2026-12-19:** Owner rejected a hand-made `.toc-forget-toggle` (26×15px homemade track, amber/brown enabled state). Fix: replaced with the shared `Switch` primitive plus visible text `Забыть`; removed custom track/knob/amber CSS. The shared switch is 40×24 and uses primary violet for the checked state.
- **2026-12-20:** Sandbox V2 report feedback: owner rejected (a) a 3px blue/purple accent stripe and gradient on the summary card, (b) a cramped 8-cell icon ribbon for metrics ("сумбурное перечисление параметров"), and (c) review screenshots taken in the classic light shell ("стиль старого дизайна"). Fix: clean white UI-kit hero card with `primary-soft` summary panel + `surface-2` chart panel; one `Card` metrics panel with header `Badge`, 4 headline metrics (21px) and 4 compact secondary rows on `surface-2` with 1px hairline dividers; E2E screenshots now use Studio + UI 2.0 at 1920×1080 plus 390px mobile. Deployed as `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` (commits `34ab9af`, `ae92c43`, `f61847e` + docs `5010e95`/`959b9ac`).
