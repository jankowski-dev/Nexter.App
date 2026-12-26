---
id: ADR-0108
type: adr
number: 0108
slug: compact-drawers-and-inline-hints
title: 'Compact drawers and inline hints'
status: accepted
date: 2026-12-05
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0108-compact-drawers-and-inline-hints.md
migratedAt: 2026-12-26
---

# ADR 0108 — Compact drawers and inline hints

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0108-compact-drawers-and-inline-hints.md`.

- Status: accepted, 2026-12-05.
- Owner request: the buy/sell drawer should not fill the screen with large
  "waiting for wallet" blocks or require scrolling; all drawers should share one
  width. Explanatory copy across the app should be less prominent, with an `i`
  icon next to section titles where it is still useful.

## Decision

- All `Drawer` instances use the same `lg` width (`max-w-3xl`, 768 px). The
  nested sell drawer uses the same parent width and the beside offset is 768 px.
- The trade drawer uses `bodyClassName="p-4"` and tighter vertical spacing.
  Buy and multi-close drawers fit at 1440×900 without body scroll (covered by
  Playwright).
- Replace large amber/red status cards in the trade drawer with a shared
  `InlineStatus` component: one compact row, spinner for in-flight states,
  icon for warnings/success, small inline actions and a 12-second auto-dismiss
  for transient errors. Status rows use a 180 ms entry animation and respect
  `prefers-reduced-motion`.
- Add a shared `InfoHint` (small `i` in a circle) with a hover/focus tooltip.
  `CardTitle` accepts an optional `hint`; `SettingsCard` renders its previous
  explanatory description as that hint instead of a paragraph.
- Move explanatory copy from selected high-traffic cards (finance, portfolio
  equity, trade detail, bot detail, sandbox chart, asset orders, settings) into
  `InfoHint`; keep data labels, counts, empty states and operational warnings
  visible.

## Consequences

- The drawer header/footer and form area now have one predictable width across
  the app.
- Long-running wallet states no longer occupy a large block; the footer button
  still shows the current phase.
- Hints are available without permanently increasing card height; on touch
  devices they open on focus.
- No API, schema, ledger or sandbox change.

## Evidence

- Playwright `swap.spec.ts` asserts the buy drawer body is not scrollable at
  1440×900.
- Playwright `phase5.spec.ts` asserts the two-order sell drawer is not
  scrollable at 1440×900.
- Full `pnpm test` remains green; format/lint/typecheck/build pass.
