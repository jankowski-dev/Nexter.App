> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Financial Design Experiment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Native execution only; do not dispatch subagents.

**Goal:** Add a fourth appearance option, `Финансовый`, that restyles the authenticated shell and Workspace with the editorial lavender/pastel language of the reference.

**Architecture:** Extend the design skin context from a boolean to `classic | studio | financial`, add `financial` to `ThemePreference`, apply `data-theme="light"` plus `data-design="financial"`, and scope the new styles to shell classes and `.financial-workspace`. Rollback is selecting `Светлая`.

**Tech Stack:** React 19, Tailwind CSS 4, TanStack Router/Query, Vitest, Playwright, localStorage.

**Spec:** `docs/superpowers/specs/2026-12-06-financial-design-experiment.md`

## Global Constraints

- Classic light/dark and Studio must not change.
- Financial is light-only; no data, route, API, permission, font, or dependency changes.
- UI copy is Russian; identifiers/comments are English.
- Native execution only.
- Run `format:check`, `lint`, `typecheck`, `test`, `build` before completion.

## Review Focus

- Pre-paint flash and rollback between studio, financial, and classic.
- Icon-only rail accessibility and tooltips on desktop.
- Mobile layout at 390×844 with the light rail/nav and the financial hero.
- Pastel card contrast and text readability for long note/task titles.
- Existing Studio and classic E2E suites remaining unchanged.

---

### Task 1: Skin context and Financial preference

**Files:**

- Modify: `apps/web/src/lib/design.tsx`
- Modify: `apps/web/src/lib/design.test.tsx`
- Modify: `apps/web/src/lib/ui-preferences.ts`
- Modify: `apps/web/src/lib/ui-preferences.test.ts`
- Modify: `apps/web/src/app/root-layout.tsx`
- Modify: `apps/web/public/theme.js`
- Modify: `apps/web/src/features/settings/interface-settings-page.tsx`

**Interfaces:**

- Produces: `DesignSkin = 'classic' | 'studio' | 'financial'`; `DesignProvider({ skin, children })`; `useDesignSkin()`; `useStudioDesign()`; `useFinancialDesign()`.
- Produces: `ThemePreference = 'light' | 'dark' | 'studio' | 'financial'`.
- Produces: `data-design="financial"` and theme-color `#c9c6d4` when financial is active.

- [ ] **Step 1: Update the failing tests**

`design.test.tsx`: probe renders `useDesignSkin()`, assert default `classic`, provider `studio`, provider `financial`.
`ui-preferences.test.ts`: add a financial persistence case and an unknown-value fallback case.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/lib/design.test.tsx src/lib/ui-preferences.test.ts`
Expected: FAIL for the missing skin API and financial preference.

- [ ] **Step 3: Implement the context and preference**

- Replace the boolean context with `DesignSkin`; expose `useDesignSkin`, `useStudioDesign`, `useFinancialDesign`.
- Add `financial` to `ThemePreference` and `readTheme`.
- In `RootLayoutContent`, derive `design` from the theme and set `data-theme`, `data-design`, and theme-color. Financial uses `#c9c6d4`.
- In `theme.js`, handle `financial` before paint with the same dataset and meta value.
- In Settings, add the `Финансовый` button with `aria-pressed` and a hint that rollback is `Светлая`.

- [ ] **Step 4: Run tests and typecheck**

Run the two test files; expect pass.
Run `npx pnpm@10.20.0 --filter @nexter/web typecheck`; expect exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/design.tsx apps/web/src/lib/design.test.tsx apps/web/src/lib/ui-preferences.ts apps/web/src/lib/ui-preferences.test.ts apps/web/src/app/root-layout.tsx apps/web/public/theme.js apps/web/src/features/settings/interface-settings-page.tsx
git commit -m "feat: add financial appearance preference"
```

---

### Task 2: Financial shell

**Files:**

- Modify: `apps/web/src/app/root-layout.tsx`
- Modify: `apps/web/src/styles.css`

**Interfaces:**

- Consumes: `useFinancialDesign()`, `data-design="financial"`.
- Produces: `.financial-stage`, `.financial-frame`, `.financial-rail`, `.financial-header`, `.financial-main`, `.financial-stage-art`.

- [ ] **Step 1: Add the stage art component and shell branches**

- Add an inline `FinancialStageArt` SVG with two thin white bezier curves, absolutely positioned and `aria-hidden`.
- In the root shell, when financial:
  - stage `financial-stage` with 28px desktop padding and lavender-gray background;
  - floating `financial-frame` (white, 26px radius, thin dark border, soft shadow);
  - sidebar `financial-rail` (84px, `#f8f7fc`, icon-only);
  - header `financial-header` (64px, white/90, thin `#eceaf3` divider);
  - main `financial-main` with 32px desktop padding and inner scrolling;
  - mobile nav light lavender with a purple active pill.
- Rail details:
  - `Nx_` wordmark with a purple underscore.
  - links render icons centered in 44px rounded squares; labels `sr-only` plus `title`; active `bg-[#f0ecff] text-[#6d4aff]`, inactive `text-[#8a8a93] hover:bg-[#f3f1f9]`.
  - bottom avatar with initial and a small logout icon button.
- Header groups use `useFinancialDesign()`: white/soft lavender pills and purple wallet action.
- Add CSS:
  - `.financial-stage` lavender-gray + line-art positioning; zero padding on mobile.
  - `.financial-frame` height/radius/shadow; auto height on mobile.
  - `.financial-main` inner scroll; visible on mobile.
  - `.financial-rail`/`.financial-header` structural styles.
  - `.financial-stage-art` full-stage absolute SVG, hidden on mobile.

- [ ] **Step 2: Run typecheck and the design/preference tests**

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

Run the design and preference tests; expect pass.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/app/root-layout.tsx apps/web/src/styles.css
git commit -m "feat: add financial shell skin"
```

---

### Task 3: Financial Workspace

**Files:**

- Modify: `apps/web/src/components/ui/segmented-control.tsx`
- Modify: `apps/web/src/components/ui/segmented-control.test.tsx`
- Modify: `apps/web/src/features/workspace/workspace-page.tsx`
- Modify: `apps/web/src/features/workspace/workspace-toolbar.tsx`
- Modify: `apps/web/src/features/notes/notes-page.tsx`
- Modify: `apps/web/src/features/tasks/tasks-page.tsx`
- Modify: `apps/web/src/features/vault/vault-page.tsx`
- Modify: `apps/web/src/features/files/files-page.tsx`
- Modify: `apps/web/src/features/tasks/task-calendar.tsx`
- Modify: `apps/web/src/components/ui/icons.tsx`
- Modify: `apps/web/src/styles.css`

**Interfaces:**

- Produces: `SegmentedControl` variant `financial`.
- Produces: `SearchIcon`.
- Produces: `.financial-workspace`, `.financial-hero`, `.notes-collection`, `.tasks-collection`, `.secrets-collection`, `.financial-files-card`.

- [ ] **Step 1: Write the failing segmented-control test**

Add a financial variant case: expect `text-lg`, `border-b-2`, and `border-[#6d4aff]` in the rendered HTML when active.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/components/ui/segmented-control.test.tsx`
Expected: FAIL for the missing variant.

- [ ] **Step 3: Implement the Workspace financial chrome**

- Add `financial` to `SegmentedControl` variants:
  - container `flex flex-wrap gap-7 border-b border-[#eceaf3] p-0`;
  - buttons `rounded-none px-0 py-3 text-lg`;
  - active `border-b-2 border-[#6d4aff] font-medium text-[#2f3440]`;
  - inactive `border-b-2 border-transparent text-[#8a8a93] hover:text-[#2f3440]`.
- Add `SearchIcon` to `icons.tsx`.
- In `WorkspacePage`:
  - `const financial = useFinancialDesign();`
  - financial wrapper `financial-workspace`;
  - render a financial hero instead of `PageHeader`:
    - eyebrow `Рабочее пространство`;
    - greeting from `new Date().getHours()`: `Доброе утро` / `Добрый день` / `Добрый вечер`;
    - subtitle `Задачи, заметки и доступы в одном месте.`;
    - search wrapper with `SearchIcon` and a 48px pill input.
  - section tabs `variant={financial ? 'financial' : studio ? 'underline' : 'default'}`.
- In `WorkspaceToolbar`:
  - filters/sort `variant={financial ? 'financialPill' : studio ? 'studio' : 'default'}`. Add the `financialPill` variant to `SegmentedControl`: container `rounded-full bg-[#f6f4fb] p-1`, active `rounded-full bg-white text-[#6d4aff] shadow-sm`, inactive `text-[#8a8a93] hover:text-[#2f3440]`.
  - view toggle financial container `rounded-full bg-[#f6f4fb] p-1`, active `bg-white text-[#6d4aff] shadow-sm`.
  - action row spacing stays.
- Add collection classes in Notes, Tasks, Vault, Files.
- Add CSS:
  - `.financial-workspace` canvas/pastel overrides;
  - hero type scale and search;
  - pastel `.ui-card` variants, no borders, 24px radius, 24px padding;
  - alternating note/task card backgrounds via `nth-child`;
  - secret cards lavender; files card pale blue; calendar pale lilac;
  - purple primary buttons and soft-lavender secondary buttons;
  - task row compact padding preserved.

- [ ] **Step 4: Run the segmented-control test and typecheck**

Run the test; expect pass.
Run `npx pnpm@10.20.0 --filter @nexter/web typecheck`; expect exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/ui/segmented-control.tsx apps/web/src/components/ui/segmented-control.test.tsx apps/web/src/components/ui/icons.tsx apps/web/src/features/workspace apps/web/src/features/notes apps/web/src/features/tasks apps/web/src/features/vault apps/web/src/features/files apps/web/src/styles.css
git commit -m "feat: add financial workspace chrome"
```

---

### Task 4: Financial E2E coverage

**Files:**

- Modify: `apps/e2e/tests/studio-design.spec.ts`

- [ ] **Step 1: Extend the E2E test**

After the studio rollback assertions:

```ts
await page.goto('/settings/interface');
await page.getByRole('button', { name: 'Финансовый', exact: true }).click();
await expect(page.locator('html')).toHaveAttribute('data-design', 'financial');
await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
await page.reload();
await expect(page.locator('html')).toHaveAttribute('data-design', 'financial');
await page.goto('/workspace/notes');
await expect(page.locator('.financial-workspace')).toHaveCount(1);
await expect(page.locator('.financial-rail')).toHaveCount(1);
await expect(page.getByRole('link', { name: 'Workspace' })).toBeVisible();
await page.goto('/settings/interface');
await page.getByRole('button', { name: 'Светлая', exact: true }).click();
await expect(page.locator('html')).not.toHaveAttribute('data-design', 'financial');
```

- [ ] **Step 2: Run the E2E test**

Run the studio/financial spec with the test database; expect 1 passed.

- [ ] **Step 3: Commit**

```bash
git add apps/e2e/tests/studio-design.spec.ts
git commit -m "test: cover financial appearance toggle and rollback"
```

---

### Task 5: Verification and documentation

**Files:**

- Modify: `AGENTS.md`
- Modify: `docs/decisions.md`
- Modify: `docs/superpowers/specs/2026-12-06-financial-design-experiment.md`

- [ ] **Step 1: Run all checks**

Run: `format:check`, `lint`, `typecheck`, `test`, `build`.
Expected: all exit 0. Record exact counts.

- [ ] **Step 2: Document the experiment**

Add a `docs/decisions.md` entry and an `AGENTS.md` current-state bullet describing the Financial skin, its scope, rollback, and deployment evidence. Do not claim deployment until Railway succeeds.

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md docs/decisions.md docs/superpowers/specs/2026-12-06-financial-design-experiment.md
git commit -m "docs: record financial design experiment"
```
