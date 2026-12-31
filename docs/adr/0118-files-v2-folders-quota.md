---
id: ADR-0118
type: adr
number: 0118
slug: files-v2-folders-quota
title: 'Files V2: folders, trash, favorites, quota and inline content'
status: accepted
date: 2026-12-30
owner: analyst-architect
supersedes: []
supersededBy: []
tags: [files, data-model, api, security, quota, signal-lab, design-platform]
source: docs/work/specs/2026-12-30-files-v2-integration-design.md
---

# ADR 0118 — Files V2: папки, корзина, избранное, квота и inline-просмотр

## Status

accepted — 2026-12-30; production с 2026-12-31. Техническое решение для T-041 «Files V2» по
утверждённому владельцем UI Concept B («Командная полка»); реализовано в ветке
`feat/T-041-files-workspace` (QA PASS, `platform-security` PASS после Low 1–5), задеплоено
2026-12-31: deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, commit `8ad2230`),
миграция `0068_files_v2` применена в production (69 миграций / 88 таблиц, подтверждено
read-only SQL), backup/restore-check/rollback/smoke PASS; T-041 `done`.

## Context

Раздел «Файлы» сейчас — плоский список файлов в PostgreSQL (`files.data_url`, base64 data URL,
до 10 МиБ на файл; миграция `0065_files.sql`). Есть только `GET/POST /api/v1/files`,
`GET /api/v1/files/:id/content` (всегда `attachment` + `application/octet-stream`) и жёсткий
`DELETE /api/v1/files/:id`. Нет папок, переименования/перемещения, избранного, корзины, квоты,
статистики, inline-просмотра (PDF/изображения/медиа/текст); аудит `file.created`/`file.deleted`
пишется вне транзакции (non-strict); MIME доверяется клиенту.

Владелец утвердил 2026-12-30 финальный UI Concept B `Backups/design-preview/files-v2/shelf.html`
(«Командная полка»): тёмная командная шапка, 8 вкладок (Все, Документы, Изображения, Аудио и видео,
Архивы, Другое, Избранное, Корзина), сетка без карточек, папки с вложенностью, DnD, мультивыбор с
единым нижним баром, контекстные меню, lightbox/PDF-вкладка/быстрое превью, загрузка с прогрессом,
корзина с восстановлением/окончательным удалением, избранное (файлы и папки), статистика
`N файлов · M папок · X из Y`. UI должен быть **только в Signal Lab** (контракт дизайн-пакетов
ADR 0117); Signal остаётся default/fallback со старым Files UI. API/БД/контракты общие и обратно
совместимые.

Требуются изменения схемы БД, публичных контрактов, новых эндпоинтов и security-модели
inline-отдачи — это требует ADR (правило AGENTS.md п.9) и ревью `platform-security`.

## Decision

### 1. Модель данных (аддитивная миграция `0068_files_v2.sql`)

- Новая таблица `file_folders`:
  `id uuid PK`, `user_id uuid NOT NULL → users ON DELETE CASCADE`,
  `name text NOT NULL CHECK (char_length BETWEEN 1 AND 120)`,
  `parent_id uuid NULL → file_folders(id) ON DELETE SET NULL`,
  `favorite boolean NOT NULL DEFAULT false`, `created_at`, `updated_at`;
  индекс `(user_id, parent_id)`; уникальность имени в папке
  `UNIQUE (user_id, parent_id, lower(name)) NULLS NOT DISTINCT`; CHECK `parent_id <> id`.
  Вложенность ≤ 10 уровней и запрет циклов проверяются в сервисе (single-owner).
- `files` получает колонки:
  `folder_id uuid NULL → file_folders(id) ON DELETE SET NULL`,
  `favorite boolean NOT NULL DEFAULT false`,
  `deleted_at timestamptz NULL`.
  Индексы `(user_id, folder_id, updated_at)` и `(user_id, deleted_at)`.
  Существующие файлы остаются в корне (`folder_id = NULL`), `favorite = false`,
  `deleted_at = NULL`.
- **Папки не имеют корзины.** Удаление папки — жёсткое удаление строки; FK `ON DELETE SET NULL`
  переносит прямые файлы и прямые подпапки в корень (поддеревья подпапок сохраняются целиком;
  файлы внутри них остаются в этих подпапках). Тексты подтверждения — как в утверждённом
  прототипе: «Файлы и вложенные папки переместятся в корень хранилища — без потери данных.»
- **Корзина — только для файлов** (`files.deleted_at`): мягкое удаление, восстановление,
  окончательное удаление (`?purge=true` только для файла в корзине), «Очистить корзину».
  Восстановление возвращает файл в его `folder_id` (если папка удалена — FK уже перевёл в корень).
- **Избранное** — `favorite` у файлов и папок.
- Гранты `nexter_app`: `file_folders` — SELECT/INSERT/UPDATE/DELETE (папка удаляется физически);
  `files` — существующие гранты покрывают новые колонки. `provision-app-role.mjs` новых запретов
  не требует.
- `data_url` в PostgreSQL остаётся (MVP); переход на `bytea`/объектное хранилище — отдельный ADR.

### 2. Квота и лимиты

- `FILES_QUOTA_BYTES` в `apps/api/src/shared/config/env.ts`: целое, 1 МиБ–10 ГиБ,
  дефолт **512 МиБ (536 870 912 Б)**; задаётся env (Railway) без деплоя и UI.
- `usedBytes`/`totalBytes` = `SUM(size_bytes)` по **всем** файлам владельца, **включая корзину**
  (удалённые в корзину файлы физически занимают БД до окончательного удаления).
  `filesCount` — только активные; `trashCount` — корзина; `byGroup` — активные.
- Загрузка: проверка квоты и вставка в одной транзакции под
  `pg_advisory_xact_lock(hashtext('files_quota:' || user_id))`; превышение →
  `413 FILES_QUOTA_EXCEEDED` с `details: { usedBytes, quotaBytes, fileBytes }`.
- Лимит файла остаётся **10 МиБ** (`FILE_MAX_BYTES`, JSON body 15 МиБ, DB CHECK без изменений);
  UI показывает «до 10 МБ на файл» (не 50 МБ из прототипа).
- Пагинация остаётся `limit ≤ 200` (без offset/cursor в MVP).

### 3. Контракты и API (`@nexter/contracts`, обратная совместимость)

- `fileSchema` расширяется опциональными с дефолтами полями:
  `folderId: uuid | null` (default `null`), `favorite: boolean` (default `false`),
  `deletedAt: iso datetime | null` (default `null`) — новый web переживает старый API при откате.
- `fileListQuerySchema`: `sort` расширяется `name | size | type` (прежние `updated | created`
  сохранены), добавляются `folderId: uuid | 'root'`, `favorite`, `trashed`, `group`
  (`documents | images | media | archives | other`); boolean-параметры парсятся строго
  (`'true' | 'false'`, не `z.coerce.boolean()`). Без параметров поведение прежнее: все активные
  файлы владельца (теперь с `deleted_at IS NULL`).
- `fileCreateRequestSchema` + `folderId?: uuid | null`.
- Новые схемы: `fileUpdateRequestSchema` (`name?`, `folderId?`, `favorite?`, ≥1 поле),
  `fileStatsSchema`, `fileFolderSchema` и запросы папок, `fileContentQuerySchema`
  (`disposition: 'inline' | 'attachment'`, default `attachment`), `fileDeleteQuerySchema`
  (`purge?`), `fileFolderDeleteResponseSchema { movedFiles, movedFolders }`.
- Общий классификатор в `@nexter/contracts/src/files/groups.ts`: `fileKindOf(name, mimeType)` →
  10 видов (`pdf, doc, sheet, text, json, image, audio, video, archive, other`) и
  `fileGroupOfKind` → 5 групп вкладок (`documents, images, media, archives, other`);
  наборы расширений/MIME экспортируются из контрактов и используются как JS-классификатором,
  так и SQL-условиями API. `apps/web/src/features/files/file-groups.ts` (Signal) не меняется.
- Эндпоинты:
  - `GET /api/v1/files` — расширенные фильтры/сортировка/поиск (экранирование `% _ \`).
  - `POST /api/v1/files` — `folderId`, авто-суффикс имени ` (2)`, квота, аудит в транзакции.
  - `PATCH /api/v1/files/:id` — rename / move / favorite; аудит `file.updated`.
  - `DELETE /api/v1/files/:id` — **soft delete** (`file.trashed`); `?purge=true` — постоянное
    удаление только из корзины (`file.purged`, иначе `409 FILE_NOT_TRASHED`).
  - `POST /api/v1/files/:id/restore` — восстановление (`file.restored`).
  - `POST /api/v1/files/trash/empty` — очистка корзины (`file.trash_emptied`), ответ
    `{ purgedCount, freedBytes }`.
  - `GET /api/v1/files/stats` (`?folderId=uuid|root`) — `filesCount, foldersCount, favoritesCount, trashCount, totalBytes, quotaBytes, byGroup, folderObjectsCount?`.
  - `GET /api/v1/files/:id/content?disposition=inline|attachment` — inline по allowlist (см. §4).
  - `/api/v1/file-folders`: `GET` (плоский список), `POST {name, parentId?}`,
    `PATCH /:id {name?, parentId?, favorite?}`, `DELETE /:id` → `{movedFiles, movedFolders}`.
  - Статические маршруты (`stats`, `trash/empty`) объявляются до параметризованных `:id`.
- Ошибки (русские сообщения): `FOLDER_NOT_FOUND` (404), `FOLDER_NAME_REQUIRED` /
  `FOLDER_NAME_INVALID` / `FILE_NAME_REQUIRED` / `FILE_NAME_INVALID` (400),
  `FOLDER_NAME_TAKEN` / `FILE_NAME_TAKEN` / `FOLDER_CYCLE` / `FOLDER_DEPTH_EXCEEDED` (409),
  `FILE_NOT_TRASHED` / `FILE_TRASHED` (409), `FILES_QUOTA_EXCEEDED` (413),
  `FILE_INLINE_FORBIDDEN` (415); прежние `NOT_FOUND`, `FILE_TOO_LARGE`, `FILE_EMPTY`,
  `FILE_INVALID_DATA` сохраняются.
- Имя файла/папки: trim, схлопывание пробелов, удаление control-chars; запрещены `.`/`..` и
  символы `\ / : * ? " < > |`; лимиты 255 (файл) / 120 (папка). Уникальность имён в папке:
  для папок — unique-индекс; для файлов — проверка в сервисе (rename → 409, upload — авто-суффикс
  ` (N)` как в прототипе); DB unique по активным файлам не вводится из-за возможных дублей в
  существующих данных.

### 4. Inline-отдача и безопасность

- `?disposition=inline` разрешён **только** по allowlist «MIME + расширение»:
  `application/pdf` (`pdf`); `image/png|jpeg|webp|gif|avif|bmp`;
  `audio/mpeg|mp4|ogg|wav|webm|aac|flac`; `video/mp4|webm|ogg`;
  `text/plain` (`txt, md, log`); `application/json` (`json`); `text/csv` (`csv`).
  Расширение файла обязано соответствовать семейству MIME.
- **Никогда inline:** `text/html`, `image/svg+xml`, `application/xhtml+xml`,
  `application/javascript`/`text/javascript`, `application/xml`/`text/xml`, любые `*+xml`/`*+html`,
  CSS и всё остальное → `415 FILE_INLINE_FORBIDDEN`.
- Заголовки inline-ответа: канонический `Content-Type` из allowlist (не сырой клиентский),
  `Content-Disposition: inline; filename="…"; filename*=UTF-8''…`,
  `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`,
  `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`.
  Без параметра/`disposition=attachment` — прежнее поведение (`application/octet-stream`,
  `attachment`, `nosniff`, `private, no-store`) без изменений.
- Range/HEAD в MVP не добавляются (лимит 10 МиБ, хранение base64 в TEXT; медиа буферизуется
  целиком). `blob:` в CSP не требуется: UI использует same-origin inline-URL (`'self'` уже разрешён).
- Все запросы owner-scoped (`user_id`); мутации — под глобальными `AuthGuard` + `CsrfGuard`;
  все новые/изменённые мутации пишут аудит в той же транзакции (`db.transaction` +
  `audit.log(..., { executor: tx, strict: true })`):
  `file.created`, `file.updated`, `file.trashed`, `file.restored`, `file.purged`,
  `file.trash_emptied`, `folder.created`, `folder.updated`, `folder.deleted`.
  В аудит не попадает `data_url`/содержимое.
- Проверка PDF с `Content-Security-Policy: sandbox` в Chromium/Edge — обязательный пункт QA; если
  встроенный просмотрщик блокируется, допустимо `sandbox allow-scripts` (без `allow-same-origin`/
  `allow-popups`) только по согласованию `platform-security`; MIME/extension-гейт не ослабляется.

### 5. UI: только Signal Lab

- Маршрут `/files` и screen id `files` уже существуют (`designs/screens.ts` не меняется,
  `app/router.tsx` не меняется). `designs/signal-lab/index.tsx` добавляет в `screens`
  `files: SignalLabFilesScreen`; Signal-пакет без `screens` рендерит старый `FilesPage` через
  fallback. Пакет `designs/signal-lab/**` не импортирует `@/lib/api` и не вызывает `fetch`;
  данные — через core-адаптер `apps/web/src/features/files/files-v2-data.ts` и `@/lib/api/files`.
- Визуальный источник истины — `Backups/design-preview/files-v2/shelf.html` (+ `shelf.css`,
  `shelf.js`, `shelf-icons.js`, `files-core.js`, `shots/shelf-*.png`): тёмная шапка Concept B,
  поиск по центру, 8 вкладок, сетка 128px (13 колонок @1920 / 9 @1440), gap 13/10, стеклянные
  папки `vb-glass-ref-v3` 84×82, плоские иконки `vb-flat-v1` (10 типов), hover только
  `brightness(1.1)`, выделение `grayscale(1) brightness(.45)`, единый нижний бар, контекстные
  меню, lightbox, DnD, light/dark. Все стили — в конце `designs/signal-lab/styles.css`
  с селекторами `html[data-design='signal-lab']…`.

## Alternatives considered

- **Хранилище `bytea` или S3/объектное хранилище.** Отклонено на MVP: усложняет миграцию,
  бэкап/откат и деплой; квота 512 МиБ и single-owner делают PostgreSQL достаточным. Рост дампа
  (~1.33× base64) зафиксирован как residual; `bytea`/объектное хранилище — отдельный ADR.
- **Корзина и для папок.** Отклонено: в утверждённом прототипе корзина хранит только файлы,
  удаление папки переносит содержимое в корень без потерь; отдельная модель для папок усложнила
  бы все запросы и UI.
- **Удаление непустой папки «на уровень выше» (к родителю) vs «в корень».** Выбран утверждённый
  прототипом вариант «в корень» (`ON DELETE SET NULL`); поведение однозначно зафиксировано в
  текстах подтверждения и тестах.
- **Запрет удаления непустой папки (409).** Отклонено: противоречит прототипу и UX без потерь.
- **Хард-удаление файлов (как сейчас).** Отклонено: в утверждённом UI есть корзина с
  восстановлением; soft-delete также сохраняет совместимость старого Signal UI (удалённый файл
  исчезает из списка).
- **Разрешить inline для SVG/HTML/XML (как image/text).** Отклонено: XSS/активный контент.
- **Поднять лимит файла до 50 МиБ (как в прототипе) и/или multipart.** Отклонено на MVP:
  текущий JSON/base64-пайплайн и DB CHECK 10 МиБ; 50 МиБ резко увеличивают память/дампы.
  UI честно показывает лимит 10 МБ; multipart/лимит — отдельная задача.
- **Считать квоту без корзины (как прототип).** Отклонено: корзина занимает реальное место в
  PostgreSQL; иначе можно бесконечно накапливать удалённые файлы в обход квоты.
- **Range/HEAD для медиа.** Отклонено на MVP: base64 в TEXT делает range-выборку дорогой;
  10 МиБ буферизуются целиком.
- **Bulk-эндпоинт для мультивыбора и пагинация.** Отклонено на MVP: UI выполняет
  последовательные вызовы (частичные ошибки показываются), лимит 200 сохраняется; bulk/cursor —
  NICE/следующий этап.
- **Менять и Signal-версию Files UI.** Отклонено: Signal — default/fallback; новый UI только в
  Signal Lab через `DesignModule.screens` (ADR 0117).

## Consequences

- **Плюсы:** утверждённый UX работает на реальных данных; папки/корзина/избранное/квота/inline
  без потери старых интеграций (заметки/задачи/песочница создают файлы в корне); квота ограничивает
  рост БД/дампов; inline-отдача с allowlist и обязательными заголовками безопаснее прежнего
  доверия MIME; аудит мутаций становится транзакционным (`strict: true`).
- **Минусы/риски:** +1 таблица (87→88) и +3 колонки; `usedBytes` включает корзину (пользователь
  освобождает место только окончательным удалением); лимит 200 без пагинации (счётчики вкладок
  берутся из `stats`, но список в папке с >200 файлами обрезается); массовые действия >60
  объектов могут упереться в общий rate limit (60 мутаций/мин); рост дампа при 512 МиБ файлов
  ~+680 МиБ; PDF-CSP sandbox требует проверки в браузере.
- **Совместимость/откат:** миграция аддитивная; старый API игнорирует новые колонки/таблицу;
  новый web переносит отсутствие полей через optional/default в `fileSchema`. При откате на
  старый образ после появления корзины старый список не фильтрует `deleted_at` и может показать
  файлы из корзины как активные — зафиксировано в rollback-плане (не destructive; при
  необходимости владелец решает отдельно). Старый `DELETE` (hard delete) в откате продолжает
  работать.
- **Security-модель:** inline-отдача — новый публичный вектор; закрыта allowlist по MIME +
  расширению, каноническим `Content-Type`, `nosniff`, `CSP sandbox`, `no-store`; обязательное
  ревью `platform-security` до merge/деплоя.
- **Операции:** новая env `FILES_QUOTA_BYTES` (default 512 МиБ) в `.env.example`/`OPERATIONS.md`;
  pre-deploy миграция 0068 под owner-ролью; свежий шифрованный бэкап перед миграцией.

## Migration / rollout / rollback

1. **Миграция:** `0068_files_v2.sql` (генерируется `pnpm db:generate`, затем дописывается
   `GRANT ... ON TABLE file_folders TO nexter_app` в `DO $$`-блоке, как в `0065_files.sql`);
   только аддитивные операции. Применение — pre-deploy `node packages/db/dist/migrate.js`
   под `MIGRATION_DATABASE_URL` (owner-роль).
2. **Порядок деплоя:** pre-deploy encrypted backup (`packages/db/scripts/backup.mjs`) →
   restore-check (`pg_restore --list`/restore на временной БД) → миграция → деплой образа →
   smoke (`/ready`, `401` на `/api/v1/files`, Signal `/files` старый UI, Signal Lab `/files`
   новый UI, stats, inline headers, upload/download).
3. **Флаги/rollback:** отдельного feature flag нет — UI изолирован пакетом Signal Lab
   (`?nexter-design=signal` мгновенно возвращает старый UI). Откат кода — предыдущий образ
   (схема остаётся «спящей»: `file_folders`, `folder_id`, `favorite`, `deleted_at` не мешают
   старому коду, кроме видимости файлов из корзины в старом списке — см. Consequences).
   Destructive drop не выполняется.
4. **Backup/restore:** обычный `pg_dump -Fc` включает новую таблицу/колонки; restore-drill не
   меняется. Рост дампа ограничен квотой; мониторинг размера БД/дампа — в `OPERATIONS.md`.

## Evidence

- Спецификация: `docs/work/specs/2026-12-30-files-v2-integration-design.md`;
  план: `docs/work/plans/2026-12-30-files-v2-integration.md`; карточка: `docs/state/tasks/T-041-files-v2.md`.
- Утверждённый прототип: `Backups/design-preview/files-v2/{README.md,shelf.html,shelf.css,shelf.js,shelf-icons.js,files-core.js,backend-map.md,shots/shelf-*.png}` (gitignored).
- Текущий код: `apps/api/src/modules/files/*`, `packages/db/src/schema/files.ts`,
  `packages/db/drizzle/0065_files.sql`, `packages/contracts/src/files/files.ts`,
  `apps/web/src/features/files/*`, `apps/web/src/designs/signal-lab/index.tsx`.
- Реализация T-041 (ветка `feat/T-041-files-workspace`, `ea4b091`): миграция `0068_files_v2.sql`,
  API/contracts/UI Signal Lab, security review PASS после Low 1–5 (`c356be0`), QA PASS
  (`docs/state/handoffs/2026-12-31-T-041-review.md`), сводный handoff —
  `docs/state/handoffs/2026-12-31-T-041.md`.
- Production deploy (2026-12-31): merge fast-forward `9a732ba → 8ad2230` (docs `docs: prepare T-041 Files V2
release`), deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, imageDigest
  `sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f`), preDeploy `Migrations applied`
  `2026-12-31T00:49:42.021Z`; миграция `0068` в production подтверждена read-only SQL (69 миграций /
  88 таблиц, `file_folders`, `files.deleted_at/favorite/folder_id`, `files_count=3`,
  `file_folders_unique_name ... NULLS NOT DISTINCT`, гранты `nexter_app` DELETE/INSERT/SELECT/UPDATE);
  pre-deploy encrypted backup `nexter-2026-12-31T00-41-05-774Z.dump.enc` + реальный restore в disposable БД
  PASS (87 таблиц/68 миграций, orphans=0) + dry-run миграции PASS (69/88); smoke PASS (ассеты byte-equal,
  401 на приватных files-маршрутах, `/ready` 200); rollback target — `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`
  (`9a732ba`, образ T-040 `sha256:c3aa3157…`, Railway `REMOVED`) / `git revert 8ad2230`, схема `0068`
  «спящая», destructive drop не выполнять; детали — `docs/state/CURRENT.md` §2 и `docs/journal/2026-12.md`.
- Тесты: `packages/contracts/src/files/*.test.ts`, `packages/db/src/schema/files.test.ts`,
  `apps/api/src/modules/files/*.spec.ts`, `apps/api/test/files{,-v2,-v2-storage,-v2-prod-headers}.e2e.spec.ts`,
  `apps/e2e/tests/files-v2{,-actions,-fallback}.spec.ts`, unit/SSR
  `apps/web/src/designs/signal-lab/files/*.test.tsx`, `apps/web/src/features/files/files-v2-data.test.ts`.
