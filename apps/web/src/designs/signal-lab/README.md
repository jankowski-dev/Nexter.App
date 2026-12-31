# Signal Lab (`signal-lab`)

Рабочая копия Signal для постепенных правок дизайна. **Signal не меняется** и остаётся
встроенным default/fallback (`html[data-design='signal']`).

- `manifest.json` — `id: signal-lab`, имя «Signal Lab»; отображается в `Настройки → Интерфейс → Дизайн`
  (второй вариант рядом с Signal).
- `index.tsx` — `Shell` и `AuthLayout` — копии Signal-оболочки; применяет Signal-предпочтения
  (accent/density/ticker/motion), т.к. ядро делает это только для `signal`. С T-040 экспортирует
  `screens`: 10 канонических `settings.*` → `SignalLabSettingsScreen` (одна функция компонента, чтобы
  черновики переживали смену раздела) и 5 legacy-редактируемых id (`settings.market/tokens/bots/viber/export`)
  → `SignalLabSettingsLegacyRedirect` (канонический путь + `?group=`). С T-041 (`in_review`, НЕ
  production) экспортирует `screens.files = SignalLabFilesScreen` (Files V2 «Командная полка»).
- `shell.tsx`, `auth-layout.tsx` — копии `designs/signal/*`; здесь и в `styles.css` вносим правки
  нового дизайна. В Signal Lab сайдбар — узкий тёмный icon-rail из прототипа Cobalt Ledger
  (логотип Nexter, иконки разделов и выход); панель выбранного актива не переносилась.
  Экраны без override рендерятся Signal-страницами как fallback.
- `styles.css` — сгенерированная 2026-12-29 копия активных Signal CSS-слоёв, пере-скоупленная под
  `html[data-design='signal-lab']` (старт 1:1 с Signal). Все новые стили — в секции
  `signal-lab local overrides / experiments` внизу файла или в других файлах пакета; селекторы
  обязаны начинаться с `html[data-design='signal-lab']`. Signal-файлы не редактировать.

## Settings V3 (T-040, production `532dcad`/`3ad5c286`)

- `settings/*` — Settings V3 «Слои» + Concept B header: `settings-model.ts` + `settings-model-fields.ts`
  (10 разделов/25 групп, поля, legacy-редиректы), `settings-payloads.ts`, `settings-drafts.ts`
  (нормализация черновиков), `settings-context.tsx` (черновики/аккордеоны/save-action), `settings-ui.tsx`,
  `settings-icons.tsx`, `settings-screen.tsx`, `sections/*` (general, interface, tasks, notes, trading,
  finance, notifications, ai, data, access).
- Стили V3 scoped в конце `styles.css` (секция `T-040 Settings V3`, все селекторы начинаются с
  `html[data-design='signal-lab']`, классы `.sl-v3-*`).
- Данные — через core-адаптер `features/settings/settings-v3-data.ts` и `features/settings/use-settings.ts`
  (пакет не импортирует `@/lib/api`/`fetch`).
- UI-kit примитивы (общие, вне пакета): `components/ui/select-menu.tsx` (`SelectMenu`) и
  `components/ui/time-picker.tsx` (`TimePicker`, 48 слотов 00:00–23:30, порталы, ARIA, клавиатура).
  В V3 нет нативных `<select>`/`input[type=time]`.
- Маршруты: `/settings` → `/settings/interface`; `/settings/{general,interface,tasks,trading,finance,notifications,ai,data,security}`
  и новый `/settings/notes`; в Signal Lab legacy `market/tokens/bots/viber/export` редиректят на канонический
  раздел с `?group=`; read-only `accounts/accounting/strategies/audit/system/data-quality/diagnostics`
  остаются доступными по старым URL (Signal-fallback), но не входят в V3-навигацию; `/system`-хаба нет.
- Signal-версия настроек (`features/settings/*-page.tsx`, `signal-settings-frame.tsx`), `designs/signal/**`,
  `signal*.css` и `public/theme.js` не изменены; Signal-маршруты без редиректов, `/settings/notes` в Signal
  редиректит на `/settings/tasks`.
- Тесты: `apps/e2e/tests/settings-v3.spec.ts` + `settings-v3-fallback.spec.ts` (+ helper) и unit/SSR-тесты
  в `designs/signal-lab/settings/**`, `components/ui/{select-menu,time-picker}.test.tsx`; production smoke
  T-040 подтвердил lazy CSS/JS V3 и 23 deep links (детали — `docs/state/CURRENT.md` §2).

## Files V2 — «Командная полка» (T-041, `in_review`; НЕ production)

- Ветка `feat/T-041-files-workspace` (HEAD `ea4b091`); реализация только в Signal Lab: `index.tsx`
  `screens.files = SignalLabFilesScreen`; код `files/*`:
  - `files-model.ts` — 8 вкладок, сортировки, дерево/пути/subtree, формат байт/плюрализация;
  - `files-icons.tsx` — `GlassFolderIcon` (`vb-glass-ref-v3`), `FlatFileIcon` (10 типов
    `vb-flat-v1`), линейные UI-иконки;
  - `files-ui.tsx` / `files-header.tsx` — шапка со статистикой/квотой, поиск по центру, 8 вкладок,
    тулбар/breadcrumbs, сетка 128px (13/9 колонок @1920/1440, gap 13/10), плитки, единый нижний
    бар, пустые состояния/загрузки/тосты;
  - `files-menu*.tsx`, `files-modals*.tsx`, `files-lightbox.tsx` — контекстные меню объекта/фона
    с клампом, prompt/confirm/move-диалоги, lightbox и quick preview (text/json/audio/video);
  - `files-screen.tsx` + `files-actions.ts`, `files-dnd.ts`, `files-uploads.ts`,
    `files-selection.ts`, `files-view-model.ts`, `files-copy.ts`, `files-screen-handlers.ts`,
    `files-types.ts` — состояние, данные, действия, DnD, XHR-загрузка с прогрессом/квотой,
    выделение Ctrl/Shift, клавиатура.
- Стили — scoped-секция `T-041 Files V2` в конце `styles.css` (все селекторы
  `html[data-design='signal-lab']`), light/dark, 1920×1080/1440×900.
- Данные — через core-адаптер `features/files/files-v2-data.ts` и `lib/api/files.ts`
  (`apiUploadJson` в `lib/api/core.ts`); пакет не импортирует `@/lib/api`/`fetch`.
  API: папки `/api/v1/file-folders`, `GET /api/v1/files/stats`, `PATCH /api/v1/files/:id`,
  soft `DELETE`/`?purge=true`/`restore`/`trash/empty`, `GET /api/v1/files/:id/content?disposition=inline`
  по allowlist; квота `FILES_QUOTA_BYTES` (default 512 МиБ, включает корзину), лимит файла 10 МБ.
- Signal не изменён: `/files` в Signal — старый `FilesPage` (`features/files/files-page.tsx`,
  `file-groups.ts`, `designs/signal/**`, `signal*.css`, `public/theme.js`, `designs/screens.ts`,
  `app/router.tsx` не тронуты).
- Тесты: unit/SSR в `files/*.test.*`, `features/files/files-v2-data.test.ts`, `lib/api/core.test.ts`;
  Playwright `files-v2.spec.ts`, `files-v2-actions.spec.ts`, `files-v2-fallback.spec.ts` (+
  `files.spec.ts` без изменений); web unit 110/546; QA PASS (`docs/state/handoffs/2026-12-31-T-041-review.md`).
- Откат UI: переключиться на Signal / `?nexter-design=signal` или убрать `screens.files` из
  `index.tsx` (и при желании удалить `files/` + CSS-секцию). Backend/миграция `0068` additive:
  старый образ её игнорирует, но старый список не фильтрует `deleted_at` (файлы корзины видны как
  активные) и его `DELETE` жёсткий — оговорка rollback; детали — `docs/state/handoffs/2026-12-31-T-041.md`.
  Миграция в ветке — 69 миграций/88 таблиц (production T-040 до деплоя — 68/87).

## Откат / сравнение

- Полный откат Settings V3 без удаления пакета: убрать `screens` из `export const design` в `index.tsx`
  (и при желании удалить `settings/` + импорт `./styles.css` V3-секции) — Signal Lab вернётся к
  Signal-страницам настроек; либо переключиться на Signal в `Настройки → Интерфейс → Дизайн` /
  `?nexter-design=signal`.
- Удаление пакета (папки `signal-lab`) возвращает состояние «только Signal».
- T-040 — правки только фронтенд: миграций/схемы нет (на момент T-040 — 68 миграций / 87 таблиц); откат
  production T-040 — Railway rollback/redeploy образа `sha256:3fd90892…` (deployment `663b7f2f…`,
  помечен `REMOVED`) или `git revert 5c24f32..532dcad`; немедленный fallback — Signal /
  `?nexter-design=signal`. T-041 (`in_review`, не production) добавляет миграцию `0068_files_v2.sql`
  (69/88 в ветке; production T-040 пока 68/87).

Проверка: `pnpm design:check` (входит в `pnpm lint`).
