---
id: files-v2-integration-2026-12-30
type: spec
title: 'Files V2 «Командная полка» в Signal Lab: папки, корзина, избранное, квота, inline-просмотр'
status: deployed
date: 2026-12-30
owner: analyst-architect
adr: [0118]
plan: docs/work/plans/2026-12-30-files-v2-integration.md
deployed: '2026-12-31: commit 8ad2230, deployment feb5231c-36f8-437f-a55c-d0e1b36647b3 @ 8ad22309831d49b8cc322fea109d29e83a756a0a, image sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f, bundle index-Cp_iI7zZ.js + index-CRUF1Z6Y.css + signal-lab index-DExjgb8B.js + index-AXuTf1p7.css, migration 0068_files_v2 (69 migrations / 88 tables)'
supersedes: []
supersededBy: []
tags: [files, backend, frontend, signal-lab, design-platform, security, migration, quota]
---

# Files V2 — design (T-041)

> Владелец утвердил финальный вариант раздела «Файлы» — **B · «Командная полка»**
> (`Backups/design-preview/files-v2/shelf.html`: иконки с подписями снизу, тёмная шапка, 8 вкладок,
> единый нижний бар, контекстные меню) — и дал распоряжение на интеграцию в продакшн (2026-12-30).
> Источник истины по визуалу и копирайту: `Backups/design-preview/files-v2/README.md`, `shelf.html`,
> `shelf.css`, `shelf.js`, `shelf-icons.js`, `files-core.js`, `files-data.js`, `files-actions.js`,
> `shots/shelf-*.png` (песочница `Backups/` gitignored, не коммитить). Техническая карта:
> `Backups/design-preview/files-v2/backend-map.md` (аудит backend + рекомендации).
> ADR: `docs/adr/0118-files-v2-folders-quota.md`. План: `docs/work/plans/2026-12-30-files-v2-integration.md`.
> Карточка: `docs/state/tasks/T-041-files-v2.md`. Ветка: `feat/T-041-files-workspace`.
>
> **Статус: `deployed`** (2026-12-31) — T-041 `done`: реализация backend/frontend завершена в ветке
> `feat/T-041-files-workspace` (`ea4b091`), ревью `platform-security` PASS после Low-fixes (`c356be0`),
> независимое QA — **PASS** (0 Critical/High/Medium), production deploy выполнен: deployment
> `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, commit `8ad2230`), миграция `0068_files_v2`
> применена (69 миграций / 88 таблиц), backup/restore-check/rollback/smoke PASS; детали — раздел
> «Релиз» ниже. При расхождении с ранними картами `backend-map.md` приоритет у решений этого spec и ADR 0118.

## Intent

Сейчас «Файлы» — плоский список без папок, переименования, перемещения, избранного, корзины,
статистики и inline-просмотра: PDF показывается заглушкой, изображения/аудио — через blob в drawer,
видео не распознаётся, загрузка последовательная с ненастоящим прогрессом, удаление жёсткое,
лимит 200 без серверных счётчиков, MIME доверяется клиенту, аудит мутаций вне транзакции.

Владелец утвердил новый UI «Командная полка» (Concept B) и распорядился интегрировать его в
продакшн. Цель T-041 — дать рабочий файловый инструмент в **Signal Lab** (единственный экран
«Файлы» с папками, вложенностью, drag-and-drop, мультивыбором, контекстными меню, lightbox/PDF/
медиа-превью, корзиной, избранным, квотой и статистикой) при сохранении Signal как
default/fallback со старым UI и API/БД/контрактов, обратно совместимых со старыми клиентами и
интеграциями (заметки, задачи, отчёты песочницы).

## Goals

- **UI только в Signal Lab:** новый экран «Файлы» через `DesignModule.screens` (`files` →
  `SignalLabFilesScreen`), `designs/screens.ts` и `app/router.tsx` не меняются (screen id `files`
  уже есть). Signal-версия `FilesPage` и `file-groups.ts` не меняются.
- **Backend/БД:** папки (`file_folders`) с вложенностью ≤ 10, CRUD, rename/move/favorite,
  удаление с переносом содержимого в корень; `files.folder_id/favorite/deleted_at`; корзина
  (soft-delete/restore/purge/empty); избранное файлов и папок; `GET /api/v1/files/stats`;
  квота `FILES_QUOTA_BYTES` (default 512 МиБ); inline-режим контента с MIME/extension-allowlist
  и безопасными заголовками; транзакционный `strict: true` аудит всех мутаций; owner scope, CSRF,
  валидация имён; миграция `0068_files_v2.sql` (additive) + ADR 0118.
- **Обратная совместимость:** прежние поля/эндпоинты работают; новые поля `fileSchema` —
  optional/default; старые файлы → корень/не избранное/не удалено; интеграции `saveBlobToFiles`/
  `saveDataUrlToFiles` продолжают создавать файлы в корне; существующий `files.spec.ts` (Signal)
  проходит без ослабления ожиданий.
- **UX Concept B:** тёмная командная шапка (заголовок + краткая статистика, поиск по центру,
  «Новая папка», «Загрузить»), 8 вкладок со счётчиками, точечный фон, breadcrumbs + сортировка,
  плотная сетка без карточек (папки — фиолетовые стеклянные `vb-glass-ref-v3`, файлы — плоские
  `vb-flat-v1` 10 типов, фото — миниатюры), тихий hover (только `brightness(1.1)`), монохромное
  выделение без чекбоксов, единый нижний бар для 1 и N, контекстные меню объекта и фона, DnD,
  загрузка с реальным прогрессом (XHR) и проверкой квоты, корзина/избранное, lightbox, PDF в
  новой вкладке (inline), текст/JSON/аудио/видео превью, light/dark, 1920×1080 и 1440×900,
  без overflow и ошибок консоли.
- **Проверяемость:** контракты (Zod) фиксируются до параллельной реализации; unit/API-e2e/
  Playwright/SSR-тесты; ревью `platform-security` (inline/квота/миграция/бэкап/rollback);
  независимое QA; документация (CURRENT/reference/AGENTS/journal/README).

## Non-goals

- Изменение Signal-версии Files UI, `features/files/files-page.tsx`, `features/files/file-groups.ts`,
  `designs/signal/**`, `designs/screens.ts`, `app/router.tsx`, `signal*.css`, `public/theme.js`.
- Менять API/поведение вложений заметок/задач (`task_images`, `note_images`) — они остаются как
  есть; файлы, создаваемые через `POST /api/v1/files` из заметок/задач/песочницы, просто попадают
  в корень.
- Переход на `bytea`/S3/объектное хранилище, шифрование файлов на сервере, версионирование,
  публичные ссылки/шаринг, теги (редактирование), генерация миниатюр на сервере, полнотекстовый
  поиск по содержимому, пагинация/бесконечная лента, bulk-эндпоинт, Range/HEAD-стриминг,
  multipart-загрузка, изменение лимита 10 МиБ на файл, корзина для папок.
- Мобильный редизайн (desktop 1920×1080 и 1440×900; на узких экранах — без горизонтального
  overflow по возможности).
- Production-доступ/деплой исполнителями: push/deploy/бэкап/миграция production — только
  Lead/`platform-security` после QA PASS и одобрения владельца.

## Anti-goals

- Не использовать `useDesign()`/`if (design === ...)` в `features/*`; не дублировать маршруты
  условными страницами — только `DesignModule.screens` через `DesignScreen`.
- Не импортировать `@/lib/api` и не вызывать `fetch`/XHR в `designs/signal-lab/**` (данные — через
  core-адаптер `features/files/files-v2-data.ts` и `lib/api/files.ts`).
- Не писать нескоупленные CSS-селекторы в `designs/signal-lab/styles.css` — все новые правила
  начинаются с `html[data-design='signal-lab']` (включая `[data-theme='dark']`).
- Не отдавать inline `text/html`, `image/svg+xml`, `application/xhtml+xml`, `application/javascript`,
  `application/xml`/`text/xml`, любые `*+xml`/`*+html`; не отражать сырой клиентский MIME/имя в
  заголовках без санитизации; не ослаблять `nosniff`/CSP/CSRF/owner scope.
- Не логировать и не аудитить `data_url`/содержимое файлов; не класть секреты/токены в файлы,
  логи, отчёты; не менять security-гейты свопов/vault/auth.
- Не ослаблять существующие тесты и не удалять старые Signal-проверки; не коммитить
  `Backups/design-preview/**`, скриншоты QA, production-доступ.
- Не делать destructive-миграций/drop-ов; не переписывать существующие данные (`folder_id NULL`,
  `favorite false`, `deleted_at NULL`).

## Constraints

- Стек: pnpm-монорепо, NestJS 11 + Fastify, PostgreSQL 17 + Drizzle, React 19 + Vite + TanStack,
  TypeScript strict. Деньги/Decimal не затрагиваются; размеры/квоты — целые байты (`integer`/JS
  number безопасно до 2^53; лимиты ≤ 10 ГиБ).
- UI-копия русская; идентификаторы/комментарии английские. Запрещённые `signal-only-guard` слова
  (`studio`, `ui2`, `data-ui`, …) в коде/тестах не использовать.
- Все новые/изменённые файлы ≤ 600 строк (крупные делятся по ответственности); существующий
  baseline `eslint.config.mjs` (`90/14/1/69`) не растёт; `app/router.tsx` (719) и
  `features/files/files-page.tsx` (1105 в baseline) не трогаются.
- `packages/contracts` — единый источник Zod-схем и классификатора; после изменений собирать
  `pnpm build:packages` / `--filter @nexter/contracts build` перед typecheck web/api.
- Мутации — в транзакции с `audit.log(..., { executor: tx, strict: true })`; владелец (`userId`)
  в каждом запросе; CSRF/Origin — глобальные guard'ы. Формат ошибки — существующий
  `{ error: { code, message, details?, requestId } }`.
- Файлы хранятся в PostgreSQL (`data_url`), без шифрования — осознанный выбор владельца; квота
  ограничивает объём.
- Дизайн-платформа (ADR 0117): `Signal Lab` — отдельный пакет; `pnpm design:check` обязателен.
- Обязательные проверки: `format:check`, `lint` (eslint + boundaries 20/20 + signal-only guard +
  design:check), `typecheck` (api/web/e2e), `test` (contracts/db/api/web), `build` (web/api),
  `docs:index && docs:check && team:check`, целевые Playwright-спеки на одноразовой тестовой БД.

## Зафиксированные решения (по спорным местам)

1. **Модель папок.** Таблица `file_folders` (id, user_id, name, parent_id, favorite, timestamps).
   Вложенность ≤ `FILE_FOLDER_MAX_DEPTH = 10`; запрет циклов; имя 1–120 (trim, схлопывание
   пробелов, без control-chars, без `\ / : * ? " < > |`, не `.`/`..`); уникальность имени среди
   соседей по родителю (case-insensitive, `NULLS NOT DISTINCT` для корня) → `409 FOLDER_NAME_TAKEN`.
   `favorite` — и у папок, и у файлов (в UI «Избранное» показывает оба).
2. **Удаление непустой папки (по прототипу).** Папка удаляется физически; её **прямые** файлы и
   **прямые** подпапки переносятся в корень (`ON DELETE SET NULL`), поддеревья подпапок остаются
   целыми; ничего не теряется. Корзины для папок нет. Текст подтверждения: «Файлы и вложенные
   папки переместятся в корень хранилища — без потери данных.» Тосты: «Папка удалена · файлов
   перемещено в корень: N». `DELETE /file-folders/:id` возвращает `{ movedFiles, movedFolders }`.
   (Вложенные подпапки не «выравниваются» в корень — переносятся только прямые дети; это
   однозначная семантика FK `SET NULL`, файлы внутри перенесённых подпапок остаются в них.)
3. **Корзина — только для файлов.** `files.deleted_at`: `DELETE /files/:id` = soft-delete;
   `POST /files/:id/restore`; `DELETE /files/:id?purge=true` (только для файла в корзине, иначе
   `409 FILE_NOT_TRASHED`); `POST /files/trash/empty` (массовая очистка, `{purgedCount, freedBytes}`).
   Восстановление возвращает файл в его `folder_id` (если папка удалена — уже корень). В корзине
   файл не перемещается/не переименовывается (`PATCH` → `409 FILE_TRASHED`), доступны
   «Восстановить», «Удалить навсегда», «Очистить».
4. **Квота.** `FILES_QUOTA_BYTES` (env, default **512 МиБ** = 536 870 912 Б; допустимо 1 МиБ–10 ГиБ).
   `totalBytes`/`usedBytes` = `SUM(size_bytes)` по всем файлам владельца, **включая корзину**
   (место освобождается только окончательным удалением/очисткой). `filesCount` — активные;
   `trashCount` — корзина; `byGroup` — активные. Загрузка проверяет квоту в транзакции под
   `pg_advisory_xact_lock(hashtext('files_quota:' || user_id))`; превышение → `413 FILES_QUOTA_EXCEEDED` с `details { usedBytes, quotaBytes, fileBytes }`.
5. **Лимит файла остаётся 10 МиБ** (`FILE_MAX_BYTES`, JSON body 15 МиБ, DB CHECK без изменений).
   Прототипные «50 МБ» не переносим; UI пишет «до 10 МБ на файл» и проверяет размер до отправки.
   Хранилище — PostgreSQL `data_url` на MVP (рекомендация backend-map §4.4).
6. **Inline-контент** — `GET /api/v1/files/:id/content?disposition=inline` по allowlist
   «MIME + расширение» (см. § API/Security). Без параметра — прежний attachment-ответ без
   изменений. Неразрешённый тип → `415 FILE_INLINE_FORBIDDEN`. Range/HEAD не делаем.
7. **Список/поиск/сортировка — на сервере** (limit 200, без пагинации в MVP); счётчики вкладок и
   шапки — из `GET /api/v1/files/stats` (не из загруженных ≤200 строк). «Все» показывает текущую
   папку; type/favorites/trash вкладки — глобальные разделы. Папки — отдельный плоский
   `GET /api/v1/file-folders`. Поиск: по имени (файлы — `ilike` с экранированием `% _ \`, папки —
   на клиенте по полному списку); при поиске в «Все»/папке — по всему активному хранилищу
   (файлы+папки), в type/trash/favorites — внутри раздела. Сортировка: `updated | created | name | size | type` + `direction`; папки сортируются по имени.
8. **Классификация видов/групп** — общая в `@nexter/contracts/src/files/groups.ts`:
   10 видов (`pdf, doc, sheet, text, json, image, audio, video, archive, other`) для иконок и
   5 групп вкладок (`documents = pdf/doc/sheet/text/json`, `images`, `media = audio+video`,
   `archives`, `other`). Сигнальные `file-groups.ts` не трогаем.
9. **Аудит (strict, в транзакции):** `file.created`, `file.updated` (rename/move/favorite),
   `file.trashed`, `file.restored`, `file.purged`, `file.trash_emptied`, `folder.created`,
   `folder.updated`, `folder.deleted`. В `before/after` — только метаданные (id, name, mimeType,
   sizeBytes, folderId, favorite, deletedAt, sourceKind/sourceId); без `data_url`.
10. **UI — только Signal Lab.** `designs/signal-lab/index.tsx` добавляет `files: SignalLabFilesScreen`; `designs/screens.ts`/`app/router.tsx` не меняются; CSS — новая секция
    `T-041 Files V2` в конце `designs/signal-lab/styles.css` (scoped). Клиентское состояние
    (папка/вкладка/поиск/сортировка/выделение) — локальное React-состояние, без URL-параметров;
    после reload — корень/«Все». Переключение дизайна Signal ↔ Signal Lab работает без перезагрузки.
11. **Мультивыбор/массовые действия** — последовательные вызовы на объект (без bulk-эндпоинта);
    частичные ошибки показываются тостом/сообщением, успешные объекты остаются применёнными,
    списки/статистика инвалидируются. Ограничение rate limit (60 мутаций/мин) — известный риск.
12. **Загрузка** — XHR с `upload.onprogress` (base64 JSON через `POST /api/v1/files`), по одному
    файлу последовательно, в текущую папку (в корне, в избранном/корзине/типе — в корень или
    последнюю открытую папку; зафиксировать: в смарт-разделах загрузка идёт в корень, в папке —
    в эту папку). После успеха — инвалидация списка/статистики/папок, тост/ошибка.
13. **Тексты/визуал** — из утверждённого `shelf.html`/`shelf.css`; отклонения только
    вынужденные (лимит 10 МБ вместо 50 МБ; названия папок до 120 символов вместо 48 в прототипе;
    счётчики/статусы из реального API). Числовые метрики геометрии — см. Acceptance Criteria AC3.

## Acceptance Criteria

- [x] **AC1 (Signal не изменён):** `designs/signal/**`, `features/files/files-page.tsx`,
      `features/files/file-groups.ts`, `signal*.css`, `public/theme.js`, `designs/screens.ts`,
      `app/router.tsx` не изменены; в Signal `/files` рендерится старый UI; существующий
      `apps/e2e/tests/files.spec.ts` проходит без изменения ожиданий; старые Signal-спеки не
      ослаблены.
- [x] **AC2 (только Signal Lab):** `designs/signal-lab/index.tsx` экспортирует `screens.files = SignalLabFilesScreen`; при `data-design='signal-lab'` `/files` показывает Concept B, при
      `data-design='signal'` — старый UI; переключение дизайна без перезагрузки; `pnpm design:check` PASS; в `designs/signal-lab/**` нет импорта `@/lib/api` и вызовов `fetch`;
      все новые CSS-селекторы начинаются с `html[data-design='signal-lab']`.
- [x] **AC3 (визуал по прототипу):** тёмная командная шапка Concept B: `h1` «Файлы» + строка
      статистики `data-testid="header-stats"` формата `N файлов · M папок · X из Y` (реальная
      квота из stats), поиск по центру (grid `1fr minmax(320px,480px) 1fr`, placeholder «Поиск по
      файлам», Ctrl+K, крестик), ровно одна кнопка «Новая папка» и primary «Загрузить» справа;
      8 вкладок (Все, Документы, Изображения, Аудио и видео, Архивы, Другое, Избранное, Корзина)
      со счётчиками; точечный фон; breadcrumbs + счётчик + сортировка/направление; сетка только
      иконок: `repeat(auto-fill, 128px)`, gap `13px 10px`, `justify-content:start` — 13 колонок @1920,
      9 @1440; папки — стеклянные `vb-glass-ref-v3` (84×82, единая фиолетовая палитра, 92px / 88px
      @1440), файлы — плоские `vb-flat-v1` (10 типов/цветов/подписей, 74px / 72px @1440), фото —
      миниатюры 92×68 / 86×64, только иконка + имя (1–2 строки, ellipsis, `title`, без карточек,
      метаданных, бейджей, чекбоксов, «…», звёзд). Тексты кнопок/меню/пустых состояний/ошибок —
      из прототипа (русские).
- [x] **AC4 (взаимодействия):** hover — без подложки/рамки/тени, только осветление иконки
      (`brightness(1.1)`), папка раскрывается; `:focus-visible` контур; клик / Ctrl+клик /
      Shift+клик (порядок сетки: папки → файлы) и клик по пустому месту/Esc снимают выделение;
      выбранные иконки монохромные (`grayscale(1) brightness(.45)`), без фонового квадрата;
      единый нижний бар `data-testid="selection-bar"` для 1 и N (Открыть, Скачать, Переименовать,
      Переместить в…, В избранное/Убрать, Удалить, Снять выделение; в корзине — Восстановить /
      Удалить навсегда), `padding-bottom: 92px` у тела при выборе; ПКМ по файлу/папке — меню
      объекта (`data-context-kind="file|folder"`), ПКМ по пустому месту — фоновое меню
      (`data-context-kind="background"`: Выбрать файл, Создать папку, Сортировка: По изменению/
      По имени/По размеру/По типу + направление, при выборе — Снять выделение); меню у курсора,
      клампятся по viewport, закрываются кликом вне/Esc, клавиатура (стрелки/Enter), фокус
      возвращается; двойной клик: папка — открыть (breadcrumbs), PDF — новая вкладка браузера
      (`/api/v1/files/:id/content?disposition=inline`, `rel=noopener`), изображение — lightbox
      (тонирование, ‹ ›, счётчик `N / M`, ×, Esc, ←/→, клик по фону), текст/JSON — окно превью
      (без HTML-инъекций; JSON pretty-print, ошибка парсинга — сырой текст), аудио/видео —
      проигрыватель (`<audio controls>`/`<video controls>` на inline URL); DnD: файл/папка на
      плитку папки, на фоновую область (текущая папка) и на breadcrumbs-предков/корень, подсветка
      цели, запрет self/цикла/недопустимых, ghost + тост; загрузка файлов кнопкой, из фонового
      меню и drag-and-drop ОС на страницу: прогресс по каждому файлу, проверка размера (10 МБ) и
      квоты (клиент+сервер), ошибки по-русски; создание/переименование/перемещение/удаление папок
      с модалками и валидацией; корзина (восстановление, удаление навсегда, «Очистить»), избранное
      (файлы+папки), поиск/фильтры/сортировка/смена вкладок, пустые состояния (папка, раздел,
      избранное, корзина, поиск) и состояния загрузки/ошибки с «Повторить»; light/dark;
      1920×1080 и 1440×900 без горизонтального overflow/наложений; 0 ошибок консоли.
- [x] **AC5 (папки API/БД):** `file_folders` + `files.folder_id/favorite/deleted_at` в схеме и
      миграции `0068_files_v2.sql` (additive, гранты `nexter_app`); `GET/POST/PATCH/DELETE /api/v1/file-folders`; вложенность ≤10 (`FOLDER_DEPTH_EXCEEDED`), циклы/self
      (`FOLDER_CYCLE`), дубль имени (`FOLDER_NAME_TAKEN`), невалидное имя/длина 120
      (`FOLDER_NAME_INVALID`/`FOLDER_NAME_REQUIRED`), чужая/несуществующая папка (404); удаление
      папки переносит прямые файлы/подпапки в корень и возвращает `{movedFiles, movedFolders}`;
      favorite папок; все мутации owner-scoped, в транзакции, audit strict (`folder.created/ updated/deleted`).
- [x] **AC6 (файлы API):** `PATCH /api/v1/files/:id` (rename/move/favorite, ≥1 поле; валидация
      имени 255/запрещённые символы; дубль активного имени в целевой папке → 409; move в чужую/
      несуществующую папку → 404; для файла в корзине → 409); `DELETE /api/v1/files/:id` =
      soft-delete (файл исчезает из списка Signal и Signal Lab, остаётся в корзине);
      `?purge=true` только для файла в корзине; `restore`; `trash/empty`; список фильтрует
      `deleted_at IS NULL` по умолчанию, поддерживает `folderId` (uuid/root), `favorite`,
      `trashed`, `group`, `search` (экранирование), `sort` (updated/created/name/size/type),
      `direction`, `limit ≤200`; без параметров — прежнее поведение (все активные файлы); все
      мутации audit strict (`file.created/updated/trashed/restored/purged/trash_emptied`).
- [x] **AC7 (квота/статистика):** `FILES_QUOTA_BYTES` в env-схеме (целое 1 МиБ–10 ГиБ, default
      512 МиБ) + `.env.example`; `GET /api/v1/files/stats` (до `:id`-маршрутов): `filesCount`
      (активные), `foldersCount`, `favoritesCount` (файлы+папки), `trashCount`, `totalBytes`
      (включая корзину), `quotaBytes`, `byGroup` (5 групп: count+bytes активных),
      `folderObjectsCount` при `?folderId=`; превышение квоты при загрузке → `413 FILES_QUOTA_EXCEEDED` с `details`; проверка квоты и вставка в одной транзакции под
      advisory-lock; UI-шапка показывает реальную квоту; unit-тест на конкурентную/пороговую
      проверку; e2e stats/квота.
- [x] **AC8 (inline/безопасность):** `GET /api/v1/files/:id/content?disposition=inline`:
      allowlist MIME+расширение (PDF, png/jpeg/webp/gif/avif/bmp, audio/mpeg|mp4|ogg|wav|webm|aac|
      flac, video/mp4|webm|ogg, text/plain, application/json, text/csv), канонический
      `Content-Type`, `Content-Disposition: inline` c ASCII+RFC5987, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`; html/svg/xml/js/css и прочее →
      `415 FILE_INLINE_FORBIDDEN`; без параметра — прежний attachment/`application/octet-stream`
      ответ (e2e существующий проходит); PDF реально открывается в новой вкладке Chromium/Edge;
      CSP приложения не меняется (inline URL same-origin).
- [x] **AC9 (миграция/ADR/бэкап):** ADR 0118 принят и в `docs/adr/INDEX.md`;
      `packages/db/drizzle/0068_files_v2.sql` + snapshot/journal; гранты `nexter_app`;
      drizzle-схема/типы собираются; план бэкапа/rollback зафиксирован (fresh encrypted backup →
      migrate → deploy → smoke; откат — предыдущий образ, схема «спящая»; оговорка про видимость
      корзины в старом UI). Production-деплой — отдельный шаг Lead/`platform-security`.
- [x] **AC10 (обратная совместимость):** `fileSchema` новые поля optional/default; старый API
      клиент/новый web совместимы в обе стороны; `saveBlobToFiles`/`saveDataUrlToFiles` и
      интеграции заметок/задач/песочницы работают без изменений (файл в корне); существующие
      файлы получают `folderId null`, `favorite false`, `deletedAt null`; `packages/contracts`
      собирается; старые API/веб-тесты не сломаны.
- [x] **AC11 (тесты/гейты):** новые unit/SSR-тесты контрактов (классификатор, схемы), API
      unit (имена, глубина/цикл, SQL-классификатор, inline-allowlist/заголовки, квота), API e2e
      на тестовой БД (`files.e2e.spec.ts` расширен или `files-v2.e2e.spec.ts`: папки CRUD/цикл/
      глубина/дубль/удаление-в-корень, upload в папку/квота/дубль имени, update/trash/restore/
      purge/empty, favorites, stats, inline headers/415, owner scope), Playwright
      `files-v2.spec.ts` (+ `files-v2-fallback.spec.ts`/helper) и существующий `files.spec.ts`;
      визуальный/геометрический QA 1920×1080/1440×900 light/dark; `format:check`, `lint` (eslint
      0, boundaries 20/20 baseline без роста, signal-only guard, design:check), `typecheck`
      (api/web/e2e), `test`, `build` web/api, `docs:index && docs:check && team:check`.
- [x] **AC12 (ревью/документы):** ревью `platform-security` (inline/XSS/MIME, квота, миграция,
      бэкап/rollback) — PASS; QA `qa-reviewer` — PASS по AC1–AC11; документация обновлена
      (`docs/state/CURRENT.md`, `docs/reference/{DATA_MODEL,API,SECURITY,OPERATIONS}.md`,
      `apps/{api,web}/AGENTS.md`, `docs/agent/{PITFALLS,CONTEXT_MANIFEST}.md`,
      `packages/{db,contracts}/README.md`, `apps/web/src/designs/signal-lab/README.md`,
      `docs/journal/2026-12.md`, статусы spec/plan/ADR, карточка, BOARD, handoff).
      **Закрыто 2026-12-31 релизом:** `platform-security` PASS (Low 1–5 fixed `c356be0`), QA PASS
      по AC1–AC11, production deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`8ad2230`) SUCCESS,
      документация переведена в `deployed`/`done` (Task 11 выполнен).

## UX / состояния / ошибки

- **Терминология/области:** «Все» — текущая папка (папки + файлы) или весь активный архив при
  поиске; type-вкладки, «Избранное» и «Корзина» — глобальные разделы (breadcrumbs: `Хранилище › Раздел`). Переход в папку из избранного/поиска открывает её в «Все». В смарт-разделах загрузка
  идёт в корень (или последнюю открытую папку, если она ещё существует).
- **Загрузка/ошибки:** первичная загрузка списка/папок/статистики — компактный индикатор или
  пустое состояние без «прыжков»; ошибка запроса — сообщение с кнопкой «Повторить» (русский текст
  через `toRussianError`/код ошибки); 413 квота — сообщение сервера «Недостаточно места: занято X
  из Y»; слишком большой файл — «Файл «имя» больше 10 МБ»; неподдерживаемый inline — открыть
  скачивание/сообщение «Предпросмотр недоступен — скачайте файл»; ошибка сети при загрузке —
  возврат к прежнему состоянию, прогресс строки показывает ошибку.
- **Пустые состояния:** корень («В хранилище пока пусто»), папка («В папке «…» пока пусто»),
  раздел типа, избранное, корзина, поиск («Ничего не найдено» + «Сбросить поиск») — тексты и
  CTA из прототипа (`data-testid="empty-state"`, `data-empty-kind`).
- **Модалки/подтверждения:** создание/переименование папки и файла (валидация на клиенте и
  сервере, ошибка под полем `role="alert"`, автофокус, Enter — подтвердить, Esc — закрыть);
  перемещение (дерево папок с исключением поддерева/текущей папки, `role="listbox"`, текущая
  недоступна); удаление файла → «Удалить в корзину?»; удаление папки → «Удалить папку «X»?» с
  текстом про перенос в корень; удаление навсегда/очистка корзины — danger-подтверждение.
- **Lightbox:** тёмный оверлей; изображения текущего видимого списка (включая фото из папки/
  раздела), счётчик `N / M`, имя, ‹ › (циклически), точки, × / Esc / клик по фону; стрелки
  клавиатуры; загрузка соседних изображений; блокировка скролла body; возврат фокуса.
- **Быстрое превью:** текст/JSON (до 600 КБ; больше — «Файл слишком большой для предпросмотра —
  скачайте»; JSON `JSON.parse` + pretty-print, при ошибке — исходный текст), аудио/видео с
  нативными контролами (inline URL, без автоплея), закрытие ×/Esc/клик по фону; для прочих
  типов (архивы, офисные, SVG, HTML) — только скачивание/сообщение.
- **Доступность:** плитки — `role="button"`, `tabindex=0`, `aria-selected`, `aria-label` с
  типом/размером, Enter открывает, Space/клик выбирает; меню `role="menu"/"menuitem"` с
  клавиатурной навигацией и возвратом фокуса; модалки `role="dialog" aria-modal="true"`;
  `:focus-visible` только с клавиатуры; контраст текста в light/dark.
- **Тёмная тема:** через существующий `data-theme` на `html` (Signal Dark); все V2-селекторы
  scoped под `html[data-design='signal-lab']`, dark-варианты — `html[data-design='signal-lab'] [data-theme='dark']`/`html[data-theme='dark'][data-design='signal-lab']`.

## Влияние на API / контракты / модель данных

### Контракты (`packages/contracts/src/files/`)

- `groups.ts` (новый): `FILE_KINDS`/`FileKind`, `FILE_GROUPS`/`FileGroup` (5 групп вкладок),
  `FILE_KIND_EXTENSIONS`, `FILE_KIND_MIME_PREFIXES`/`FILE_KIND_MIME_RULES`, `fileKindOf(name, mimeType)`, `fileGroupOfKind(kind)`, `fileGroupOf(file)`. Экспорт через `files.ts`/`index.ts`.
- `files.ts` (расширение, обратно совместимо):
  - `fileSchema` += `folderId: z.uuid().nullable().optional().default(null)`,
    `favorite: z.boolean().optional().default(false)`,
    `deletedAt: z.iso.datetime().nullable().optional().default(null)`.
  - `fileListQuerySchema`: `sort: updated|created|name|size|type` (default updated), `direction`,
    `limit 1..200` (default 200), `folderId: z.union([z.uuid(), z.literal('root')]).optional()`,
    `favorite?: booleanQuery`, `trashed?: booleanQuery`,
    `group?: z.enum(['documents','images','media','archives','other'])`.
  - `fileCreateRequestSchema` += `folderId: z.uuid().nullable().optional()`.
  - `fileUpdateRequestSchema = { name?: 1..255, folderId?: uuid|null, favorite?: boolean }` с
    `.refine(at least one key)`; `fileDeleteQuerySchema = { purge?: booleanQuery }`;
    `fileContentQuerySchema = { disposition: z.enum(['inline','attachment']).default('attachment') }`;
    `fileStatsQuerySchema = { folderId?: uuid|'root' }`;
    `fileStatsSchema = { filesCount, foldersCount, favoritesCount, trashCount, totalBytes, quotaBytes, byGroup: Record<FileGroup, { count, bytes }>, folderObjectsCount?: int }`;
    `fileTrashEmptyResponseSchema = { purgedCount, freedBytes }`.
  - `booleanQuery = z.enum(['true','false']).transform(v => v === 'true')` (не
    `z.coerce.boolean()`, где строка `"false"` даёт `true`).
- `folders.ts` (новый): `FILE_FOLDER_NAME_MAX = 120`, `FILE_FOLDER_MAX_DEPTH = 10`,
  `fileFolderSchema = { id, name, parentId: uuid|null, favorite, createdAt, updatedAt }`,
  `fileFoldersResponseSchema = { data: FileFolder[] }`,
  `fileFolderCreateRequestSchema = { name: 1..120, parentId?: uuid|null }`,
  `fileFolderUpdateRequestSchema = { name?, parentId?: uuid|null, favorite? }` (≥1 поле),
  `fileFolderDeleteResponseSchema = { movedFiles, movedFolders }`.
- Экспорт новых файлов в `packages/contracts/src/index.ts` (рядом с `./files/files`) и барреле
  домена при наличии; сборка `pnpm --filter @nexter/contracts build`.

### Схема БД (`packages/db/src/schema/files.ts`, миграция `0068_files_v2.sql`)

- `file_folders`: `id uuid PK default gen_random_uuid()`, `user_id uuid NOT NULL → users ON DELETE CASCADE`, `name text NOT NULL`, `parent_id uuid NULL → file_folders(id) ON DELETE SET NULL`,
  `favorite boolean NOT NULL DEFAULT false`, `created_at/updated_at timestamptz NOT NULL DEFAULT now()`.
- Ограничения/индексы: `CHECK char_length(name) BETWEEN 1 AND 120`;
  `CHECK (parent_id IS NULL OR parent_id <> id)`; `INDEX (user_id, parent_id)`;
  `UNIQUE INDEX (user_id, parent_id, lower(name)) NULLS NOT DISTINCT`.
- `files` += `folder_id uuid NULL → file_folders(id) ON DELETE SET NULL`,
  `favorite boolean NOT NULL DEFAULT false`, `deleted_at timestamptz NULL`;
  `INDEX (user_id, folder_id, updated_at)`, `INDEX (user_id, deleted_at)`.
- Миграция генерируется `pnpm db:generate` как `0068_files_v2.sql` (+ `meta/0068_snapshot.json`,
  `meta/_journal.json`), затем дописывается `DO $$ ... GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "file_folders" TO nexter_app ... $$` (как в `0065_files.sql`). Только additive; существующие
  строки `files` не переписываются. DB unique для имён файлов не вводится (возможные дубли в
  прод-данных; контроль в сервисе).
- `packages/db/src/schema/files.ts` экспортирует `fileFolders`/`FileFolderRecord`; типы
  `FileRecord` обновляются.

### API (`apps/api/src/modules/files/`, `apps/api/src/shared/config/env.ts`)

| Метод  | Путь                        | Поведение                                                                                                                                                                                                                                                                                                                  |
| ------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/files`             | список активных по умолчанию; фильтры `folderId` (`root` → `folder_id IS NULL`; uuid — проверка владельца → 404), `favorite`, `trashed=true`, `group`, `search` (ilike с escape `%_\\`), `sort`/`direction`/`limit`; сортировка с tie-break по имени; `trashed=true` + остальные фильтры комбинируются                     |
| POST   | `/api/v1/files`             | декод data URL (10 МиБ), валидация имени, `folderId`, авто-суффикс ` (N)` при дубле активного имени, квота+вставка в tx под advisory-lock, strict audit `file.created`                                                                                                                                                     |
| PATCH  | `/api/v1/files/:id`         | rename/move/favorite (≥1 поле); 404; `FILE_TRASHED` для корзины; проверка целевой папки; дубль имени → 409; strict audit `file.updated`                                                                                                                                                                                    |
| DELETE | `/api/v1/files/:id`         | soft-delete (`deleted_at=now()`, idempotent для уже удалённого? — повторный вызов возвращает 200 без второй записи аудита); `?purge=true` — только если `deleted_at IS NOT NULL` (иначе 409 `FILE_NOT_TRASHED`), hard delete + audit `file.purged`                                                                         |
| POST   | `/api/v1/files/:id/restore` | снять `deleted_at` (идемпотентно; audit `file.restored` только при изменении), вернуть `FileItem`                                                                                                                                                                                                                          |
| POST   | `/api/v1/files/trash/empty` | удалить все файлы владельца с `deleted_at IS NOT NULL` в tx + audit `file.trash_emptied` (`{count, bytes, ids}`), вернуть `{purgedCount, freedBytes}`; объявить до `:id`-маршрутов                                                                                                                                         |
| GET    | `/api/v1/files/stats`       | `filesCount` (active), `foldersCount`, `favoritesCount` (active favorite files + favorite folders), `trashCount`, `totalBytes` (all, включая корзину), `quotaBytes` (`env.FILES_QUOTA_BYTES`), `byGroup` (active, 5 групп), `folderObjectsCount?` при `folderId` (прямые папки + активные файлы папки); до `:id`-маршрутов |
| GET    | `/api/v1/files/:id/content` | `disposition=inline` по allowlist (см. Security) → 415 при запрете; по умолчанию/attachment — прежний ответ без изменений; owner-scoped; содержимое из `data_url`                                                                                                                                                          |
| GET    | `/api/v1/file-folders`      | плоский список папок владельца (по имени), `{data}`                                                                                                                                                                                                                                                                        |
| POST   | `/api/v1/file-folders`      | `{name, parentId?}`; parent владельца (404), глубина ≤10 (409), дубль имени (409), strict audit `folder.created`                                                                                                                                                                                                           |
| PATCH  | `/api/v1/file-folders/:id`  | rename/move/favorite; self/цикл (409 `FOLDER_CYCLE`), глубина (409), дубль имени (409), strict audit `folder.updated`                                                                                                                                                                                                      |
| DELETE | `/api/v1/file-folders/:id`  | удалить папку; FK переносит прямые файлы/подпапки в корень; вернуть `{movedFiles, movedFolders}`; strict audit `folder.deleted`                                                                                                                                                                                            |

- **Ошибки:** `FOLDER_NOT_FOUND` 404; `FOLDER_NAME_REQUIRED`/`FOLDER_NAME_INVALID`/
  `FILE_NAME_REQUIRED`/`FILE_NAME_INVALID` 400; `FOLDER_NAME_TAKEN`/`FILE_NAME_TAKEN`/
  `FOLDER_CYCLE`/`FOLDER_DEPTH_EXCEEDED`/`FILE_NOT_TRASHED`/`FILE_TRASHED` 409;
  `FILES_QUOTA_EXCEEDED` 413 (`details: {usedBytes, quotaBytes, fileBytes}`, русское сообщение);
  `FILE_INLINE_FORBIDDEN` 415; существующие `NOT_FOUND`/`FILE_TOO_LARGE`/`FILE_EMPTY`/
  `FILE_INVALID_DATA`/`FILE_CREATE_FAILED` сохраняются.
- **Валидация имён:** trim, схлопывание внутренних пробелов, удаление control-chars; пустое →
  `*_NAME_REQUIRED`; `.`/`..` или символы `\ / : * ? " < > |` → `*_NAME_INVALID`; длина ≤255
  (файл, обрезать/отклонить: отклонять >255? Для совместимости upload: существующий create
  обрезал до 255; фиксируем: upload — нормализация и проверка `>255 → FILE_NAME_INVALID`;
  rename — 400) и ≤120 (папка). Уникальность имён: папки — unique-индекс + 409; файлы — сервис
  (rename/upload).
- **Квота:** `envSchema` += `FILES_QUOTA_BYTES: z.coerce.number().int().min(1024*1024).max(10* 1024**3).default(512*1024*1024)`; `.env.example` строка `FILES_QUOTA_BYTES=536870912`.
- **Аудит:** все перечисленные мутации — `db.transaction(async tx => { ... await audit.log({...}, {executor: tx, strict: true}); })`; `before/after` — без `data_url`.
- **Модуль:** `files.module.ts` регистрирует `FilesController`, `FileFoldersController`,
  `FilesService`, `FilesFoldersService`; сервисы/хелперы делятся на файлы <600 строк
  (`files.service.ts`, `files-folders.service.ts`, `files-folders.controller.ts`,
  `files-sql.ts` (SQL-классификатор/сортировка/escape), `files-inline.ts` (allowlist/заголовки),
  `files-naming.ts` (валидация имён), `files-tree.ts` (глубина/цикл — чистые функции для unit)).
  Импорты между файлами одного модуля разрешены (правило границ — про межмодульные импорты).

## Security / audit / rollback

- **Inline-allowlist (канонические MIME → расширения):**
  `application/pdf` → `pdf`; `image/png` → `png`; `image/jpeg` → `jpg,jpeg`; `image/webp` →
  `webp`; `image/gif` → `gif`; `image/avif` → `avif`; `image/bmp` → `bmp`; `audio/mpeg` → `mp3`;
  `audio/mp4` → `m4a`; `audio/ogg` → `ogg,oga`; `audio/wav` → `wav`; `audio/webm` → `weba`;
  `audio/aac` → `aac`; `audio/flac` → `flac`; `video/mp4` → `mp4`; `video/webm` → `webm`;
  `video/ogg` → `ogv,ogg`; `text/plain` → `txt,md,log`; `application/json` → `json`;
  `text/csv` → `csv`.
  Всегда запрещено inline: `text/html`, `image/svg+xml`, `application/xhtml+xml`,
  `application/javascript`, `text/javascript`, `application/xml`, `text/xml`, любые `*+xml`/
  `*+html`, CSS, всё вне таблицы. Проверяются и сохранённый `mime_type` (нормализованный
  lower/trim), и расширение имени (lowercase); несовпадение семейства → 415.
- **Inline-заголовки:** `Content-Type: <канонический из таблицы>`;
  `Content-Disposition: inline; filename="<ASCII sanitized>"; filename*=UTF-8''<encodeURIComponent>`;
  `X-Content-Type-Options: nosniff`; `Cache-Control: private, no-store`;
  `Content-Security-Policy: default-src 'none'; sandbox`; `Cross-Origin-Resource-Policy: same-origin`. Attachment-ответ — без изменений (`application/octet-stream`, `attachment`,
  `nosniff`, `private, no-store`).
- **CSP приложения:** не меняется — `img-src 'self' data: https:`, `media-src 'self' data:`;
  inline-URL same-origin уже разрешён; `blob:` не нужен (blob-fallback не используется).
- **XSS/инъекции:** имена не используются как пути/URL без кодирования; React-экранирование
  текста; текст/JSON превью рендерится как текст (`<pre>`), не HTML; заголовки санитизируются
  (ASCII fallback + RFC 5987); SQL — только Drizzle/параметры (ilike-паттерн экранируется).
- **CSRF/owner scope:** глобальные `AuthGuard`/`CsrfGuard`; каждый select/update/delete по
  `id` + `user_id`; чужие id → 404; целевая папка/родитель проверяются на владельца.
- **DoS/квота:** advisory-lock на пользователя при загрузке; квота включает корзину; лимит
  10 МиБ/файл и body 15 МиБ; rate limit 60 мутаций/мин сохраняется (массовые операции >60
  объектов могут получить `RATE_LIMITED` — UI показывает ошибку; bulk-эндпоинт — NICE).
- **Аудит:** все мутации — strict в той же транзакции; секретов/содержимого в `audit_log` нет.
- **Бэкап/rollback:** pre-deploy свежий шифрованный `pg_dump` (включает `file_folders` и новые
  колонки); restore-drill/`pg_restore --list`; миграция additive; откат — предыдущий образ +
  `?nexter-design=signal` для мгновенного возврата старого UI. Схема остаётся «спящей»; старый
  код игнорирует новые поля, но его список не фильтрует `deleted_at` (файлы корзины могут
  отобразиться как активные) — зафиксировано как rollback-оговорка. Destructive drop — отдельным
  ADR/одобрением владельца, не в T-041.
- **Рост БД/дампа:** при полной квоте 512 МиБ base64 ≈ +680 МиБ к дампу; мониторинг размера —
  residual в `CURRENT.md`/`OPERATIONS.md`; снижение квоты — env без деплоя; `bytea`/S3 — later.

## Frontend: где и что (Signal Lab)

- `apps/web/src/designs/signal-lab/index.tsx` — `screens: { ...settings, files: SignalLabFilesScreen }`.
- `apps/web/src/designs/signal-lab/files/`:
  - `files-model.ts` — константы/чистые функции: 8 вкладок (id, label, icon), сортировки
    (`updated/name/size/type` + labels), `buildFolderTree`, `folderPath`/`breadcrumbs`,
    `subtreeIds`, `folderChildren`, `renameDuplicateFile`, `formatStorageBytes`, `pluralObjects`,
    `resolveVisibleFolders/Files` (по вкладке/поиску), `nextSort`/`sortFilesClient`.
  - `files-icons.tsx` — `GlassFolderIcon` (closed/open, `vb-glass-ref-v3`, палитра
    `#9283ff→#7c6bf2→#6655e4`, 84×82, короткий язычок, 1/2 листа, уникальные `useId` id
    градиентов), `FlatFileIcon` (10 типов `vb-flat-v1`: цвета/подписи/глифы из `shelf-icons.js`,
    solid, без градиентов/фильтров/теней), линейные UI-иконки (поиск, папка+, загрузка, сортировка,
    шевроны, звезда, корзина, восстановление, скачивание, перемещение, карандаш, ×, инфо) — можно
    переиспользовать существующие `components/ui/icons` или локальный набор.
  - `files-ui.tsx` — презентационные: `FilesV2Header` (шапка + 8 вкладок), `FilesV2Toolbar`
    (breadcrumbs/счётчик/сортировка/«Очистить»), `FilesV2Grid`/`FilesV2FolderTile`/
    `FilesV2FileTile`, `FilesV2SelectionBar`, `FilesV2EmptyState`, `FilesV2UploadList`,
    `FilesV2Toast`; без router/данных (SSR-тестируемо).
  - `files-menu.tsx` — контекстные/фоновое меню (`resolveMenuPosition` — клампинг по
    `offsetWidth/offsetHeight`, портал в `document.body`, роль menu, клавиатура, outside/Esc).
  - `files-modals.tsx` — `FilesV2PromptModal` (создание/переименование), `FilesV2ConfirmModal`,
    `FilesV2MoveDialog` (дерево папок, исключение поддерева/текущей, listbox).
  - `files-lightbox.tsx` — lightbox (`data-testid="lightbox"`, `lightbox-img/prev/next/close/ counter/name`), навигация/клавиатура/клик по фону/скролл-лок; текст/JSON/аудио/видео
    превью-окно (`QuickPreview`).
  - `files-screen.tsx` — `SignalLabFilesScreen({ screenId })`: состояние (current folder, tab,
    query, sort/dir, selection, anchor, active menu, modal, upload queue, lightbox/preview, toast),
    запросы через `features/files/files-v2-data.ts`, действия/мутации, DnD (внутренний и ОС),
    клавиатура (Ctrl+K, Esc, Enter/Space на плитках, стрелки в lightbox), ошибки/повтор.
  - `files-screen.test.tsx`/`files-model.test.ts`/`files-ui.test.tsx`/`files-icons.test.tsx`/
    `files-menu.test.ts(x)`/`files-lightbox.test.tsx`/`files-modals.test.tsx` — unit/SSR-тесты.
- Core:
  - `apps/web/src/lib/api/core.ts` — `apiUploadJson` (XHR, CSRF, `upload.onprogress`, Zod-ответ,
    ApiError/401); `apps/web/src/lib/api/files.ts` — новые функции (folders CRUD, stats, update,
    restore, purge, empty trash, `uploadFileWithProgress`, `fetchFileInlineText`,
    `fileContentUrl`); экспорт через `lib/api/index.ts` (файл уже реэкспортируется).
  - `apps/web/src/features/files/files-v2-data.ts` — хуки/мутации поверх `@/lib/api`:
    `filesV2Keys`, `useFilesV2Folders`, `useFilesV2Stats(folderId)`, `useFilesV2Files(params)`,
    мутации `createFileFolder/updateFileFolder/deleteFileFolder/updateFile/trashFile/restoreFile/ purgeFile/emptyTrash/uploadFile` с инвалидацией `['files-v2']` и `['files']`; чистые
    хелперы `toFilesListQuery`, `mapUploadError` (для unit-тестов).
- CSS: секция `T-041 Files V2` в конце `apps/web/src/designs/signal-lab/styles.css`; все селекторы
  с `html[data-design='signal-lab']`; токены/размеры/состояния — из `shelf.css`/`files-core.css`
  (адаптированные под реальные данные): шапка, вкладки 8 (grid), точечный фон, сетка 128px
  (`13/9` колонок на 1920/1440), gap 13/10, плитки без карточек, hover/selected/focus/drop,
  breadcrumbs/тулбар, нижний бар (`bottom:14px`, padding-bottom 92px), меню, модалки, lightbox,
  превью, тосты, пустые состояния, responsive ≤1220px (без горизонтального overflow).

## Реализация, ревью и QA (2026-12-31; исторический срез in_review → deployed)

- **Ветка/коммиты:** `feat/T-041-files-workspace`; backend — `b71545b` (contracts), `b3b9f69`
  (DB/0068), `d71fd7c` (files API/quota/trash/inline), `8d5e683` (folders API + e2e), `9d68b3c`
  (migration journal assertion), `22c6e27` (split files service/e2e helpers + name/inline hardening),
  `c356be0` (security Low 1–5 fixes); frontend — `bd828fa` (API client `apiUploadJson` + core
  adapter), `5e398f5` (Signal Lab model/icons), `5961ff7` (Signal Lab screen/styles), `b71d3df`
  (inputs/menu clamp/upload polish), `ea4b091` (Playwright `files-v2*`); docs — `8ad2230`
  (`docs: prepare T-041 Files V2 release`, 28 modified + 8 new); fast-forward `9a732ba → 8ad2230`.
  Diff `9a732ba..HEAD`: 79+ файлов; Signal-файлы (`designs/signal/**`, `files-page.tsx`,
  `file-groups.ts`, `signal*.css`, `theme.js`, `screens.ts`, `router.tsx`) и `eslint.config.mjs`
  не изменены.
- **Архитектура:** контракты — `packages/contracts/src/files/{files,folders,groups}.ts` (10 видов/
  5 групп); схема/миграция — `packages/db/src/schema/files.ts`, `drizzle/0068_files_v2.sql`
  (+ snapshot/journal, 69 миграций, 88 таблиц — production подтверждено 2026-12-31); API —
  `apps/api/src/modules/files/*` (`files.controller/service`, `files-folders.controller/service`,
  `files-naming/tree/inline/sql/records`, `files-validation.pipe`, `files-body-limit`),
  `FILES_QUOTA_BYTES` (env, default 512 МиБ), `api-response-hooks` сохраняет явный `Cache-Control`;
  web core — `lib/api/core.ts` (`apiUploadJson`), `lib/api/files.ts`, `features/files/files-v2-data.ts`;
  UI — `designs/signal-lab/index.tsx` (`screens.files = SignalLabFilesScreen`),
  `designs/signal-lab/files/*` (model/icons/ui/header/menu/modals/lightbox/screen/actions/dnd/
  uploads/selection/view-model/copy/handlers/types), scoped CSS-секция `T-041 Files V2` в
  `designs/signal-lab/styles.css`.
- **Ревью `platform-security`:** PASS после закрытия Low 1–5 в `c356be0` (явный `Cache-Control`
  в реальном bootstrap и `files-v2-prod-headers`; комментарий/DB-тест `NULLS NOT DISTINCT`;
  `fitName` ≤255; авто-суффикс при restore; пустой `FILES_QUOTA_BYTES` → default). Отчёт:
  `docs/state/handoffs/2026-12-31-T-041-security-review.md` (исходный PASS_WITH_CONDITIONS).
- **QA (`qa-reviewer`):** **PASS**, 0 Critical / 0 High / 0 Medium. Проверено независимо:
  contracts 13/88, db 3/4, API unit files 6/66, полный API unit 90/517 (+32 skipped), API e2e
  `files*` 4 файла/15 тестов + migration 19, web unit 110/546, typecheck/build web/api/e2e,
  `lint` (boundaries 20/20, baseline 90/14/1/69, signal-only guard 955, design:check 2),
  `format:check`, Playwright `files-v2`, `files-v2-actions`, `files-v2-fallback`, `files` — 5/5
  PASS; визуальный/DOM-аудит 1920×1080/1440×900 light/dark. Отчёт:
  `docs/state/handoffs/2026-12-31-T-041-review.md`.
  **Не проверено на момент QA:** полный root `typecheck`/`build`/`test`; браузерный рендер
  PDF-просмотрщика под CSP (PS проверил в Edge); production deploy (выполнен 2026-12-31 — см. «Релиз»).
- **Low-находки (не блокируют, приняты как есть):** `updatedAt` меняется при favorite/trash/restore
  (спека допускает); `movedFiles` учитывает и файлы корзины в удаляемой папке (тост может быть
  больше видимых); тост 3.2с может перекрыть нижний бар (как в эталоне). **Info:** `content`
  доступен владельцу и для файла корзины по прямому URL; MIME-гейт без magic bytes (по spec).
- **Осознанные отклонения от прототипа/раннего плана:** квота **512 МиБ** вместо 5 ГБ прототипа;
  лимит файла **10 МБ** (не 50 МБ); нативный HTML5 drag-image (не кастомный ghost); реальные
  фото-миниатюры/фикстуры вместо placeholder; move-dialog без счётчика; дополнительный e2e-спек
  `files-v2-actions.spec.ts`; тексты/иконки/CSS — из утверждённого эталона `shelf.html`; в
  декомпозиции backend/frontend добавлены вспомогательные модули (`files-records`,
  `files-validation.pipe`, `files-body-limit`, `files-actions`, `files-dnd`, `files-uploads` и др.)
  для соблюдения лимита <600 строк.
- **Документы:** обновлены docs-curator (CURRENT, reference, AGENTS/README, PITFALLS,
  CONTEXT_MANIFEST, package READMEs, signal-lab README, journal, карточка/BOARD/handoff);
  статусы spec/plan переведены в `deployed`/`done` после релиза 2026-12-31.

## Релиз (production deploy, 2026-12-31)

- **Merge/push:** docs-коммит `8ad2230` (`docs: prepare T-041 Files V2 release`, 28 modified + 8 new,
  всё docs/README/AGENTS) fast-forward `9a732ba → 8ad2230`; push `9a732ba..8ad2230 main -> main`;
  HEAD = `origin/main` = `8ad22309831d49b8cc322fea109d29e83a756a0a`; 13 коммитов T-041 (12 code/tests + docs).
- **Pre-deploy backup (encrypted):** `Backups/prod/dumps/nexter-2026-12-31T00-41-05-774Z.dump.enc`
  (gitignored): encrypted 38 942 806 Б SHA-256 `fdd49f3876cef63a98fc67c3ea68a02bd471fc77717766e2b2f2179a5d6f6b86`;
  plaintext 38 942 771 Б SHA-256 `cc345d778445e4a8f0645f51033ce19739feca5bb97d403f5fa517cc3ec93741`;
  `pg_restore --list` 674 строки / TOC 663 / TABLE DATA 99; decrypt round-trip OK.
  **Реальный restore в disposable БД PASS (13.9 c):** 87 таблиц / 68 миграций, users=1, files=3,
  transactions=987, audit_log=14364, orphans=0; dry-run миграции на restored copy → `Migrations
applied`, 69 миграций / 88 таблиц, колонки и `NULLS NOT DISTINCT` индекс, files=3;
  plaintext/temp/временная БД удалены; orphan-туннель убит, порт 55439 свободен.
- **Rollback target до деплоя:** deployment `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`, commit `9a732ba`
  (docs T-040), imageDigest `sha256:c3aa3157377f99fb58f633e3e644a732da4fbc71da95db5464c3a00e45e386bf`,
  created `2026-12-30T07:58:17.211Z` (образ T-040, тот же что `3ad5c286`), теперь Railway `REMOVED`.
  Откат: redeploy образа T-040 / commit `9a732ba` / `git revert 8ad2230`; схема `0068` «спящая»,
  destructive drop не делать; старый код не фильтрует `deleted_at` (корзина видна как активные) и
  его `DELETE` жёсткий; немедленный fallback UI — Signal / `?nexter-design=signal`.
- **Deployment:** `feb5231c-36f8-437f-a55c-d0e1b36647b3` — `SUCCESS`, created
  `2026-12-31T00:48:12.890Z`, commit `8ad22309831d49b8cc322fea109d29e83a756a0a`, imageDigest
  `sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f`; preDeploy
  `Migrations applied` `2026-12-31T00:49:42.021Z`; app start `00:50:04Z`; `/ready` 200.
- **Миграция `0068` (production, read-only SQL):** drizzle migrations = 69; public tables = 88;
  `file_folders` существует; `files` содержит `deleted_at/favorite/folder_id`; `files_count=3`;
  индекс `CREATE UNIQUE INDEX file_folders_unique_name ON public.file_folders USING btree
(user_id, parent_id, lower(name)) NULLS NOT DISTINCT`; гранты `nexter_app` на `file_folders` →
  DELETE/INSERT/SELECT/UPDATE и `files` → DELETE/INSERT/SELECT/UPDATE.
- **Ассеты (prod == локальная сборка HEAD, byte-equal, 200 immutable):** main JS
  `/assets/index-Cp_iI7zZ.js` 2 044 338 Б SHA-256 `f2a7018719c19c90cb6e7a3232db51b42beb918299a6739c64ecd5c4189d8f9b`;
  main CSS `/assets/index-CRUF1Z6Y.css` 529 254 Б SHA-256 `aed44ab4f595ac839ff54e9076c4c84e66f9f898d491973252fd0c82fcd895a9`;
  lazy Signal Lab JS `/assets/index-DExjgb8B.js` 191 135 Б SHA-256 `24ed9b2fe0e574d0c651076d8ad424844ab80b9ecf4a595a1762cc9301633f38`;
  lazy Signal Lab CSS `/assets/index-AXuTf1p7.css` 500 884 Б SHA-256 `0b27b213517cd525751a78f1e9399f1ee646f840f718b85e22b89f2f4f052e89`;
  `/login` body 575 Б SHA-256 `a7d00b3cd5d81dc3177f194576eb222cd018337cd285e4dd7e966ad032194936`
  byte-equal; `/theme.js` 4 889 Б SHA-256 `d96bf5d7e5bcdf99169ca3ef859d1703b530ffb015c17e7450ac5ed364e3b2fc`;
  `/ui-config.js` 41 Б `__NEXTER_HEALTH_ENABLED__ = true`.
- **Production smoke:** `/health` 200, `/ready` 200 `database: ok`, `/health` html → 302
  `/health/nutrition`; маркеры Files V2 в бандле: `files-v2`, `sl-files`, `file-folders`,
  `/api/v1/file-folders`, `FILES_QUOTA_EXCEEDED`, `Новая папка`; Playwright
  `/login?nexter-design=signal-lab` 200 `data-design=signal-lab`, lazy CSS/JS loaded,
  `/login?nexter-design=signal` 200 `signal`, invalid → `signal`, 0 page errors/failed requests
  (2 favicon 404 игнорируются); deep links `/files`, `/settings`, `/settings/audit`,
  `/settings/data-quality`, `/settings/system-status`, `/settings/files` → 200 SPA; неавторизованные
  `/api/v1/files`, `/api/v1/files/stats`, `/api/v1/file-folders`, `/api/v1/settings`,
  `/api/v1/dashboard/summary`, `/api/v1/health/status`, `/api/v1/files/:id/content?disposition=inline`
  → 401 `AUTH_REQUIRED`; секретов/утечек нет.
- **Не проверялось на production:** авторизованный UI Files V2 и inline-заголовки под авторизацией
  без кредов (QA локально 5/5 Playwright, API e2e 15 + migration 19). Pre-existing шум: favicon 404,
  RPC BSC/Ethereum, DexScreener.

## Риски и митигации

1. **Безопасность inline-отдачи** (XSS/MIME spoofing): строгий allowlist MIME+расширение,
   канонический Content-Type, `nosniff`, `CSP sandbox`, `no-store`, отказ 415; обязательное
   ревью `platform-security`; e2e на html/svg/xml/js и заголовки.
2. **CSP `sandbox` и встроенный PDF-просмотрщик Chromium/Edge:** проверить в QA; при блокировке —
   `sandbox allow-scripts` только по согласованию PS (без `allow-same-origin`/`allow-popups`).
3. **Гонка квоты/рост БД:** advisory xact lock + проверка `SUM` в транзакции; квота включает
   корзину; тест порога; residual роста дампа в CURRENT/OPERATIONS.
4. **Обратная совместимость/откат:** optional/default поля `fileSchema`; старый API/клиент
   совместимы; существующие `files.spec.ts` и API e2e без ослабления; откат — образ + `?nexter- design=signal`; оговорка про `deleted_at` в старом UI.
5. **Конфликты/объём файлов:** `files.service.ts`/`files-screen.tsx` легко превышают 600 строк —
   деление на `files-*`/`files/*`; `FILE_SIZE_BASELINE` не растёт (router/files-page не трогаем);
   e2e-спеки <600 строк (делить на основной/fallback).
6. **Rate limit при массовых действиях:** последовательные вызовы >60 объектов могут получить
   `RATE_LIMITED`; UI показывает частичный результат/ошибку; bulk — NICE.
7. **Лимит 200 без пагинации:** счётчики вкладок из stats, но список папки >200 файлов
   обрезается; зафиксировано в Non-goals/residual.
8. **Двойная работа/конфликты агентов:** контракты фиксируются Task 1 до параллельного старта;
   backend и frontend работают в непересекающихся путях (`packages/**`, `apps/api/**`,
   `.env.example` vs `apps/web/**`, `apps/e2e/**`); docs-curator — после кода; один файл — один агент.

## Открытые вопросы

**Блокирующих нет.** Решения по спорным местам зафиксированы выше (папки/корзина/избранное/квота/
лимит 10 МБ/PostgreSQL/inline-allowlist/удаление папки в корень). Для сведения владельца/Lead:

- Лимит файла оставлен 10 МБ (в прототипе 50 МБ); при желании увеличить — отдельная задача
  (multipart/`bytea`/квота), не блокирует T-041.
- Удаление папки переносит её прямые файлы и подпапки в корень (как в утверждённом прототипе);
  если владелец захочет «на уровень выше (к родителю)» — меняется только сервис и текст, но это
  отклонение от текущего утверждённого референса.
- `usedBytes` включает корзину (место освобождается окончательным удалением); в шапке UI можно
  показывать ту же строку, что в прототипе (`X из Y`).
- Массовое скачивание нескольких файлов в прототипе — тост-заглушка; в T-041 оставляем
  последовательное скачивание выбранных файлов (или по одному) без ZIP-архива.
