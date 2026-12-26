> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Financial Design Experiment

**Date:** 2026-12-06

**Status:** approved and deployed as `3d4248e` / `1dfd4539-6441-40a3-8421-2c3a6935ac2f`; rollback is selecting `Светлая`.

## Intent

Add a second experimental skin, `Финансовый`, that captures the editorial, airy, pastel language of the supplied reference while remaining a Nexter workspace. The existing light, dark, and studio appearances stay untouched, and rollback remains a single click on `Светлая`.

## The reference: style and essence

The reference is a soft editorial SaaS dashboard, not a dense admin panel:

- A floating white application window on a muted lavender-gray stage with fine white line art.
- A narrow icon-only navigation rail; the active icon sits in a soft lavender rounded square.
- A minimal white top bar with a large search field.
- A very large, light greeting (`Good Morning, Royal`) as the emotional anchor.
- Oversized metric numbers with tiny uppercase labels inside pastel cards.
- Lavender and pale-blue cards with no visible borders, large radii, generous padding, and almost no shadow.
- Periwinkle purple as the only saturated accent; everything else is navy text, lavender, blue, or warm gray.
- A geometric/rounded sans with large display sizes, medium headings, and small muted metadata.

The essence is **calm financial editorial**: lots of air, soft color fields, oversized type, quiet controls, and a personal greeting instead of a utilitarian page title.

## Invented Nexter elements

The reference does not define Workspace tasks, notes, secrets, or files. These are the adaptations:

- `Nx_` wordmark with a purple underscore in the icon rail.
- Icon-only rail for Dashboard, Trading, Finance, Workspace, Settings with accessible labels and tooltips; workspace is the active lavender square.
- Financial hero: eyebrow `Рабочее пространство`, large time-based greeting (`Доброе утро`, `Добрый день`, `Добрый вечер`), short subtitle, and a large pill search with a magnifier.
- Underline section tabs at 18px with a purple active underline instead of the classic pill group.
- Soft lavender/white filter and sort pills, and a white/lavender view toggle.
- Pastel note cards alternating lavender, pale blue, and pale lilac; task rows in soft lavender/white stripes; secret cards in lavender; the files placeholder in pale blue.
- Lavender calendar panel with white day cells.
- Purple primary actions and a soft-lavender secondary button language.
- Owner avatar and logout button at the bottom of the icon rail.
- Thin white decorative curves in the lavender stage around the floating window.

## Goals

- Add `Финансовый` to Settings → Interface, persisted in `nexter-theme`, applied before paint.
- Restyle the whole authenticated shell: stage, frame, icon rail, header, mobile navigation.
- Restyle Workspace: hero, search, tabs, filters, sort, view toggle, cards, buttons, calendar.
- Keep all existing workflows, data, routes, API calls, and permissions unchanged.
- Classic light/dark and the existing Studio skin remain unchanged.

## Non-goals

- Redesigning Trading, Finance, Dashboard, Settings content, drawers, or dialogs.
- Supporting Financial together with the dark theme.
- Adding new fonts, dependencies, database changes, or API changes.
- Inventing fake metric data.

## Anti-goals

- A pastel Workspace inside a classic shell.
- A one-way restyle that makes rollback hard.
- Global CSS that changes unrelated pages or breaks dark mode.

## Design tokens

- Stage: `#c9c6d4` with fine white line art.
- Window: `#fbfbfd`; canvas `#fbfbfd`.
- Rail: `#f8f7fc`; divider `#eceaf3`.
- Ink: `#2f3440`; muted `#8a8a93`.
- Accent: `#6d4aff`; active icon tile `#f0ecff`.
- Pastels: lavender `#efeafd`, pale blue `#e7f3fb`, pale lilac `#f7f4ff`.
- Card radius 24px; buttons pill or 12px; no hard card borders.
- Type: Inter; greeting 48–56px/500, section headings 22px/500, card titles 18–20px/600, numbers 48–56px/400, labels 10–11px uppercase.

## Scope

- Shell and Workspace only.
- Other pages keep their classic content inside the Financial shell; the user asked for the menu and header to change everywhere, and they do.
- Mobile: no floating frame margins; labeled horizontal navigation stays, styled light lavender with a purple active pill.

## Rollback

Selecting `Светлая` or `Тёмная` removes `data-design` and restores the current appearance immediately. No deploy, migration, or data change is involved.

## Acceptance criteria

- Default light/dark and Studio remain unchanged.
- `Финансовый` is selectable, persists across reload, and applies before paint.
- The shell uses the icon rail and lavender stage; Workspace uses the hero, pastel cards, and purple accent.
- Mobile remains usable and keeps labeled navigation.
- Switching back restores the current appearance exactly.
- Unit tests cover the preference and skin; E2E covers toggle, persistence, and rollback.
- Full format/lint/typecheck/test/build pass.
