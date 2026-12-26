> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Studio Design Experiment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Use native execution only; do not dispatch subagents.

**Goal:** Add a reversible `Студия` visual skin for the application shell and Workspace, leaving the current light and dark themes unchanged.

**Architecture:** Extend the existing theme preference with `studio`, set `data-theme="light"` and `data-design="studio"` on `<html>`, expose the state through a small React context, and scope the new visual language to the shell and Workspace with conditional classes plus a small CSS layer. Rollback is selecting `Светлая`.

**Tech Stack:** React 19, Tailwind CSS 4, TanStack Router/Query, Vitest, Playwright, localStorage.

**Spec:** `docs/superpowers/specs/2026-12-06-studio-design-experiment.md`

## Global Constraints

- Default light and dark appearances must not change.
- `Студия` is light-only; selecting it must not change data, routes, API calls, or permissions.
- No new dependencies, fonts, database migrations, or API changes.
- UI copy is Russian; code identifiers and comments are English.
- Native execution only, no subagents.
- Run `format:check`, `lint`, `typecheck`, `test`, and `build` before completion.

## Review Focus

- Pre-paint flash when `studio` is persisted in localStorage.
- Shell frame height and scrolling at 1440×900 and 390×844.
- Workspace controls remaining keyboard-accessible and correctly labeled after the variant changes.
- Classic mode remaining pixel-identical to the current implementation outside the new variant classes.
- Rollback from studio to light restoring `data-theme`, removing `data-design`, and restoring the classic shell.

---

### Task 1: Studio preference and appearance control

**Files:**

- Modify: `apps/web/src/lib/ui-preferences.ts`
- Modify: `apps/web/src/app/root-layout.tsx`
- Modify: `apps/web/public/theme.js`
- Modify: `apps/web/src/features/settings/interface-settings-page.tsx`
- Create: `apps/web/src/lib/ui-preferences.test.ts`

**Interfaces:**

- Produces: `ThemePreference = 'light' | 'dark' | 'studio'`; `readTheme(): ThemePreference`; `writeTheme(theme: ThemePreference): void`.
- Produces: `<html data-theme="light" data-design="studio">` when studio is active.

- [ ] **Step 1: Write the failing preference test**

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTheme, writeTheme } from './ui-preferences';

const store = new Map<string, string>();

afterEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

function stubStorage(): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
}

describe('theme preference', () => {
  it('persists and reads the studio theme', () => {
    stubStorage();
    writeTheme('studio');
    expect(store.get('nexter-theme')).toBe('studio');
    expect(readTheme()).toBe('studio');
  });

  it('falls back to light for an unknown value', () => {
    stubStorage();
    store.set('nexter-theme', 'unknown');
    expect(readTheme()).toBe('light');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/lib/ui-preferences.test.ts`
Expected: FAIL because `writeTheme` rejects or `readTheme` never returns `studio`.

- [ ] **Step 3: Implement the preference and appearance control**

- Change `ThemePreference` to `'light' | 'dark' | 'studio'`; `readTheme` returns `dark` or `studio` only when stored, otherwise `light`.
- In `RootLayoutContent`, type the state as `ThemePreference`, derive `studio`, set `data-theme` to `dark` or `light`, set `data-design="studio"` only in studio (delete the attribute otherwise), and set the theme-color meta to `#202329` for dark, `#e7ebf1` for studio, `#f6f7f9` for light.
- In `theme.js`, handle `studio` before paint with the same dataset and meta values.
- In `InterfaceSettingsPage`, add a third button `Студия` with `aria-pressed`, and a short Russian hint: `Студия — экспериментальное оформление меню, шапки и Workspace. Откат — «Светлая».`

- [ ] **Step 4: Run the preference test and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/lib/ui-preferences.test.ts`
Expected: PASS (2 tests).

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/ui-preferences.ts apps/web/src/lib/ui-preferences.test.ts apps/web/src/app/root-layout.tsx apps/web/public/theme.js apps/web/src/features/settings/interface-settings-page.tsx
git commit -m "feat: add studio appearance preference"
```

---

### Task 2: Studio context and shell skin

**Files:**

- Create: `apps/web/src/lib/design.tsx`
- Create: `apps/web/src/lib/design.test.tsx`
- Modify: `apps/web/src/app/root-layout.tsx`
- Modify: `apps/web/src/styles.css`

**Interfaces:**

- Produces: `StudioDesignProvider({ active, children })` and `useStudioDesign(): boolean`.
- Consumes: studio state from Task 1.

- [ ] **Step 1: Write the failing context test**

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudioDesignProvider, useStudioDesign } from './design';

function Probe() {
  return <span>{useStudioDesign() ? 'studio' : 'classic'}</span>;
}

describe('StudioDesignProvider', () => {
  it('defaults to classic outside the provider', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('classic');
  });

  it('exposes studio inside the provider', () => {
    expect(
      renderToStaticMarkup(
        <StudioDesignProvider active>
          <Probe />
        </StudioDesignProvider>,
      ),
    ).toContain('studio');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/lib/design.test.tsx`
Expected: FAIL because `./design` does not exist.

- [ ] **Step 3: Implement the context and shell**

- Create `design.tsx` with a default-false context and the hook.
- Wrap the authenticated layout in `StudioDesignProvider active={studio}`.
- Add shell classes:
  - stage: `studio-stage` when studio, classic `bg-zinc-50` otherwise;
  - frame: `studio-frame` in studio, `min-h-dvh` otherwise;
  - sidebar: `studio` => `h-full w-56 border-r-0 bg-[#18181b]`, otherwise the current sticky dark sidebar;
  - header: `studio` => `h-16 border-zinc-200/60 bg-[#f7f8fa]/90 backdrop-blur`, otherwise the current white header;
  - main: `studio-main` + `p-5 md:p-8` in studio, current padding otherwise.
- Sidebar studio variants:
  - brand logo in a white rounded square with `lit={0}` and a `studio-logo` class;
  - active nav `bg-white/10 text-white`, inactive `text-zinc-400 hover:bg-white/5 hover:text-white`;
  - bottom profile with avatar initial, `me.data?.user.email`, and an icon-only logout button; classic keeps the red `Выйти` button.
- `HeaderGroup` uses `useStudioDesign()`: studio `rounded-full border-zinc-200/70 bg-white/90 shadow-sm`.
- `WalletControls` studio connect button uses `bg-[#6c4cf1] text-white hover:bg-[#5b3ee0]`.
- Mobile nav studio uses `bg-[#18181b]` and the neutral active pill.
- Add CSS:
  - `.studio-stage` radial blue-gray background and 18px desktop padding; zero mobile padding.
  - `.studio-frame` `height: calc(100dvh - 36px)`, 26px radius, thin border, soft shadow, hidden overflow; mobile auto height/no radius.
  - `.studio-main` `overflow-y: auto; min-height: 0;` with mobile `overflow: visible`.
  - `.studio-logo .nexter-ray { fill: #18181b; }` and soft-ray opacity.

- [ ] **Step 4: Run the context test and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/lib/design.test.tsx`
Expected: PASS (2 tests).

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/design.tsx apps/web/src/lib/design.test.tsx apps/web/src/app/root-layout.tsx apps/web/src/styles.css
git commit -m "feat: add studio shell skin"
```

---

### Task 3: Workspace studio chrome

**Files:**

- Modify: `apps/web/src/components/ui/segmented-control.tsx`
- Create: `apps/web/src/components/ui/segmented-control.test.tsx`
- Modify: `apps/web/src/components/ui/dialog.tsx` only if a variant class is needed (do not change behavior)
- Modify: `apps/web/src/components/ui/card.tsx`
- Modify: `apps/web/src/components/ui/button.tsx`
- Modify: `apps/web/src/features/workspace/workspace-page.tsx`
- Modify: `apps/web/src/features/workspace/workspace-toolbar.tsx`
- Modify: `apps/web/src/features/tasks/task-calendar.tsx`
- Modify: `apps/web/src/styles.css`

**Interfaces:**

- Produces: `SegmentedControl` `variant?: 'default' | 'underline' | 'studio'`.
- Produces: `Card` adds `ui-card`; `Button` adds `ui-button` and `data-variant`.
- Consumes: `useStudioDesign()` from Task 2.

- [ ] **Step 1: Write the failing segmented-control variant test**

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from './segmented-control';

const options = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];

describe('SegmentedControl variants', () => {
  it('renders an underline tablist without a pill container', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Tabs"
        role="tablist"
        variant="underline"
      />,
    );
    expect(html).toContain('border-b-2');
    expect(html).not.toContain('rounded-xl border-zinc-200 bg-zinc-50');
  });

  it('renders a studio pill group', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Filters"
        variant="studio"
      />,
    );
    expect(html).toContain('rounded-full');
    expect(html).toContain('bg-[#f1edff]');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/components/ui/segmented-control.test.tsx`
Expected: FAIL because `variant` is not a known prop / styles are missing.

- [ ] **Step 3: Implement the Workspace studio chrome**

- Add `variant?: 'default' | 'underline' | 'studio'` to `SegmentedControl` (default `default`).
  - `underline`: container `flex flex-wrap gap-6 border-b border-zinc-200/70 p-0`, buttons `rounded-none px-0 py-2 text-sm`, active `-mb-px border-b-2 border-zinc-900 font-medium text-zinc-900`, inactive `border-b-2 border-transparent text-zinc-500 hover:text-zinc-900`.
  - `studio`: container `rounded-full border border-zinc-200/70 bg-white p-1 shadow-sm`, active `bg-[#f1edff] font-medium text-[#5b21b6] ring-1 ring-[#ddd3ff]`, inactive `text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900`.
- Add `ui-card` to `Card`, `ui-button` and `data-variant={variant ?? 'primary'}` to `Button`, `ui-calendar` to the `TaskCalendar` outer panel.
- In `WorkspacePage`, call `useStudioDesign()`:
  - wrapper `cn('space-y-4', studio && 'studio-workspace')`;
  - search input `studio && 'h-11 rounded-full border-zinc-200/70 bg-white px-5 shadow-sm'`;
  - section tabs `variant={studio ? 'underline' : 'default'}` and omit the classic `border-0 bg-zinc-100` override in studio.
- In `WorkspaceToolbar`, call `useStudioDesign()`:
  - filter/sort `variant={studio ? 'studio' : 'default'}`;
  - classic keeps `className="border-0 bg-zinc-100"`, studio omits it;
  - view toggle studio container `rounded-full border border-zinc-200/70 bg-white p-1 shadow-sm`, active `bg-zinc-900 text-white`, inactive `text-zinc-400 hover:bg-zinc-100`.
- Add scoped CSS in `styles.css`:
  - `.studio-workspace h1` 32px medium/tight; `.studio-workspace h1 + p` muted.
  - `.studio-workspace .ui-card` 18px radius, light border, soft shadow, 16px padding; `[data-task-id]` keeps `12px 14px`; hover border `#d8d2ff`.
  - `.studio-workspace .ui-button` 10px radius; primary violet fill/white text; secondary white pill; ghost compact.
  - `.studio-workspace .ui-calendar` 18px radius, white surface, soft shadow.

- [ ] **Step 4: Run the variant test and typecheck**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/components/ui/segmented-control.test.tsx`
Expected: PASS (2 tests).

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/ui/segmented-control.tsx apps/web/src/components/ui/segmented-control.test.tsx apps/web/src/components/ui/card.tsx apps/web/src/components/ui/button.tsx apps/web/src/features/workspace apps/web/src/features/tasks/task-calendar.tsx apps/web/src/styles.css
git commit -m "feat: add studio workspace chrome"
```

---

### Task 4: Toggle and rollback acceptance test

**Files:**

- Create: `apps/e2e/tests/studio-design.spec.ts`
- Modify: `apps/e2e/tests/phase5.spec.ts` only if the third appearance button changes an existing selector (it should not).

**Interfaces:**

- Consumes: `Студия` button, `data-design="studio"`, `data-theme="light"`, `.studio-workspace`.

- [ ] **Step 1: Write the failing E2E test**

Use the same owner setup pattern as `phase11.spec.ts` (setup token, password, TOTP). Then:

```ts
await page.goto('/settings/interface');
await page.getByRole('button', { name: 'Студия', exact: true }).click();
await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');
await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
await page.reload();
await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');
await page.goto('/workspace/notes');
await expect(page.locator('.studio-workspace')).toHaveCount(1);
await page.goto('/settings/interface');
await page.getByRole('button', { name: 'Светлая', exact: true }).click();
await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
await expect(page.locator('html')).not.toHaveAttribute('data-design', 'studio');
await page.goto('/workspace/notes');
await expect(page.locator('.studio-workspace')).toHaveCount(0);
```

- [ ] **Step 2: Run the E2E test to verify it fails**

Run: `NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:55574/nexter_test" npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/studio-design.spec.ts`
Expected: FAIL because `Студия` and `data-design` do not exist.

- [ ] **Step 3: Make the test pass**

The test is expected to pass after Tasks 1–3. If it fails, fix the shell/Workspace wiring rather than weakening the assertions.

- [ ] **Step 4: Run the E2E test and the existing phase5 test**

Run the new spec; expected 1 passed.
Run `tests/phase5.spec.ts`; expected 1 passed.

- [ ] **Step 5: Commit**

```bash
git add apps/e2e/tests/studio-design.spec.ts
git commit -m "test: cover studio appearance toggle and rollback"
```

---

### Task 5: Full verification and documentation

**Files:**

- Modify: `AGENTS.md`
- Modify: `docs/decisions.md`

- [ ] **Step 1: Run all checks**

Run: `npx pnpm@10.20.0 format:check`
Run: `npx pnpm@10.20.0 lint`
Run: `npx pnpm@10.20.0 typecheck`
Run: `npx pnpm@10.20.0 test`
Run: `npx pnpm@10.20.0 build`

Expected: all exit 0. Record exact test counts.

- [ ] **Step 2: Record the experiment**

Add a short `docs/decisions.md` entry and an `AGENTS.md` current-state bullet describing the `Студия` experiment, its scope and rollback. Do not claim a deployment until the Railway deployment succeeds.

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md docs/decisions.md
git commit -m "docs: record studio design experiment"
```
