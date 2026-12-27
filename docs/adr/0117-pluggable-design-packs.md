---
id: ADR-0117
type: adr
number: 0117
slug: pluggable-design-packs
title: 'Pluggable optional design packs with Signal fallback'
status: accepted
date: 2026-12-27
owner: team-lead
supersedes: []
supersededBy: []
tags: [frontend, design-system, architecture, themes]
source: owner decision 2026-12-27 (spec docs/archive/work/specs/2026-12-27-design-platform-design.md)
---

# ADR 0117 — Pluggable optional design packs with Signal fallback

## Context

ADR 0116 removed Studio and UI 2.0 and left only Signal/Signal Dark. The owner now wants a universal
way to quickly build and install new designs that may change not only tokens/CSS but also app shell,
navigation and page structure. A new design must be optional: Signal remains the built-in default and
one-command/one-link fallback, and the owner can switch back at any time.

The previous multi-theme approach failed because design branches lived inside features, CSS leaked across
themes and legacy pages were kept alongside new ones. A new platform must isolate presentation without
duplicating API/business logic or weakening security gates.

## Decision

1. **Designs are installable presentation packs.** A pack lives in `apps/web/src/designs/<slug>/` with a
   `manifest.json` (`id`, `name`, `description`, `version`, `themes`) and an `index.tsx` exporting
   `design: DesignModule`. The registry discovers packs at build time, validates manifests, and lazily
   imports the selected pack (`Shell`, optional `AuthLayout`, optional `screens` map, optional `Settings`).
2. **Signal is the built-in pack and fallback.** Signal's shell and auth layout move to `designs/signal/`
   (legacy styles remain bundled in Phase 1 for 1:1 visual parity). Unknown ids and load errors fall back
   to `signal` without breaking the app. The active design is stored locally in `nexter-design`; theme
   light/dark remains independent in `nexter-theme`.
3. **Presentation contract, not feature forks.** Core owns data, routes, guards, actions and security.
   `DesignScreen` resolves an optional design screen override by `DesignScreenId` (derived from the
   current pathname); if the pack has no component for that screen, the built-in Signal view renders.
   The shell receives navigation items and shared notifications; designs may rearrange navigation and
   structure but cannot bypass core routes/auth/health flags.
4. **Isolation rules.** New packs must import their own `styles.css`; all selectors (except
   `@keyframes`/`@font-face`/`@property`) are scoped under `html[data-design='<id>']`. New packs must not
   call `@/lib/api` or `fetch` directly; logic is consumed through core contracts. `pnpm design:check`
   validates this and runs as part of `pnpm lint`. Pre-paint `theme.js` reads `nexter-design` and sets
   `data-design` before first paint.
5. **Escape hatch and tools.** `?nexter-design=<id>` applies a valid installed pack, persists it, and
   removes the query parameter; even a broken new design can be left via `?nexter-design=signal`.
   `pnpm design:new <slug>` scaffolds a pack; dev-only `/_design` gallery previews primitives and active
   design. Production deploy remains a separate owner-approved step.

## Consequences

- New designs can be developed incrementally and switched at runtime; Signal stays available with no
  visual change. A new design can change shell/navigation/screens via contracts without backend changes.
- Phase 1 does not yet extract Signal's 25k-line CSS or all feature hooks into the contract; new designs
  can style Signal fallback screens until they provide their own screens, and full CSS decoupling is
  Phase 2. Design packs are repo-local (no runtime external package install).
- Files under `apps/web/src/designs/**` and `scripts/design/**` become platform surface; specs/tests
  must keep fallback, isolation and escape-hatch behaviour covered.

## References

- `docs/archive/work/specs/2026-12-27-design-platform-design.md`
- `docs/archive/work/plans/2026-12-27-design-platform.md`
- `apps/web/src/designs/contract.ts`, `registry.ts`, `provider.tsx`
- `scripts/design/new.mjs`, `scripts/design/check.mjs`
