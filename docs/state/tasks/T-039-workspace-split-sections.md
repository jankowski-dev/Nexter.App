# T-039 — Workspace → 4 самостоятельных раздела: Tasks, Notes, Secrets, Files

- **State:** in_review
- **Priority:** P1
- **Type:** feature (frontend IA)
- **Requester:** Owner
- **Owner (роль / agent id):** frontend-engineer (реализовано); QA: qa-reviewer — PASS AC1–AC11; docs: docs-curator
- **Session ID:** —
- **Depends on:** —
- **SLA / deadline:** 2026-12-30 (heartbeat каждые 10–15 мин)
- **Branch / worktree:** `feat/T-039-workspace-split-sections` @ `ad3b796` (7 коммитов `157ed5a..ad3b796`, база `main` `b11be3b`; не смержено/не задеплоено)
- **Created / Updated:** 2026-12-29
- **Review / Handoff:** `docs/state/handoffs/2026-12-29-T-039-review.md` (QA PASS); `docs/state/handoffs/2026-12-29-T-039.md`

## Цель

Убрать Workspace и его общую панель вкладок; вынести «Задачи / Заметки / Секреты / Файлы» в 4 самостоятельных
раздела верхнего уровня (`/tasks`, `/notes`, `/secrets`, `/files`) с пунктами **Tasks, Notes, Secrets, Files**
в первичной навигации. Старые `/workspace*` удалить **без редиректов** (существующий 404). Только фронтенд:
API/БД/контракты не меняются; вариант A подтверждён владельцем 2026-12-29.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`, роль `agents/roles/frontend-engineer.md`
- Spec: `docs/work/specs/2026-12-29-workspace-split-sections-design.md`
- План (выполнять по шагам): `docs/work/plans/2026-12-29-workspace-split-sections.md`
- Код: `apps/web/src/app/{navigation.ts,navigation.test.ts,router.tsx}`,
  `apps/web/src/features/workspace/*`, `apps/web/src/features/{tasks,notes,vault,files}/*`,
  `apps/web/src/components/nav-icon.tsx`, `apps/web/src/designs/screens.ts`,
  `apps/web/src/lib/ui-preferences.ts`, `apps/web/public/theme.js`,
  `apps/web/src/features/dashboard/signal-dashboard.tsx`,
  `apps/web/src/features/settings/ai-settings-page.tsx`,
  `apps/web/src/signal-mock.css`, `apps/web/src/designs/signal-lab/styles.css`
- E2E: `apps/e2e/tests/{phase5,phase11,signal-settings-workspace,themes,files,task-copy,signal-remaining,signal-p0-order-tasks,health,mobile}.spec.ts`
- Lint: `eslint.config.mjs`, `scripts/lint/boundaries-selftest.mjs`
- `apps/web/AGENTS.md`, `apps/e2e/AGENTS.md`, `docs/agent/PITFALLS.md`

## Scope (разрешённые пути)

- `apps/web/**`, `apps/e2e/**`
- `eslint.config.mjs` (только удаление 4 рёбер `workspace-page.tsx` из `FEATURE_CROSS_IMPORT_BASELINE`),
  `scripts/lint/boundaries-selftest.mjs` (только счётчик `featureCrossImports: 94 → 90` и подпись)
- Docs: `docs/state/{CURRENT.md,BOARD.md,tasks/T-039-*.md,handoffs/2026-12-29-T-039.md}`,
  `docs/journal/2026-12.md`, `docs/reference/ARCHITECTURE.md`, `apps/web/AGENTS.md`,
  `docs/runbooks/{railway.md,operations.md}`, `docs/agent/CONTEXT_MANIFEST.md`, статус spec/plan.
- **Не трогать:** `apps/api/**`, `packages/**`, `.env*`, production; категорию `features/workspace/`
  как каталог общих примитивов (кроме удаления `workspace-page.tsx`/`workspace-tabs*` и правок
  `workspace-header.tsx`/`workspace-toolbar.tsx`).

- **Docs impact (по `docs/DOCS_SYSTEM.md`):** `docs/state/CURRENT.md` (§3 навигация/scope/разделы, §5 baseline
  94→90 и тесты), `apps/web/AGENTS.md` (IA, scope), `docs/reference/ARCHITECTURE.md` (scope, §14 baseline),
  `docs/runbooks/railway.md` и `docs/runbooks/operations.md` (deep links), `docs/agent/CONTEXT_MANIFEST.md`
  (baseline 94→90), `docs/journal/2026-12.md`, статус spec/plan (после `done` — в `docs/archive/work/`).

## Non-goals

- Редиректы/алиасы/серверные 301 для `/workspace*` — нет (404 через существующий `RouteNotFound`).
- Изменения API/БД/миграций/контрактов; мобильный редизайн; новые фичи.
- Переименование `features/workspace/*`, `WorkspaceHeader`/`WorkspaceMenu`/`WorkspaceToolbar`, `ws-*` классов
  (кроме удаления мёртвых tab-правил) и scope-id `settings-workspace`.
- Ослабление acceptance-тестов/новые baseline-исключения; `FILE_SIZE_BASELINE` не меняется.

## Acceptance criteria

- [x] AC1: Навигация (Signal + Signal Lab rail, мобильная навигация Signal): Dashboard, Trading, Finance,
      Tasks, Notes, Secrets, Files, [Здоровье при `healthEnabled`], Settings; Workspace отсутствует.
- [x] AC2: `/tasks`, `/notes`, `/secrets`, `/files` — самостоятельные страницы с h1 «Задачи», «Заметки»,
      «Секреты», «Файлы»; нет панели вкладок (`role="tablist"`, `.fa-tabs.ws-tabs`, `[data-ws-tab]`,
      `[data-ws-count]`); функционал страниц сохранён.
- [x] AC3: `/workspace`, `/workspace/tasks`, `/workspace/notes`, `/workspace/secrets`, `/workspace/files`
      удалены без редиректов → «Страница не найдена» (существующий `RouteNotFound`).
- [x] AC4: `data-page-scope="settings-workspace"` для `/tasks|/notes|/secrets|/files` (включая pre-paint
      `theme.js`), и не для `/workspace*`.
- [x] AC5: Dashboard-ссылки «Все» ведут на `/tasks` и `/notes`; `Настройки → ИИ` — «в разделе «Заметки»»;
      пользовательской копии «Workspace»/«Поиск по рабочему пространству» нет.
- [x] AC6: `resolveDesignScreenId`: `/tasks`→`tasks`, `/notes`→`notes`, `/secrets`→`secrets`, `/files`→`files`;
      `/workspace*`→`null`.
- [x] AC7: Lint baseline: `FEATURE_CROSS_IMPORT_BASELINE` 94→90 (−4 ребра `workspace-page.tsx`), selftest 20/20
      PASS, `FILE_SIZE_BASELINE` без изменений; `lint` 0 errors / 0 warnings; `design:check` PASS.
- [x] AC8: Unit: обновлены `navigation.test.ts`, `ui-preferences.test.ts`; добавлены `screens.test.ts`,
      `workspace-header.test.tsx`, `workspace-toolbar.test.tsx`; удалён `workspace-tabs.test.ts`; все PASS.
- [x] AC9: E2E обновлены осознанно по списку плана (10 спеков): без ожиданий вкладок/counters, новые URL,
      404 для `/workspace*`, заголовки разделов, aria-label поиска, nav labels; покрытие не ослаблено.
- [x] AC10: Гейты: `format:check`, `lint`, `typecheck` (web+e2e), `test` web, `build` web,
      `docs:check && team:check`; дифф только `apps/web`, `apps/e2e`, lint-baseline, docs.
- [x] AC11: Визуально Signal и Signal Lab (light/dark, 1440×900, 1024×768): rail с 9 пунктами (8 без Health)
      не переполняется, активные индикаторы верны, консоль без ошибок.

## Проверки (verification commands)

```bash
npx pnpm@10.20.0 --filter @nexter/web exec vitest run \
  src/app/navigation.test.ts \
  src/designs/screens.test.ts \
  src/lib/ui-preferences.test.ts \
  src/features/workspace/workspace-header.test.tsx \
  src/features/workspace/workspace-toolbar.test.tsx
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check
# Playwright (одноразовая тестовая БД, NEXTER_TEST_DB=1, собранные web/api):
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test \
  tests/phase5.spec.ts tests/phase11.spec.ts tests/themes.spec.ts tests/files.spec.ts \
  tests/task-copy.spec.ts tests/signal-remaining.spec.ts tests/signal-p0-order-tasks.spec.ts \
  tests/signal-settings-workspace.spec.ts tests/health.spec.ts tests/mobile.spec.ts
```

## QA / ревью (2026-12-29)

- **Вердикт QA:** **PASS** по AC1–AC11 — `docs/state/handoffs/2026-12-29-T-039-review.md` (независимое ревью `qa-reviewer`).
- **Реализация:** ветка `feat/T-039-workspace-split-sections`, 7 коммитов `157ed5a..ad3b796`, 36 файлов (+247/−486);
  `apps/api`/`packages/**` не затронуты.
- **Фактические проверки:** `web test` 91 файл / 433 теста PASS; web/e2e typecheck PASS; `lint` PASS (eslint 0/0,
  boundaries selftest 20/20, baseline **90/14/1/69**, signal-only guard 862, design:check 2 дизайна);
  `format:check` PASS; web build PASS; 10 целевых Playwright-спеков 22/22 PASS на одноразовой БД
  `nexter_test_t039(_qa)` (`msedge`); визуально Signal/Signal Lab light/dark 1440×900/1024×768 — 9 пунктов с Health
  помещаются в rail, активные индикаторы/h1/404/pre-paint scope корректны, 0 ошибок.
- **Исправлено по ревью (Low, docs):** опечатка 8/7 → 9/8 пунктов в spec/плане/карточке.
- **Handoff:** `docs/state/handoffs/2026-12-29-T-039.md`.
- **Production:** T-039 НЕ задеплоен; production на T-038 (`b11be3b`, deployment `417a2d59…`). Предварительное
  одобрение владельца на деплой после завершения получено; deploy — отдельный этап после merge в `main`.

## Риски / заметки

- e2e-правки массовые точечные (10 файлов) — идти по списку плана Task 5, не «чинить» тесты удалением проверок.
- Signal Lab CSS — копия Signal: мёртвые tab-правила удалять синхронно в обоих файлах.
- Rail с 9 пунктами при `healthEnabled=true` (8 без Health) близок к порогу по высоте на 768px — проверено
  визуально/QA-спеком: помещается, переполнения нет.
- `theme.js` и `ui-preferences.ts` должны совпадать по списку путей scope.
- Деплой в production — только после QA PASS и отдельного одобрения владельца (вне scope исполнителя).

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                  |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-29 | ready       | analyst-architect | Создана вместе со spec + планом; вариант A владельца, старые `/workspace*` удаляются без редиректов                                                                                   |
| 2026-12-29 | in_progress | frontend-engineer | Реализовано 7 коммитами (`157ed5a..ad3b796`) в `feat/T-039-workspace-split-sections`, 36 файлов (+247/−486); проверки/визуальная проверка PASS                                        |
| 2026-12-29 | in_review   | frontend-engineer | Handoff подготовлен; передано на независимое QA-ревью                                                                                                                                 |
| 2026-12-29 | in_review   | qa-reviewer       | **QA PASS AC1–AC11** (`docs/state/handoffs/2026-12-29-T-039-review.md`); Low-замечание по 8/7 пунктам — исправлено в доках; ждёт обновления документации, merge и deploy (Lead)       |
| 2026-12-29 | in_review   | docs-curator      | Документация актуализирована (CURRENT, AGENTS, ARCHITECTURE, runbooks, журнал, spec/plan, handoff `docs/state/handoffs/2026-12-29-T-039.md`); T-039 не задеплоен, production на T-038 |
