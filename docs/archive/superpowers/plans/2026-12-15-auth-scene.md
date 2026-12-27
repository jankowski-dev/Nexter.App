> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Auth Scene Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the AuthLayout into a split atmospheric scene: a procedural dark aurora/geometric backdrop with the large continuous morph logo centered on the left, and a light floating form panel with polished micro-animations on the right.

**Architecture:** Keep `AuthLayout`, `AuthVisualProvider` and all auth page logic unchanged. Add presentational scene markup in `auth-layout.tsx` (decorative layers, brand lockup, hero `NexterLogo`, light `.auth-panel` wrapping `<Outlet/>`), add a small welcome heading to `LoginPage`, and add scoped `.auth-page` / `.auth-panel` CSS in `styles.css` while leaving `.auth-shell` intact for `app-lock.tsx`. No external assets, fonts, APIs or new dependencies.

**Tech Stack:** React 19, Tailwind/CSS, inline SVG, existing canvas `NexterLogo`, Playwright/Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-auth-scene-design.md`

## Global Constraints

- UI copy Russian; identifiers/comments English.
- No changes to auth logic/API/validation/2FA/recovery/session flows.
- App lock screens keep existing `.auth-shell` styles/layout.
- No external images/CDNs/trackers/new dependencies; procedural CSS/SVG only.
- Respect `prefers-reduced-motion`; keep focus-visible and readable contrast.
- `format:check`, `lint`, `typecheck`, web tests, build and targeted Playwright (auth/logo) green; no deploy without explicit approval.

## Review Focus

- Both dark visual and light panel render cleanly at 1440×900 and 390×844 without horizontal overflow; longer setup pages scroll naturally with the panel reachable.
- Login/add/other auth pages keep all labels, buttons and behavior; all existing auth E2E selectors still work.
- Reduced motion disables entrance/ambient/sheen animations without hiding content.
- `.auth-shell` lock screen is unaffected by new `.auth-page`/`.auth-panel` rules.

## Tasks

### Task 1: Scene markup and login heading

**Files:** `apps/web/src/app/auth-layout.tsx`, `apps/web/src/features/auth/login-page.tsx`

- [ ] Mark spec accepted (`Status: accepted, 2026-12-15`).
- [ ] Replace AuthFrame markup with `.auth-page` scene:
  - `.auth-visual` with decorative `.auth-aurora` (3 blurred ribbon layers), inline SVG `.auth-orbit` rings/arcs/geometric outlines + constellation dots, `.auth-grain` noise data-URI overlay, top-left brand lockup (`Nexter` + small caption), bottom-left minimal caption (`Тихий контроль капитала`), hero block with halo + `<NexterLogo continuous className="auth-hero-logo" />`.
  - `.auth-panel` wrapping a panel header (`Nexter` wordmark + status pill `Защищённый вход`) and `.auth-content` with `<Outlet />`.
  - Keep `AuthVisualProvider`.
- [ ] Add login welcome block in `LoginPage`: `Вход в Nexter` h1 + subtitle `Введите данные владельца, чтобы продолжить.` (login tests don't depend on absence).
- [ ] Commit `feat: add split auth scene markup`.

### Task 2: Scoped scene and panel styling

**Files:** `apps/web/src/styles.css`

- [ ] Add `.auth-page` full-viewport dark ink background, layout split (visual left ~56%, panel right) with responsive stacking at <=960px (visual top ~40dvh, panel rounded-top overlapping, min-height flow, overflow-y auto).
- [ ] Style visual layers in logo palette (`#ff3d81`, `#6d5bff`, ink `#080711`): radial/linear gradients, blur, grain SVG data URI, orbiting SVG rings, tiny star particles, subtle geometric outlines; hero logo size `clamp(220px, 24vw, 360px)` with radial halo; brand/caption typography.
- [ ] Style light `.auth-panel`: off-white, rounded 28px, border, layered shadow, panel header wordmark + pill, content width `min(400px, 100%)`.
- [ ] Add scoped `.auth-panel` overrides for existing auth forms: light input/surface colors, field hover/focus ring/glow/lift transitions, logo-palette gradient primary button with hover lift/sheen/active press, link underline animation, error/success banner motion, headings/paragraphs typography, auth-code-input styling, recovery code blocks.
- [ ] Add keyframes: panel fade/slide entrance, logo hero entrance, child stagger, aurora drift, orbit slow rotation, star twinkle, button sheen. Wrap with `@media (prefers-reduced-motion: reduce)` disabling motion.
- [ ] Commit `feat: style split auth scene and form panel`.

### Task 3: Verification and E2E updates

**Files:** `apps/e2e/tests/auth.spec.ts` (optional additive assertions), maybe `logo.spec.ts` unchanged.

- [ ] Build web, run targeted Playwright `auth.spec.ts` + `logo.spec.ts` + `studio-design.spec.ts`.
- [ ] Add/extend auth E2E/visual check: login heading visible, `.auth-visual` and `.auth-panel` visible, mobile 390×844 no horizontal overflow, `.auth-logo canvas` still animated (existing logo spec).
- [ ] Capture/inspect screenshots at 1440×900 and 390×844 (login; optionally setup/2FA).
- [ ] Run `format:check`, `lint`, `typecheck`, web `test`, `build`; fix.
- [ ] Commit tests/visual fixes.

## Execution notes

- Do not push/deploy until explicit owner approval.
- Docs commit after deploy: update `AGENTS.md`, `docs/decisions.md`, spec/plan.
- Keep `.auth-shell` rules intact for lock screen.

## Final owner adjustments (deployed 2026-12-15)

- `b058ca2` removed the extra captions/brand lockup/tagline, the panel secure
  pill and the login welcome block — only the figure and the form panel with
  its `Nexter` wordmark remain.
- `9a68813` hides the form by default: the centered morph figure is a button
  (`Открыть форму`/`Скрыть форму`); clicking reveals a translucent
  backdrop-blurred panel that emerges from the figure while logo and panel
  slide apart evenly (±25vw on desktop, vertical reveal on mobile). Closing
  retracts to the figure without losing form state. Tests updated to click
  `Открыть форму` on `/login` and `/setup` before filling fields; see
  `docs/decisions.md` for final deploy evidence.
