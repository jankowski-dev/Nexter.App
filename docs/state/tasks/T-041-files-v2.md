# T-041 — Files V2 «Командная полка» (Signal Lab) + папки, корзина, избранное, квота, inline-просмотр

- **State:** done
- **Priority:** P1
- **Type:** feature (full-stack / backend / frontend / design-platform / security / migration)
- **Requester:** Owner (утвердил финальный вариант раздела «Файлы» — **B · «Командная полка»**,
  иконки с подписями снизу, `Backups/design-preview/files-v2/shelf.html` — и дал распоряжение на
  интеграцию в продакшн, 2026-12-30)
- **Owner (роль / agent id):** backend-engineer (Tasks 1–4, контракты/БД/API/тесты),
  frontend-engineer (Tasks 5–7, core-адаптер + Signal Lab UI + CSS + Playwright, skills
  `pixel-perfect-ui`/`frontend-design`); platform-security (Task 8, ревью inline/квоты/миграции/
  backup/rollout — PASS после Low-fixes `c356be0`); qa-reviewer (Task 10, независимая приёмка —
  **PASS** AC1–AC11); docs-curator (Task 9, документация); Lead — координация/merge/релиз
  (Task 11, **DONE**: production deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` / `8ad2230` SUCCESS).
  Session ID: фиксируются Lead при назначении.
- **QA verdict:** **PASS** AC1–AC12 (0 Critical / 0 High / 0 Medium; 3 Low + 1 Info — приняты, не блокируют) —
  `docs/state/handoffs/2026-12-31-T-041-review.md`.
- **Security verdict:** **PASS** (исходно PASS_WITH_CONDITIONS; Low 1–5 закрыты `c356be0`) —
  `docs/state/handoffs/2026-12-31-T-041-security-review.md`.
- **Depends on:** T-040 (`done`, production `532dcad`/`3ad5c286`, ADR 0117 design platform),
  T-039 (`done`, `/files` самостоятельный раздел), T-037/T-038 (`done`, Signal Lab).
- **SLA / deadline:** 2026-12-31 (heartbeat каждые 10–15 мин)
- **Branch / worktree:** `feat/T-041-files-workspace` → fast-forward `main` `9a732ba → 8ad2230`
  (push `9a732ba..8ad2230 main -> main`; HEAD = `origin/main` =
  `8ad22309831d49b8cc322fea109d29e83a756a0a`); backend `b71545b..c356be0`, frontend
  `bd828fa..ea4b091`, docs `8ad2230` (13 коммитов T-041: 12 code/tests + docs)
- **Production deploy:** deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, created
  `2026-12-31T00:48:12.890Z`, commit `8ad2230`, imageDigest
  `sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f`; preDeploy
  `Migrations applied` `2026-12-31T00:49:42.021Z`; app start `00:50:04Z`; `/ready` 200);
  миграция `0068_files_v2` применена — **69 миграций / 88 таблиц** (read-only SQL подтвердил
  `file_folders`, колонки `files.deleted_at/favorite/folder_id`, `files_count=3`, индекс
  `file_folders_unique_name ... NULLS NOT DISTINCT`, гранты `nexter_app`); smoke/backup/restore-check PASS
- **Rollback target:** deployment `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e` (`9a732ba`, образ T-040
  `sha256:c3aa3157…`, created `2026-12-30T07:58:17.211Z`, Railway `REMOVED`); откат — redeploy образа
  T-040 / commit `9a732ba` / `git revert 8ad2230`; схема `0068` «спящая», destructive drop не делать;
  старый код не фильтрует `deleted_at` (корзина видна как активные), его `DELETE` жёсткий; fallback UI —
  Signal / `?nexter-design=signal`
- **Created / Updated:** 2026-12-30 / 2026-12-31
- **Spec:** `docs/work/specs/2026-12-30-files-v2-integration-design.md` (`status: deployed`, deployed 2026-12-31)
- **Plan:** `docs/work/plans/2026-12-30-files-v2-integration.md` (`status: done`, `completed: 2026-12-31`)
- **ADR:** `docs/adr/0118-files-v2-folders-quota.md` (`accepted`)
- **Review / Handoff:** `docs/state/handoffs/2026-12-31-T-041.md` (DONE — production deployment `feb5231c…` SUCCESS; сводный handoff),
  `docs/state/handoffs/2026-12-31-T-041-review.md` (QA PASS),
  `docs/state/handoffs/2026-12-31-T-041-security-review.md` (security PASS после Low-fixes),
  `docs/state/handoffs/2026-12-30-T-041-spec.md` (этап spec/plan/ADR)
- **Journal:** `docs/journal/2026-12.md`

## Цель

Интегрировать в продакшн утверждённый владельцем UI «Файлы» Concept B **только в Signal Lab**
(`DesignModule.screens.files`, `designs/signal-lab/files/*`, scoped CSS в `styles.css`), а в общий
backend добавить обратно совместимые папки (вложенность ≤ 10, CRUD, move, удаление с переносом
содержимого в корень), `folder_id`/`favorite`/`deleted_at` у файлов, корзину (только файлы:
soft-delete/restore/purge/empty), избранное (файлы+папки), `GET /api/v1/files/stats`, квоту
`FILES_QUOTA_BYTES` (default 512 МиБ), inline-контент по allowlist MIME+расширение с безопасными
заголовками, транзакционный `strict: true` аудит мутаций, аддитивную миграцию `0068_files_v2.sql`
и ADR 0118. Signal остаётся default/fallback со старым Files UI и прежними API-контрактами
(новые поля `fileSchema` — optional/default).

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`, `agents/roles/backend-engineer.md`,
  `agents/roles/frontend-engineer.md`, `agents/roles/qa-reviewer.md`,
  `agents/roles/docs-curator.md`, `agents/roles/platform-security.md`
- Spec: `docs/work/specs/2026-12-30-files-v2-integration-design.md`
- План (выполнять по шагам, Tasks 1–11): `docs/work/plans/2026-12-30-files-v2-integration.md`
- ADR: `docs/adr/0118-files-v2-folders-quota.md`
- Утверждённый референс (песочница, gitignored, не коммитить):
  `Backups/design-preview/files-v2/{README.md,shelf.html,shelf.css,shelf.js,shelf-icons.js, files-core.js,files-data.js,files-actions.js,backend-map.md,shots/shelf-*.png}`
- Backend: `apps/api/src/modules/files/*`, `apps/api/src/shared/{config/env.ts,audit/audit.service.ts, security/csp.ts}`, `apps/api/src/main.ts`, `apps/api/test/files.e2e.spec.ts`,
  `apps/api/AGENTS.md`, `packages/db/src/schema/files.ts`, `packages/db/drizzle/0065_files.sql`,
  `packages/db/scripts/{backup.mjs,restore-drill.mjs,provision-app-role.mjs}`,
  `packages/contracts/src/files/*`, `packages/contracts/src/index.ts`, `.env.example`
- Frontend/design: `apps/web/src/features/files/*`, `apps/web/src/lib/api/{core.ts,files.ts,index.ts}`,
  `apps/web/src/designs/{contract.ts,provider.tsx,screens.ts}`, `apps/web/src/designs/signal-lab/*`,
  `apps/web/src/designs/signal-lab/settings/*` (образец V3/стилей), `apps/web/src/app/root-layout.tsx`,
  `apps/web/AGENTS.md`
- Тесты: `apps/e2e/tests/files.spec.ts`, `apps/e2e/tests/settings-v3*.spec.ts`,
  `apps/web/src/designs/screens.test.ts`, `apps/web/src/features/files/file-groups.test.ts`,
  `apps/web/src/lib/api/boundaries.test.ts`
- Документы: `docs/agent/PITFALLS.md`, `docs/reference/{DATA_MODEL,API,SECURITY,OPERATIONS}.md`,
  `docs/DOCS_SYSTEM.md`, `docs/runbooks/{operations,railway,restore}.md`

## Scope (разрешённые пути)

- **Контракты:** `packages/contracts/src/files/{files.ts,folders.ts,groups.ts,*.test.ts}`,
  `packages/contracts/src/index.ts`
- **БД:** `packages/db/src/schema/files.ts`, `packages/db/drizzle/0068_files_v2.sql`,
  `packages/db/drizzle/meta/{0068_snapshot.json,_journal.json}`, `packages/db/README.md`
- **API:** `apps/api/src/modules/files/**`, `apps/api/src/shared/config/env.ts`,
  `apps/api/test/files.e2e.spec.ts`, `apps/api/test/files-v2.e2e.spec.ts`, `.env.example`
- **Web:** `apps/web/src/lib/api/{core.ts,files.ts}`,
  `apps/web/src/features/files/files-v2-data.ts` (+тесты),
  `apps/web/src/designs/signal-lab/{index.tsx,styles.css,README.md,files/**}`
- **E2E:** `apps/e2e/tests/files-v2.spec.ts`, `apps/e2e/tests/files-v2-fallback.spec.ts`,
  `apps/e2e/tests/files-v2-helpers.ts`
- **Docs:** `docs/state/{CURRENT.md,BOARD.md,tasks/T-041-files-v2.md,handoffs/*T-041*}`,
  `docs/journal/2026-12.md`, `docs/reference/{DATA_MODEL,API,SECURITY,OPERATIONS}.md`,
  `docs/agent/{PITFALLS,CONTEXT_MANIFEST}.md`, `apps/{api,web}/AGENTS.md`,
  `packages/{db,contracts}/README.md`, `docs/runbooks/{operations,railway,restore}.md`,
  `docs/work/{specs,plans}/2026-12-30-files-v2-integration*.md`, `docs/adr/0118-files-v2-folders-quota.md`,
  `docs/adr/{INDEX.md,README.md}`, `docs/INDEX.md`, `docs/INDEX.generated.md`
- **Не трогать:** `apps/web/src/features/files/files-page.tsx`, `file-groups.ts`,
  `apps/web/src/designs/signal/**`, `apps/web/src/signal*.css`, `apps/web/src/app/router.tsx`,
  `apps/web/src/designs/screens.ts`, `apps/web/public/theme.js`, `eslint.config.mjs` (baseline не
  растёт; новые файлы <600 строк), `Backups/**`, production/секреты.
- **Docs impact (по `docs/DOCS_SYSTEM.md`):** Current/AGENTS/reference (DATA_MODEL 88 таблиц/
  69 миграций, API files/file-folders, SECURITY inline/квота, OPERATIONS env/бэкап), PITFALLS,
  CONTEXT_MANIFEST, package READMEs, signal-lab README, journal, spec/plan/ADR/task/BOARD/handoff;
  `pnpm docs:index && pnpm docs:check && pnpm team:check`.

## Non-goals

- Изменение Signal UI/файлов (`designs/signal/**`, `files-page.tsx`, `file-groups.ts`,
  `signal*.css`, `theme.js`) и маршрутов (`screens.ts`/`router.tsx`).
- Вложения заметок/задач (`task_images`/`note_images`) — не менять; новые файлы из интеграций
  попадают в корень.
- `bytea`/S3/объектное хранилище, шифрование файлов, версии, публичные ссылки, теги (редактирование),
  серверные миниатюры, полнотекстовый поиск, пагинация/cursor, bulk-эндпоинт, Range/HEAD, multipart,
  изменение лимита 10 МиБ, корзина для папок, ZIP-скачивание.
- Push/deploy/бэкап/миграция production исполнителями (только Lead/platform-security после QA PASS
  и одобрения владельца).

## Ключевые решения (фиксировано)

- Папки: `file_folders` (id, user_id, name ≤120, parent_id FK SET NULL, favorite, timestamps);
  глубина ≤10, циклы запрещены, имя уникально среди соседей (case-insensitive, NULLS NOT DISTINCT).
  Удаление папки физическое: прямые файлы и прямые подпапки переезжают в корень (FK SET NULL),
  поддеревья сохраняются, корзины папок нет.
- Файлы: `folder_id`/`favorite`/`deleted_at`; корзина только для файлов; `DELETE /files/:id` =
  soft-delete; `?purge=true` только из корзины; `restore`; `trash/empty`.
- Избранное: файлы + папки.
- Квота: `FILES_QUOTA_BYTES` env, default 512 МиБ (1 МиБ–10 ГиБ); `totalBytes` включает корзину;
  проверка+вставка в tx под `pg_advisory_xact_lock(hashtext('files_quota:'||user_id))`;
  `413 FILES_QUOTA_EXCEEDED` с `details {usedBytes, quotaBytes, fileBytes}`.
- Лимит файла — 10 МиБ (без изменений); хранилище — PostgreSQL `data_url`; лимит списка 200.
- Inline: `GET /files/:id/content?disposition=inline` по allowlist MIME+расширение (PDF, raster
  images, audio, video mp4/webm/ogg, text/plain, application/json, text/csv), канонический
  `Content-Type`, `inline` + RFC5987, `nosniff`, `private, no-store`, `CSP default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`; html/svg/xml/js/css → 415
  `FILE_INLINE_FORBIDDEN`; без параметра — прежний attachment/octet-stream.
- Аудит: все новые/изменённые мутации — `db.transaction` + `audit.log(..., {executor: tx, strict: true})`; `file.created/updated/trashed/restored/purged/trash_emptied` и
  `folder.created/updated/deleted`; без `data_url`.
- UI — только Signal Lab: `designs/signal-lab/index.tsx` `screens.files = SignalLabFilesScreen`;
  `screens.ts`/`router.tsx` не меняются; CSS scoped в `designs/signal-lab/styles.css`; пакет не
  импортирует `@/lib/api` и не вызывает `fetch`; данные — `features/files/files-v2-data.ts`.
- Миграция `0068_files_v2.sql` additive + гранты `nexter_app`; ADR 0118; backup/restore/rollback
  (предыдущий образ, схема «спящая», `?nexter-design=signal`, оговорка про `deleted_at` в старом UI).

## Acceptance criteria

- [x] AC1: Signal не изменён (`designs/signal/**`, `files-page.tsx`, `file-groups.ts`,
      `signal*.css`, `theme.js`, `screens.ts`, `router.tsx`); в Signal `/files` — старый UI;
      `apps/e2e/tests/files.spec.ts` проходит без правки ожиданий.
- [x] AC2: только Signal Lab: `screens.files = SignalLabFilesScreen`; переключение Signal ↔
      Signal Lab без перезагрузки; `design:check` PASS; нет `@/lib/api`/`fetch` в
      `designs/signal-lab/**`; CSS scoped `html[data-design='signal-lab']`.
- [x] AC3: визуал Concept B по утверждённому прототипу: тёмная шапка (`Файлы` + `header-stats`
      `N файлов · M папок · X из Y`), поиск по центру (Ctrl+K, очистка), одна «Новая папка» +
      primary «Загрузить», 8 вкладок со счётчиками, точечный фон, breadcrumbs/сортировка; сетка
      128px, gap 13/10, justify-start, 13 колонок @1920 / 9 @1440; папки `vb-glass-ref-v3`
      (84×82, 92/88px), файлы `vb-flat-v1` (10 типов, 74/72px), фото-миниатюры 92×68/86×64, без
      карточек/метаданных/бейджей/чекбоксов/«…»/звёзд; русские тексты из прототипа.
- [x] AC4: взаимодействия: hover только `brightness(1.1)` (+раскрытие папки), `:focus-visible`;
      клик/Ctrl/Shift-выделение, выбранные `grayscale(1) brightness(.45)`; единый нижний бар для
      1 и N (`data-testid="selection-bar"`, `padding-bottom 92px`), в корзине — Восстановить/
      Удалить навсегда; ПКМ по файлу/папке и фоновое меню (Выбрать файл, Создать папку,
      Сортировка 4 вида + направление, Снять выделение), кламп во viewport, клавиатура/Esc;
      двойной клик: папка (breadcrumbs), PDF (новая вкладка inline), изображение (lightbox:
      тонирование, ‹ ›, счётчик, ×, Esc, стрелки, клик по фону), текст/JSON/аудио/видео (превью/
      проигрыватель); DnD файлов/папок на плитки папок, фон, breadcrumbs; загрузка кнопкой/
      фоновым меню/дропом ОС с прогрессом и проверкой 10 МБ/квоты; папки CRUD/перемещение/
      удаление; корзина/восстановление/навсегда/очистка; избранное (файлы+папки); поиск/фильтры/
      вкладки/сортировка; пустые состояния и ошибки с «Повторить»; light/dark; 1920×1080 и
      1440×900 без overflow/наложений; 0 ошибок консоли.
- [x] AC5: папки API/БД: `file_folders` + `files.folder_id/favorite/deleted_at` в схеме и
      `0068_files_v2.sql` (+гранты); `/api/v1/file-folders` GET/POST/PATCH/DELETE; вложенность
      ≤10, запрет циклов/self, дубль имени 409, валидация имени 120, 404 для чужих/несуществующих;
      удаление папки переносит прямые файлы/подпапки в корень (`{movedFiles, movedFolders}`);
      favorite папок; owner scope; транзакции + strict audit.
- [x] AC6: файлы API: `PATCH /files/:id` (rename/move/favorite, ≥1 поле; валидация/дубли/404/
      `FILE_TRASHED`); `DELETE /files/:id` soft, `?purge=true` только из корзины; `restore`;
      `trash/empty`; список с `folderId`/`favorite`/`trashed`/`group`/`search` (escape)/`sort`
      (updated|created|name|size|type)/`direction`/`limit ≤200`; без параметров — прежнее
      поведение (активные); strict audit (`file.created/updated/trashed/restored/purged/ trash_emptied`).
- [x] AC7: квота/статистика: `FILES_QUOTA_BYTES` (env, default 512 МиБ, 1 МиБ–10 ГиБ) +
      `.env.example`; `GET /api/v1/files/stats` (`filesCount/foldersCount/favoritesCount/ trashCount/totalBytes/quotaBytes/byGroup/folderObjectsCount?`); `totalBytes` включает
      корзину; `413 FILES_QUOTA_EXCEEDED` с details; advisory xact lock; UI показывает реальную
      квоту; unit-тест порога + e2e stats.
- [x] AC8: inline/безопасность: allowlist MIME+расширение, канонический Content-Type,
      `Content-Disposition: inline` (+RFC5987), `nosniff`, `private, no-store`, `CSP default-src 'none'; sandbox`, `CORP same-origin`; html/svg/xml/js/css → 415 `FILE_INLINE_FORBIDDEN`;
      без параметра — прежний attachment (e2e); PDF открывается в новой вкладке Chromium/Edge.
- [x] AC9: миграция/ADR/бэкап: ADR 0118 в индексе; `0068_files_v2.sql` + snapshot/journal;
      drizzle-схема/типы; план backup/restore/rollback зафиксирован (см. план Task 11).
- [x] AC10: обратная совместимость: `fileSchema` новые поля optional/default; старые
      интеграции/эндпоинты работают (файлы из заметок/задач/песочницы — в корне); существующие
      файлы получают `folderId null/favorite false/deletedAt null`; `build:packages` OK.
- [x] AC11: тесты/гейты: unit/SSR контрактов/API/UI; API e2e `files.e2e.spec.ts` +
      `files-v2.e2e.spec.ts`; Playwright `files-v2.spec.ts` + `files-v2-fallback.spec.ts` +
      `files.spec.ts`; визуальный QA 1920×1080/1440×900 light/dark; `format:check`, `lint`
      (eslint 0, boundaries 20/20 baseline не вырос, signal-only guard, design:check),
      `typecheck` (api/web/e2e), `test`, `build` (web/api), `docs:index && docs:check && team:check`.
- [x] AC12: ревью `platform-security` PASS; QA `qa-reviewer` PASS по AC1–AC11; документация
      обновлена (CURRENT, reference, AGENTS, PITFALLS, CONTEXT_MANIFEST, package READMEs,
      signal-lab README, journal, статусы spec/plan/ADR, карточка, BOARD, handoff).
      **Закрыто 2026-12-31 релизом:** `platform-security` PASS (Low 1–5 fixed `c356be0`), QA PASS
      AC1–AC11, документация переведена в `deployed`/`done`; production deploy
      `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`8ad2230`) SUCCESS, миграция `0068` (69/88),
      backup/restore-check/rollback/smoke PASS.

## Реализация и приёмка (in_review → deployed, 2026-12-31)

- **Коммиты:** backend — `b71545b` (contracts), `b3b9f69` (DB/0068), `d71fd7c` (files API/quota/
  trash/inline), `8d5e683` (folders API + e2e), `9d68b3c` (migration journal assertion), `22c6e27`
  (split + name/inline hardening), `c356be0` (security Low 1–5); frontend — `bd828fa` (API client +
  core adapter), `5e398f5` (Signal Lab model/icons), `5961ff7` (Signal Lab screen/styles), `b71d3df`
  (polish), `ea4b091` (Playwright). Diff `9a732ba..HEAD`: 79 файлов, +28408/−167.
- **Факт:** миграция `0068_files_v2.sql` additive (`file_folders`, `files.folder_id/favorite/
deleted_at`, гранты `nexter_app`, `NULLS NOT DISTINCT`); в исходниках ветки **69 миграций /
  88 таблиц** (до деплоя T-041 production — 68/87); `FILES_QUOTA_BYTES` default 512 МиБ (1 МиБ–
  10 ГиБ, пустое → default), лимит файла 10 MiB, квота включает корзину, advisory lock; inline по
  allowlist MIME+расширение, канонический `Content-Type`, `nosniff`, `private, no-store`, CSP
  `default-src 'none'; sandbox`, CORP same-origin, html/svg/xml/js/css → 415
  `FILE_INLINE_FORBIDDEN`; все мутации strict-аудит в транзакции; классификатор 10 видов/5 групп
  в `@nexter/contracts/src/files/groups.ts`; старые API/поведение сохранены.
- **UI:** только Signal Lab — `designs/signal-lab/index.tsx` `screens.files = SignalLabFilesScreen`;
  `designs/signal-lab/files/*` + scoped CSS-секция `T-041 Files V2`; данные через
  `features/files/files-v2-data.ts` (пакет не импортирует `@/lib/api`/`fetch`); Signal остаётся со
  старым `FilesPage`/`file-groups.ts` (файлы Signal не изменены).
- **QA (`docs/state/handoffs/2026-12-31-T-041-review.md`):** PASS; contracts 13/88, db 3/4, API unit
  files 6/66, полный API unit 90/517 (+32 skipped), API e2e files 15 + migration 19, web 110/546,
  typecheck/build/lint (boundaries 20/20, baseline 90/14/1/69, guard 955, design:check 2), format,
  Playwright `files-v2`, `files-v2-actions`, `files-v2-fallback`, `files` — 5/5 PASS.
  **Не проверено:** полный root typecheck/build/test; браузерный рендер PDF под CSP (PS проверил
  в Edge); production deploy.
- **Low/Info (не блокируют):** `updatedAt` меняется при favorite/trash/restore; `movedFiles`
  считает файлы корзины; тост 3.2с может перекрыть нижний бар (как в эталоне); `content` доступен
  владельцу и для файла корзины по прямому URL; MIME-гейт без magic bytes.
- **Осознанные отклонения:** квота 512 МиБ (не 5 ГБ прототипа), лимит 10 МБ (не 50 МБ), нативный
  HTML5 DnD (drag-image), реальные фото-фикстуры/миниатюры, move-dialog без счётчика, доп. спек
  `files-v2-actions.spec.ts`, дополнительные вспомогательные модули <600 строк.
- **Production deploy (Task 11, 2026-12-31, выполнено):** merge `feat/T-041-files-workspace` →
  `main` fast-forward `9a732ba → 8ad2230` (push `9a732ba..8ad2230 main -> main`; docs-коммит `8ad2230`,
  28 modified + 8 new, всё docs/README/AGENTS). Pre-deploy backup
  `Backups/prod/dumps/nexter-2026-12-31T00-41-05-774Z.dump.enc` (encrypted 38 942 806 Б SHA-256
  `fdd49f3876cef63a98fc67c3ea68a02bd471fc77717766e2b2f2179a5d6f6b86`; plaintext 38 942 771 Б SHA-256
  `cc345d778445e4a8f0645f51033ce19739feca5bb97d403f5fa517cc3ec93741`; `pg_restore --list` 674
  строки/TOC 663/TABLE DATA 99; decrypt round-trip OK; **реальный restore в disposable БД PASS**
  13.9 c — 87 таблиц/68 миграций, users=1, files=3, transactions=987, audit_log=14364, orphans=0;
  dry-run миграции на restored copy → `Migrations applied`, 69/88, колонки и `NULLS NOT DISTINCT`
  индекс, files=3; plaintext/temp/БД удалены, orphan-туннель убит, порт 55439 свободен).
  Deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3` SUCCESS (created `2026-12-31T00:48:12.890Z`,
  commit `8ad2230`, imageDigest `sha256:594cd6a0…`; preDeploy `Migrations applied`
  `00:49:42.021Z`; app start `00:50:04Z`; `/ready` 200). Production миграция `0068` подтверждена
  read-only SQL (69/88, `file_folders`, `files.deleted_at/favorite/folder_id`, files_count=3,
  индекс с `NULLS NOT DISTINCT`, гранты `nexter_app`). Ассеты byte-equal локальной сборке HEAD:
  `index-Cp_iI7zZ.js` 2 044 338 Б, `index-CRUF1Z6Y.css` 529 254 Б, lazy `index-DExjgb8B.js`
  191 135 Б, `index-AXuTf1p7.css` 500 884 Б; `/login` body 575 Б byte-equal; `/theme.js` 4 889 Б;
  `/ui-config.js` 41 Б (`__NEXTER_HEALTH_ENABLED__ = true`). Smoke: `/health` 200, `/ready` 200,
  `/health` html → 302 `/health/nutrition`; маркеры Files V2 в бандле (`files-v2`, `sl-files`,
  `file-folders`, `/api/v1/file-folders`, `FILES_QUOTA_EXCEEDED`, `Новая папка`); Playwright `/login`
  signal-lab/signal/invalid ok (0 errors); deep links `/files`, `/settings`, `/settings/audit`,
  `/settings/data-quality`, `/settings/system-status`, `/settings/files` → 200 SPA; неавторизованные
  `/api/v1/files`, `/api/v1/files/stats`, `/api/v1/file-folders`, `/api/v1/settings`,
  `/api/v1/dashboard/summary`, `/api/v1/health/status`, `/api/v1/files/:id/content?disposition=inline`
  → 401; секретов/утечек нет. **Не проверялось на production:** авторизованный UI Files V2 и
  inline-заголовки под авторизацией без кредов (QA локально 5/5 Playwright, API e2e 15 + migration 19).
  Pre-existing шум: favicon 404, RPC BSC/Ethereum, DexScreener.
- **Rollback:** цель отката — deployment `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e` (`9a732ba`, образ
  T-040 `sha256:c3aa3157…`, создан `2026-12-30T07:58:17.211Z`, теперь Railway `REMOVED`); откат —
  redeploy образа T-040 / `9a732ba` / `git revert 8ad2230`; схема `0068` «спящая», destructive drop
  не делать; старый код показывает корзину как активные файлы и его `DELETE` жёсткий; fallback UI —
  Signal / `?nexter-design=signal`.

## Проверки (verification commands)

```bash
# контракты / БД
npx pnpm@10.20.0 --filter @nexter/contracts test
npx pnpm@10.20.0 --filter @nexter/contracts typecheck
npx pnpm@10.20.0 --filter @nexter/contracts build
npx pnpm@10.20.0 --filter @nexter/db typecheck
npx pnpm@10.20.0 --filter @nexter/db build

# API unit (без БД) + DB e2e (одноразовая тестовая БД: NEXTER_TEST_DB=1, DATABASE_URL с test,
# SETUP_TOKEN, AUTH_ENCRYPTION_KEY)
npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/files
npx pnpm@10.20.0 --filter @nexter/api typecheck
npx pnpm@10.20.0 --filter @nexter/api build
npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/files.e2e.spec.ts test/files-v2.e2e.spec.ts

# web
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 design:check

# Playwright (после сборки web+api, на одноразовой тестовой БД)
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

## Риски / заметки

- Inline-отдача — новая поверхность XSS/MIME spoofing: строгий allowlist MIME+расширение,
  канонический Content-Type, `nosniff`, `CSP sandbox`, `no-store`; ревью `platform-security`
  обязательно; проверить PDF под `CSP sandbox` в Chromium/Edge (fallback только `sandbox allow-scripts` по согласованию PS).
- Квота включает корзину (иначе бесконечный рост БД); при полной квоте 512 МиБ дамп растёт
  ~+680 МиБ (base64) — residual в CURRENT/OPERATIONS; снижение квоты — env без деплоя;
  `bytea`/S3 — отдельный ADR.
- Лимит списка 200 без пагинации: счётчики вкладок — из `stats`; список папки >200 файлов
  обрезается (residual). Массовые действия >60 объектов могут упереться в rate limit
  60 мутаций/мин (частичные ошибки показываются; bulk — NICE).
- Контракты фиксируются Task 1 до параллельной работы; backend/frontend — в непересекающихся
  путях; `files.service.ts`/`files-screen.tsx` делить (<600 строк); baseline `eslint.config.mjs`
  не растёт (`router.tsx`/`files-page.tsx` не трогаем).
- Откат: предыдущий образ + `?nexter-design=signal`; миграция additive, схема «спящая»; старый
  список не фильтрует `deleted_at` — файлы из корзины могут показываться как активные (оговорка
  rollback-плана, не destructive).
- Production deploy — только Lead/platform-security после QA PASS: свежий encrypted backup →
  restore-check → migrate 0068 → deploy → smoke (см. план Task 11).

## История статусов

| Дата       | Статус      | Кто                                            | Комментарий / ссылка                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------- | ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-30 | ready       | analyst-architect                              | Создана карточка вместе со spec, планом и ADR 0118 по утверждённому владельцем Concept B; ветка `feat/T-041-files-workspace`; backend/frontend/security/QA/docs — по плану Tasks 1–11                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-30 | in_progress | backend-engineer / frontend-engineer           | Backend: contracts `b71545b`, DB/0068 `b3b9f69`, files/folders API `d71fd7c`…`22c6e27`; frontend: API client/core adapter `bd828fa`, Signal Lab UI `5e398f5`/`5961ff7`/`b71d3df`, e2e `ea4b091`                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-31 | in_review   | qa-reviewer / platform-security / docs-curator | `platform-security` PASS после Low 1–5 (`c356be0`); QA **PASS** (0 Critical/High/Medium; отчёт `docs/state/handoffs/2026-12-31-T-041-review.md`); документация обновлена (in_review); AC1–AC11 `[x]`, AC12 `in_progress` до релиза; ждёт merge/backup/migrate/deploy (Task 11)                                                                                                                                                                                                                                                                                     |
| 2026-12-31 | done        | Lead / platform-security / docs-curator        | Production deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, commit `8ad2230`, image `sha256:594cd6a0…`); merge `9a732ba → 8ad2230` + push; pre-deploy encrypted backup `nexter-2026-12-31T00-41-05-774Z.dump.enc` + реальный restore в disposable БД PASS + dry-run миграции PASS; миграция `0068_files_v2` применена (69 миграций/88 таблиц, read-only SQL); smoke/rollback-план готов; AC1–AC12 `[x]`, QA/security PASS; spec `deployed`, plan `done`, CURRENT/journal/BOARD/handoff обновлены; residual — авторизованный prod-smoke и MIME magic bytes |
