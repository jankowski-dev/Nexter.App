---
id: workspace-split-sections-2026-12-29
type: spec
title: 'Workspace → 4 самостоятельных раздела: Tasks, Notes, Secrets, Files'
status: deployed
date: 2026-12-29
owner: analyst-architect
adr: []
plan: docs/work/plans/2026-12-29-workspace-split-sections.md
deployed: '2026-12-29: commit 06503ef, final deployment 663b7f2f-4e14-478a-bce5-4f88289b4b3d @ b164ed2 (same image as f3b811d2-1c51-4c38-8306-90a9a8fa74c1), bundle index-CkXOel2G.js + index-CRUF1Z6Y.css + signal-lab index-CWwQive8.css, no migration'
supersedes: []
supersededBy: []
tags: [frontend, navigation, ia, workspace]
---

# Workspace → 4 самостоятельных раздела — design

> Spec задачи T-039. Владелец подтвердил **вариант A**; редиректы со старых адресов `/workspace*` **не нужны** — маршруты просто удаляются (решение владельца 2026-12-29).
> План: `docs/work/plans/2026-12-29-workspace-split-sections.md`; карточка: `docs/state/tasks/T-039-workspace-split-sections.md`.
> **Статус: `deployed`** — реализовано и проверено (QA PASS AC1–AC11); production deploy выполнен 2026-12-29:
> финальный deployment `663b7f2f-4e14-478a-bce5-4f88289b4b3d` (`SUCCESS`, commit `b164ed2`, тот же образ, что у
> релизного `f3b811d2-1c51-4c38-8306-90a9a8fa74c1`/`06503ef`; `f3b811d2` заменён автоматическим redeploy); T-039 `done` (см. «Релиз»).

## Intent

Сейчас Workspace — одна страница `WorkspacePage` с общей панелью вкладок «Задачи / Заметки / Секреты / Файлы»
(`/workspace`, `/workspace/tasks`, `/workspace/notes`, `/workspace/secrets`, `/workspace/files`). Другого
функционала у Workspace нет: общими являются только панель вкладок, поиск и счётчики вкладок.
Владелец хочет вынести каждый подраздел в самостоятельный раздел верхнего уровня со своим пунктом
в первичной навигации (rail), своим заголовком и поиском — без промежуточной оболочки Workspace.

## Goals

- Убрать Workspace из первичной навигации; добавить 4 самостоятельных пункта в том же месте:
  **Tasks, Notes, Secrets, Files** (primary nav labels — английские по `AGENTS.md`).
- Новые плоские маршруты: `/tasks`, `/notes`, `/secrets`, `/files` — каждый рендерит свою страницу
  (`TasksPage`, `NotesPage`, `VaultPage`, `FilesPage`) без вкладок Workspace.
- Заголовки страниц и UI-копия внутри — на русском: «Задачи», «Заметки», «Секреты», «Файлы».
- Убрать общую панель вкладок Workspace (разметка, счётчики вкладок, мёртвые tab-стили).
- Удалить старые маршруты `/workspace`, `/workspace/tasks`, `/workspace/notes`, `/workspace/secrets`,
  `/workspace/files` — без редиректов; открытие старого адреса даёт существующую страницу
  «Страница не найдена» (`RouteNotFound`).
- Обновить ссылки Dashboard (`/workspace/tasks` → `/tasks`, `/workspace/notes` → `/notes`) и копирайт
  настроек, ссылающийся на «Workspace → Заметки».
- Актуализировать unit/e2e тесты и lint-baseline (без ослабления проверок).

## Non-goals

- Редиректы, alias-маршруты или серверные 301/302 для `/workspace*` — не делаем (решение владельца).
- Изменения API, БД, миграций, контрактов `@nexter/contracts`, прав/аудита — нет.
- Новая функциональность, новый дизайн страниц, переработка вёрстки/компоновки Tasks/Notes/Secrets/Files.
- Мобильная версия: отдельного мобильного UI нет; существующая мобильная навигация Signal просто
  получает новые пункты из общего `navigation` (трек остаётся горизонтально прокручиваемым).
- Переименование внутренних имён (`features/workspace/*` как каталог общих примитивов,
  `WorkspaceHeader`/`WorkspaceMenu`/`WorkspaceToolbar`/`WorkspaceViewToggle`, `ws-*` CSS-классы,
  id page-scope `settings-workspace`, `MainRoute`-имя файла) — остаются как есть, кроме удаления
  мёртвых tab-правил.
- Уборка несвязанных упоминаний «рабочее пространство» вне Workspace-разделов
  (`lib/app-lock.tsx` «Сейчас откроем рабочее пространство.», неиспользуемый `lib/i18n.ts`).

## Anti-goals

- Не оставлять скрытую/пустую панель вкладок или `role="tablist"` на новых страницах.
- Не добавлять редиректы «на всякий случай» и не менять серверную раздачу SPA.
- Не ослаблять и не удалять acceptance-тесты, чтобы скрыть регрессию: ожидания обновляются
  только под осознанное изменение продукта (см. AC и план).
- Не менять поведение/гейты свопов, ledger, Health, Sandbox, auth/app-lock.
- Не трогать `Signal`/`Signal Lab` сверх общего `navigation` и синхронного удаления мёртвых tab-правил CSS.

## Constraints

- Только фронтенд: `apps/web/**`, `apps/e2e/**`, lint-baseline (`eslint.config.mjs`,
  `scripts/lint/boundaries-selftest.mjs`) и документация по `docs/DOCS_SYSTEM.md`.
- UI-копия — русская; первичная навигация — английские подписи; идентификаторы/комментарии — английские.
- Дизайн — существующие примитивы/классы; оба дизайна (`signal`, `signal-lab`) используют общий
  `navigation` prop и общий shell-контракт, поэтому правки shell-компонентов не требуются.
- Деньги/ledger/аудит не затрагиваются; `audit_log` append-only и security-гейты не меняются.
- Обязательные проверки: `format:check`, `lint` (включая boundaries selftest, signal-only guard,
  `design:check`), `typecheck` web/e2e, unit-тесты web, `build` web, `docs:check && team:check`.
- Acceptance-тесты Playwright обновляются осознанно (изменение IA), без ослабления покрытия.

## Решения (зафиксировано analyst-architect, вариант A владельца)

| Решение                       | Значение                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Маршруты                      | `/tasks`, `/notes`, `/secrets`, `/files` (плоские, без вложенных подмаршрутов)                                                                                                                                                                                                                                                                                              |
| Старые маршруты               | `/workspace`, `/workspace/tasks`, `/workspace/notes`, `/workspace/secrets`, `/workspace/files` удалены → существующий `RouteNotFound` («Страница не найдена»), **без редиректов**                                                                                                                                                                                           |
| Первичная навигация (порядок) | Dashboard, Trading, Finance, Tasks, Notes, Secrets, Files, [Здоровье если `healthEnabled`], Settings                                                                                                                                                                                                                                                                        |
| Подписи nav                   | `Dashboard`, `Trading`, `Finance`, `Tasks`, `Notes`, `Secrets`, `Files`, `Здоровье`, `Settings`                                                                                                                                                                                                                                                                             |
| Иконки nav (NavIcon)          | `dashboard`, `trading`, `wallet` (Finance), `tasks`, `notes`, `vault` (Secrets), новый `files` (папка), `heart`, `settings`; `workspace`-иконка удаляется (`.workspace` больше нигде не используется)                                                                                                                                                                       |
| Заголовки страниц (h1)        | «Задачи», «Заметки», «Секреты», «Файлы» через `WorkspaceHeader title`                                                                                                                                                                                                                                                                                                       |
| Поиск                         | placeholder без изменений («Введите запрос для поиска»); `aria-label` = `Поиск в разделе «<Заголовок>»` (напр. `Поиск в разделе «Заметки»`)                                                                                                                                                                                                                                 |
| Вкладки Workspace             | Удаляются: `workspace-page.tsx`, `workspace-tabs.ts`, `workspace-tabs.test.ts`; `WorkspaceToolbar` теряет prop `sectionTabs` и рендерит только строку действия (`action`); `.ws-tabs-row`/`.ws-tabs-actions` остаются контейнером строки действия; мёртвые `.ws-tab*`/`[data-ws-tab]`/`.ws-tabs` правила удаляются синхронно из `signal-mock.css` и `signal-lab/styles.css` |
| Состояние поиска              | Каждая страница хранит свой `search` (`useState('')`) вместо общего состояния `WorkspacePage`; при переходе между разделами поиск сбрасывается                                                                                                                                                                                                                              |
| Счётчики вкладок              | Удаляются вместе с `WorkspacePage`: запросы `['ws-counts', ...]`/`['vault']` для бейджей и `data-ws-count` исчезают; `invalidateQueries(['ws-counts'])` из страниц убирается                                                                                                                                                                                                |
| Page scope                    | `/tasks`, `/notes`, `/secrets`, `/files` остаются в scope `settings-workspace` (id scope не переименовывается — на него завязан CSS); `/workspace*` из scope исключается; список путей синхронно правится в `lib/ui-preferences.ts` и `pre-paint` `public/theme.js`                                                                                                         |
| Design screens (ADR 0117)     | `DESIGN_SCREEN_IDS`: `workspace.tasks                                                                                                                                                                                                                                                                                                                                       | notes | secrets | files`→`tasks | notes | secrets | files`; `EXACT_SCREENS`: `/tasks`→`tasks`, `/notes`→`notes`, `/secrets`→`secrets`, `/files`→`files`, записи `/workspace*`удаляются (install-пакетов с`screens`сейчас нет — только`signal`и`signal-lab`с`Shell`/`AuthLayout`) |
| Ссылки Dashboard              | `features/dashboard/signal-dashboard.tsx`: `/workspace/tasks` → `/tasks`, `/workspace/notes` → `/notes`                                                                                                                                                                                                                                                                     |
| Копирайт настроек             | `features/settings/ai-settings-page.tsx`: «DeepSeek используется в Workspace → Заметки…» → «DeepSeek используется в разделе «Заметки»…»                                                                                                                                                                                                                                     |
| Lint baseline                 | Удалить 4 ребра `workspace-page.tsx` → `files/notes/tasks/vault-page` из `FEATURE_CROSS_IMPORT_BASELINE`; замороженный счётчик в `scripts/lint/boundaries-selftest.mjs` 94 → 90 (и подпись «90 feature edges»). `FILE_SIZE_BASELINE` не меняется                                                                                                                            |
| ADR                           | Не требуется: нет изменений схемы, публичных API-контрактов, security-модели и архитектуры; меняется только IA/маршруты фронтенда                                                                                                                                                                                                                                           |

## Затрагиваемые файлы (карта)

**Web (изменение):** `apps/web/src/app/navigation.ts`, `apps/web/src/app/router.tsx`,
`apps/web/src/components/nav-icon.tsx`, `apps/web/src/designs/screens.ts`,
`apps/web/src/lib/ui-preferences.ts`, `apps/web/public/theme.js`,
`apps/web/src/features/workspace/workspace-header.tsx`,
`apps/web/src/features/workspace/workspace-toolbar.tsx`,
`apps/web/src/features/tasks/tasks-page.tsx`, `apps/web/src/features/notes/notes-page.tsx`,
`apps/web/src/features/vault/vault-page.tsx`, `apps/web/src/features/files/files-page.tsx`,
`apps/web/src/features/dashboard/signal-dashboard.tsx`,
`apps/web/src/features/settings/ai-settings-page.tsx`,
`apps/web/src/signal-mock.css`, `apps/web/src/designs/signal-lab/styles.css`.

**Web (удаление):** `apps/web/src/features/workspace/workspace-page.tsx`,
`apps/web/src/features/workspace/workspace-tabs.ts`,
`apps/web/src/features/workspace/workspace-tabs.test.ts`.

**Web (тесты):** `apps/web/src/app/navigation.test.ts`, `apps/web/src/lib/ui-preferences.test.ts`,
новые `apps/web/src/designs/screens.test.ts`, `apps/web/src/features/workspace/workspace-header.test.tsx`,
`apps/web/src/features/workspace/workspace-toolbar.test.tsx`.

**Lint baseline:** `eslint.config.mjs`, `scripts/lint/boundaries-selftest.mjs`.

**E2E (обновление):** `phase5.spec.ts`, `phase11.spec.ts`, `themes.spec.ts`, `files.spec.ts`,
`task-copy.spec.ts`, `signal-remaining.spec.ts`, `signal-p0-order-tasks.spec.ts`,
`signal-settings-workspace.spec.ts`, `health.spec.ts`, `mobile.spec.ts` (все в `apps/e2e/tests/`).

**Документация (обновить при завершении по `docs/DOCS_SYSTEM.md`):** `docs/state/CURRENT.md` (§3
навигация/scope/Workspace, §5 тесты и baseline 94→90), `apps/web/AGENTS.md` (IA, scope, счётчики),
`docs/reference/ARCHITECTURE.md` (§ scope, §14 baseline 94→90), `docs/runbooks/railway.md` и
`docs/runbooks/operations.md` (deep links), `docs/agent/CONTEXT_MANIFEST.md` (baseline 94→90),
`docs/journal/2026-12.md` (запись), статус spec/plan и перенос в `docs/archive/work/` после `done`.

## Acceptance Criteria

- [x] AC1: Первичная навигация в обоих дизайнах (Signal и Signal Lab; rail на desktop и мобильная
      навигация Signal) показывает пункты в порядке: Dashboard, Trading, Finance, Tasks, Notes, Secrets,
      Files, [Здоровье при `healthEnabled`], Settings; пункта Workspace нет.
- [x] AC2: `/tasks`, `/notes`, `/secrets`, `/files` открывают самостоятельные страницы с h1
      «Задачи», «Заметки», «Секреты», «Файлы»; на них нет панели вкладок Workspace (`role="tablist"`,
      `.fa-tabs.ws-tabs`, `[data-ws-tab]`, `[data-ws-count]` отсутствуют); поиск/фильтры/сортировка/
      view-toggle/основное действие работают как раньше (тот же функционал страниц).
- [x] AC3: Старые адреса `/workspace`, `/workspace/tasks`, `/workspace/notes`, `/workspace/secrets`,
      `/workspace/files` не имеют маршрутов и не редиректят: открывается существующая страница
      «Страница не найдена» (`RouteNotFound`); серверных редиректов/изменений раздачи SPA нет.
- [x] AC4: `data-page-scope="settings-workspace"` выставляется для `/tasks`, `/notes`, `/secrets`,
      `/files` (и на перезагрузке/pre-paint через `theme.js`), и больше не выставляется для `/workspace*`.
- [x] AC5: Кнопки Dashboard «Все» у карточек задач и заметок ведут на `/tasks` и `/notes`;
      подсказка в `Настройки → ИИ` говорит «в разделе «Заметки»»; в UI разделов и навигации
      нет пользовательской копии «Workspace» / «Поиск по рабочему пространству».
- [x] AC6: `resolveDesignScreenId`: `/tasks`→`tasks`, `/notes`→`notes`, `/secrets`→`secrets`,
      `/files`→`files`; старые `/workspace*`→`null`; `DesignScreen`/`DesignPicker`/`design:check` не сломаны.
- [x] AC7: Lint-baseline актуализирован: `FEATURE_CROSS_IMPORT_BASELINE` 94 → 90 (удалены только 4 ребра
      удалённого `workspace-page.tsx`), `boundaries-selftest.mjs` (20 проверок) PASS, `FILE_SIZE_BASELINE`
      и остальные baseline без изменений; `lint` 0 errors / 0 warnings; `design:check` PASS.
- [x] AC8: Unit-тесты web: `navigation.test.ts` и `ui-preferences.test.ts` обновлены под новую IA/scope;
      добавлены `screens.test.ts`, `workspace-header.test.tsx`, `workspace-toolbar.test.tsx`;
      `workspace-tabs.test.ts` удалён; все unit-тесты web PASS.
- [x] AC9: E2E-спеки обновлены осознанно (список в плане, Task 5): убраны ожидания вкладок/counters
      Workspace, адреса переведены на новые маршруты, добавлены проверки 404 для `/workspace*`,
      отсутствия Workspace в навигации и заголовков разделов; покрытие не ослаблено.
- [x] AC10: Гейты зелёные: `format:check`, `lint`, `typecheck` (web + e2e), `test` web, `build` web,
      `docs:check && team:check` (после `docs:index`); API/`@nexter/contracts`/DB не изменены
      (дифф — только `apps/web`, `apps/e2e`, lint-baseline и документация).
- [x] AC11: Визуальная проверка Signal и Signal Lab: rail с 9 пунктами (при `healthEnabled=true`; 8 без Health)
      не переполняется на 1440×900 и 1024×768, light/dark; активный индикатор корректен для каждого
      из 4 новых пунктов; в консоли нет ошибок.

## UX / ошибки / пустые состояния

- Старые закладки `/workspace*` показывают существующий экран 404 «Страница не найдена» (кнопка
  «На дашборд»); новых сообщений/редиректов не добавляем.
- Пустые/ошибочные состояния Tasks/Notes/Secrets/Files не меняются (это те же страницы).
- Счётчики вкладок («Задачи 92» и т.п.) исчезают вместе с панелью вкладок — это осознанное изменение UI;
  счётчики внутри страниц (например, `.ws-all-tasks-head .ws-group-count`, группы файлов) остаются.
- При переходе между разделами поиск больше не переносится между Tasks/Notes/Secrets/Files
  (раньше общее состояние `search` жило в `WorkspacePage`) — новая страница стартует с пустым поиском.
- `aria-label` поиска становится раздельным (`Поиск в разделе «…»`) — обновить e2e-селекторы.
- `/secrets` в состояниях setup/locked/unlocked сохраняет текущие панели и eyebrow «Секреты»;
  заголовок страницы h1 «Секреты» рендерится в `WorkspaceHeader` как и раньше.

## API / контракты / модель данных

- Не меняются: API `/api/v1/*`, Zod-контракты, Drizzle-схема, миграции, флаги/env, аудит.
- Фронтенд-контракты, которые фиксируются этим spec:
  - `MainRoute = '/dashboard' | '/trading' | '/finance' | '/tasks' | '/notes' | '/secrets' | '/files' | '/health' | '/settings'`;
  - `mainNavigation: readonly MainNavigationItem[]` — 9 элементов в порядке AC1 (Health фильтруется
    `visibleMainNavigation(healthEnabled)` как раньше);
  - `NavIconName` расширяется `'files'`; `'workspace'` удаляется;
  - `WorkspaceHeader` получает обязательный prop `title: string`; `WorkspaceToolbar` принимает только
    `{ action?: ReactNode }`;
  - `resolveDesignScreenId`/`DESIGN_SCREEN_IDS` — новые id `tasks|notes|secrets|files`;
  - `isSettingsWorkspacePath`/`resolvePageScope` — новые пути в scope `settings-workspace`.

## Security / audit / rollback

- Security-гейты, allowlist, TOTP step-up, Vault-шифрование и серверный аудит не затрагиваются;
  Vault остаётся клиентским AES-256-GCM, файлы — как были.
- Секретов/новых env нет. `platform-security` ревью не требуется (нет чувствительной зоны).
- Rollback: изменение чисто фронтенд + lint-baseline (без схемы/данных) — откат передеплоем
  предыдущего образа/коммита; миграций и бэкапов не требуется. Прод-деплой — только после
  отдельного одобрения владельца.

## Риски

1. **E2E-ожидания вкладок/счётчиков/навигации** — массовые точечные правки в 10 спеках; риск
   пропустить селектор (`data-ws-count`, `Поиск по рабочему пространству`, `Workspace` в nav,
   `/tasks` в списке «removed» в `phase5`). Митигируется полным списком в плане и прогоном затронутых спеков.
2. **Signal Lab CSS — копия Signal**: мёртвые tab-правила нужно удалить синхронно в `signal-mock.css`
   и `signal-lab/styles.css`; иначе дрейф копии. Иные правила не трогаем.
3. **Rail с 9 пунктами** (при `healthEnabled=true`; 8 без Health): в Signal 44px×9+gap и в Signal Lab
   42px×9+gap помещаются в 900/768px, но порог близок; проверено визуально и QA-спеком на 1440×900 и
   1024×768 (light/dark) — переполнения нет, последний пункт выше футера; при переполнении фиксировать
   в handoff, не переделывать дизайн молча.
4. **Дубль списка путей page-scope**: `lib/ui-preferences.ts` и `public/theme.js` должны совпадать;
   unit-тесты покрывают `resolvePageScope`, `theme.js` — только визуально/по `data-page-scope` в e2e.
5. **Baseline-счётчики** 94→90 продублированы в `ARCHITECTURE.md`/`CURRENT.md`/`CONTEXT_MANIFEST.md` —
   обновить документацию при завершении, иначе drift (ловит docs-curator, не `docs:check`).
6. **Ссылки `Link to` типизированы роутером**: после удаления `/workspace*` любой забытый `to="/workspace..."`
   даст ошибку `typecheck` — использовать как страховку.

## QA / проверки (2026-12-29)

- **Вердикт QA:** **PASS** по AC1–AC11 (независимое ревью `qa-reviewer`):
  `docs/state/handoffs/2026-12-29-T-039-review.md`; handoff:
  `docs/state/handoffs/2026-12-29-T-039.md`.
- **Реализация:** frontend-engineer, ветка `feat/T-039-workspace-split-sections` — 7 коммитов
  (`157ed5a`, `998c913`, `afb67fd`, `8ddeb7d`, `63b3f09`, `51a077c`, `ad3b796`), 36 файлов (+247/−486):
  `apps/web/**`, 10 e2e-спеков, `eslint.config.mjs` (−4 ребра `workspace-page.tsx`),
  `scripts/lint/boundaries-selftest.mjs` (94→90); `apps/api`/`packages/**` не изменены.
- **Проверки frontend + QA (PASS):**
  - `web test` — 91 файл / 433 теста (5 целевых файлов — 25 тестов);
  - `web`/`e2e` typecheck, `web build`, `format:check`;
  - `lint` — eslint 0 errors / 0 warnings; boundaries selftest 20/20, baseline **90/14/1/69**;
    signal-only guard 862 файла; `design:check` — 2 дизайна (`signal`, `signal-lab`);
  - 10 целевых Playwright-спеков — **22/22 PASS** на одноразовой БД `nexter_test_t039`/`nexter_test_t039_qa`
    (`msedge`) + временный QA-спек 1/1 (0 page/console errors; удалён после прогона);
  - визуально Signal/Signal Lab light/dark, 1440×900 и 1024×768: 9 пунктов с Health помещаются в rail,
    активные индикаторы/h1/404/pre-paint scope корректны, 0 ошибок.
- **Исправлено по ревью (Low, docs):** опечатка 8/7 пунктов → 9/8 в AC11/Риске 3 и плане (Task 6 Step 2).
  Info-наблюдения (`prettier-ignore` в `health.spec.ts` ради `FILE_SIZE_BASELINE`, заголовок теста
  `signal-p0-order-tasks` со словом «workspace») зафиксированы в handoff; код-дефектов нет.
- **Production deploy выполнен 2026-12-29:** финальный deployment `663b7f2f-4e14-478a-bce5-4f88289b4b3d` (`SUCCESS`,
  commit `b164ed2`, тот же образ T-039 `06503ef`; релизный `f3b811d2-1c51-4c38-8306-90a9a8fa74c1` заменён автоматическим
  redeploy); T-039 `done`; backup/rollback/smoke — см. «Релиз (production deploy, 2026-12-29)».

## Релиз (production deploy, 2026-12-29)

- **Commit / push:** code-коммиты T-039 `157ed5a`, `998c913`, `afb67fd`, `8ddeb7d`, `63b3f09`, `51a077c`, `ad3b796`
  - docs `06503ef` (`docs: prepare T-039 Workspace split release`); fast-forward `main` `812238b → 06503ef`,
    push `812238b..06503ef main -> main`; `HEAD`/`origin/main` = `06503ef80d3828ff44c94354c9df2193c96e482e`.
- **Pre-deploy backup:** `Backups/prod/dumps/nexter-2026-12-29T10-17-18-022Z.dump.enc` (gitignored; encrypted
  39 167 252 Б SHA-256 `adc7a7bad27a5a55067439fe09e799d8ebbb8a438607159b79c6adca5e20425b`; plaintext 39 167 217 Б
  SHA-256 `e85fd4d3af98e70294d4c6b0b9573ac2e840a3f06ad588c5e32c8f3e5acebbbd`; decrypt round-trip OK;
  `pg_restore --list` 675 строк / TOC 659 / TABLE DATA 99 / schema 104; plaintext удалён; orphan SSH-туннель
  завершён, порт 55439 свободен).
- **Rollback target:** deployment `a42ff1cf-b7e5-4c17-848b-8b80701b9e78` (`SUCCESS`, created
  `2026-12-29T00:40:03.843Z`, commit `812238b` docs T-038, imageDigest
  `sha256:30edc1ed942891873e16cd7ed71e47b562aee40c7cc114eae89df31548327d8a` — тот же образ T-038, что и
  `417a2d59…`; `417a2d59` уже `REMOVED`, а после redeploy `663b7f2f…` и сам `a42ff1cf…` стал `REMOVED` — откат через
  Railway rollback/redeploy образа `sha256:30edc1ed…` или `git revert`); схема/миграции не менялись — 68 миграций / 87 таблиц (read-only SQL подтверждён).
- **Deployment (релизный):** `f3b811d2-1c51-4c38-8306-90a9a8fa74c1` — `SUCCESS` (created `2026-12-29T10:21:37.936Z`,
  commit `06503ef80d3828ff44c94354c9df2193c96e482e`, builder `DOCKERFILE`, imageDigest
  `sha256:3fd90892591a1c10c9a4bcbd28f05faa4f9c3cada8ceb7016d4a017e2b579434`); pre-deploy migrate
  `Migrations applied` без новых миграций; app started `10:23:24Z`; `/ready` 200; заменён автоматическим redeploy
  `663b7f2f…` (`f3b811d2` → `REMOVED`).
- **Финальный deployment (post-release ops-check, read-only):** `663b7f2f-4e14-478a-bce5-4f88289b4b3d` — `SUCCESS`
  (created `2026-12-29T10:48:30.496Z`, commit `b164ed208771114e0b9f490d9699350d2886bff1` — docs `b164ed2`
  `docs: record T-039 production release`, imageDigest `sha256:3fd90892591a1c10c9a4bcbd28f05faa4f9c3cada8ceb7016d4a017e2b579434`
  — тот же образ, что у `f3b811d2…`); app started `10:49:52Z`; `/health` 200, `/ready` 200 (`database: ok`),
  `/health` `Accept: text/html` → `302 /health/nutrition`. Пересборку того же образа триггернуло изменение
  `apps/web/AGENTS.md` в docs-коммите `b164ed2` (watchPattern `apps/web/**`; чистые docs-коммиты вне watched-путей
  Railway пропускает). Rollback-доступность: `a42ff1cf…` (T-038, `812238b`, образ `sha256:30edc1ed…`) теперь тоже
  `REMOVED` — откат через Railway rollback/redeploy образа или `git revert`. Pre-existing шум: внешние RPC BSC/Ethereum,
  GeckoTerminal rate limit, deprecated `railway.json`.
- **Production smoke (read-only):** `/health` 200, `/ready` 200 (`database: ok`), `/health` с `Accept: text/html` →
  `302 /health/nutrition`; `/login` 200 → main JS `assets/index-CkXOel2G.js` (2 036 509 Б, SHA-256
  `653a2add52922b08f1ddbe97732e20da091e4a771832015142e3505255e3956f`), main CSS `assets/index-CRUF1Z6Y.css`
  (529 254 Б, SHA-256 `aed44ab4f595ac839ff54e9076c4c84e66f9f898d491973252fd0c82fcd895a9`), lazy CSS `signal-lab`
  `assets/index-CWwQive8.css` (403 553 Б, SHA-256 `f537c409e04878555e2d49fe03390611a4c4521c71e94200b01ab6a56cc2309b`;
  200 `immutable`, `sl-rail` 29, `sl-context` 0), `/theme.js` 200 `no-store` (4 889 Б, SHA-256
  `d96bf5d7e5bcdf99169ca3ef859d1703b530ffb015c17e7450ac5ed364e3b2fc`); все ассеты байт-в-байт с локальной сборкой.
  Main JS: `Tasks`=3, `Notes`=3, `Secrets`=1, `Files`=5; пути `/tasks`=5, `/notes`=5, `/secrets`=4, `/files`=4;
  вхождений `/workspace` и `/workspace/{tasks,notes,secrets,files}` = 0, остаётся только scope id `settings-workspace`;
  `theme.js` без `/workspace`, содержит `/tasks`, `/notes`, `/secrets`, `/files`, `/settings`, `/health`.
  Playwright production (msedge, read-only): `/login?nexter-design=signal-lab` → 200 `data-design=signal-lab`, форма входа,
  localStorage `signal-lab`, 0 pageErrors, failed requests 0 (кроме pre-existing favicon 404); `/login?nexter-design=signal` →
  200 `data-design=signal`, 0 pageErrors; invalid design → Signal fallback; deep links 14 базовых + `/notes`, `/secrets`,
  `/files`, `/workspace*` → SPA HTML 200 (авторизованный клиентский 404 для `/workspace*` проверен QA локально);
  неавторизованные `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/health/status` → 401 `AUTH_REQUIRED`;
  `/ui-config.js`/`/theme.js` 200 `no-store` без утечек.
- **Не проверялось на production:** авторизованный вход 2FA и клиентский UI новых разделов под логином (QA проверял e2e
  локально); полный `pg_restore` во временную БД (только round-trip + `--list`); полный Playwright 30 спеков
  (QA — 10 затронутых 22/22). Pre-existing production-шум: внешние RPC-ошибки BSC/Ethereum и deprecated `railway.json`
  warning — вне T-039.

## Открытые вопросы

Нет: владелец подтвердил вариант A и отмену редиректов (2026-12-29). Решения по заголовкам,
иконкам, поиску, baseline и тестам зафиксированы выше.
