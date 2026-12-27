> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI 2.0 Stage 1 — Settings + Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Apply the approved UI 2.0 visual system to `Settings` and `Workspace` while keeping the legacy UI unchanged by default and available instantly through the existing switch.

**Architecture:** `RootLayout` computes a stage-1 scope from the existing UI version + server flag + route (`/settings*`, `/workspace*`) and exposes it through `Ui2ScopeProvider` and `html[data-ui='v2'][data-ui-scope='settings-workspace']`. UI 2.0 component rules in `apps/web/src/ui-v2.css` are scoped to that attribute, using `--nx-*` tokens. Shared primitives get stable marker classes (`ui-input`, `ui-textarea`, `ui-select`, `ui-badge`, `ui-switch`, `ui-filter-tab`, `ui-segmented`, `drawer-panel`, `ui-confirm-panel`) without changing legacy behavior. Workspace header/toolbar get a UI 2.0 layout branch through `useUi2Scope()`.

**Tech Stack:** React 19, TypeScript, Tailwind v4 utilities plus scoped CSS tokens, TanStack Router/Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`

## Global Constraints

- UI copy is Russian; identifiers/comments are English.
- No API, schema, ledger, auth or accounting changes. No migration.
- Legacy UI remains default; every Settings/Workspace page and drawer must still render legacy when UI 2.0 is off.
- Routes outside `/settings*` and `/workspace*` must not receive the stage-1 skin even when UI 2.0 is on.
- Use `--nx-*` tokens only inside the stage-1 scope; do not redefine legacy `--surface/--text/--accent` variables globally.
- Preserve existing test ids, ARIA roles/names, keyboard and save behaviors.
- TDD: write failing tests before implementation and watch them fail.

## Review Focus

- Base theme `dark` + UI 2.0 must use dark `--nx-*` tokens (cards, buttons, headings) without losing contrast.
- Base theme `studio` / `financial` must not keep emerald/soft/pastel overrides inside the stage-1 scope; UI 2.0 rules must win with sufficient specificity.
- Portaled Drawer/Confirm content (rendered under `body`) must receive UI 2.0 styles only while on a stage-1 route.
- Legacy-off computed styles of Settings controls must not change.
- Mobile 390px Settings/Workspace must not gain horizontal overflow.

## Tasks

### Task 1: Scope resolver, context and HTML attribute

**Files:**

- Modify: `apps/web/src/lib/ui-preferences.ts`
- Create: `apps/web/src/lib/ui-v2.tsx`
- Modify: `apps/web/src/app/root-layout.tsx`
- Test: `apps/web/src/lib/ui-preferences.test.ts`, `apps/web/src/lib/ui-v2.test.tsx`, `apps/e2e/tests/ui-v2-stage1.spec.ts`

- [x] Add failing unit tests for `isUi2Stage1Path` and `resolveUi2Scope`, and for `Ui2ScopeProvider/useUi2Scope`.
- [x] Run focused Vitest and see expected missing-export/behavior failures.
- [x] Implement `isUi2Stage1Path(pathname)`, `resolveUi2Scope(pathname, uiVersion, serverEnabled)`, provider/hook, and RootLayout effect setting/deleting `data-ui-scope="settings-workspace"`.
- [x] Verify focused tests pass.

### Task 2: Shared primitives and Settings UI 2.0 skin

**Files:**

- Modify: `apps/web/src/ui-v2.css`
- Modify shared UI: `button.tsx`, `card.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `badge.tsx`, `switch.tsx`, `filter-tabs.tsx`, `segmented-control.tsx`, `drawer.tsx`, `confirm-dialog.tsx`
- Modify: `apps/web/src/features/settings/settings-page.tsx` (markers only)
- Test: Playwright `ui-v2-stage1.spec.ts`

- [x] Write failing e2e assertions: legacy primary button height/bg before enabling; after enabling Stage 1, scope attr is set, h1 is 24/600, card is 16px radius with `--nx` border/shadow, primary button is violet `#5b4cf0` 36px, input 36px/12px/13px with `#d5d3e1` border, switch 40×24, card title 16/600.
- [x] Implement scoped primitive CSS and marker classes; keep legacy classes intact.
- [x] Verify e2e light Settings assertions pass.

### Task 3: Workspace chrome, Tasks calendar/list and filters

**Files:**

- Modify: `apps/web/src/features/workspace/workspace-page.tsx`, `workspace-header.tsx`, `workspace-toolbar.tsx`, `workspace-menu.tsx`
- Modify: `apps/web/src/features/tasks/task-calendar.tsx`, `task-row.tsx`
- Test: Playwright `ui-v2-stage1.spec.ts`

- [x] Write failing e2e assertions for Workspace h1 24px, primary action button violet 36px, section tabs `.ui-segmented`/active white+primary-strong, filter chip 32px rounded-full active `#f1efff/#3f2fc4`, calendar 16px radius, drawer portal 16px radius and input 36px.
- [x] Add UI2 header/toolbar branch via `useUi2Scope()`; add marker classes in menu/calendar/filter; implement scoped CSS.
- [x] Verify e2e Workspace assertions pass, including Escape-closing drawer.

### Task 4: Notes / Vault / Files and shared portals

**Files:**

- Modify: `apps/web/src/features/notes/notes-page.tsx`, `apps/web/src/features/vault/vault-page.tsx`, `apps/web/src/features/files/files-page.tsx`
- Modify: `apps/web/src/ui-v2.css`
- Test: Playwright `ui-v2-stage1.spec.ts`

- [x] Cover notes card/list, file group chips/cards, error banners and vault/drawer styling with scoped selectors/markers; ensure no spacing or behavior regressions.
- [x] Add e2e assertions for at least Notes card radius/icon + Files group chip in UI2 mode, and existing mobile overflow check.
- [x] Verify all scoped controls remain readable in light/dark and no horizontal overflow at 390px.

### Task 5: Isolation, rollback, dark theme and verification

**Files:**

- Modify: `apps/web/src/ui-v2.css`, docs/spec/plan
- Test: `apps/e2e/tests/ui-v2-stage1.spec.ts`, existing `ui-v2.spec.ts`, `studio-design.spec.ts`, `phase5.spec.ts`

- [x] Assert `/trading` or `/dashboard` does not get `data-ui-scope`.
- [x] Assert choosing `Светлая` turns off UI2 and restores legacy button height/bg; separate dark check (`Тёмная` then enable UI2) yields dark `--nx-*` computed colors.
- [x] Run `ui-v2-stage1.spec.ts`, `ui-v2.spec.ts`, `studio-design.spec.ts`, `phase5.spec.ts`; capture desktop/light/dark/mobile screenshots and review.
- [x] Run web tests, `format:check`, `lint`, `typecheck`, `build`; update docs; commit locally (no production deploy without explicit approval).
