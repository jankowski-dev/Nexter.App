# 0115 — Signal as the primary theme (Studio kept, legacy themes removed)

- Date: 2026-12-25
- Status: Accepted
- Scope: `apps/web` only (no API, schema, or ledger changes)

## Context

The owner approved the local Airy Signal design direction (`design-preview/ui-v3/airy-signal`, kept untracked outside the product) and asked to integrate it into the real Nexter application. The real app already ships UI 2.0 (`data-ui="v2"`, `ui-v2.css`) and had four appearance choices in Settings → Interface: `Светлая`, `Тёмная`, `Студия`, `Финансовый`.

Keeping four themes alongside the new one would multiply visual regressions and leave the product split between unrelated visual systems. The owner asked to keep only **Signal** (light `Signal` and dark `Signal Dark`) and the existing **Studio** experiment, removing the classic Light/Dark and Financial themes.

## Decision

1. **Theme contract.** `ThemePreference = 'signal' | 'signal-dark' | 'studio'` (default `signal`). Stored values migrate once: `light` and `financial` → `signal`, `dark` → `signal-dark`, `studio` stays. Migration runs both in the pre-paint `public/theme.js` and in `readTheme()`, writing the migrated value back to `localStorage['nexter-theme']`.
2. **DOM markers.**
   - `signal` / `signal-dark`: `data-theme="light"` or `data-theme="dark"`, `data-design="signal"`, and `data-ui="v2"` (plus the existing `data-ui-scope`). Signal is always UI 2.0, even if a stored `nexter-ui-version`/kill-switch opted out; the UI 2.0 toggle is locked in Settings for Signal.
   - `studio`: unchanged path (`data-design="studio"`, `data-ui="v2"` or classic per the Studio toggle).
3. **App shell.** The root layout renders the new `SignalShell` for both Signal variants and keeps the Studio layout for Studio. The Signal shell provides an 84px dark rail (`Dashboard`, `Trading`, `Finance`, `Workspace`, `Здоровье` when `__NEXTER_HEALTH_ENABLED__`, `Settings`, logout) with tooltips, a 62px top bar with `HeaderTicker`, wallet connect/disconnect, `NotificationBell`, `ChainToggle` and live clock, plus mobile navigation and the route-loading overlay. The mock-only «Демо» pill was removed from production in the 2026-12-26 remediation.
4. **Styling.** `signal.css` remaps the shared `--nx-*` tokens to the Airy Signal palette (cobalt `#1f4fff` primary, `#f3f5f9` background, white surfaces, `#e7ebf2` borders, dark `#0e1420` background with `#151d2b` surfaces) and supplies the shell, cards, tabs, inputs, buttons and responsive rules. Display typography uses an `Inter Tight` stack without external font requests (CSP `style-src 'self'`). Existing `ui-v2.css` page styles consume the remapped tokens.
5. **Removed themes.** Classic Light/Dark and Financial choices and their reachable branches/selectors were removed from `styles.css`, `design.tsx`, `root-layout.tsx`, `finance.css`, `section-tabs.tsx`, `workspace-*`, `trading-page.tsx`, `finance-page.tsx`, `ui-v2.css` and Settings. Legacy `data-design="financial"` styling is no longer reachable. The dormant `[data-theme='dark'] .finance-workspace` block was removed from `finance.css` and neutral base rules were restored in `styles.css` in the 2026-12-26 audit remediation. Health (`/health/*`, when `HEALTH_ENABLED=true`) uses the `settings-workspace` scope, is lazy-loaded as its own bundle and is available in both Signal and Studio.
6. **Tests and E2E.** Unit tests cover theme migration, default Signal, forced UI 2.0 for Signal, Studio passthrough and `SegmentedControl`. Playwright specs are updated to the remaining themes (Signal, Signal Dark, Studio) without dropping theme-switch, persistence or dark-visibility coverage. Signal Interface preferences (density, accent, ticker, live quotes, reduced motion, reset) apply before paint via `theme.js` and are scoped to `data-design="signal"`; Studio ignores them.

## Consequences

- Existing classic-light and Financial users move to Signal automatically on next load; classic-dark users move to Signal Dark; Studio users keep Studio.
- Signal/dark appearance is now one token system; future visual changes should be made in `signal.css` or via `--nx-*` tokens, not by reintroducing per-theme CSS.
- No backend, database or accounting change; rollback is redeploying the previous image (localStorage values that point at removed themes automatically migrate back via the old `defaultTheme` fallback).

## References

- `apps/web/public/theme.js`, `apps/web/src/lib/ui-preferences.ts`, `apps/web/src/lib/design.tsx`
- `apps/web/src/app/root-layout.tsx`, `apps/web/src/app/signal-shell.tsx`, `apps/web/src/components/shell-icons.tsx`
- `apps/web/src/signal.css`, `apps/web/src/styles.css`, `apps/web/src/ui-v2.css`
- `apps/web/src/features/settings/interface-settings-page.tsx`
