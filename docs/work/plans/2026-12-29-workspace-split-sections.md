---
id: workspace-split-sections-plan-2026-12-29
type: plan
title: 'Workspace → 4 самостоятельных раздела (Tasks, Notes, Secrets, Files) — implementation plan'
status: done
completed: 2026-12-29
date: 2026-12-29
owner: analyst-architect
spec: docs/work/specs/2026-12-29-workspace-split-sections-design.md
adr: null
deployed: '2026-12-29: commit 06503ef, final deployment 663b7f2f-4e14-478a-bce5-4f88289b4b3d @ b164ed2 (same image as f3b811d2-1c51-4c38-8306-90a9a8fa74c1), no migration'
tags: [frontend, navigation, ia, workspace]
---

# Workspace → 4 самостоятельных раздела — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Убрать Workspace и его панель вкладок; открыть 4 самостоятельных раздела верхнего уровня `/tasks`, `/notes`, `/secrets`, `/files` с пунктами **Tasks, Notes, Secrets, Files** в первичной навигации; старые `/workspace*` удалить **без редиректов** (существующий 404).

**Architecture:** Меняется только фронтенд-IA: общий `navigation.ts` (единый источник для Signal и Signal Lab через prop `navigation`), таблица маршрутов TanStack Router, `designs/screens.ts` (id экранов), `ui-preferences.ts` + `public/theme.js` (page scope). `WorkspacePage` и `workspace-tabs` удаляются; `TasksPage`/`NotesPage`/`VaultPage`/`FilesPage` становятся самостоятельными страницами с собственным `useState` для поиска и заголовком из `WorkspaceHeader title`. API/БД/контракты не меняются.

**Tech Stack:** React 19, Vite, TanStack Router/Query, TypeScript strict, Vitest (unit), Playwright (e2e), ESLint boundaries + self-test, Prettier.

**Spec:** `docs/work/specs/2026-12-29-workspace-split-sections-design.md`
**Task card:** `docs/state/tasks/T-039-workspace-split-sections.md`
**Branch:** `feat/T-039-workspace-split-sections` (создаёт Lead; worktree — по протоколу)

## Global Constraints

- Решения владельца: вариант A; `/workspace*` **не редиректятся** (404 через существующий `RouteNotFound`); API/БД/контракты не меняются; мобильную версию не делаем; новых фич нет.
- Primary nav labels — английские: `Dashboard, Trading, Finance, Tasks, Notes, Secrets, Files, Здоровье, Settings`; UI-заголовки — русские: «Задачи», «Заметки», «Секреты», «Файлы».
- Новые маршруты: `/tasks`, `/notes`, `/secrets`, `/files`. Старые маршруты `/workspace`, `/workspace/tasks`, `/workspace/notes`, `/workspace/secrets`, `/workspace/files` — удалить; никаких `beforeLoad`-редиректов и серверных изменений.
- `data-page-scope="settings-workspace"` остаётся для `/tasks|/notes|/secrets|/files` (id scope не переименовывать); `/workspace*` из scope убрать; `theme.js` синхронизировать с `ui-preferences.ts`.
- Не переименовывать внутренние имена: каталог `features/workspace/`, `WorkspaceHeader`/`WorkspaceMenu`/`WorkspaceToolbar`/`WorkspaceViewToggle`, CSS-классы `ws-*` (кроме удаления мёртвых tab-правил), `MainRoute`.
- Не ослаблять acceptance-тесты: обновлять ожидания только по списку из Task 5; никаких новых baseline-исключений; `FILE_SIZE_BASELINE` не менять.
- Секреты, security-гейты, ledger/audit не затрагиваются. Коммиты — по задаче (Conventional Commits, напр. `feat(web): split workspace into four sections (T-039)`); push/deploy — только через Lead/владельца.

## Review Focus

- Открыть старый адрес `/workspace/tasks` (и `/workspace`): ожидается экран «Страница не найдена», **не** редирект на `/tasks` и не пустой экран.
- Прямой deep link `/files` (и `/tasks`, `/notes`, `/secrets`) после жёсткой перезагрузки: страница рендерится под `data-page-scope="settings-workspace"` без вспышки чужого scope (pre-paint `theme.js`).
- Rail при `HEALTH_ENABLED=true` (9 пунктов, включая `Здоровье` и `Files`; 8 без Health) в Signal и Signal Lab на 1440×900 и 1024×768: все пункты видны, активный индикатор на нужном пункте, tooltip/aria-label = английская подпись.
- Счётчики/вкладки: на новых страницах нет `role="tablist"`, `.fa-tabs.ws-tabs`, `[data-ws-tab]`, `[data-ws-count]`; при этом счётчики внутри страниц (например, `.ws-all-tasks-head .ws-group-count`, группы файлов) на месте.
- Поиск: `aria-label` = `Поиск в разделе «Задачи»`/`«Заметки»`/`«Секреты»`/`«Файлы»`; поиск одной страницы не влияет на другую (переход через nav сбрасывает строку поиска).
- Старые ожидания «в nav нет Tasks/Notes» / «`/tasks` = 404» (`phase5`, `mobile`) заменены осознанно, а не удалены ради зелёного прогона.

## Факт выполнения (2026-12-29, done / deployed)

- Задачи 1–5 реализованы `frontend-engineer` в ветке `feat/T-039-workspace-split-sections` — 7 коммитов
  (`157ed5a`, `998c913`, `afb67fd`, `8ddeb7d`, `63b3f09`, `51a077c`, `ad3b796`), 36 файлов (+247/−486);
  сверх плана — 2 style-коммита (`51a077c` prettier по затронутым файлам, `ad3b796` `prettier-ignore`
  в `health.spec.ts` ради `FILE_SIZE_BASELINE`). `apps/api`/`packages/**` не изменены.
- Проверки и визуальная проверка выполнены (frontend + независимо QA): `web test` 91/433 PASS;
  web/e2e typecheck PASS; `lint` PASS (0/0, selftest 20/20, baseline **90/14/1/69**, signal-only guard 862,
  design:check 2 дизайна); `format:check` PASS; web build PASS; 10 целевых Playwright-спеков 22/22 PASS
  на одноразовой БД `nexter_test_t039(_qa)`; Signal/Signal Lab light/dark 1440×900/1024×768 — 9 пунктов
  с Health помещаются, активные индикаторы/h1/404/pre-paint scope корректны, 0 ошибок.
- QA-ревью: **PASS AC1–AC11** — `docs/state/handoffs/2026-12-29-T-039-review.md`.
  Handoff: `docs/state/handoffs/2026-12-29-T-039.md`. Документация обновлена (Task 6 Step 3–4).
- **Production deploy выполнен 2026-12-29:** fast-forward `main` `812238b → 06503ef` (code `157ed5a..ad3b796` + docs
  `06503ef`), push `812238b..06503ef main -> main`; релизный deployment `f3b811d2-1c51-4c38-8306-90a9a8fa74c1` (`SUCCESS`, created
  `2026-12-29T10:21:37.936Z`, imageDigest `sha256:3fd90892591a1c10c9a4bcbd28f05faa4f9c3cada8ceb7016d4a017e2b579434`)
  заменён автоматическим redeploy того же образа `663b7f2f-4e14-478a-bce5-4f88289b4b3d` (`SUCCESS`, created
  `2026-12-29T10:48:30.496Z`, commit `b164ed2` — docs `docs: record T-039 production release`; `apps/web/AGENTS.md` →
  watchPattern `apps/web/**`), `f3b811d2` → `REMOVED`, app started `10:49:52Z`; pre-deploy migrate без новых миграций
  (68 миграций / 87 таблиц), `/health`/`/ready` 200; pre-deploy backup `nexter-2026-12-29T10-17-18-022Z.dump.enc` verified;
  цель отката `a42ff1cf…` (`812238b`, образ `sha256:30edc1ed…`; `417a2d59` уже `REMOVED`) теперь тоже `REMOVED` — откат
  через Railway rollback/redeploy образа или `git revert`; smoke PASS (ассеты/хеши, `/theme.js`, deep links, 401; детали —
  spec «Релиз» и handoff). QA PASS AC1–AC11; T-039 `done`.

---

## File map

| Путь                                                         | Действие | Ответственность / что меняется                                                   |
| ------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------- |
| `apps/web/src/app/navigation.ts`                             | Modify   | `MainRoute` + `mainNavigation`: 4 новых пункта вместо `/workspace`               |
| `apps/web/src/app/navigation.test.ts`                        | Modify   | Ожидания 9 пунктов, порядок, подписи, иконки, health-filter                      |
| `apps/web/src/components/nav-icon.tsx`                       | Modify   | `NavIconName`: `+ 'files'`, `- 'workspace'`; иконка папки `files`                |
| `apps/web/src/designs/screens.ts`                            | Modify   | `DESIGN_SCREEN_IDS` + `EXACT_SCREENS`: `tasks                                    | notes  | secrets  | files`, без `/workspace*`                  |
| `apps/web/src/designs/screens.test.ts`                       | Create   | Unit: новые пути → id, старые → `null`                                           |
| `apps/web/src/lib/ui-preferences.ts`                         | Modify   | `isSettingsWorkspacePath`: новые 4 пути (с нормализацией `/`), без `/workspace*` |
| `apps/web/src/lib/ui-preferences.test.ts`                    | Modify   | Ожидания scope для новых/старых путей                                            |
| `apps/web/public/theme.js`                                   | Modify   | Pre-paint scope: `/tasks                                                         | /notes | /secrets | /files`вместо`/workspace*`                 |
| `apps/web/src/features/workspace/workspace-header.tsx`       | Modify   | Prop `title`; h1 = title; `aria-label` поиска по разделу                         |
| `apps/web/src/features/workspace/workspace-toolbar.tsx`      | Modify   | Убрать `sectionTabs`; только строка `action`                                     |
| `apps/web/src/features/workspace/workspace-header.test.tsx`  | Create   | SSR-render: h1 и aria-label поиска                                               |
| `apps/web/src/features/workspace/workspace-toolbar.test.tsx` | Create   | SSR-render: action есть, `tablist`/`tab` нет                                     |
| `apps/web/src/features/tasks/tasks-page.tsx`                 | Modify   | Без props; свой `search`; title «Задачи»; без `ws-counts`; без `sectionTabs`     |
| `apps/web/src/features/notes/notes-page.tsx`                 | Modify   | Без props; свой `search`; title «Заметки»; без `ws-counts`; без `sectionTabs`    |
| `apps/web/src/features/vault/vault-page.tsx`                 | Modify   | Без props; свой `search`; title «Секреты»; без `sectionTabs`                     |
| `apps/web/src/features/files/files-page.tsx`                 | Modify   | Без props; свой `search`; title «Файлы»; без `ws-counts`; без `sectionTabs`      |
| `apps/web/src/features/workspace/workspace-page.tsx`         | Delete   | Оболочка Workspace с вкладками и счётчиками                                      |
| `apps/web/src/features/workspace/workspace-tabs.ts`          | Delete   | Список вкладок                                                                   |
| `apps/web/src/features/workspace/workspace-tabs.test.ts`     | Delete   | Тест вкладок                                                                     |
| `apps/web/src/app/router.tsx`                                | Modify   | 4 маршрута `/tasks                                                               | /notes | /secrets | /files`; удалить 5 маршрутов `/workspace*` |
| `apps/web/src/features/dashboard/signal-dashboard.tsx`       | Modify   | 2 ссылки: `/tasks`, `/notes`                                                     |
| `apps/web/src/features/settings/ai-settings-page.tsx`        | Modify   | Копирайт «в разделе «Заметки»»                                                   |
| `apps/web/src/signal-mock.css`                               | Modify   | Удалить мёртвые `.ws-tab*`/`.ws-tabs`/`[data-ws-tab]` правила                    |
| `apps/web/src/designs/signal-lab/styles.css`                 | Modify   | То же синхронно (scoped `signal-lab`)                                            |
| `eslint.config.mjs`                                          | Modify   | `FEATURE_CROSS_IMPORT_BASELINE`: −4 ребра `workspace-page.tsx`                   |
| `scripts/lint/boundaries-selftest.mjs`                       | Modify   | frozen `featureCrossImports: 90`, подпись «90 feature edges»                     |
| `apps/e2e/tests/phase5.spec.ts`                              | Modify   | Nav labels/negative, 4 новых URL, 404 для `/workspace*`                          |
| `apps/e2e/tests/phase11.spec.ts`                             | Modify   | Переходы через nav-links, заголовки, aria-label поиска                           |
| `apps/e2e/tests/signal-settings-workspace.spec.ts`           | Modify   | `/tasks`/`/notes`/`/files`, heading, без tab-ассертов                            |
| `apps/e2e/tests/themes.spec.ts`                              | Modify   | `/workspace/notes` → `/notes`                                                    |
| `apps/e2e/tests/files.spec.ts`                               | Modify   | `/files`, heading, aria-label поиска                                             |
| `apps/e2e/tests/task-copy.spec.ts`                           | Modify   | `/tasks`                                                                         |
| `apps/e2e/tests/signal-remaining.spec.ts`                    | Modify   | `/tasks`                                                                         |
| `apps/e2e/tests/signal-p0-order-tasks.spec.ts`               | Modify   | `/tasks`, убрать `[data-ws-count="tasks"]`                                       |
| `apps/e2e/tests/health.spec.ts`                              | Modify   | Мобильные nav labels (9 пунктов)                                                 |
| `apps/e2e/tests/mobile.spec.ts`                              | Modify   | Убрать негативные проверки Tasks/Notes                                           |

Документация (Task 6, после зелёных гейтов): `docs/state/CURRENT.md`, `apps/web/AGENTS.md`,
`docs/reference/ARCHITECTURE.md`, `docs/runbooks/railway.md`, `docs/runbooks/operations.md`,
`docs/agent/CONTEXT_MANIFEST.md`, `docs/journal/2026-12.md`, статус spec/plan.

---

### Task 1: Навигация и иконки (unit test-first)

**Files:**

- Modify: `apps/web/src/app/navigation.test.ts`, `apps/web/src/app/navigation.ts`, `apps/web/src/components/nav-icon.tsx`

**Interfaces:**

- Produces: `mainNavigation` (9 элементов), `visibleMainNavigation(healthEnabled)`, `MainRoute`, `NavIconName` с `'files'` и без `'workspace'`.

- [x] **Step 1: Обновить `navigation.test.ts` под новую IA (падающий тест)**

```ts
import { describe, expect, it } from 'vitest';
import { mainNavigation, visibleMainNavigation } from './navigation';

describe('mainNavigation', () => {
  it('exposes the nine sections in order', () => {
    expect(mainNavigation.map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/tasks',
      '/notes',
      '/secrets',
      '/files',
      '/health',
      '/settings',
    ]);
    expect(mainNavigation.map((item) => item.label)).toEqual([
      'Dashboard',
      'Trading',
      'Finance',
      'Tasks',
      'Notes',
      'Secrets',
      'Files',
      'Здоровье',
      'Settings',
    ]);
    expect(mainNavigation.map((item) => item.icon)).toEqual([
      'dashboard',
      'trading',
      'wallet',
      'tasks',
      'notes',
      'vault',
      'files',
      'heart',
      'settings',
    ]);
  });

  it('hides Health when the server flag is off', () => {
    expect(visibleMainNavigation(false).map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/tasks',
      '/notes',
      '/secrets',
      '/files',
      '/settings',
    ]);
    expect(visibleMainNavigation(true).map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/tasks',
      '/notes',
      '/secrets',
      '/files',
      '/health',
      '/settings',
    ]);
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/app/navigation.test.ts`
Expected: FAIL (в `mainNavigation` ещё `/workspace`/`Workspace`, нет `files`).

- [x] **Step 3: Реализовать `navigation.ts`**

`MainRoute`: `'/dashboard' | '/trading' | '/finance' | '/tasks' | '/notes' | '/secrets' | '/files' | '/health' | '/settings'`.
`mainNavigation` (порядок и поля — как в Step 1):

```ts
{ to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
{ to: '/trading', label: 'Trading', icon: 'trading' },
{ to: '/finance', label: 'Finance', icon: 'wallet' },
{ to: '/tasks', label: 'Tasks', icon: 'tasks' },
{ to: '/notes', label: 'Notes', icon: 'notes' },
{ to: '/secrets', label: 'Secrets', icon: 'vault' },
{ to: '/files', label: 'Files', icon: 'files' },
{ to: '/health', label: 'Здоровье', icon: 'heart' },
{ to: '/settings', label: 'Settings', icon: 'settings' },
```

`visibleMainNavigation` не меняется (фильтр `item.to !== '/health'`).

- [x] **Step 4: `nav-icon.tsx` — `+ 'files'`, `- 'workspace'`**

В `NavIconName` заменить `| 'workspace'` на `| 'files'`; в `icons` удалить `workspace` и добавить `files` (папка в стиле 24×24, stroke текущий):

```tsx
files: (
  <>
    <path d="M3.5 8a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8Z" />
  </>
),
```

- [x] **Step 5: Тест зелёный; зафиксировать шаг**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/app/navigation.test.ts`
Expected: PASS (2 теста).
Commit: `git add apps/web/src/app/navigation.ts apps/web/src/app/navigation.test.ts apps/web/src/components/nav-icon.tsx && git commit -m "feat(web): replace Workspace nav item with Tasks/Notes/Secrets/Files (T-039)"`

---

### Task 2: Design screens и page scope (unit test-first)

**Files:**

- Create: `apps/web/src/designs/screens.test.ts`
- Modify: `apps/web/src/designs/screens.ts`, `apps/web/src/lib/ui-preferences.ts`, `apps/web/src/lib/ui-preferences.test.ts`, `apps/web/public/theme.js`

**Interfaces:**

- Produces: `DesignScreenId` с `'tasks' | 'notes' | 'secrets' | 'files'`; `resolveDesignScreenId`; `isSettingsWorkspacePath` (нормализует хвостовой `/`).

- [x] **Step 1: Написать падающие тесты**

Создать `apps/web/src/designs/screens.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { resolveDesignScreenId } from './screens';

describe('resolveDesignScreenId', () => {
  it('maps the four standalone sections to their screen ids', () => {
    expect(resolveDesignScreenId('/tasks')).toBe('tasks');
    expect(resolveDesignScreenId('/notes')).toBe('notes');
    expect(resolveDesignScreenId('/secrets')).toBe('secrets');
    expect(resolveDesignScreenId('/files')).toBe('files');
  });

  it('no longer maps the removed workspace routes', () => {
    for (const path of [
      '/workspace',
      '/workspace/tasks',
      '/workspace/notes',
      '/workspace/secrets',
      '/workspace/files',
    ]) {
      expect(resolveDesignScreenId(path)).toBeNull();
    }
  });
});
```

В `apps/web/src/lib/ui-preferences.test.ts` (блок `page scope`): заголовок теста → `'matches Settings, Tasks/Notes/Secrets/Files and Health routes'`; заменить строки про `/workspace` на:

```ts
expect(isSettingsWorkspacePath('/workspace')).toBe(false);
expect(isSettingsWorkspacePath('/workspace/tasks')).toBe(false);
expect(isSettingsWorkspacePath('/tasks')).toBe(true);
expect(isSettingsWorkspacePath('/tasks/')).toBe(true);
expect(isSettingsWorkspacePath('/notes')).toBe(true);
expect(isSettingsWorkspacePath('/secrets')).toBe(true);
expect(isSettingsWorkspacePath('/files')).toBe(true);
expect(isSettingsWorkspacePath('/health')).toBe(true);
```

и в негативных — `expect(isSettingsWorkspacePath('/tasksfoo')).toBe(false);` (оставить `/settingsx`, `/healthx`, `/trading` = false).
В тесте `resolves only the two page scopes...` заменить `resolvePageScope('/workspace/tasks')` на:

```ts
expect(resolvePageScope('/tasks')).toBe('settings-workspace');
expect(resolvePageScope('/notes')).toBe('settings-workspace');
expect(resolvePageScope('/secrets')).toBe('settings-workspace');
expect(resolvePageScope('/files')).toBe('settings-workspace');
expect(resolvePageScope('/workspace/tasks')).toBeNull();
```

- [x] **Step 2: Убедиться, что тесты падают**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/screens.test.ts src/lib/ui-preferences.test.ts`
Expected: FAIL (`screens.test.ts` — `resolveDesignScreenId('/files')` → `null`; scope-тесты красные).

- [x] **Step 3: Реализовать**

`apps/web/src/designs/screens.ts`: в `DESIGN_SCREEN_IDS` заменить `'workspace.tasks' | 'workspace.notes' | 'workspace.secrets' | 'workspace.files'` (4 строки) на `'tasks', 'notes', 'secrets', 'files'`; в `EXACT_SCREENS` удалить 5 строк `/workspace*` и добавить:

```ts
  '/tasks': 'tasks',
  '/notes': 'notes',
  '/secrets': 'secrets',
  '/files': 'files',
```

`apps/web/src/lib/ui-preferences.ts` — `isSettingsWorkspacePath`:

```ts
export function isSettingsWorkspacePath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (
    normalized === '/settings' ||
    normalized.startsWith('/settings/') ||
    normalized === '/tasks' ||
    normalized === '/notes' ||
    normalized === '/secrets' ||
    normalized === '/files' ||
    normalized === '/health' ||
    normalized.startsWith('/health/')
  );
}
```

`apps/web/public/theme.js` (блок `path === '/settings' ...`): удалить `path === '/workspace'` и `path.indexOf('/workspace/') === 0`; добавить `path === '/tasks' || path === '/notes' || path === '/secrets' || path === '/files' ||` (в том же `if`).

- [x] **Step 4: Тесты зелёные**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/screens.test.ts src/lib/ui-preferences.test.ts`
Expected: PASS.
Commit: `git add ... && git commit -m "feat(web): remap design screens and page scope for standalone sections (T-039)"`

---

### Task 3: Самостоятельные страницы и маршруты (component tests first, без вкладок Workspace)

**Files:**

- Create: `apps/web/src/features/workspace/workspace-header.test.tsx`, `apps/web/src/features/workspace/workspace-toolbar.test.tsx`
- Modify: `apps/web/src/features/workspace/workspace-header.tsx`, `apps/web/src/features/workspace/workspace-toolbar.tsx`, `apps/web/src/features/tasks/tasks-page.tsx`, `apps/web/src/features/notes/notes-page.tsx`, `apps/web/src/features/vault/vault-page.tsx`, `apps/web/src/features/files/files-page.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/features/dashboard/signal-dashboard.tsx`
- Delete: `apps/web/src/features/workspace/workspace-page.tsx`, `apps/web/src/features/workspace/workspace-tabs.ts`, `apps/web/src/features/workspace/workspace-tabs.test.ts`

**Interfaces:**

- `WorkspaceHeader` props: `title: string` (required) + существующие `search`, `onSearch`, `sorts?`, `sort?`, `onSort?`, `view?`, `onView?`, `filter?`, `controls?`.
- `WorkspaceToolbar({ action }: { action?: ReactNode })`.
- `TasksPage()`, `NotesPage()`, `VaultPage()`, `FilesPage()` — без props.

- [x] **Step 1: Написать падающие component-тесты (SSR, как в `signal-dashboard.test.tsx`)**

`workspace-header.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WorkspaceHeader } from './workspace-header';

describe('WorkspaceHeader', () => {
  it('renders the section title and a section-specific search label', () => {
    const html = renderToStaticMarkup(
      <WorkspaceHeader title="Заметки" search="" onSearch={() => undefined} />,
    );
    expect(html).toContain('<h1 class="display-title">Заметки</h1>');
    expect(html).toContain('aria-label="Поиск в разделе «Заметки»"');
    expect(html).not.toContain('Workspace');
    expect(html).not.toContain('рабочему пространству');
  });
});
```

`workspace-toolbar.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WorkspaceToolbar } from './workspace-toolbar';

describe('WorkspaceToolbar', () => {
  it('renders only the section action without a workspace tab bar', () => {
    const html = renderToStaticMarkup(
      <WorkspaceToolbar action={<button type="button">Новая задача</button>} />,
    );
    expect(html).toContain('Новая задача');
    expect(html).not.toContain('tablist');
    expect(html).not.toContain('role="tab"');
  });
});
```

- [x] **Step 2: Убедиться, что тесты падают**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/workspace/workspace-header.test.tsx src/features/workspace/workspace-toolbar.test.tsx`
Expected: FAIL (нет prop `title`; `WorkspaceToolbar` требует `sectionTabs`).

- [x] **Step 3: `workspace-header.tsx` и `workspace-toolbar.tsx`**

- `WorkspaceHeader`: добавить `title: string` в деструктуризацию и тип; `<h1 className="display-title">{title}</h1>`; у input — ``aria-label={`Поиск в разделе «${title}»`}``; `placeholder` оставить `Введите запрос для поиска`.
- `WorkspaceToolbar`: сигнатура `export function WorkspaceToolbar({ action }: { action?: ReactNode })`; разметка:

```tsx
return (
  <div className="ws-tabs-row">
    <div className="ws-tabs-actions">{action}</div>
  </div>
);
```

(`sectionTabs` и его проп удалить; `.ws-tabs-row`/`.ws-tabs-actions` оставить — это строка действия.)

- [x] **Step 4: Страницы — без props, свой поиск, заголовок раздела**

Для каждой из 4 страниц:

- `tasks-page.tsx`: `export function TasksPage()`; добавить `const [search, setSearch] = useState('');`; `import { useState } from 'react';` (убрать `type ReactNode`); удалить `void queryClient.invalidateQueries({ queryKey: ['ws-counts'] });` из `invalidate`; `<WorkspaceHeader title="Задачи" search={search} onSearch={setSearch} controls={controls} />`; `<WorkspaceToolbar action={...} />` без `sectionTabs`.
- `notes-page.tsx`: `export function NotesPage()`; свой `search`; импорт без `ReactNode`; удалить `ws-counts` из `invalidate`; `title="Заметки"`; toolbar без `sectionTabs`.
- `vault-page.tsx`: `export function VaultPage()`; свой `search`; убрать `type ReactNode` из импорта; `<WorkspaceHeader title="Секреты" search={search} onSearch={setSearch} controls={<></>} />`; toolbar без `sectionTabs`.
- `files-page.tsx`: `export function FilesPage()`; свой `search`; `ReactNode` в импорте оставить (нужен `signalWaveBars`); удалить `ws-counts` из `invalidate`; `title="Файлы"`; toolbar без `sectionTabs`.

- [x] **Step 5: Удалить Workspace-оболочку**

`git rm apps/web/src/features/workspace/workspace-page.tsx apps/web/src/features/workspace/workspace-tabs.ts apps/web/src/features/workspace/workspace-tabs.test.ts`

- [x] **Step 6: `router.tsx` — 4 новых маршрута, 5 старых удалить (без редиректов)**

Импорты: удалить `WorkspacePage`; добавить `TasksPage` (`@/features/tasks/tasks-page`), `NotesPage` (`@/features/notes/notes-page`), `VaultPage` (`@/features/vault/vault-page`), `FilesPage` (`@/features/files/files-page`).
Вместо `workspaceRoute`/`workspaceTasksRoute`/`workspaceNotesRoute`/`workspaceSecretsRoute`/`workspaceFilesRoute`:

```tsx
const tasksRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/tasks',
  component: TasksPage,
});

const notesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/notes',
  component: NotesPage,
});

const secretsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/secrets',
  component: VaultPage,
});

const filesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/files',
  component: FilesPage,
});
```

В `appLayoutRoute.addChildren([...])` заменить 5 workspace-строк на `tasksRoute, notesRoute, secretsRoute, filesRoute,`. Никаких `beforeLoad: () => redirect(...)` для `/workspace*`.

- [x] **Step 7: Ссылки Dashboard**

`signal-dashboard.tsx`: `to="/workspace/tasks"` → `to="/tasks"`; `to="/workspace/notes"` → `to="/notes"` (обе ссылки «Все»).

- [x] **Step 8: Проверки задачи**

Run:
`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/workspace/workspace-header.test.tsx src/features/workspace/workspace-toolbar.test.tsx`
`npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: PASS; typecheck PASS (типизированные `Link to` больше не находят `/workspace*`).
Commit: `git commit -m "feat(web): render Tasks, Notes, Secrets, Files as standalone sections (T-039)"`

---

### Task 4: Копирайт, мёртвые tab-стили, lint baseline

**Files:**

- Modify: `apps/web/src/features/settings/ai-settings-page.tsx`, `apps/web/src/signal-mock.css`, `apps/web/src/designs/signal-lab/styles.css`, `eslint.config.mjs`, `scripts/lint/boundaries-selftest.mjs`

- [x] **Step 1: Копирайт настроек**

`ai-settings-page.tsx`: заменить текст `DeepSeek используется в Workspace → Заметки для улучшения текста и в аудио-заметках для расшифровки. Ключ хранится зашифрованным на сервере.` на `DeepSeek используется в разделе «Заметки» для улучшения текста и в аудио-заметках для расшифровки. Ключ хранится зашифрованным на сервере.`

- [x] **Step 2: Удалить мёртвые tab-правила (синхронно в обоих CSS)**

В `signal-mock.css` удалить блоки/правила (только эти селекторы):
`html[data-design='signal'] .ws-tabs` (~698–703), `.ws-tab` (~704–713), `.ws-tab:hover` (~714–716), `.ws-tab.active` (~717–721), `.ws-tab .cnt` (~722–729), `.fa-tabs .fa-tab[data-ws-tab]` (~5522–5524), `.ws-tabs-row .fa-tabs` (~5661–5665), `.ws-tab` (~5666–5670), `.ws-tab.active` (~5671–5673), `.ws-tab-ic` (~5674–5676), `.ws-tab.active .ws-tab-ic` (~5677–5679), `.ws-tab .cnt` (~5680–5690), `.ws-tab.active .cnt` (~5691–5695), `.ws-tabs-row .ws-tabs` (~9631–9634).

В `designs/signal-lab/styles.css` удалить те же правила в `signal-lab`-scoping:
`.ws-tabs` (~7871–7876), `.ws-tab` (~7878–7887), `.ws-tab:hover` (~7889–7891), `.ws-tab.active` (~7893–7897), `.ws-tab .cnt` (~7899–7906), `.fa-tabs .fa-tab[data-ws-tab]` (~13458–13460), `.ws-tabs-row .fa-tabs` (~13608–13612), `.ws-tab` (~13614–13618), `.ws-tab.active` (~13620–13622), `.ws-tab-ic` (~13624–13626), `.ws-tab.active .ws-tab-ic` (~13628–13630), `.ws-tab .cnt` (~13632–13642), `.ws-tab.active .cnt` (~13644–13648), `.ws-tabs-row .ws-tabs` (~18070–18072).

**Сохранить:** `.ws-tabs-row`, `.ws-tabs-actions`, `.ws-vault-mode-locked .ws-tabs-row`, `.ws-vault-mode-setup .ws-tabs-row`.
Проверка: `grep -R "ws-tab\b\|ws-tabs\b\|data-ws-tab" apps/web/src/signal-mock.css apps/web/src/designs/signal-lab/styles.css` (не должно остаться `ws-tab`/`.ws-tabs`; допускаются только `ws-tabs-row`/`ws-tabs-actions`).

- [x] **Step 3: Lint baseline 94 → 90**

- `eslint.config.mjs`: удалить 4 записи `['apps/web/src/features/workspace/workspace-page.tsx', '../files/files-page', 'T-005']`, `.../notes/notes-page...`, `.../tasks/tasks-page...`, `.../vault/vault-page...`. Другие записи не трогать.
- `scripts/lint/boundaries-selftest.mjs`: в `assert.deepEqual(boundariesBaselineCounts, {...})` `featureCrossImports: 94` → `90`; подпись `'baseline counts are frozen (94 feature edges / ...` → `(90 feature edges / ...`.

- [x] **Step 4: Проверки**

Run: `npx pnpm@10.20.0 lint`
Expected: PASS (0 errors / 0 warnings; boundaries selftest 20 checks PASS; signal-only guard/structure PASS; `design:check OK — 2 design(s): signal (built-in), signal-lab`).
Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck && npx pnpm@10.20.0 --filter @nexter/web build`
Expected: PASS.
Commit: `git commit -m "chore(web): drop dead workspace tab styles, update copy and lint baseline (T-039)"`

---

### Task 5: Обновить e2e-ожидания под новую IA

**Files (все в `apps/e2e/tests/`):** `phase5.spec.ts`, `phase11.spec.ts`, `signal-settings-workspace.spec.ts`, `themes.spec.ts`, `files.spec.ts`, `task-copy.spec.ts`, `signal-remaining.spec.ts`, `signal-p0-order-tasks.spec.ts`, `health.spec.ts`, `mobile.spec.ts`

> Тесты не ослаблять: править только перечисленные ожидания. Перед прогоном собери `@nexter/web` и `@nexter/api` (`npx pnpm@10.20.0 --filter @nexter/web build && npx pnpm@10.20.0 --filter @nexter/api build`), Playwright требует `NEXTER_TEST_DB=1`, `DATABASE_URL`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY` и тестовую БД (имя содержит `test`, host localhost).

- [x] **Step 1: `phase5.spec.ts`**

- ~251–257: цикл `for (const label of ['Dashboard', 'Trading', 'Finance', 'Tasks', 'Notes', 'Secrets', 'Files', 'Settings'])` — все `toBeVisible()`; заменить две негативные строки (`Tasks`/`Notes` `toHaveCount(0)`) на `await expect(nav.getByRole('link', { name: 'Workspace' })).toHaveCount(0);`; `Notifications` 0 оставить.
- ~523–575 (блок «Workspace: mock tabs…» переименовать в комментарий «Tasks / Notes / Secrets / Files: standalone sections, no Workspace tabs»):
  - `/workspace/tasks` → `/tasks`; вместо `getByRole('tab', { name: 'Задачи' })` — `await expect(page.getByRole('heading', { name: 'Задачи', exact: true })).toBeVisible();` и `await expect(page.locator('#main .fa-tabs.ws-tabs')).toHaveCount(0);`; `getByLabel('Поиск по рабочему пространству')` → `getByLabel('Поиск в разделе «Задачи»')`. Остальные проверки задач (view toggle, фильтр, сортировка, «Новая задача», календарь) оставить.
  - Переход на заметки: вместо клика по tab — `await page.goto('/notes');` + `await expect(page.getByRole('heading', { name: 'Заметки', exact: true })).toBeVisible();` (проверки `Фильтр: Все`, меню фильтра, «Новая заметка» оставить).
  - `/workspace/secrets` → `/secrets`; вместо tab-ассерта — `await expect(page.getByRole('heading', { name: 'Секреты', exact: true })).toBeVisible();` + `Мастер-пароль` оставить.
  - `/workspace/files` → `/files`; вместо tab-ассерта — `await expect(page.getByRole('heading', { name: 'Файлы', exact: true })).toBeVisible();` + «Новый файл» оставить.
- ~583–586: массив `removed`: `['/portfolio', '/statistics', '/tasks']` → `['/portfolio', '/statistics', '/workspace', '/workspace/tasks', '/workspace/notes', '/workspace/secrets', '/workspace/files']`; проверка `Страница не найдена` остаётся (для `/workspace*` это и есть проверка «без редиректов»: остаёмся на старом URL и видим 404).

- [x] **Step 2: `phase11.spec.ts`**

- ~54–60: после 2FA —
  ```ts
  const nav = page.getByRole('navigation', { name: 'Основная навигация' });
  await nav.getByRole('link', { name: 'Secrets' }).click();
  await expect(page).toHaveURL(/\/secrets$/);
  await expect(page.getByRole('heading', { name: 'Секреты', exact: true })).toBeVisible();
  ```
  Удалить клик по tab `Секреты` и проверки `aria-selected`/`role=tab`.
- ~115–119: вместо клика по tab `Задачи` — `await nav.getByRole('link', { name: 'Tasks' }).click(); await expect(page).toHaveURL(/\/tasks$/); await expect(page.getByRole('heading', { name: 'Задачи', exact: true })).toBeVisible();` (проверку `Плитка` `aria-pressed=true` оставить).
- ~256–260: вместо tab `Заметки` — `await nav.getByRole('link', { name: 'Notes' }).click(); await expect(page).toHaveURL(/\/notes$/); await expect(page.getByRole('heading', { name: 'Заметки', exact: true })).toBeVisible();`.
- ~310 и ~327: `page.getByLabel('Поиск по рабочему пространству')` → `page.getByLabel('Поиск в разделе «Заметки»')`.
- ~348–349: вместо tab `Файлы` — `await nav.getByRole('link', { name: 'Files' }).click(); await expect(page).toHaveURL(/\/files$/);` (проверки `note.pdf`/`dot.jpg` оставить).

- [x] **Step 3: `signal-settings-workspace.spec.ts`**

- Название теста (строка 52) → `'Signal styles Settings and Tasks/Notes/Files sections in Signal and Signal Dark'`.
- ~168–179: `/workspace/tasks` → `/tasks`; `heading 'Workspace'` → `heading 'Задачи'` exact; удалить проверки `.fa-tabs.ws-tabs`/`activeTasksTab` (строки ~174–177); вместо них `await expect(page.locator('#main .fa-tabs.ws-tabs')).toHaveCount(0);`.
- ~194–197 (`tasksPage.activeTab` в `page.evaluate`) и ~217–218 (`activeTab` ожидания) — удалить; остальные стили (h1 29/300, календарь, поиск 34px, viewActive) оставить.
- `/workspace/notes` → `/notes` (~242, ~350); `/workspace/files` → `/files` (~263); `/workspace/tasks` → `/tasks` (~283).

- [x] **Step 4: Остальные спеки**

- `themes.spec.ts` (~151): `/workspace/notes` → `/notes`.
- `files.spec.ts`: ~43 `/workspace/files` → `/files`; ~44 tab-ассерт → `await expect(page.getByRole('heading', { name: 'Файлы', exact: true })).toBeVisible();`; ~64/66/68 `Поиск по рабочему пространству` → `Поиск в разделе «Файлы»`.
- `task-copy.spec.ts` (~41): `/workspace/tasks` → `/tasks`.
- `signal-remaining.spec.ts` (~187): `/workspace/tasks` → `/tasks`.
- `signal-p0-order-tasks.spec.ts`: ~1423 `/workspace/tasks` → `/tasks`; ~1427–1429 удалить проверку `[data-ws-count="tasks"]`, комментарий «tab counter» поправить на «Filter defaults to all tasks», добавить `await expect(page.getByRole('heading', { name: 'Задачи', exact: true })).toBeVisible();`. Остальные проверки (`.ws-all-tasks-head .ws-group-count`, summary, группы, календарь) оставить.
- `health.spec.ts` (~1550–1562): название теста → `'Signal mobile navigation exposes all main sections and Health fits 390px'`; `labels` → `['Dashboard', 'Trading', 'Finance', 'Tasks', 'Notes', 'Secrets', 'Files', 'Здоровье', 'Settings']`.
- `mobile.spec.ts` (~53–54): заменить негативные `Tasks`/`Notes` `toHaveCount(0)` на `await expect(mobileNav.getByRole('link', { name: 'Tasks' })).toBeVisible(); await expect(mobileNav.getByRole('link', { name: 'Notes' })).toBeVisible();`; негативные `База токенов`/`Secure`/`Notifications` оставить.

- [x] **Step 5: Проверка e2e**

Run: `npx pnpm@10.20.0 --filter @nexter/e2e typecheck`
Run (на одноразовой тестовой БД, после сборки web/api): `npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/phase5.spec.ts tests/phase11.spec.ts tests/themes.spec.ts tests/files.spec.ts tests/task-copy.spec.ts tests/signal-remaining.spec.ts tests/signal-p0-order-tasks.spec.ts tests/signal-settings-workspace.spec.ts tests/health.spec.ts tests/mobile.spec.ts`
Expected: PASS; если `signal-settings-workspace.spec.ts` флейкает в общем прогоне — перезапустить отдельно (известный флейк, зафиксировать в handoff).
Commit: `git commit -m "test(e2e): update navigation and section expectations for T-039"`

---

### Task 6: Финальные гейты, визуальная проверка, документация и handoff

**Files:**

- Modify (docs, по `docs/DOCS_SYSTEM.md`): `docs/state/CURRENT.md`, `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md`, `docs/runbooks/railway.md`, `docs/runbooks/operations.md`, `docs/agent/CONTEXT_MANIFEST.md`, `docs/journal/2026-12.md`, статус spec/plan (после `done` — перенос в `docs/archive/work/`), `docs/state/BOARD.md`, `docs/state/handoffs/2026-12-29-T-039.md`

- [x] **Step 1: Полные гейты**

Run:
`npx pnpm@10.20.0 format:check`
`npx pnpm@10.20.0 lint`
`npx pnpm@10.20.0 typecheck`
`npx pnpm@10.20.0 --filter @nexter/web test`
`npx pnpm@10.20.0 --filter @nexter/web build`
`npx pnpm@10.20.0 --filter @nexter/e2e typecheck`
Expected: PASS (зафиксировать фактические числа: web unit files/tests, lint selftest 20/20, design:check 2 designs).

- [x] **Step 2: Визуальная проверка (desktop, оба дизайна)**

Проверить в Signal и Signal Lab (light/dark, 1440×900 и 1024×768): nav из 9 пунктов при `HEALTH_ENABLED=true` (и 8 при false) помещается в rail; активный индикатор на `/tasks`, `/notes`, `/secrets`, `/files`; h1 «Задачи/Заметки/Секреты/Файлы»; нет `role=tablist`; старый `/workspace/tasks` показывает «Страница не найдена»; после reload на `/files` `data-page-scope="settings-workspace"`. Результат — в handoff (скриншоты не коммитить).

- [x] **Step 3: Документация (docs impact)**

- `docs/state/CURRENT.md`: §3 — новая навигация (7 пунктов + Здоровье + Settings), 4 раздела вместо Workspace, scope-пути `settings-workspace` = `/settings*`, `/tasks`, `/notes`, `/secrets`, `/files`, `/health*`; §5 — baseline `94/14/1/69 → 90/14/1/69`, обновлённые числа тестов/e2e.
- `apps/web/AGENTS.md`: карта (`navigation.ts`), IA-абзац, page scope.
- `docs/reference/ARCHITECTURE.md`: § scope (`/tasks|/notes|/secrets|/files` вместо `/workspace*`), §14 baseline 94→90.
- `docs/runbooks/railway.md` (deep links: `/tasks` вместо `/workspace/tasks`), `docs/runbooks/operations.md` (ключевые страницы: `/tasks`, `/notes`, `/secrets`, `/files` вместо `/workspace`).
- `docs/agent/CONTEXT_MANIFEST.md`: `94/14/1/69` → `90/14/1/69`.
- `docs/journal/2026-12.md`: запись о T-039 (фронтенд-only, без миграций/API; ссылка на spec/plan/handoff).
- После `done` по решению Lead: spec/plan → `docs/archive/work/{specs,plans}/` с баннером `HISTORICAL, NOT CURRENT`; `pnpm docs:index`.

- [x] **Step 4: Проверки документации и handoff**

Run: `npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check`
Expected: PASS.
Создать `docs/state/handoffs/2026-12-29-T-039.md` по шаблону `agents/templates/handoff.md` (изменённые файлы, фактические команды/результаты, решения/риски, docs impact), обновить карточку/BOARD, отправить Lead `[T-039][DONE]`.

---

## Self-review checklist (для исполнителя перед сдачей)

- [x] AC1–AC11 из spec закрыты и подтверждены командами/проверками.
- [x] Ни в одном маршруте нет редиректа со `/workspace*`; grep по `apps/web/src` не находит `/workspace` (кроме имён каталогов/компонентов `workspace/*`, `Workspace*`).
- [x] `eslint.config.mjs`: удалены ровно 4 ребра `workspace-page.tsx`; счётчик selftest 90; других изменений baseline нет.
- [x] `signal-mock.css` и `signal-lab/styles.css`: удалены только перечисленные tab-правила; `.ws-tabs-row`/`.ws-tabs-actions` на месте.
- [x] Изменения не выходят за `apps/web/**`, `apps/e2e/**`, `eslint.config.mjs`, `scripts/lint/boundaries-selftest.mjs` и документацию.
