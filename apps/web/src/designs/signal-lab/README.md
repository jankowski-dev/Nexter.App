# Signal Lab (`signal-lab`)

Рабочая копия Signal для постепенных правок дизайна. **Signal не меняется** и остаётся
встроенным default/fallback (`html[data-design='signal']`).

- `manifest.json` — `id: signal-lab`, имя «Signal Lab»; отображается в `Настройки → Интерфейс → Дизайн`
  (второй вариант рядом с Signal).
- `index.tsx` — `Shell` и `AuthLayout` — копии Signal-оболочки; применяет Signal-предпочтения
  (accent/density/ticker/motion), т.к. ядро делает это только для `signal`. С T-040 экспортирует
  `screens`: 10 канонических `settings.*` → `SignalLabSettingsScreen` (одна функция компонента, чтобы
  черновики переживали смену раздела) и 5 legacy-редактируемых id (`settings.market/tokens/bots/viber/export`)
  → `SignalLabSettingsLegacyRedirect` (канонический путь + `?group=`). С T-041 экспортирует
  `screens.files = SignalLabFilesScreen` (Files V2 «Командная полка»). С T-042 (production
  `c43381c`/`b2d57cbf`, 2026-12-31) экспортирует `screens` для 6 `auth.*` id (Auth V2 · Feather)
  и `AppLock: SignalLabAppLock` (ADR 0119, `accepted`/implemented).
- `shell.tsx`, `auth-layout.tsx` — копии `designs/signal/*`; здесь и в `styles.css` вносим правки
  нового дизайна. В Signal Lab сайдбар — узкий тёмный icon-rail из прототипа Cobalt Ledger
  (логотип Nexter, иконки разделов и выход); панель выбранного актива не переносилась.
  Экраны без override рендерятся Signal-страницами как fallback.
- `styles.css` — сгенерированная 2026-12-29 копия активных Signal CSS-слоёв, пере-скоупленная под
  `html[data-design='signal-lab']` (старт 1:1 с Signal). Все новые стили — в секции
  `signal-lab local overrides / experiments` внизу файла или в других файлах пакета; селекторы
  обязаны начинаться с `html[data-design='signal-lab']`. Signal-файлы не редактировать.

## Settings V3 (T-040, production; сейчас в T-042 `c43381c`/`b2d57cbf`)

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

## Files V2 — «Командная полка» (T-041, production с 2026-12-31; сейчас в T-042 `c43381c`/`b2d57cbf`)

- Реализация только в Signal Lab (ветка `feat/T-041-files-workspace` → fast-forward `main` `9a732ba → 8ad2230`;
  production T-041, сейчас T-042 `c43381c`/`b2d57cbf`): `index.tsx`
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
- Production deploy T-041: deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3` (`SUCCESS`, commit
  `8ad2230`), миграция `0068_files_v2` применена — 69 миграций / 88 таблиц (read-only SQL),
  backup/restore-check/rollback/smoke PASS; T-041 сейчас rollback-цель T-042 (`feb5231c…`/`8ad2230`
  и `9548afe3…`/`c192475`, Railway `REMOVED`). Текущий production T-042: deployment
  `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, commit `c43381c`), схема 69/88 без изменений;
  ассеты `index-DSnyO0ay.js`/`index-CRUF1Z6Y.css` + lazy `index-BOm69giY.js`/`index-CI5HK2Z9.css`
  byte-equal локальной сборке HEAD; production smoke подтвердил `data-design=signal-lab`, lazy CSS/JS и
  Auth V2-маркеры; авторизованный UI Files V2/Auth V2 на production не проверялся без кредов (QA
  локально 5/5 Playwright, API e2e 15 + migration 19).
- Откат UI: переключиться на Signal / `?nexter-design=signal` или убрать `screens.files` из
  `index.tsx` (и при желании удалить `files/` + CSS-секцию). Backend/миграция `0068` additive:
  старый образ её игнорирует, но старый список не фильтрует `deleted_at` (файлы корзины видны как
  активные) и его `DELETE` жёсткий — оговорка rollback; откат — redeploy образа T-040
  (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`, `sha256:c3aa3157…`, Railway `REMOVED`) /
  `git revert 8ad2230`; destructive drop не делать; детали — `docs/state/handoffs/2026-12-31-T-041.md`.

## Auth V2 · Feather (T-042, production `c43381c`/`b2d57cbf` с 2026-12-31)

- **Статус:** `deployed`/`done` — production deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`,
  created `2026-12-31T04:21:16.243Z`, commit `c43381c`, imageDigest
  `sha256:f40795fe230023fddaf99d8e2abb5d4634aee116d2c3c1db2d08669343595821`); QA PASS (круг 2 на `139cc88`,
  0 Critical/High; Low-флейк `auth-v2-fallback` login-focus стабилизирован `d8cdf7d`); миграций/API/БД нет
  (69 миграций / 88 таблиц без изменений). Детали — `docs/state/handoffs/2026-12-31-T-042.md` (DONE), QA —
  `docs/state/handoffs/2026-12-31-T-042-review.md`, spec — `docs/work/specs/2026-12-31-auth-v2-feather-design.md`.
- **Экраны:** `index.tsx` — `screens` для `auth.login`, `auth.2fa`, `auth.setup`, `auth.setup-2fa`, `auth.recovery`,
  `auth.reset-password` + `AppLock: SignalLabAppLock`; `auth-layout.tsx` — Feather-оболочка `FeatherShell` (белый
  фон всегда, включая `signal-dark`; живой `NexterLogo` 24×24, статичный при reduced-motion/`motion=reduce`;
  Inter/Inter Tight; карточка 400px; meta по pathname: «Шаг 1 из 2», «Шаг 2 из 2», «Первый запуск», «Два фактора»,
  «Восстановление доступа», «Сброс пароля»).
- **Код `auth/*`:** `feather-model.ts` (meta/валидация/код/PIN/тексты ошибок), `feather-motion.ts`
  (`useFeatherReducedMotion`), `feather-shell.tsx`, `feather-field.tsx` (`FeatherField`/`FeatherPasswordField`),
  `feather-code-input.tsx` (6 ячеек), `feather-pin.tsx` (`FeatherPinCapsule`/`FeatherKeypad`), `feather-controls.tsx`
  (`FeatherAlert`/`FeatherSubmitButton`/`FeatherSuccess`/`FeatherConfirm`), `feather-focus.ts` (`useFocusTrap`),
  `login-screen.tsx`, `two-factor-screen.tsx`, `setup-screen.tsx`, `setup-2fa-screen.tsx`, `recovery-screen.tsx`,
  `reset-password-screen.tsx`, `app-lock.tsx` (`SignalLabAppLock({ view })`), `app-lock-unlock.tsx`,
  `app-lock-setup.tsx`; unit/SSR — `feather-model.test.ts`, `feather-ui.test.tsx`.
- **App-lock (ADR 0119, additive, `accepted`/implemented в production):** контракт
  `DesignModule.AppLock?: ComponentType<DesignAppLockProps>` (`view: 'unlock' | 'setup'`); ядро —
  `lib/app-lock-state.tsx` (состояние/действия; `LockProvider` больше не рендерит оверлей), `lib/app-lock.tsx`
  (`LegacyAppLock` — прежний Signal DOM/классы/лейблы), `app/root-layout.tsx` (`AppLockHost`: `design.module.AppLock`
  или `LegacyAppLock`). Signal-пакет `AppLock` не задаёт → legacy-оверлей `.auth-page--lock` без изменений.
- **Данные:** core-адаптер `features/auth/auth-v2-data.ts` (существующие `/api/v1/auth/*` и схемы
  `@nexter/contracts`; `authV2Login/VerifyTwoFactor/VerifyRecoveryCode/ResetPassword/FetchStatus/Setup/
StartTwoFactorSetup/EnableTwoFactor`, `authV2ErrorCode`, `authV2ErrorReason`, `authV2ErrorMatches`,
  `authV2IsInvalidCredentials` — матч `error.code` ИЛИ `details.reason`, чтобы ловить
  `409 CONFLICT + details.reason: TOTP_ALREADY_ENABLED` → `/dashboard`); пакет не импортирует `@/lib/api`/`fetch`.
- **Поведение/копирайт C:** login «Шаг 1 из 2» / «Вход в Nexter», 2FA «Шаг 2 из 2» / «Подтвердите вход» / foot
  «Код обновляется каждые 30 секунд», unlock «С возвращением» / «Nexter · заблокировано», success «Разблокировано» /
  «Сейчас откроем рабочее пространство.»; удалены «Личный кабинет», «Только для владельца кабинета», аватар,
  «Код хранится только на этом устройстве», foot на login/unlock; мягкий синий focus-ring без тёмных рамок, ошибки
  красные; PIN 6 цифр — авто-сабмит, 5 попыток → 30с cooldown, success 450ms → `clearLocked()`, inline-confirm
  сброса → logout/`/login` (lock-флаг очищается); setup PIN → немедленная блокировка.
- **Стили:** scoped-секция `T-042 Auth V2 · Feather` в конце `styles.css` (`--sl-auth-*`, `.sl-auth*`; все селекторы
  `html[data-design='signal-lab']`; `!important` только scoped под `.sl-auth*`); white/ink, Inter/Inter Tight,
  поля/кнопка 62px, 2FA-ячейки 58.3×62, PIN-капсула 272×64, клавиатура 58×58, success-круг 56px; reduced-motion;
  адаптив 1920×1080 / 1440×900 / 390×844.
- **Signal не изменён:** `designs/signal/**`, `signal*.css`, `public/theme.js`, старые `features/auth/*-page.tsx`,
  `designs/screens.ts`, `app/router.tsx` — не тронуты; в Signal рендерятся прежние `.fa-auth` и
  `.auth-page--lock`. Единственное осознанное обновление ожидания — `apps/e2e/tests/settings-v3-fallback.spec.ts`
  (Feather lock).
- **Тесты:** unit/SSR `designs/signal-lab/auth/{feather-model.test.ts,feather-ui.test.tsx}`,
  `features/auth/auth-v2-data.test.ts`; Playwright `auth-v2.spec.ts` (1, DB-backed), `auth-v2-lock.spec.ts` (3,
  DB-backed), `auth-v2-fallback.spec.ts` (6, без БД) + `auth-v2-helpers.ts`; QA PASS (`web 113/564`, `16/16`
  Playwright 4 спеков, регрессия Signal PASS, visual/DOM 1920/1440/390 light/dark/reduced-motion; e2e discovery
  38/68).
- **Production (2026-12-31):** deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, created
  `2026-12-31T04:21:16.243Z`, commit `c43381c`, imageDigest `sha256:f40795…`), `Migrations applied` без новых
  миграций, app start `04:23:11Z`, `/ready` succeeded; ассеты `index-DSnyO0ay.js` 2 045 009 Б /
  `index-CRUF1Z6Y.css` 529 254 Б / lazy `index-BOm69giY.js` 220 625 Б / `index-CI5HK2Z9.css` 524 167 Б
  byte-equal, `/login` body 575 Б byte-equal; smoke: `/health` 200, `/ready` 200, `/health` html → 302
  `/health/nutrition`; маркеры `sl-auth` (137 JS/334 CSS), `sl-auth--lock`, `sl-auth-logo`, `Шаг 1 из 2`,
  `Шаг 2 из 2`, `Вход в Nexter`, `Подтвердите вход`, `С возвращением`, `Nexter · заблокировано`, `Забыли код?`,
  `/api/v1/auth/login`, `/api/v1/auth/2fa`; Playwright 3/3 signal-lab/signal/invalid; deep links `/login`, `/2fa`,
  `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`, `/files`, `/settings/*` → 200 SPA; неавторизованные API
  → 401 `AUTH_REQUIRED`; `/ui-config.js`/`/theme.js` no-store. Pre-deploy backup
  `nexter-2026-12-31T04-15-08-956Z.dump.enc` (restore-check PASS: 88 таблиц/69 миграций, files=3, orphans=0);
  rollback-цель `9548afe3…`/`c192475` (`sha256:3bdf…`) и `feb5231c…`/`8ad2230` (`sha256:594c…`), оба Railway
  `REMOVED`.
- **Откат:** переключиться на Signal / `?nexter-design=signal` (Signal UI не тронут) или убрать auth-override и
  `AppLock` из `index.tsx` / `git revert` коммитов T-042; миграций/API/БД нет; production-откат — redeploy
  `9548afe3`/`sha256:3bdf…` или `feb5231c`/`sha256:594c…`; схема остаётся 69/88. Residual: авторизованный
  production auth-flow (вход/2FA/recovery/app-lock) без кредов не проверялся (покрыт локальным e2e);
  recovery-ссылки — реальные; legacy-паритет app-lock (cooldown/PIN maxLength).

## Откат / сравнение

- Полный откат Settings V3 без удаления пакета: убрать `screens` из `export const design` в `index.tsx`
  (и при желании удалить `settings/` + импорт `./styles.css` V3-секции) — Signal Lab вернётся к
  Signal-страницам настроек; либо переключиться на Signal в `Настройки → Интерфейс → Дизайн` /
  `?nexter-design=signal`.
- Удаление пакета (папки `signal-lab`) возвращает состояние «только Signal».
- T-040 — правки только фронтенд: миграций/схемы нет (на момент T-040 — 68 миграций / 87 таблиц); откат
  T-040 — Railway rollback/redeploy образа `sha256:c3aa3157…` (deployment
  `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e` @ `9a732ba`, помечен `REMOVED`) или `git revert 8ad2230`;
  немедленный fallback — Signal / `?nexter-design=signal`. T-041 (production `8ad2230`) добавляет
  миграцию `0068_files_v2.sql` (69/88 в production и исходниках). T-042 (production `c43381c`) —
  фронтенд-only без миграций; его rollback — redeploy T-041 (`9548afe3…`/`c192475` или `feb5231c…`/
  `8ad2230`, Railway `REMOVED`) или `git revert` коммитов T-042; T-041 сейчас rollback-цель T-042.

Проверка: `pnpm design:check` (входит в `pnpm lint`).
