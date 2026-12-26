> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Studio Design Experiment

**Date:** 2026-12-06

**Status:** approved and deployed as `30188f5` / `7e9aecf7-d387-4ee0-9493-378517ae1c32`; rollback is selecting `Светлая`.

## Intent

The owner wants to test a softer fintech visual language for the shell and Workspace without risking the current interface. The reference is a floating rounded app frame on a light blue-gray stage, a near-black sidebar with a neutral active pill and a bottom profile, a quiet light header, white cards with thin borders and soft shadows, a violet primary accent, pill controls, and generous whitespace.

The experiment must be reversible instantly. The current light and dark themes remain the default and must not change for anyone who does not opt in.

## Goals

- Add a third appearance option, `Студия`, to **Настройки → Интерфейс**.
- Persist the choice in `localStorage` and apply it before the first paint.
- Restyle only the application shell (stage, frame, sidebar, header, mobile nav) and Workspace chrome (page header, search, section tabs, filters, sort, view toggle, cards, buttons, calendar).
- Keep all workflows, routes, data, API calls, and permissions unchanged.
- Make rollback a single click on `Светлая`; no deploy or data changes.

## Non-goals

- Redesigning Trading, Finance, Dashboard, Settings, drawers, dialogs, or reports.
- Supporting `Студия` together with the dark theme.
- Changing typography assets, adding fonts, or adding dependencies.
- Changing financial semantics, charts' data, or green/red profit-loss colors.

## Anti-goals

- A partial skin that leaves the old green shell around the new Workspace.
- A one-way migration that makes the old look hard to restore.
- A CSS-only global override that changes unrelated pages or breaks dark mode.

## Approaches considered

1. **Preference toggle in Settings (chosen).** Add `studio` to `ThemePreference`, store it in the existing `nexter-theme` key, apply `data-theme="light"` + `data-design="studio"` on `<html>`, and scope visual changes through a React context plus a small CSS layer. Instant rollback, one live app, low risk.
2. **Separate preview route.** A `/preview/workspace` page with a copied shell. Safest, but duplicates the shell and does not test the real layout or header state.
3. **Separate branch/environment.** Clean isolation, but rollback requires a redeploy and the owner cannot compare in one click.

The toggle wins because the owner explicitly asked for rollback and a live test.

## Design

### Preference and pre-paint

- `ThemePreference` becomes `'light' | 'dark' | 'studio'`.
- `readTheme()` returns `studio` when stored; `writeTheme('studio')` persists it.
- `theme.js` applies `data-theme="light"` and `data-design="studio"` before React mounts when `nexter-theme === 'studio'`.
- `RootLayout` mirrors the same attributes and sets the browser theme color to the studio stage color.
- The Settings appearance card gets a third button: `Студия` with `aria-pressed` and a short hint that rollback is `Светлая`.

### Studio context

A `StudioDesignProvider` in the authenticated shell exposes whether the studio skin is active. Components that need variant classes call `useStudioDesign()`. Components outside the shell default to classic.

### Shell

- Stage: light blue-gray radial background, 18px padding on desktop.
- Frame: `calc(100dvh - 36px)` high, 26px radius, thin dark border, large soft shadow, clipped corners. Mobile removes the stage padding and frame border/radius.
- Sidebar: `#18181b`, 224px wide, white-on-dark brand block, neutral `bg-white/10` active navigation pill, muted icons, bottom profile card with an avatar initial, owner email, and an icon-only logout button.
- Header: 64px, transparent canvas color with a thin bottom divider and blur; wallet/notifications/chain groups become white pill groups with soft shadows; the wallet connect action uses the violet accent.
- Mobile nav: near-black strip with the same neutral active pill.

### Workspace

- Page title: 32px, medium weight, tight tracking; subtitle muted.
- Search: 44px pill with a thin border and white surface.
- Section tabs: underline style with a dark active underline; no gray pill container.
- Filters, sort, and view toggle: white pill groups with thin borders and soft shadows; active state uses a soft violet fill.
- Cards: 18px radius, very light border, white surface, soft low-contrast shadow; compact task rows keep their compact padding.
- Primary buttons: violet fill with white text; secondary buttons become white pills.
- Calendar: white panel with the same card language.

### Tokens

- Stage: `#e7ebf1` with a soft radial lightening at the top.
- Sidebar: `#18181b`.
- Canvas: `#f7f8fa`.
- Surface: `#ffffff`.
- Border: `rgb(228 228 231 / 0.72)`.
- Muted text: `#71717a`.
- Accent: `#6c4cf1`; soft accent: `#f1edff`; accent border: `#ddd3ff`.
- Success stays emerald for financial values.

## Refinements

- The floating Studio frame has no outer border; the shadow alone separates it from the stage.
- The list/grid toggle uses full pill buttons with a violet active state.
- Workspace icon tiles, hover highlights, task checks, the calendar's today marker and Studio modals follow the violet/lavender language.
- Task/note drawers use a borderless rounded Studio panel, violet primary buttons, pill secondary buttons, rounded inputs, and adapted priority, time and attachment controls.
- Studio header layout: filters, sort and search share one row next to the title; the create action sits next to the view toggle at the same height.
- The `Изменить` button is removed from task and note view drawers and note cards. Double-clicking the title or body enters edit mode in every appearance.

## Rollback

Selecting `Светлая` or `Тёмная` removes `data-design` and restores the current appearance immediately. The `studio` key can also be cleared from `localStorage` manually. No schema, API, or deployment rollback is involved.

## Acceptance criteria

- Default appearance is unchanged for light and dark users.
- `Студия` is selectable in Settings, persists across reload, and applies before paint.
- The shell and Workspace visibly match the reference language.
- Switching back restores the current shell and Workspace exactly.
- Existing tests pass; a new test covers the toggle and rollback.
- No new dependencies, migrations, or API changes.
