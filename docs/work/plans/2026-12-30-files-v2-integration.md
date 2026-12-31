---
id: files-v2-integration-plan-2026-12-30
type: plan
title: 'Files V2 «Командная полка» (Signal Lab) — implementation plan'
status: done
completed: 2026-12-31
date: 2026-12-30
owner: analyst-architect
spec: docs/work/specs/2026-12-30-files-v2-integration-design.md
adr: [0118]
deployed: '2026-12-31: commit 8ad2230, deployment feb5231c-36f8-437f-a55c-d0e1b36647b3 @ 8ad22309831d49b8cc322fea109d29e83a756a0a, image sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f, bundle index-Cp_iI7zZ.js + index-CRUF1Z6Y.css + signal-lab index-DExjgb8B.js + index-AXuTf1p7.css, migration 0068_files_v2 (69 migrations / 88 tables)'
tags: [files, backend, frontend, signal-lab, design-platform, security, migration, quota]
---

# Files V2 «Командная полка» (Signal Lab) — Implementation Plan

> **Статус: `done` / `deployed`** (2026-12-31): Tasks 1–11 выполнены (backend, frontend,
> security review PASS после Low-fixes, QA PASS, документация, merge → backup → migrate 0068 →
> deploy → smoke). Production deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, commit
> `8ad2230`), миграция `0068_files_v2` применена (69 миграций / 88 таблиц), backup/restore-check/
> rollback/smoke PASS — детали в spec § «Релиз» и `docs/state/CURRENT.md` §2.
>
> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking. Исполнители: `backend-engineer` (Tasks 1–4) и
> `frontend-engineer` (Tasks 5–7) параллельно после Task 1; `platform-security` (Task 8);
> `docs-curator` (Task 9); `qa-reviewer` (Task 10); release — Lead/`platform-security` (Task 11).
> Frontend обязан использовать skills `pixel-perfect-ui` и `frontend-design` и сверяться с
> эталоном `Backups/design-preview/files-v2/shelf.html` (+ `shelf.css`, `shelf.js`,
> `shelf-icons.js`, `files-core.js`, `shots/shelf-*.png`); backend — `apps/api/AGENTS.md`,
> ADR 0118, правила миграций/аудита.

**Goal:** Интегрировать в продакшн утверждённый UI «Файлы» Concept B **только в Signal Lab**
(`designs/signal-lab`, screen id `files`), добавив в общий backend папки (вложенность ≤10),
корзину (файлы), избранное (файлы+папки), квоту/статистику, inline-просмотр и транзакционный
strict-аудит — без изменения Signal UI, старых контрактов и интеграций.

**Architecture:** Аддитивная миграция `0068_files_v2.sql` (`file_folders` + `files.folder_id/ favorite/deleted_at`); расширенные и новые Zod-контракты в `@nexter/contracts` (+ общий
классификатор видов/групп); NestJS-модуль `files` с `FileFoldersController`/`FilesFoldersService`
и расширенным `FilesController`/`FilesService` (квота под advisory-lock, soft-delete/restore/purge,
stats, inline-контент по MIME+extension allowlist); веб-клиент `lib/api/files.ts` + core-адаптер
`features/files/files-v2-data.ts`; UI в `designs/signal-lab/files/*` через `DesignModule.screens`
(ADR 0117), CSS — scoped-секция в `designs/signal-lab/styles.css`. Signal fallback — прежний
`FilesPage`.

**Tech Stack:** PostgreSQL 17 + Drizzle, NestJS 11 + Fastify, Zod 4, React 19 + Vite + TanStack
Router/Query, Vitest (unit/SSR), Playwright (`apps/e2e`, собранный `apps/web/dist` + API),
ESLint boundaries + self-test + `signal-only-guard`, `design:check`, Prettier.

**Spec:** `docs/work/specs/2026-12-30-files-v2-integration-design.md`
**ADR:** `docs/adr/0118-files-v2-folders-quota.md`
**Task card:** `docs/state/tasks/T-041-files-v2.md`
**Branch:** `feat/T-041-files-workspace` (создана Lead)
**Визуальный источник истины:** `Backups/design-preview/files-v2/{README.md,shelf.html,shelf.css, shelf.js,shelf-icons.js,files-core.js,files-data.js,files-actions.js,backend-map.md,shots/shelf-*.png}`
(gitignored, не коммитить).

## Global Constraints

- **Только Signal Lab для UI:** `designs/signal-lab/**` + core-адаптер; Signal
  (`designs/signal/**`, `features/files/files-page.tsx`, `file-groups.ts`, `signal*.css`,
  `designs/screens.ts`, `app/router.tsx`, `public/theme.js`) не менять. Новый CSS — только
  `html[data-design='signal-lab']…` в конце `designs/signal-lab/styles.css`; `pnpm design:check`
  обязателен. Пакет `designs/signal-lab/**` не импортирует `@/lib/api` и не вызывает `fetch`/XHR.
- **Контракты первыми (Task 1):** до параллельного старта backend/frontend зафиксировать Zod-
  схемы, классификатор, коды ошибок; после изменений `packages/contracts` — `pnpm build:packages`.
- **Обратная совместимость:** новые поля `fileSchema` — optional/default; `GET /files` без
  параметров — все активные файлы владельца; `GET /files/:id/content` без параметра — прежний
  `application/octet-stream` + `attachment`; `DELETE /files/:id` возвращает 200/пусто как раньше;
  `saveBlobToFiles`/`saveDataUrlToFiles` и интеграции не ломаются; `files.spec.ts` (Signal) не
  править без осознанной необходимости.
- **БД:** миграция `0068_files_v2.sql` только additive; гранты `nexter_app` на `file_folders`
  (CRUD) через `DO $$`-блок; существующие данные не переписываются; destructive — запрещены.
  Drizzle-схема — `packages/db/src/schema/files.ts`; сгенерировать `pnpm db:generate` (+
  `meta/0068_snapshot.json`, `_journal.json`), проверить SQL.
- **Безопасность/аудит:** owner scope везде; CSRF/Origin — глобальные guard'ы; все мутации
  (create/update/trash/restore/purge/empty/folder CRUD) — `db.transaction` + `audit.log(..., { executor: tx, strict: true })`; в аудит не пишется `data_url`; inline — строго allowlist
  MIME+расширение, канонический `Content-Type`, `nosniff`, `CSP default-src 'none'; sandbox`,
  `no-store`, `Cross-Origin-Resource-Policy: same-origin`; html/svg/xml/js/css → 415.
- **Квота/лимиты:** `FILES_QUOTA_BYTES` default 512 МиБ (1 МиБ–10 ГиБ); `totalBytes` включает
  корзину; лимит файла 10 МиБ не меняем; advisory xact lock `files_quota:<userId>` при загрузке;
  `413 FILES_QUOTA_EXCEEDED` с `details {usedBytes, quotaBytes, fileBytes}`.
- **Модель:** папки без корзины; удаление папки → прямые файлы/подпапки в корень (`ON DELETE SET NULL`), ответ `{movedFiles, movedFolders}`; корзина только файлы; избранное файлы+папки.
- **Файлы <600 строк** (`max-lines`); `FILE_SIZE_BASELINE`/`FEATURE_CROSS_IMPORT_BASELINE`/
  `API_INTERNAL_CROSS_IMPORT_BASELINE` не растут; `app/router.tsx` и `files-page.tsx` не трогаем.
  UI-копия русская, идентификаторы/комментарии английские; запрещённые `signal-only-guard` слова
  (`studio`, `ui2`, `data-ui`, …) не использовать. Не коммитить `Backups/`, скриншоты QA, секреты.
- **Definition of Done:** AC1–AC12 spec; unit/API-e2e/Playwright/визуальный QA; `format:check`,
  `lint` (eslint 0, boundaries 20/20, signal-only guard, design:check), `typecheck` (api/web/e2e),
  `test`, `build` web/api, `docs:index && docs:check && team:check`; ревью `platform-security` PASS;
  QA PASS; handoff/BOARD/journal/CURRENT/reference обновлены. Push/deploy — Lead/PS после QA.

## Параллелизм и порядок

```text
Stage A (serial, blocking):      Task 1 (contracts, BE)
Stage B (parallel):              Task 2 (DB/migration, BE)  ||  Task 5 (web api+adapter, FE)
                                 Task 6 (Signal Lab UI, FE) — можно начинать после Task 1+5 (типы),
                                 SSR-тесты на моках/чистых пропсах; интеграция — после Task 4
Stage C (serial внутри BE):      Task 3 (files API) → Task 4 (folders API + module wiring)
Stage D (parallel):              Task 7 (Playwright files-v2, FE — после Task 4) ||
                                 Task 8 (security review, PS — после Task 3+4) ||
                                 Task 9 (docs, DOC — после стабилизации кода/до релиза)
Stage E (serial):                Task 10 (QA review, QA) → Task 11 (release, Lead/PS)
```

- Backend-пути (`packages/contracts/src/files/**`, `packages/db/**`, `apps/api/**`,
  `apps/api/test/**`, `.env.example`) и frontend-пути (`apps/web/**`, `apps/e2e/**`) не
  пересекаются: после Task 1 они параллельны.
- Task 3 и Task 4 меняют общий `files.module.ts` — выполнять последовательно одному
  backend-engineer. Task 5/6/7 — одному frontend-engineer (или последовательно разными).
- Docs-curator не начинает правки `CURRENT.md`/`reference/*` до зелёных гейтов и ревью; AA уже
  создал spec/plan/ADR/карточку/BOARD.
- Один файл в единицу времени — один агент; коммиты Conventional Commits с `(T-041)`; push/merge/
  deploy — только Lead.

---

## File map

| Путь                                                                 | Действие      | Ответственность                                                                                                                                                                                   |
| -------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts/src/files/groups.ts`                             | Create        | `FILE_KINDS`, `FILE_GROUPS`, правила расширений/MIME, `fileKindOf`, `fileGroupOfKind`, `fileGroupOf`                                                                                              |
| `packages/contracts/src/files/groups.test.ts`                        | Create        | Unit: 10 видов/5 групп, приоритеты MIME/расширений, матрица примеров                                                                                                                              |
| `packages/contracts/src/files/files.ts`                              | Modify        | Расширение `fileSchema`, `fileListQuerySchema`, `fileCreateRequestSchema`, `fileUpdateRequestSchema`, stats/delete/content/trash-empty схемы, `booleanQuery`                                      |
| `packages/contracts/src/files/folders.ts`                            | Create        | Схемы папок (`fileFolderSchema`, create/update/delete-response, константы)                                                                                                                        |
| `packages/contracts/src/files/files.test.ts`                         | Create        | Unit: default-поля, booleanQuery `"false"`, update refine, stats/folders парсинг                                                                                                                  |
| `packages/contracts/src/index.ts`                                    | Modify        | Экспорт `./files/folders`, `./files/groups`                                                                                                                                                       |
| `packages/db/src/schema/files.ts`                                    | Modify        | `fileFolders` + колонки/индексы/CHECK `files`; типы `FileFolderRecord`                                                                                                                            |
| `packages/db/drizzle/0068_files_v2.sql`                              | Create        | Additive DDL + `GRANT ... file_folders TO nexter_app`                                                                                                                                             |
| `packages/db/drizzle/meta/0068_snapshot.json`, `_journal.json`       | Create/Modify | Сгенерированные drizzle-kit метаданные                                                                                                                                                            |
| `apps/api/src/shared/config/env.ts`                                  | Modify        | `FILES_QUOTA_BYTES` (1 МиБ–10 ГиБ, default 512 МиБ)                                                                                                                                               |
| `.env.example`                                                       | Modify        | `FILES_QUOTA_BYTES=536870912`                                                                                                                                                                     |
| `apps/api/src/modules/files/files-naming.ts`                         | Create        | Валидация/нормализация имён файлов/папок (чистые функции)                                                                                                                                         |
| `apps/api/src/modules/files/files-tree.ts`                           | Create        | Глубина/поддерево/цикл/проверка глубины при move (чистые функции)                                                                                                                                 |
| `apps/api/src/modules/files/files-inline.ts`                         | Create        | Allowlist MIME+расширение → канонический MIME; заголовки inline/attachment; 415                                                                                                                   |
| `apps/api/src/modules/files/files-sql.ts`                            | Create        | SQL-классификатор видов/групп (из правил contracts), CASE-сортировка `type`, escape `ilike`                                                                                                       |
| `apps/api/src/modules/files/files.service.ts`                        | Modify        | list/create/update/remove(soft/purge)/restore/emptyTrash/stats/content; tx+strict audit; quota                                                                                                    |
| `apps/api/src/modules/files/files.controller.ts`                     | Modify        | Маршруты files (stats/trash-empty до `:id`), inline disposition, PATCH/restore/empty                                                                                                              |
| `apps/api/src/modules/files/files-folders.service.ts`                | Create        | CRUD папок, move/cycle/depth/name checks, delete + moved counts, strict audit                                                                                                                     |
| `apps/api/src/modules/files/files-folders.controller.ts`             | Create        | `/api/v1/file-folders` маршруты                                                                                                                                                                   |
| `apps/api/src/modules/files/files.module.ts`                         | Modify        | Регистрация controller/service                                                                                                                                                                    |
| `apps/api/src/modules/files/files-naming.spec.ts`                    | Create        | Unit: имена/запрещённые символы/`.`,`..`/длина                                                                                                                                                    |
| `apps/api/src/modules/files/files-tree.spec.ts`                      | Create        | Unit: глубина/цикл/subtree/лимит 10                                                                                                                                                               |
| `apps/api/src/modules/files/files-inline.spec.ts`                    | Create        | Unit: allowlist (позитив/негатив), заголовки, 415                                                                                                                                                 |
| `apps/api/src/modules/files/files-sql.spec.ts`                       | Create        | Unit: SQL-условия/escape/sort type (или проверка через e2e)                                                                                                                                       |
| `apps/api/src/modules/files/files.service.spec.ts`                   | Modify        | Unit: decode (существующие), квота/порог/413, soft/purge/restore, дубль имени                                                                                                                     |
| `apps/api/src/modules/files/files-folders.service.spec.ts`           | Create        | Unit (mock db/tx): create/update/delete/cycle/depth/name/audit strict                                                                                                                             |
| `apps/api/test/files.e2e.spec.ts`                                    | Modify        | Существующий сценарий остаётся; при необходимости — новые поля/фильтр                                                                                                                             |
| `apps/api/test/files-v2.e2e.spec.ts`                                 | Create        | DB-backed e2e: папки, move/cycle/depth/dup, delete-to-root, upload/quota, update/trash/restore/purge/empty, favorites, stats, inline headers/415, owner scope; `truncate` включает `file_folders` |
| `apps/web/src/lib/api/core.ts`                                       | Modify        | `apiUploadJson` (XHR progress, CSRF, Zod, ApiError, 401)                                                                                                                                          |
| `apps/web/src/lib/api/files.ts`                                      | Modify        | Folders/stat/update/restore/purge/empty/upload/text-preview/content-url; `folderId?` в `save*ToFiles`                                                                                             |
| `apps/web/src/features/files/files-v2-data.ts`                       | Create        | Core-адаптер: query keys/хуки/мутации/invalidation; чистые хелперы для unit                                                                                                                       |
| `apps/web/src/features/files/files-v2-data.test.ts`                  | Create        | Unit: параметры запросов, инвалидация/пути URL, `mapUploadError` (при необходимости мок XHR)                                                                                                      |
| `apps/web/src/designs/signal-lab/files/files-model.ts`               | Create        | Вкладки/сортировки/дерево/пути/subtree/видимость/формат байт/плюрализация                                                                                                                         |
| `apps/web/src/designs/signal-lab/files/files-model.test.ts`          | Create        | Unit: дерево/пути/subtree/сортировка/формат/дубль имени                                                                                                                                           |
| `apps/web/src/designs/signal-lab/files/files-icons.tsx`              | Create        | GlassFolder (closed/open), FlatFile (10 типов), линейные UI-иконки                                                                                                                                |
| `apps/web/src/designs/signal-lab/files/files-icons.test.tsx`         | Create        | SSR/unit: `data-style`, viewBox, палитра/подписи, уникальные `useId` id, flat без градиентов/фильтров                                                                                             |
| `apps/web/src/designs/signal-lab/files/files-ui.tsx`                 | Create        | Header/tabs/toolbar/grid/tiles/selection bar/empty/uploads/toast (презентационные, SSR)                                                                                                           |
| `apps/web/src/designs/signal-lab/files/files-ui.test.tsx`            | Create        | SSR: 8 вкладок, одна «Новая папка», плитки без чекбоксов/«…»/звёзд, бар 1/N, aria                                                                                                                 |
| `apps/web/src/designs/signal-lab/files/files-menu.tsx`               | Create        | Контекстные/фоновое меню, `resolveMenuPosition`, клавиатура                                                                                                                                       |
| `apps/web/src/designs/signal-lab/files/files-menu.test.ts(x)`        | Create        | Unit клампа/позиции + SSR ролей                                                                                                                                                                   |
| `apps/web/src/designs/signal-lab/files/files-modals.tsx`             | Create        | Prompt/Confirm/MoveDialog (дерево, исключения)                                                                                                                                                    |
| `apps/web/src/designs/signal-lab/files/files-modals.test.tsx`        | Create        | SSR/unit: валидация, aria, disabled текущей/поддерева                                                                                                                                             |
| `apps/web/src/designs/signal-lab/files/files-lightbox.tsx`           | Create        | Lightbox + QuickPreview (text/json/audio/video)                                                                                                                                                   |
| `apps/web/src/designs/signal-lab/files/files-lightbox.test.tsx`      | Create        | Unit навигации/индексов + SSR                                                                                                                                                                     |
| `apps/web/src/designs/signal-lab/files/files-screen.tsx`             | Create        | `SignalLabFilesScreen`: состояние, данные, DnD, загрузка, действия, клавиатура                                                                                                                    |
| `apps/web/src/designs/signal-lab/files/files-screen.test.tsx`        | Create        | Тесты чистых helpers экрана (если вынести в `files-state.ts`), SSR wrapper при возможности                                                                                                        |
| `apps/web/src/designs/signal-lab/index.tsx`                          | Modify        | `screens.files = SignalLabFilesScreen`                                                                                                                                                            |
| `apps/web/src/designs/signal-lab/styles.css`                         | Modify        | Секция `T-041 Files V2` (scoped, light/dark, 1920/1440)                                                                                                                                           |
| `apps/web/src/designs/signal-lab/README.md`                          | Modify        | Описание Files V2 и откат (после реализации)                                                                                                                                                      |
| `apps/e2e/tests/files-v2.spec.ts`                                    | Create        | Playwright: Signal Lab Files (UI/действия/сценарии)                                                                                                                                               |
| `apps/e2e/tests/files-v2-fallback.spec.ts` (+ `files-v2-helpers.ts`) | Create        | Signal fallback/старый UI, переключение дизайна, key flows/скриншоты/overflow/console                                                                                                             |
| `apps/e2e/tests/files.spec.ts`                                       | Не менять     | Signal-регрессия (ожидания не ослаблять)                                                                                                                                                          |

Документация (Task 9): `docs/state/CURRENT.md`, `apps/api/AGENTS.md`, `apps/web/AGENTS.md`,
`docs/reference/{DATA_MODEL,API,SECURITY,OPERATIONS}.md`, `docs/agent/{PITFALLS,CONTEXT_MANIFEST}.md`,
`packages/{db,contracts}/README.md`, `docs/journal/2026-12.md`, `docs/runbooks/{operations,railway,restore}.md`
(env/миграция/бэкап), статусы spec/plan/ADR, карточка, BOARD, handoff.
**Не трогать:** `apps/web/src/features/files/files-page.tsx`, `file-groups.ts`,
`apps/web/src/designs/signal/**`, `apps/web/src/signal*.css`, `apps/web/src/app/router.tsx`,
`apps/web/src/designs/screens.ts`, `apps/web/public/theme.js`, `Backups/**`.

---

### Task 1 (backend-engineer, blocking): Контракты `@nexter/contracts` + классификатор

**Files:** Create `packages/contracts/src/files/{groups.ts,groups.test.ts,folders.ts,files.test.ts}`;
Modify `packages/contracts/src/files/files.ts`, `packages/contracts/src/index.ts`.

**Interfaces (Produces, фиксируется до параллельной работы):**

```ts
// groups.ts
export const FILE_KINDS = [
  'pdf',
  'doc',
  'sheet',
  'text',
  'json',
  'image',
  'audio',
  'video',
  'archive',
  'other',
] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const FILE_GROUPS = ['documents', 'images', 'media', 'archives', 'other'] as const;
export type FileGroup = (typeof FILE_GROUPS)[number];
export const FILE_KIND_EXTENSIONS: Record<Exclude<FileKind, 'other'>, readonly string[]>;
export const FILE_KIND_MIME_PREFIXES: Partial<Record<FileKind, readonly string[]>>;
export function fileKindOf(file: { name: string; mimeType: string }): FileKind;
export function fileGroupOfKind(kind: FileKind): FileGroup;
export function fileGroupOf(file: { name: string; mimeType: string }): FileGroup;

// files.ts (дополнения)
export const booleanQuerySchema = z.enum(['true', 'false']).transform((v) => v === 'true');
// fileSchema += folderId (uuid|null, optional/default null), favorite (bool, optional/default false),
//              deletedAt (iso datetime|null, optional/default null)
// fileListQuery: search?, sort ('updated'|'created'|'name'|'size'|'type', default 'updated'),
//   direction, limit 1..200 default 200, folderId? (uuid|'root'), favorite?, trashed?,
//   group? ('documents'|'images'|'media'|'archives'|'other')
// fileCreateRequest += folderId?: uuid|null
export const fileUpdateRequestSchema; // name? / folderId? / favorite? (>=1)
export const fileDeleteQuerySchema; // purge?: booleanQuerySchema
export const fileContentQuerySchema; // disposition: 'inline'|'attachment' default 'attachment'
export const fileStatsQuerySchema; // folderId?: uuid|'root'
export const fileStatsSchema; // filesCount, foldersCount, favoritesCount, trashCount,
// totalBytes, quotaBytes, byGroup (5 groups: count+bytes),
// folderObjectsCount?
export const fileTrashEmptyResponseSchema; // { purgedCount, freedBytes }
// folders.ts
export const FILE_FOLDER_NAME_MAX = 120;
export const FILE_FOLDER_MAX_DEPTH = 10;
export const fileFolderSchema; // id, name, parentId (uuid|null), favorite, createdAt, updatedAt
export const fileFoldersResponseSchema; // { data: FileFolder[] }
export const fileFolderCreateRequestSchema; // { name: 1..120 trimmed, parentId?: uuid|null }
export const fileFolderUpdateRequestSchema; // { name?, parentId?, favorite? } refine >=1
export const fileFolderDeleteResponseSchema; // { movedFiles, movedFolders }
```

- [x] **Step 1: Падающие тесты.** `groups.test.ts`: примеры из прототипа `kindFromName` (`report.pdf`→pdf,
      `photo.jpg`→image, `voice.ogg`→audio, `clip.mp4`→video, `backup.zip`→archive, `a.json`→json,
      `table.xlsx`/`list.csv`→sheet, `doc.docx`→doc, `readme.md`→text, `bin`→other); группы:
      pdf/doc/sheet/text/json→documents, image→images, audio/video→media, archive→archives, other→other.
      `files.test.ts`: `fileSchema.parse` без новых полей даёт `folderId:null, favorite:false, deletedAt:null`; `fileListQuerySchema.parse({})` — прежние дефолты; `?favorite=false` парсится
      как `false`; `fileUpdateRequestSchema` пустой объект → ошибка; stats/folders схемы валидируют
      пример; `fileFolderDeleteResponseSchema`.
- [x] **Step 2: Убедиться, что тесты падают:**
      `npx pnpm@10.20.0 --filter @nexter/contracts test` (или `exec vitest run src/files`).
- [x] **Step 3: Реализовать `groups.ts`, `folders.ts`, дополнить `files.ts`, экспорт в `index.ts`.**
      Правила классификации — как в `Backups/design-preview/files-v2/files-core.js` `kindFromName` (порядок проверок:
      pdf → image → audio → video → archive → json → sheet → doc → text → other; MIME имеет приоритет,
      расширение — fallback; `svg` относится к `image`, но inline-allowlist его запрещает). Для SQL
      экспортировать наборы расширений/MIME-префиксов (без дублирования строк в API-хелпере).
- [x] **Step 4: Собрать и проверить:** `npx pnpm@10.20.0 --filter @nexter/contracts test`,
      `npx pnpm@10.20.0 --filter @nexter/contracts typecheck`,
      `npx pnpm@10.20.0 --filter @nexter/contracts build`.
      Commit: `feat(contracts): add Files V2 folder, stats, quota and inline schemas (T-041)`.

---

### Task 2 (backend-engineer, parallel после Task 1): БД — схема + миграция `0068_files_v2.sql`

**Files:** Modify `packages/db/src/schema/files.ts`; Create `packages/db/drizzle/0068_files_v2.sql`,
`packages/db/drizzle/meta/0068_snapshot.json`; Modify `packages/db/drizzle/meta/_journal.json`.

- [x] **Step 1: Схема.** В `packages/db/src/schema/files.ts`:
  - `fileFolders = pgTable('file_folders', { id, userId → users cascade, name, parentId:
uuid('parent_id').references((): AnyPgColumn => fileFolders.id, { onDelete: 'set null' }),
favorite: boolean default false, createdAt, updatedAt }, ...)` с
    `index('file_folders_user_parent_idx').on(userId, parentId)`,
    `uniqueIndex('file_folders_unique_name').on(userId, parentId, sql\`lower(${name})\`).nullsNotDistinct()`(если builder недоступен — raw SQL после генерации, но индекс обязателен в миграции),`check('file_folders_name_len', sql\`char_length(${name}) between 1 and 120\`)`,
`check('file_folders_not_self_parent', sql\`${parentId} is null or ${parentId} <> ${id}\`)`.
  - `files` += `folderId: uuid('folder_id').references(() => fileFolders.id, { onDelete: 'set null' })`,
    `favorite: boolean('favorite').notNull().default(false)`,
    `deletedAt: timestamp('deleted_at', { withTimezone: true })`;
    индексы `files_user_folder_updated_idx (userId, folderId, updatedAt)`,
    `files_user_deleted_idx (userId, deletedAt)`. Экспорт `FileFolderRecord`.
  - Для self-FK может понадобиться импорт `type AnyPgColumn` из `drizzle-orm/pg-core`.
- [x] **Step 2: Генерация.** `npx pnpm@10.20.0 db:generate` (предварительно `--filter @nexter/config build`). Проверить, что создан `0068_files_v2.sql`, снапшот и запись в `_journal.json` (idx 68).
- [x] **Step 3: Гранты и просмотр SQL.** Дописать в конец `0068_files_v2.sql` (через
      `--> statement-breakpoint`):
  ```sql
  DO $$
  BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "file_folders" TO nexter_app;
    END IF;
  END $$;
  ```
  Проверить, что SQL только additive (`CREATE TABLE`, `ALTER TABLE ... ADD COLUMN`, `CREATE INDEX/UNIQUE INDEX`, `ADD CONSTRAINT ... CHECK`), без `DROP`/переписывания данных.
  `file_folders` не входит в revoke-список `provision-app-role.mjs` (DELETE разрешён — папка
  удаляется физически); новые колонки `files` покрыты существующими грантами.
- [x] **Step 4: Проверки:** `npx pnpm@10.20.0 --filter @nexter/db typecheck`; при наличии локальной
      тестовой БД — `pnpm db:migrate` на ней и проверка `\d file_folders`/`\d files`; повторный
      `db:generate` не создаёт лишних миграций (`No schema changes`).
      Commit: `feat(db): add file folders, favorites, trash columns for Files V2 (T-041)`.

---

### Task 3 (backend-engineer, после Task 1+2): Files API — list/create/update/trash/restore/purge/empty/stats/inline/quota

**Files:** Create `apps/api/src/modules/files/{files-naming.ts,files-tree.ts,files-inline.ts, files-sql.ts,files-naming.spec.ts,files-tree.spec.ts,files-inline.spec.ts,files-sql.spec.ts}`;
Modify `files.service.ts`, `files.controller.ts`, `files.service.spec.ts`,
`apps/api/src/shared/config/env.ts`, `.env.example`.

**Interfaces/поведение (см. spec § API):**

- `envSchema.FILES_QUOTA_BYTES` (int 1 МиБ–10 ГиБ, default 536 870 912); `.env.example`.
- `FilesService`: `list(userId, query)`, `create(userId, input, meta)`, `update(userId, id, input, meta)`, `remove(userId, id, opts: { purge?: boolean }, meta)`, `restore(userId, id, meta)`,
  `emptyTrash(userId, meta)`, `stats(userId, query)`, `content(userId, id, disposition)`.
- `FilesController` route order: `GET stats` → `GET ''` → `POST ''` → `POST 'trash/empty'` →
  `PATCH ':id'` → `POST ':id/restore'` → `GET ':id/content'` → `DELETE ':id'` (статические до `:id`).
- Inline-хелпер `resolveInlineContent(name, mimeType): { mimeType: string } | null` (allowlist из
  spec §Security), `applyContentHeaders(reply, { name, inlineMime })`; attachment-ветка — прежние
  заголовки без изменений; 415 `FILE_INLINE_FORBIDDEN`.
- SQL-хелперы: `kindSql`/`groupSqlCondition(group)` из констант `@nexter/contracts`,
  `sortExpression(sort)`, `escapeIlike(search)`; `sort=type` — CASE по порядку видов
  (`pdf,doc,sheet,text,json,image,audio,video,archive,other`) + tie-break lower(name).
- Имена: `normalizeFileName(raw, max=255)` / `normalizeFolderName(raw, max=120)` возвращают
  `{ ok: true, name }` или `{ ok: false, code: 'FILE_NAME_REQUIRED' | 'FILE_NAME_INVALID' | ... }`;
  trim + collapse whitespace + strip control chars; запрет `.`/`..` и `\ / : * ? " < > |`.
- Квота: в `create` транзакция: `select pg_advisory_xact_lock(hashtext(${'files_quota:' + userId}))`;
  `SUM(size_bytes)` по всем файлам (вкл. корзину); `used + buffer.length > env.FILES_QUOTA_BYTES`
  → `PayloadTooLargeException({ code: 'FILES_QUOTA_EXCEEDED', message: 'Недостаточно места: занято X из Y', details: { usedBytes, quotaBytes, fileBytes } })`; insert + `audit.log('file.created', { executor: tx, strict: true })`.
- Авто-суффикс имени при upload в целевую папку (активные файлы): `stem (2).ext`, …; при rename
  конфликт → `409 FILE_NAME_TAKEN`. `folderId` в `create`/`update` — проверка владельца
  (`FOLDER_NOT_FOUND` 404); `update` для файла в корзине → `409 FILE_TRASHED`.
- `remove`: без `purge` — soft (`deleted_at=now()`, идемпотентно; audit `file.trashed` при
  изменении); `purge=true` — только если `deleted_at IS NOT NULL` иначе `409 FILE_NOT_TRASHED`,
  hard delete + `file.purged`. `restore` — снять `deleted_at` (идемпотентно; audit при изменении),
  вернуть `FileItem`. `emptyTrash` — `DELETE ... WHERE deleted_at IS NOT NULL RETURNING size_bytes`,
  audit `file.trash_emptied` `{ count, bytes, ids }`, ответ `{ purgedCount, freedBytes }`.
- `stats`: SQL агрегаты (`count(*) filter (...)`/`sum`), `byGroup` по 5 группам активных,
  `favoritesCount` = активные избранные файлы + избранные папки, `folderObjectsCount` при
  `folderId` (папки с `parent_id IS NULL`/=id + активные файлы с `folder_id IS NULL`/=id);
  `totalBytes` — SUM всех файлов пользователя; `quotaBytes = env.FILES_QUOTA_BYTES`.
- `toFile` добавляет `folderId/favorite/deletedAt`; `sourceKind` как раньше.

- [x] **Step 1: Падающие unit-тесты** (`files-naming.spec.ts`, `files-tree.spec.ts`,
      `files-inline.spec.ts`, `files-sql.spec.ts`, расширить `files.service.spec.ts`):
  - имена: пробелы/control/`..`/`a/b`/`a:b` → ошибки; допустимое `Отчёт 2026.pdf` → trim;
    > 255/120 отклоняется; суффикс ` (2)`, ` (3)` для дублей;
  - inline: allowlist позитив (pdf, png, jpeg, webp, gif, avif, bmp, mp3, m4a, ogg, wav, weba,
    aac, flac, mp4, webm, ogv, txt, md, log, json, csv) и негатив (html, htm, svg, xml, js, css,
    exe, несовпадение mime/расширения); заголовки inline (`Content-Type` канонический,
    `Content-Disposition` inline + filename*, `nosniff`, `no-store`, `CSP default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`); attachment-ветка прежняя;
  - SQL: `escapeIlike` экранирует `% _ \`; `sort=type` CASE содержит порядок видов;
  - сервис (mock `db.transaction`/`audit`): `create` бросает 413 c `details` при `used + size > quota`, вызывает advisory lock, пишет audit `{executor: tx, strict: true}`; `remove` soft vs
    purge (409 `FILE_NOT_TRASHED`); `restore`; `emptyTrash`; `update` favorite/move/rename;
    `list` без параметров фильтрует `deleted_at IS NULL`; `stats` маппит агрегаты.
- [x] **Step 2: Убедиться, что тесты падают:** `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/files` (модули/функции ещё не реализованы).
- [x] **Step 3: Реализовать хелперы и сервис/контроллер** (см. Interfaces). Не логировать
      `data_url`; ошибки — существующий формат; `ParseUUIDPipe` на `:id`.
- [x] **Step 4: Проверки:** `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/files`, `npx pnpm@10.20.0 --filter @nexter/api typecheck`.
      Commit: `feat(api): add Files V2 folders-ready service, quota, trash and inline content (T-041)`.

---

### Task 4 (backend-engineer, после Task 3): Folders API + module wiring + DB-backed e2e

**Files:** Create `apps/api/src/modules/files/{files-folders.service.ts,files-folders.controller.ts, files-folders.service.spec.ts}`; Modify `files.module.ts`, `apps/api/test/files.e2e.spec.ts`
(при необходимости), Create `apps/api/test/files-v2.e2e.spec.ts`.

**Interfaces:**

- `FilesFoldersService`: `list(userId)`, `create(userId, input, meta)`, `update(userId, id, input, meta)`, `remove(userId, id, meta)`; errors per spec (`FOLDER_NOT_FOUND`, `FOLDER_NAME_REQUIRED`,
  `FOLDER_NAME_INVALID`, `FOLDER_NAME_TAKEN`, `FOLDER_CYCLE`, `FOLDER_DEPTH_EXCEEDED`);
  `remove` возвращает `{ movedFiles, movedFolders }` (counts до удаления: files с `folder_id=id`,
  folders с `parent_id=id`; FK `SET NULL` переносит в корень).
- `FileFoldersController` `@Controller('file-folders')`: `GET`, `POST`, `PATCH :id`, `DELETE :id`.
- Depth/cycle helpers в `files-tree.ts` (Task 3): `computeDepth(folders, parentId)`,
  `subtreeIds(folders, id)`, `maxRelativeDepth(folders, id)`, `canMoveFolder(...)`.
- Update: name/favorite/parentId; смена parent — проверка self/цикл (`target` в поддереве
  перемещаемой папки) и глубины: `depth(newParent) + 1 + maxRelativeDepth(subtree) ≤ 10`.
  Уникальность имени среди соседей (case-insensitive) с исключением самой папки.
- Все мутации в `db.transaction` + strict audit (`folder.created/updated/deleted`);
  `entityType: 'file_folder'`, `before/after` — метаданные.
- `files.module.ts`: controllers `[FilesController, FileFoldersController]`, providers
  `[FilesService, FilesFoldersService]`.
- Unit-тесты `files-folders.service.spec.ts` (mock db/tx): create root/nested, dup name → 409,
  parent not found/foreign → 404, depth 11 → 409, self/parent-cycle → 409, update favorite/rename,
  remove counts + audit strict.
- DB-backed e2e `files-v2.e2e.spec.ts` (как `files.e2e.spec.ts`: `describe.runIf(canRun)`,
  `truncate ... file_folders ... cascade` — добавить `file_folders` в truncate; проверка
  `assertDisposableTestDatabase` при наличии helper): сценарии:
  1. folder CRUD + вложенность + duplicate 409 + depth/cycle 409 + foreign folder 404 (owner scope);
  2. rename/move/favorite file (`PATCH /files/:id`), duplicate name 409, move to folder, list
     `folderId=root|uuid`, `group`, `favorite=true`, `sort=name|size|type&direction=asc`;
  3. upload `folderId`, auto-suffix duplicate name, quota: временно задать маленькую квоту? —
     env парсится при импорте AppModule; для e2e либо отдельный маленький `FILES_QUOTA_BYTES` в
     окружении запуска (если квота 512 МиБ — проверять `stats.quotaBytes`), либо unit-тест
     порога; e2e проверяет `stats.quotaBytes === env` и `totalBytes`/`filesCount`/`trashCount`/
     `byGroup`/`folderObjectsCount` после операций;
  4. `DELETE /files/:id` soft → не в списке, в `trashed=true`; `restore` → снова в списке;
     `DELETE ?purge=true` на активном → 409; после trash → удалён, `totalBytes` уменьшился;
     `POST /files/trash/empty` → `{purgedCount, freedBytes}`;
  5. inline: pdf/png/txt/json/audio/video → 200 c каноническим `Content-Type` и заголовками;
     html/svg/js/xml → 415 `FILE_INLINE_FORBIDDEN`; без параметра — `application/octet-stream` +
     `attachment` (существующий тест);
  6. delete folder с файлами/подпапками → файлы и прямые подпапки в корне, глубокие остаются
     внутри подпапок, `movedFiles/movedFolders`, данные целы;
  7. audit: проверить записи `file.created/updated/trashed/restored/purged/folder.*` в `audit_log`
     (strict-транзакции; можно выбрать по action).
- [x] **Step 1: Написать unit/e2e тесты (падающие).**
- [x] **Step 2:** Реализовать сервис/контроллер/модуль. **Step 3:** Проверки:
      `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/files`,
      `npx pnpm@10.20.0 --filter @nexter/api test` (без `NEXTER_TEST_DB=1` e2e пропускаются),
      на тестовой БД: `NEXTER_TEST_DB=1 DATABASE_URL=... SETUP_TOKEN=... AUTH_ENCRYPTION_KEY=... npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/files.e2e.spec.ts test/files-v2.e2e.spec.ts`,
      `npx pnpm@10.20.0 --filter @nexter/api typecheck`, `npx pnpm@10.20.0 --filter @nexter/api build`.
      Commit: `feat(api): add file folders API and Files V2 e2e coverage (T-041)`.

---

### Task 5 (frontend-engineer, parallel после Task 1): Web API-клиент + core-адаптер данных

**Files:** Modify `apps/web/src/lib/api/core.ts`, `apps/web/src/lib/api/files.ts`; Create
`apps/web/src/features/files/files-v2-data.ts`, `files-v2-data.test.ts`.

**Interfaces:**

- `core.ts`: `apiUploadJson<T>(path, body, { schema?, onProgress?(loaded,total), signal? }): Promise<T>` — XHR POST JSON, `x-credentials` cookies, `x-csrf-token` из cookie `nexter_csrf`,
  `Accept: application/json`, `Content-Type: application/json`; `upload.onprogress`; разбор
  `errorEnvelopeSchema` → `ApiError` (401 `AUTH_REQUIRED` → `notifyUnauthorized()`); сеть →
  `ApiError('NETWORK_ERROR', 'Нет соединения с сервером')`; core остаётся без локальных импортов.
- `lib/api/files.ts` (все функции типизированы, без `any`):
  - существующие `fetchFiles`, `createFile`, `deleteFile`, `downloadFile`, `saveBlobToFiles`,
    `saveDataUrlToFiles` (+ опциональный `folderId?: string | null` в `save*ToFiles`);
  - новые: `fetchFileFolders()`, `createFileFolder(body)`, `updateFileFolder(id, body)`,
    `deleteFileFolder(id)` → `fileFolderDeleteResponseSchema`; `fetchFileStats(params?: { folderId?: string | null })` (маппинг root/null → `'root'`); `updateFile(id, body)`, `restoreFile(id)`,
    `purgeFile(id)` (`DELETE /files/:id?purge=true`), `emptyFileTrash()`,
    `uploadFileWithProgress(body, { onProgress, signal })` → `apiUploadJson('/api/v1/files', body, { schema: fileSchema, ... })`; `fetchFileInlineText(id)` (fetch inline, `response.text()`,
    ApiError при !ok, лимит проверяется UI по `sizeBytes`); `fileContentUrl(id, { inline: true })`.
  - `saveBlobToFiles` по-прежнему шлёт `mimeType: input.mimeType || 'application/octet-stream'`.
- `files-v2-data.ts` (без JSX; импортирует `@/lib/api` и `@tanstack/react-query`):
  - `filesV2Keys = { all: ['files-v2'] as const, folders: () => [...], stats: (folderId: string | null) => [...], list: (params: FileListQuery) => [...] }`;
  - `useFilesV2Folders()`, `useFilesV2Stats(folderId: string | null)`, `useFilesV2Files(params: FileListQuery)` (query key стабилен; `placeholderData` не обязателен, но переключатель вкладок
    не должен мигать пустым состоянием при `isFetching` — допускается `keepPreviousData`);
  - `useFilesV2Mutations()` → мутации: `createFolder`, `updateFolder`, `deleteFolder`,
    `updateFile`, `trashFile`, `restoreFile`, `purgeFile`, `emptyTrash`; каждая инвалидирует
    `['files-v2']` и `['files']`;
  - `uploadFile(input: { file: File; folderId: string | null; onProgress })` — чтение data URL
    (`FileReader`), вызов `uploadFileWithProgress`, возврат `FileItem` (не хук, чтобы вызывать
    последовательно из `files-screen`); `useFilesV2UploadQueue()` или чистая функция очереди —
    на усмотрение, но контракт `uploadFile` зафиксирован;
  - чистые хелперы для unit: `toFilesListQuery(state)`, `mapUploadError(error): string`,
    `mapInlineError(error): string`.
- [x] **Шаг 1: падающие unit-тесты** (`files-v2-data.test.ts`): маппинг `folderId` root/null,
      `tab/group/favorite/trashed` → query; `mapUploadError` для `FILES_QUOTA_EXCEEDED` (использует
      `details.usedBytes/quotaBytes` или сообщение), `FILE_TOO_LARGE`, `NETWORK_ERROR`, fallback;
      `queryString` не включает undefined; `apiUploadJson` можно проверить с fake XHR (если тестовая
      среда позволяет) — иначе проверить чистые части и покрыть XHR Playwright-загрузкой.
- [x] **Шаг 2:** реализовать. **Шаг 3:** `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/files/files-v2-data.test.ts src/lib/api/boundaries.test.ts`,
      `npx pnpm@10.20.0 --filter @nexter/web typecheck`.
      Commit: `feat(web): add Files V2 API client and core data adapter (T-041)`.

---

### Task 6 (frontend-engineer, после Task 1+5; интеграция после Task 4): UI Signal Lab Files V2

**Files:** Create `apps/web/src/designs/signal-lab/files/{files-model.ts,files-icons.tsx, files-ui.tsx,files-menu.tsx,files-modals.tsx,files-lightbox.tsx,files-screen.tsx,*.test.ts(x)}`;
Modify `apps/web/src/designs/signal-lab/index.tsx`, `styles.css`, `README.md` (README — после
реализации/по согласованию с docs-curator).

**Порядок внутри задачи (test-first для чистых частей):**

1. **`files-model.ts` + тесты:** типы `FilesV2TabId = 'all'|'documents'|'images'|'media'| 'archives'|'other'|'favorites'|'trash'`, `FilesV2Sort = 'updated'|'name'|'size'|'type'`;
   `FILES_V2_TABS` (8 вкладок с label/icon/kind: `all`,`documents`,`images`,`media` «Аудио и
   видео»,`archives`,`other`,`favorites`,`trash`); `SORT_OPTIONS` (По изменению/По имени/По
   размеру/По типу); `buildFolderTree(folders)`, `foldersInParent`, `folderPath(folders, id)`,
   `subtreeFolderIds`, `folderBreadcrumbs`, `visibleFolders({folders, files, folderId, tab, query})`,
   `visibleFiles` (клиентская сортировка/фильтр только для уже полученного сервером списка),
   `fileDraftName`/`nextDuplicateName`; `formatStorageBytes` (Б/КБ/МБ/ГБ, запятая, NBSP, как
   `formatBytes` прототипа), `pluralRuObjects`; `sortFolders` (по имени `localeCompare('ru', {numeric:true})`). Тесты: дерево/пути/поддерево, скрытие подпапок в смарт-вкладках, формат
   `2,84 ГБ`, плюрализация `42 файла · 14 папок`.
2. **`files-icons.tsx` + SSR-тесты:** портировать `shelf-icons.js`:
   - `GlassFolderIcon({ open, size, className })`: SVG `viewBox="0 0 96 96"`, `data-style= "vb-glass-ref-v3"`, `data-family="purple"`, `data-variant={open?'open':'closed'}`; палитра
     `#9283ff → #7c6bf2 → #6655e4` (opacity .78–.9), силуэт 84×82, язычок ~9% высоты/38% ширины,
     радиусы 5.5/4.5, карман ≥55% высоты, лист 80%, тень `feDropShadow` ≤3.5, без внешнего
     stroke/glow; открытая — 2 листа, без веера; все `id` градиентов уникальны через `useId()`.
   - `FlatFileIcon({ kind, size })`: 10 типов из `FILES` (`shelf-icons.js`): pdf `#e11d2e` PDF,
     doc `#0077c8` DOC, sheet `#00b87a` XLSX, text `#877d6b` TXT, json `#0097a9` JSON, image
     `#7c3aed` IMAGE, audio `#d81b60` AUDIO, video `#4f46e5` VIDEO, archive `#f45a00` ZIP, other
     `#516079` FILE; `data-style="vb-flat-v1"`, `data-family`, срезанный угол, белый глиф+подпись;
     **без** `<linearGradient>/<radialGradient>/<filter>/<feDropShadow>/opacity`.
   - `FilesLineIcon({ name, size })`: линейные UI-иконки для шапки/меню/бара (search, folderPlus,
     upload, sort/arrows, chevronDown/Right/Left, star, trash, restore, download, move, pencil, x,
     info, hardDrive, external, folderOpen, fileText, image, music, archive, file, check).
     Можно использовать существующие `@/components/ui/icons`/`workspace/signal-icons`, если
     набор покрывает; иначе локальные SVG.
   - Тесты: наличие `data-style`/`viewBox`/`data-family`, 10 цветов/подписей, отсутствие
     градиентов/`filter=`/`opacity` в flat, два инстанса GlassFolder имеют разные id градиентов,
     нет `<text>`? (подпись в flat — `<text>` допустима как в прототипе, проверить по
     `shelf-icons.js`).
3. **`files-ui.tsx` + SSR-тесты:** `FilesV2Header` (h1 «Файлы», `data-testid="header-stats"`,
   поиск `aria-label="Поиск по файлам"` + Ctrl K badge/крестик, кнопки «Новая папка» /
   «Загрузить», 8 вкладок `role="tablist"`/`role="tab"` `aria-selected`, счётчики из props);
   `FilesV2Toolbar` (breadcrumbs `data-testid="breadcrumb"` с drop-target атрибутами, счётчик
   `data-testid="view-count"`, «Очистить» в корзине, кнопка сортировки `data-testid="sort-btn"`,
   направление `data-testid="sort-dir"`); `FilesV2Grid` (`data-testid="file-grid"`), плитки
   (`data-tile="folder|file"`, `role="button"`, `tabIndex=0`, `aria-selected`, `aria-label`,
   `title`, `data-folder-id`/`data-file-id`, `data-drop-folder`, `draggable`); **никаких**
   чекбоксов/«…»/звёзд; `FilesV2SelectionBar` (`data-testid="selection-bar"`,
   `data-unified-bar="true"`, кнопки по прототипу для 1/N и корзины); `FilesV2EmptyState`
   (`data-testid="empty-state"`, `data-empty-kind`); `FilesV2UploadList` (прогресс/ошибка по
   файлу); `FilesV2Toast` (`role="status"`, авто-скрытие, опциональная кнопка действия).
   Тесты: 8 вкладок, ровно одна кнопка «Новая папка» в рендере шапки, нет checkbox/`···`/star
   кнопок в плитках, aria-selected/selected классы, бар для 1 и N, пустые состояния.
4. **`files-menu.tsx` + тесты:** `resolveMenuPosition({ x, y, menu:{width,height}, viewport: {width,height}, pad=10 })` → `{left, top}` кламп; `FilesV2ContextMenu({ items, x, y, kind, onClose })` — портал в `document.body`, `role="menu"`, `role="menuitem"`, `data-context-kind`,
   стрелки/Home/End/Enter, Esc, pointerdown вне, resize закрывает, возврат фокуса; пункты:
   file (Открыть, Скачать, Переименовать, Переместить в…, В избранное/Убрать из избранного,
   Удалить / для корзины: Восстановить, Удалить навсегда), folder (Открыть, Переименовать,
   Переместить в…, В избранное/Убрать, Удалить папку), background (Выбрать файл, Создать папку,
   Снять выделение при выборе, разделитель, heading «Сортировка», По изменению/По имени/По
   размеру/По типу, направление).
5. **`files-modals.tsx` + тесты:** `FilesV2PromptModal` (label, значение, ошибка
   `data-testid="modal-error"` `role="alert"`, Enter submit, Esc/backdrop, `data-testid="modal- input"/"modal-confirm"/"modal-cancel"`, autofocus/select); `FilesV2ConfirmModal` (danger,
   описание, confirm); `FilesV2MoveDialog` (дерево папок с отступами, `role="listbox"`, корень
   «Корень хранилища», исключение поддерева и текущего родителя, `data-move-target`). Валидация
   клиента: пусто → «Введите имя…», запрещённые символы, длина (папка ≤120, файл ≤255), дубль
   имени в папке (по переданным именам) — сообщения как в прототипе (длина папки — 120).
6. **`files-lightbox.tsx` + тесты:** `Lightbox` props `{ images, index, onIndexChange, onClose, meta }`; разметка `data-testid="lightbox"` (role dialog aria-modal), `lightbox-img`,
   `lightbox-prev/next/counter/name/close`; клавиатура ←/→/Esc; клик по фону (не по img/кнопкам);
   блокировка скролла (существующий `useBodyScrollLock` или локально); `QuickPreview` для
   text/json/audio/video: `data-testid="quick-preview"`, `<pre>` для текста/JSON (JSON.parse +
   JSON.stringify(...,2), ошибка — исходный текст), `<audio controls src>`/`<video controls src>`
   с inline URL; закрытие Esc/×/backdrop. Юнит-функция `stepIndex(index, delta, length)` (циклично).
7. **`files-screen.tsx`:** `SignalLabFilesScreen({ screenId }: DesignScreenProps)`.
   - Данные: `useFilesV2Folders()`, `useFilesV2Stats(currentFolderId)` (в смарт-вкладках —
     `currentFolderId` последней папки или root), `useFilesV2Files(params)` где params
     вычисляются из (tab, folderId, query, sort, direction): «Все» без поиска → `folderId: root| uuid`; «Все» с поиском → без `folderId` (глобально, активные); type-вкладка → `group` (+ тип
     глобально, `folderId` не задаём; поиск комбинируется); избранное → `favorite=true` (+
     `search`, не trashed); корзина → `trashed=true` (+ `search`); `sort`/`direction` — на сервер
     (кроме папок — клиент по имени); `limit: 200`.
   - Состояние: `currentFolderId: string | null` (null=root), `tab`, `query` (+ debounce ~200ms
     или отправка на каждый ввод с `keepPreviousData`; Ctrl+K фокус, Esc очищает), `sort`,`dir`,
     `selectedFiles: Set<string>`, `selectedFolders: Set<string>`, `anchor`, `lastFolderId`,
     `menu`, `modal`, `uploads`, `lightbox`, `preview`, `toast`, `dragState`.
   - Действия: `navigate(folderId)` (сброс вкладки на «Все», query, выделения; в смарт-вкладках —
     `lastFolderId`); вкладки; выбор (click/ctrl/meta/shift по объединённому порядку папки→файлы,
     клик по фону/Esc снимает); двойной клик (папка → navigate; PDF → `window.open(fileContentUrl (id,{inline:true}), '_blank', 'noopener')` или `<a target=_blank rel=noopener>`; image →
     lightbox по видимым image-файлам; text/json/audio/video → QuickPreview; прочее → download/
     toast); нижний бар (Открыть — 1 объект, Скачать — выбранные файлы последовательно через
     `downloadFile`, Переименовать — 1, Переместить в… — выбранные файлы/папки последовательно,
     В избранное/Убрать — `allFavorite`), Удалить (файлы → trash; папки → confirm → deleteFolder;
     смешанный выбор → confirm с текстом прототипа, файлы в корзину, папки удаляются с переносом
     в корень); корзина (Восстановить, Удалить навсегда, «Очистить» в тулбаре с confirm);
     контекстные меню; DnD (HTML5 `dragstart` с payload `{kind,id}`, dragover/drop на плитках
     папок, `#vbBody` → текущая папка, breadcrumbs → предок; запрет self/цикл/папка-в-себя,
     подсветка `data-drop-active`, ghost, тост; внутренний DnD и drop файлов ОС на страницу —
     загрузка в текущую папку/корень в смарт-вкладках); загрузка (input multiple hidden,
     последовательно `uploadFile`, прогресс по файлу `{name, loaded, total, status}`, проверка
     `file.size > FILE_MAX_BYTES` до чтения, проверка квоты по stats до старта по возможности,
     ошибка 413 — сообщение сервера, после успеха — инвалидация/тост, повтор по кнопке);
     создание/переименование/перемещение/удаление папок; favorite toggle; поиск/сортировка;
     обновление после мутаций через адаптер.
   - Клавиатура/доступность: Enter на плитке → открыть, Space → выбрать; Escape — закрыть
     меню/модалку/lightbox/выделение/поиск; стрелки в меню/lightbox; body scroll lock для
     lightbox/модалок; focus-visible.
   - Рендер: `<div className="files-v2">` (внутри scoped CSS) с `FilesV2Header`, `FilesV2Toolbar`,
     uploads, `FilesV2Grid`/empty/error/loading, `FilesV2SelectionBar`, меню/модалки/lightbox/
     preview/toast; при выборе — класс `has-selection` (padding-bottom 92px).
8. **`index.tsx`:** добавить `files: SignalLabFilesScreen` в `screens` (импорт из
   `./files/files-screen`). `designs/screens.ts`/`router.tsx` не менять.
9. **CSS (`styles.css`, секция `T-041 Files V2`):** перенести/адаптировать правила из
   `shelf.css`/`files-core.css` под реальный DOM: тёмная шапка V3 (`--vb-*` → локальные
   `--sl-files-*`/существующие токены, light/dark), сетка 128px (13/9 колонок на 1920/1440),
   gap `13px 10px`, `justify-content:start`; папка 92px (88 @1440), файл 74px (72 @1440), фото
   92×68 (86×64); имена 12px/11.5px, 2 строки `-webkit-line-clamp`, `title`; hover только
   `filter:brightness(1.1)` (у папки — переключение closed/open), `:focus-visible` outline;
   selected `filter:grayscale(1) brightness(.45)` (+ `.5` на hover), имя weight 700; drop-цель
   `drop-shadow` + акцент имени; `.vb-body.has-selection`/`padding-bottom:92px`; нижний бар
   `bottom:14px`, кнопки 30px, бар 46px; меню/модалки/lightbox/тосты/пустые состояния;
   точки/сетка фона; `prefers-reduced-motion`; responsive ≤1220px без горизонтального overflow.
   Все селекторы начинаются с `html[data-design='signal-lab']`.
10. **Тесты/гейты:** unit/SSR зелёные; `npx pnpm@10.20.0 --filter @nexter/web typecheck`;
    `npx pnpm@10.20.0 design:check`; `npx pnpm@10.20.0 --filter @nexter/web build`; ручная
    проверка UI в браузере на тестовой БД (или после Task 4 — Playwright).
    Commits (дробить): `feat(web): add Signal Lab Files V2 model and icons (T-041)`,
    `feat(web): add Files V2 Signal Lab screen and styles (T-041)`.

---

### Task 7 (frontend-engineer, после Task 4+6): Playwright Files V2 + визуальный QA

**Files:** Create `apps/e2e/tests/files-v2.spec.ts`, `apps/e2e/tests/files-v2-fallback.spec.ts`,
`apps/e2e/tests/files-v2-helpers.ts`; `files.spec.ts` не менять (проверить прохождение).

- [x] **Сценарии `files-v2.spec.ts` (Signal Lab, `?nexter-design=signal-lab`/localStorage):**
      setup owner (как `files.spec.ts`), `/files`:
  - шапка: h1 «Файлы», `header-stats` соответствует реальным счётчикам/квоте, поиск по центру
    (замер ±1.5px на 1920/1440), ровно одна кнопка «Новая папка», 8 вкладок со счётчиками;
  - создание папки, вход двойным кликом, breadcrumbs, создание вложенной папки, переименование,
    перемещение в… (диалог), удаление папки с содержимым → файлы/подпапки в корне, тост;
  - загрузка файла (txt) в папку: filechooser, прогресс/появление плитки; загрузка второго
    файла с дублем имени → ` (2)`; загрузка изображения (сгенерированный PNG buffer), PDF (buffер
    с `%PDF-1.4` минимальный? для открытия вкладки достаточно URI; если PDF-просмотрщик не
    проверить — проверить popup URL/заголовки ответа), txt/json/audio/video (маленькие фикстуры);
  - вкладки: Документы/Изображения/Аудио и видео/Архивы/Другое/Избранное/Корзина со счётчиками;
  - выделение: клик / Ctrl+клик / Shift+клик (папки+файлы), единый бар для 1 и N, кнопки
    «Открыть/Скачать/Переименовать/Переместить в…/В избранное/Удалить/Снять выделение»,
    `padding-bottom`/отсутствие перекрытия последних плиток; выбранная иконка grayscale;
  - контекстные меню: ПКМ по файлу/папке (пункты, действия), ПКМ по пустому месту (фоновое
    меню: Выбрать файл, Создать папку, Сортировка 4 вида + направление, Снять выделение),
    клампинг у края viewport, закрытие Esc/кликом;
  - двойной клик: папка, PDF → новая вкладка (`popup`/`context.waitForEvent('page')`), image →
    lightbox (счётчик, ‹ ›, стрелки, Esc, клик по фону), txt/json → quick preview, audio/video →
    `<audio>/<video>` элемент с inline src; SVG/HTML — кнопка/сообщение без inline;
  - DnD: файл на папку, папка на папку, файл на фон (текущая папка), папка на breadcrumb; запрет
    цикла; тосты;
  - trash: удаление файла → вкладка «Корзина», восстановление, удаление навсегда, «Очистить»;
  - favorite: файл и папка → вкладка «Избранное» (счётчик), убрать;
  - поиск (Ctrl+K, очистка), сортировка/направление, пустые состояния (папка/поиск/корзина/
    избранное), light/dark (`?theme`/переключатель темы или `data-theme`), 1440×900 и 1920×1080
    (сетка 9/13 колонок, 0 overflow, 0 ошибок консоли/страницы);
  - ошибка загрузки: файл > 10 МБ (Buffer.alloc(10*1024*1024+1)) → сообщение «больше 10 МБ»,
    файл не появился; 413 квота — если квота в тестовом окружении мала/замокана route? (для
    UI-пути можно route-mock `POST /api/v1/files` с 413 и проверить сообщение; реальный 413 —
    unit/API-e2e).
- [x] **`files-v2-fallback.spec.ts`:** в Signal (`?nexter-design=signal`) `/files` показывает
      старый UI («Новый файл», список, без Concept B `data-testid="header-stats"`), переключение
      Signal Lab ↔ Signal без перезагрузки сохраняет рабочий экран; старые `files.spec.ts`
      сценарии проходят (запустить отдельно и убедиться).
- [x] **Визуальный QA:** скриншоты/замеры 1920×1080, 1440×900, light/dark: hover (`brightness 1.1`,
      без фона/рамки), selected (grayscale), selection bar, ctx меню объекта/фона, папка, dark,
      lightbox, drag, empty; сравнить с `Backups/design-preview/files-v2/shots/shelf-*.png`;
      зафиксировать расхождения (допустимые — только из § «Зафиксированные решения»).
- [x] **Проверки:** после `pnpm --filter @nexter/web build` и `--filter @nexter/api build` на
      одноразовой тестовой БД (`NEXTER_TEST_DB=1`, `DATABASE_URL` содержит `test`, `SETUP_TOKEN`,
      `AUTH_ENCRYPTION_KEY`):
      `npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/files-v2.spec.ts tests/files-v2-fallback.spec.ts tests/files.spec.ts` (канал chrome/msedge), pnpm e2e
      typecheck; 0 ошибок консоли/сети (кроме pre-existing favicon).
      Commit: `test(e2e): cover Files V2 in Signal Lab and Signal fallback (T-041)`.

---

### Task 8 (platform-security, после Task 3+4): ревью безопасности, миграции и rollout

**Files:** Create `docs/state/handoffs/2026-12-31-T-041-security-review.md` (фактическая дата ревью);
не менять код без замечаний (замечания — исполнителям).

- [x] **Проверить inline-отдачу:** allowlist MIME+расширение (нет html/svg/xml/js/css), канонический
      Content-Type, `nosniff`, `CSP default-src 'none'; sandbox`, `no-store`, `CORP`, ASCII+RFC5987
      filename, 415; поведение PDF в Chromium/Edge (совместно с QA); отсутствие отражения сырых
      MIME/имени; attachment-режим не изменился; blob:/CSP приложения не ослаблены.
- [x] **Квота/DoS:** advisory xact lock, `SUM` включает корзину, 413 details/сообщение, лимит
      10 МиБ/15 МиБ body, rate limit, отсутствие обхода через restore/purge/rename/move/folder.
- [x] **Owner scope/CSRF/аудит:** все запросы с `userId`; чужие id/папки → 404; мутации под
      `CsrfGuard`; `audit.log(..., { executor: tx, strict: true })` во всех новых/изменённых
      мутациях; отсутствие `data_url`/содержимого в аудите/логах.
- [x] **Миграция/бэкап/rollback:** `0068_files_v2.sql` additive, гранты `nexter_app`, индекс
      unique корректно работает для NULL; план: свежий encrypted backup → restore-check →
      pre-deploy migrate → deploy → smoke; откат — предыдущий образ + `?nexter-design=signal`;
      зафиксировать оговорку о `deleted_at` в старом UI; проверить рост дампа/квоту в
      `OPERATIONS.md` (обновит docs-curator).
- [x] **Итог:** handoff с вердиктом PASS/замечания; при критичных замечаниях — `changes_requested`
      исполнителям; без PASS задача не идёт в QA/релиз.

---

### Task 9 (docs-curator, после стабилизации кода/ревью): документация

**Files (обновить):**

- `docs/state/CURRENT.md`: 69 миграций / 88 таблиц; Files V2 в Signal Lab (папки/корзина/
  избранное/квота/inline), env `FILES_QUOTA_BYTES`, ADR 0118, счётчики тестов/baseline,
  residual (рост дампа, limit 200, rate limit массовых операций, rollback-оговорка `deleted_at`).
- `docs/reference/DATA_MODEL.md`: `files` новые колонки; `file_folders`; гранты; инварианты
  (корзина/квота/имена).
- `docs/reference/API.md`: модуль `files` — новые маршруты `/file-folders`, `stats`, `PATCH`,
  `restore`, `trash/empty`, inline-режим и коды ошибок.
- `docs/reference/SECURITY.md`: inline-allowlist/заголовки/CSP sandbox, квота, soft-delete,
  strict-аудит, 415/413; residual.
- `docs/reference/OPERATIONS.md`: env `FILES_QUOTA_BYTES`, миграция 0068 (69/88), бэкап/restore,
  рост дампа, rollback.
- `apps/api/AGENTS.md`, `apps/web/AGENTS.md`: модуль/таблица/миграция/эндпоинты; Signal Lab
  Files V2 (files/*, adapter, screens), Signal не изменён, `screens.ts` 50 без изменений.
- `docs/agent/PITFALLS.md`: файлы (квота включает корзину, inline только allowlist, 10 МиБ,
  папка-удаление в корень, advisory lock, tests truncate `file_folders`).
- `docs/agent/CONTEXT_MANIFEST.md`: новые счётчики/таблицы/миграции/ADR.
- `packages/db/README.md`, `packages/contracts/README.md`: таблицы/миграции/контракты.
- `apps/web/src/designs/signal-lab/README.md`: секция Files V2 + откат.
- `docs/runbooks/{operations,railway,restore}.md`: env/миграция/бэкап-проверки (кратко).
- `docs/journal/2026-12.md`: запись о T-041 (решения/проверки/релиз).
- `docs/work/specs/...design.md`, `docs/work/plans/...md`, `docs/adr/0118-...md`: статусы
  (plan `done`, spec `deployed`, ADR `accepted`), `deployed` после релиза; карточка/BOARD/handoff.
- `docs/adr/README.md`: следующий номер 0119.
- [x] `npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check`;
      `npx pnpm@10.20.0 format:check` (или prettier по изменённым docs).

---

### Task 10 (qa-reviewer): независимая приёмка

**Files:** Create `docs/state/handoffs/<дата>-T-041-review.md`.

- [x] Проверить AC1–AC12 по коду/тестам/скриншотам; отдельно:
  - Signal не изменён (diff `designs/signal/**`, `files-page.tsx`, `file-groups.ts`,
    `router.tsx`, `screens.ts`, CSS): старый UI и `files.spec.ts` PASS;
  - Signal Lab: переключение дизайна без перезагрузки, `design:check`, scoped CSS, нет `@/lib/api`/
    `fetch` в пакете;
  - API: unit/e2e на тестовой БД, коды ошибок, аудит strict, owner scope, квота/413, inline
    allowlist/415/заголовки/PDF, миграция 0068/гранты;
  - UI: визуальный/геометрический аудит 1920×1080/1440×900 light/dark (сетка 13/9, gap, размеры,
    hover/selected/bar/ctx/lightbox/empty/dark), 0 overflow/консоли; Playwright files-v2* +
    files.spec.ts;
  - полный набор гейтов: `format:check`, `lint` (baseline не вырос), `typecheck`, `test`, `build`,
    `docs:check`/`team:check`.
- [x] Вердикт PASS/замечания (максимум 2 круга правок); handoff Lead/исполнителям.

---

### Task 11 (Lead / platform-security, после QA PASS): merge, backup, deploy, smoke

- [x] Merge ветки `feat/T-041-files-workspace` в `main` после зелёных гейтов/QA PASS (только Lead) —
      fast-forward `9a732ba → 8ad2230`; push `9a732ba..8ad2230 main -> main`; HEAD = `8ad2230`.
- [x] Pre-deploy: свежий encrypted backup (`Backups/prod/dumps/nexter-2026-12-31T00-41-05-774Z.dump.enc`,
      round-trip OK, `pg_restore --list` 674 строки/TOC 663/TABLE DATA 99, реальный restore в disposable БД
      PASS — 87 таблиц/68 миграций, orphans=0, dry-run миграции 0068 PASS); rollback target —
      deployment `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e` (`9a732ba`, образ `sha256:c3aa3157…`).
- [x] Pre-deploy миграция `0068_files_v2.sql` под owner-ролью (`MIGRATION_DATABASE_URL`):
      production read-only SQL подтвердил `file_folders`, колонки `files.deleted_at/favorite/folder_id`,
      `file_folders_unique_name` с `NULLS NOT DISTINCT`, гранты `nexter_app` (DELETE/INSERT/SELECT/UPDATE
      на `file_folders` и `files`); 69 миграций / 88 таблиц, files_count=3.
- [x] Deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, created `2026-12-31T00:48:12.890Z`,
      commit `8ad2230`, image `sha256:594cd6a0…`, preDeploy `Migrations applied` `00:49:42.021Z`, app start
      `00:50:04Z`, `/ready` 200); smoke: `/health` 200, `/ready` 200 `database: ok`, `/health` html →
      302 `/health/nutrition`, маркеры Files V2 в бандле, Playwright `/login` signal/signal-lab/invalid,
      deep links 200 SPA, неавторизованные files/file-folders/settings/dashboard/health/files content →
      401 `AUTH_REQUIRED`, ассеты byte-equal локальной сборке HEAD (2 044 338/529 254/191 135/500 884 Б).
      Авторизованный UI Files V2 и inline-заголовки под авторизацией на production не проверялись (нет кредов;
      QA локально 5/5 Playwright, API e2e 15 + migration 19).
- [x] Запись в `docs/journal/2026-12.md`, `CURRENT.md`, spec `deployed`, plan `done`, карточка
      `done` (AC12 `[x]`), BOARD, handoff. Rollback: образ T-040 (`c391cc8d…`/`9a732ba`, `REMOVED`) /
      `git revert 8ad2230`; схема «спящая», destructive drop не делать; мгновенный fallback UI —
      Signal / `?nexter-design=signal`; оговорка — старый код не фильтрует `deleted_at` (корзина видна
      как активные), его `DELETE` жёсткий.

---

## Фактическое выполнение (deployed, 2026-12-31)

**Ветка:** `feat/T-041-files-workspace` → fast-forward `main` `9a732ba → 8ad2230`; Task 11 (release) выполнен
2026-12-31: deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3` SUCCESS, миграция `0068` (69/88), backup/restore-check/
rollback/smoke PASS.

| Task                                                                           | Статус | Фактические коммиты / результат                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Contracts + классификатор                                                   | done   | `b71545b`; `packages/contracts/src/files/{files,folders,groups}.ts` + тесты; contracts 13/88                                                                                                                                                                                                                                                                                  |
| 2. DB + миграция `0068_files_v2.sql`                                           | done   | `b3b9f69`; `file_folders`, `files.folder_id/favorite/deleted_at`, гранты `nexter_app`, `NULLS NOT DISTINCT`; 69 миграций/88 таблиц в исходниках                                                                                                                                                                                                                               |
| 3. Files API (list/create/update/trash/restore/purge/empty/stats/inline/quota) | done   | `d71fd7c`, `22c6e27` (+`files-records`, `files-validation.pipe`, `files-body-limit`, hardening); API unit files 6/66                                                                                                                                                                                                                                                          |
| 4. Folders API + module wiring + DB-backed e2e                                 | done   | `8d5e683`, `9d68b3c`, `22c6e27` (+`files-v2-storage.e2e.spec.ts`, `test/helpers/files-v2.ts`); API e2e files 4 файла/15 тестов                                                                                                                                                                                                                                                |
| 5. Web API client + core adapter                                               | done   | `bd828fa`; `apiUploadJson` в `lib/api/core.ts`, `lib/api/files.ts`, `features/files/files-v2-data.ts` + тесты                                                                                                                                                                                                                                                                 |
| 6. Signal Lab Files V2 UI + CSS                                                | done   | `5e398f5`, `5961ff7`, `b71d3df`; `designs/signal-lab/files/*` (model/icons/ui/header/menu/modals/lightbox/screen/actions/dnd/uploads/selection/view-model/copy/handlers/types), scoped CSS `T-041 Files V2`; `screens.files = SignalLabFilesScreen`; `designs/signal` и Signal-файлы не изменены                                                                              |
| 7. Playwright `files-v2*` + визуальный QA                                      | done   | `ea4b091`; `files-v2.spec.ts`, `files-v2-actions.spec.ts` (доп. спек), `files-v2-fallback.spec.ts`, `files-v2-helpers.ts`; Playwright 5/5 PASS                                                                                                                                                                                                                                |
| 8. Security review (`platform-security`)                                       | done   | PASS_WITH_CONDITIONS → Low 1–5 fixed `c356be0` (+`files-v2-prod-headers.e2e.spec.ts`, `api-response-hooks`); итог PASS; отчёт `docs/state/handoffs/2026-12-31-T-041-security-review.md`                                                                                                                                                                                       |
| 9. Documentation (docs-curator)                                                | done   | spec `deployed`/plan `done`, карточка/BOARD/handoff, `CURRENT.md`, `reference/*`, AGENTS/README, `PITFALLS`, `CONTEXT_MANIFEST`, journal, индексы — релизные факты 2026-12-31                                                                                                                                                                                                 |
| 10. QA review (`qa-reviewer`)                                                  | done   | **PASS** (0 Critical/High/Medium; 3 Low/1 Info не блокируют); отчёт `docs/state/handoffs/2026-12-31-T-041-review.md`; факты — в разделе «Проверки»                                                                                                                                                                                                                            |
| 11. Release (Lead / platform-security)                                         | done   | merge `9a732ba → 8ad2230` + push; encrypted backup `nexter-2026-12-31T00-41-05-774Z.dump.enc` + restore в disposable БД PASS + dry-run миграции PASS; deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` SUCCESS; миграция `0068` (69/88) подтверждена read-only SQL; smoke PASS; rollback-цель `c391cc8d…`/`9a732ba` (`REMOVED`); авторская оговорка rollback — в Task 11/CURRENT |

**Фактические проверки QA (итоговое дерево HEAD `ea4b091`):** contracts 13/88, db 3/4, API unit files
6/66, полный API unit 90/517 (+32 skipped), API e2e `files*` 4 файла/15 тестов + migration 19,
web 110/546, typecheck/build api/web/e2e, `lint` PASS (eslint 0; boundaries 20/20; baseline
90/14/1/69; signal-only guard 955; design:check 2), `format:check`, Playwright `files-v2`,
`files-v2-actions`, `files-v2-fallback`, `files` — 5/5 PASS. **Не проверено:** полный root
`typecheck`/`build`/`test`; браузерный рендер PDF под CSP (PS проверил в Edge).
**Production deploy выполнен 2026-12-31** (см. Task 11 и spec § «Релиз»): `feb5231c-36f8-437f-a55c-d0e1b36647b3` SUCCESS,
миграция `0068` (69/88), backup/restore-check/rollback/smoke PASS; не проверялись на production авторизованный UI Files V2
и inline-заголовки под авторизацией (QA локально 5/5 Playwright, API e2e 15 + migration 19).
**Отклонения/декомпозиция:** см. spec § «Реализация, ревью и QA» (квота 512 МиБ, лимит 10 МБ, нативный
DnD, фото-фикстуры, move-dialog без счётчика, доп. спек `files-v2-actions`, доп. вспомогательные модули
backend/frontend).

## Review Focus (для QA/ревью)

1. **Signal ↔ Signal Lab:** `/files` в Signal — старый UI без следов V2; в Signal Lab — Concept B;
   переключение без перезагрузки; `screens.ts`/`router.tsx` не изменены; `design:check` PASS.
2. **Совместимость API:** `GET /files` без параметров, `GET /files/:id/content` без параметра,
   `DELETE /files/:id`, `POST /files` из заметок/задач/песочницы — прежний контракт; `fileSchema`
   с optional/default полями; старый `files.e2e.spec.ts`/`files.spec.ts` проходят.
3. **Безопасность inline:** html/svg/xml/js/css → 415; корректные заголовки/канонический MIME;
   PDF открывается в новой вкладке; CSP приложения не ослаблен; секретов нет.
4. **Квота/аудит/транзакции:** 413 с details; корзина учитывается в `totalBytes`; advisory lock;
   все мутации в `db.transaction` с `audit.log(..., {executor: tx, strict: true})`; в аудите нет
   `data_url`.
5. **Модель папок/корзины:** глубина/цикл/дубль имени; удаление папки переносит прямые файлы и
   подпапки в корень (данные целы); purge только из корзины; restore возвращает в папку/корень.
6. **UI/геометрия:** 13/9 колонок, 128px, gap 13/10, размеры иконок 92/74/фото 92×68, hover
   только brightness, selected grayscale, единый бар 1/N без перекрытия, меню/lightbox/модалки,
   light/dark, 1920/1440, 0 overflow/консоли; тексты русские из прототипа.

## Verification commands

```bash
# контракты
npx pnpm@10.20.0 --filter @nexter/contracts test
npx pnpm@10.20.0 --filter @nexter/contracts typecheck
npx pnpm@10.20.0 --filter @nexter/contracts build
# db
npx pnpm@10.20.0 --filter @nexter/db typecheck
npx pnpm@10.20.0 --filter @nexter/db build
# api
npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/files
npx pnpm@10.20.0 --filter @nexter/api typecheck
npx pnpm@10.20.0 --filter @nexter/api build
# API DB e2e (одноразовая тестовая БД: NEXTER_TEST_DB=1, DATABASE_URL с test, SETUP_TOKEN, AUTH_ENCRYPTION_KEY)
npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/files.e2e.spec.ts test/files-v2.e2e.spec.ts
# web
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 design:check
# e2e (после сборки web+api, на одноразовой тестовой БД)
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test \
  tests/files-v2.spec.ts tests/files-v2-fallback.spec.ts tests/files.spec.ts
# общие гейты
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 test
npx pnpm@10.20.0 build
npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check
```
