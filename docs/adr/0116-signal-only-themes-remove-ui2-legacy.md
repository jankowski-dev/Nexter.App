---
id: ADR-0116
type: adr
number: 0116
slug: signal-only-themes-remove-ui2-legacy
title: 'Signal and Signal Dark only; remove Studio and UI 2.0 legacy'
status: accepted
date: 2026-12-27
owner: analyst-architect
supersedes: [0115]
supersededBy: []
tags: [frontend, themes, design, cleanup]
source: owner decision 2026-12-27 (plan docs/archive/work/plans/2026-12-27-signal-only-cleanup.md)
---

# ADR 0116 — Signal and Signal Dark only; remove Studio and UI 2.0 legacy

## Context

ADR 0115 moved Nexter to Airy Signal as the primary theme but kept Studio and the UI 2.0
compatibility layer (`data-ui='v2'`, `data-ui-scope`, `ui-v2.css`, `UI_V2_ENABLED`,
`Settings.uiV2Enabled`, `nexter-ui-version`) alongside it. The owner confirmed that this
coexistence was a mistake: the themes were meant to be isolated, but legacy and Studio branches
were intertwined with Signal across components, CSS and contract flags. This makes every visual
change risky, leaves ~38.6k lines of CSS including 2,147 `!important` rules, and requires a new
design pass to fight old selectors.

The owner decided on 2026-12-27: keep only **Signal** (light, default) and **Signal Dark**; remove
Studio, classic themes, UI 2.0 as a separate runtime mode and all related dead code/CSS.

## Decision

1. **Theme contract.** `ThemePreference = 'signal' | 'signal-dark'`; default `signal`. DOM always
   uses `data-design='signal'` and `data-theme='light' | 'dark'`. Stored legacy values migrate once:
   `light`, `financial`, `studio` → `signal`; `dark`, `signal-dark` → `signal-dark`. The
   `nexter-ui-version` key is ignored and removed.
2. **Remove UI 2.0 as a feature/flag.** Delete `UI_V2_ENABLED` from API env, remove the computed
   `Settings.uiV2Enabled` field from contracts/API, remove `__NEXTER_UI_V2_ENABLED__`,
   `Ui2ScopeProvider`/`useUi2Scope`, `data-ui`/`data-ui-scope`, and the UI 2.0 toggle in Settings.
   `/ui-config.js` stays as the technical no-store script for `__NEXTER_HEALTH_ENABLED__` only.
3. **Signal-only presentation.** Delete `DesignProvider`/`useSignalDesign`/`useStudioDesign`,
   Studio shell/auth/pages, and legacy branches in features and UI primitives. Signal is the only
   presentation; feature components no longer branch on a design skin.
4. **Signal-only styling.** Migrate active selectors from `data-ui='v2'`/`data-ui-scope` to Signal
   scope (a neutral `data-page-scope` attribute may remain for route-group styling if needed),
   retain the Signal visual layer, and remove Studio/UI 2.0/legacy CSS. `signal-mock.css` remains
   the Signal page layer; shared primitives keep only Signal-relevant rules. No visual redesign of
   Signal is part of this decision.
5. **No backend data or schema changes.** The only API contract change is removing the computed
   `uiV2Enabled` setting. Existing database schema, migrations, ledger, audit and security gates
   are unchanged.
6. **Regression protection.** A lint/CI guard rejects re-introduction of UI 2.0/Studio tokens in
   active source, CSS and tests; Playwright covers Signal Light/Dark desktop/mobile and legacy
   localStorage migration.

## Consequences

- Active code/CSS contains one visual system: Signal + Signal Dark. Future visual work touches only
  Signal files; no Studio/UI 2.0 compatibility branches or kill-switch environment variable.
- Studio users move to Signal light on next load; classic dark moves to Signal Dark; no data loss.
- Removing the contract field requires updating SPA and API together (single deployable service);
  no database migration or rollback step is needed beyond redeploying the previous image.
- Historical ADR 0115 and archived upstream docs remain as history; the next ADR number is 0117.

## Rollback

Code-only rollback: redeploy the previous Railway deployment (no schema/data changes; stale
`nexter-ui-version` is ignored). Old images read `nexter-theme` values `signal`/`signal-dark`
correctly after the migration; users who chose Studio would see Signal after rollback forward.

## References

- `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md`
- `docs/adr/0115-signal-theme.md`
- `apps/web/public/theme.js`, `apps/web/src/lib/ui-preferences.ts`
- `apps/api/src/shared/config/{env,ui-config}.ts`
- `packages/contracts/src/settings/settings.ts`
