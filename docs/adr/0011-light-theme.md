---
id: ADR-0011
type: adr
number: 0011
slug: light-theme
title: 'Light theme'
status: accepted
date: 2026-11-05
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0011-light-theme.md
migratedAt: 2026-12-26
---

# ADR 0011 — Light theme

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0011-light-theme.md`.

## Status

Accepted 2026-11-05.

## Context

The owner reported that the dark theme and saturated accents caused eye strain. The product rule previously required a dark UI, but the owner explicitly requested a light theme.

## Decision

Use a light theme across the web app:

- `zinc-50` page canvas, white cards/sidebar/header/modals, `zinc-200` borders;
- dark readable text (`zinc-900`/`zinc-600`/`zinc-500`);
- soft emerald/sky/amber/red accents for actions and statuses;
- WCAG AA contrast and visible emerald focus states;
- light WalletConnect/AppKit QR modal.

The functional flows, Russian copy, and USD base currency are unchanged.

## Consequences

- Rule 13 in `AGENTS.md`/the mega-prompt and the UX spec now say light theme.
- Phase 5's historical dark-theme acceptance is superseded for the current UI.
