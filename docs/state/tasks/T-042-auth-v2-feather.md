# T-042 — Auth V2 · Feather в Signal Lab: вход, 2FA, восстановление и разблокировка (AppLock)

- **State:** done (deployed)
- **Priority:** P1
- **Type:** feature (frontend / design-platform / accessibility / app-lock)
- **Requester:** Owner (утвердил визуальный эталон **C · Feather** и разрешил выкат в продакшн после финальных правок, 2026-12-31)
- **Owner (роль / agent id):** frontend-engineer (Tasks 1–7 + фиксы QA `139cc88` + e2e-стабилизация `d8cdf7d`); qa-reviewer (Task 8 — **QA PASS**, круг 2 на `139cc88`; Low-флейк стабилизирован `d8cdf7d`); docs-curator (Task 0 + Task 8 release docs); platform-security + Lead (Task 8: backup/rollback/deploy/smoke — **DONE**: deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` / `c43381c` SUCCESS).
- **Depends on:** T-040 (`done`, ADR 0117 — дизайн-платформа/контракт), T-041 (`done`, production deploy `feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230`, 69 миграций/88 таблиц) — ветка T-042 создана от `main` после T-041
- **SLA / deadline:** ориентир FE ~2.5–3.5 дня, QA ~0.5–1 день, docs ~0.5, deploy ~0.5; heartbeat каждые 10–15 мин
- **Branch / worktree:** `feat/T-042-auth-feather` (от `main` `c192475`) → fast-forward `main` `c192475 → c43381c` (push `c192475..c43381c main -> main`; HEAD = `origin/main` = `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`); 10 коммитов T-042: `dc623a8`, `50ddb46`, `6102a7a`, `dbdf1ae`, `9a47a96`, `ffc09ec`, `dafaf5a`, `139cc88`, `d8cdf7d`, `c43381c`; diff 64 файла +6958/−425
- **Production deploy:** deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, created `2026-12-31T04:21:16.243Z`, commit `c43381c`, imageDigest `sha256:f40795fe230023fddaf99d8e2abb5d4634aee116d2c3c1db2d08669343595821`; preDeploy `Migrations applied` без новых миграций; app start `2026-12-31T04:23:11Z`; healthcheck `/ready` succeeded); схема 69 миграций / 88 таблиц без изменений; backup/restore-check/rollback/smoke PASS; production deployment `b2d57cbf…` — текущий, T-041 (`9548afe3…`/`c192475`, `feb5231c…`/`8ad2230`) — rollback-цель, Railway `REMOVED`.
- **Created / Updated:** 2026-12-31 / 2026-12-31
- **Spec:** `docs/work/specs/2026-12-31-auth-v2-feather-design.md` (`status: deployed`, `deployed:` metadata; секции «Реализация и QA», «Релиз»)
- **Plan:** `docs/work/plans/2026-12-31-auth-v2-feather.md` (`status: done`, `completed: 2026-12-31`, owner `frontend-engineer`; Tasks 0–8 выполнены)
- **ADR:** `docs/adr/0119-app-lock-design-slot.md` (`accepted`, 2026-12-31, реализован в production `c43381c`/`b2d57cbf`; аддитивный слот `DesignModule.AppLock`, амендмент ADR 0117)
- **Review / Handoff:** `docs/state/handoffs/2026-12-31-T-042-review.md` (QA: круг 1 CHANGES_REQUESTED → **круг 2 PASS** на `139cc88`; Low-флейк стабилизирован `d8cdf7d`), `docs/state/handoffs/2026-12-31-T-042.md` (сводный, DONE), `docs/state/handoffs/2026-12-31-T-042-spec.md` (Task 0)
- **Journal:** `docs/journal/2026-12.md` (запись T-042 — `deployed` / `done`, release evidence)

## Цель

Перенести утверждённый Concept C · Feather в продакшн **только для Signal Lab**: все 6 auth-маршрутов
(`/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`) и локальный PIN-оверлей
app-lock (Feather unlock + setup PIN) через `DesignModule.screens` и новый опциональный слот
`DesignModule.AppLock` (ADR 0119). Signal (default/fallback), API/БД/контракты и security-гейты не
меняются; логика, API-вызовы, редиректы и тексты продакшн-потоков сохраняются 1:1.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`, `agents/roles/frontend-engineer.md`, `agents/roles/qa-reviewer.md`,
  `agents/roles/docs-curator.md`, `agents/roles/platform-security.md`
- Spec: `docs/work/specs/2026-12-31-auth-v2-feather-design.md`
- План (выполнять по шагам, Tasks 0–8): `docs/work/plans/2026-12-31-auth-v2-feather.md`
- ADR: `docs/adr/0119-app-lock-design-slot.md`, ADR 0117 (`docs/adr/0117-pluggable-design-packs.md`)
- Утверждённый эталон (gitignored-песочница, не коммитить): `Backups/design-preview/auth-v2/concept-c.html`,
  `concept-c.css`, `assets/base.css`, `assets/nexter-logo-demo.js`, `README.md`, `shots/c-*.png`
- Frontend/design: `apps/web/src/designs/{contract.ts,screens.ts,provider.tsx}`, `apps/web/src/designs/signal-lab/*`
  (`index.tsx`, `auth-layout.tsx`, `styles.css`, `shell.tsx`, `README.md`), `apps/web/src/app/{auth-layout.tsx,root-layout.tsx}`,
  `apps/web/src/lib/app-lock.tsx`, `apps/web/src/lib/app-lock-crypto.ts`, `apps/web/src/features/auth/*`,
  `apps/web/src/components/nexter-logo.tsx`, `apps/web/AGENTS.md`
- Тесты: `apps/e2e/tests/{auth,auth-scene,logo,design-platform,settings-v3-fallback}.spec.ts`,
  `apps/web/src/designs/provider.test.tsx`
- Документы: `docs/agent/PITFALLS.md`, `docs/runbooks/design-new.md`, `docs/state/CURRENT.md`

## Scope (разрешённые пути)

- **Web (core):** `apps/web/src/features/auth/auth-v2-data.ts` (новый адаптер), `apps/web/src/designs/contract.ts`
  (`DesignAppLockProps`, `DesignModule.AppLock?`), `apps/web/src/lib/app-lock-state.tsx` (новый),
  `apps/web/src/lib/app-lock.tsx` (legacy Signal presentation `LegacyAppLock`), `apps/web/src/app/root-layout.tsx`
  (`AppLockHost`)
- **Web (Signal Lab):** `apps/web/src/designs/signal-lab/auth/*` (новый пакет: motion, model, shell, field,
  code-input, pin, controls, 6 auth-экранов, app-lock; unit/SSR-тесты), `apps/web/src/designs/signal-lab/index.tsx`,
  `apps/web/src/designs/signal-lab/auth-layout.tsx`, `apps/web/src/designs/signal-lab/styles.css` (секция
  `T-042 Auth V2 · Feather`), `apps/web/src/designs/signal-lab/README.md`
- **E2E:** `apps/e2e/tests/auth-v2-helpers.ts`, `apps/e2e/tests/auth-v2.spec.ts`, `apps/e2e/tests/auth-v2-lock.spec.ts`,
  `apps/e2e/tests/auth-v2-fallback.spec.ts`; осознанное обновление 1 ожидания в `apps/e2e/tests/settings-v3-fallback.spec.ts`
- **Docs (Task 8):** `docs/state/{CURRENT.md,BOARD.md,tasks/T-042-auth-v2-feather.md,handoffs/*T-042*}`, `docs/journal/2026-12.md`,
  `docs/work/{specs,plans}/2026-12-31-auth-v2-feather*.md`, `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md`,
  `docs/agent/CONTEXT_MANIFEST.md`, `docs/INDEX.md`
- **Не трогать:** `apps/api/**`, `packages/**` (включая `@nexter/contracts` и БД), `apps/web/src/designs/signal/**`,
  `signal*.css`, `apps/web/public/theme.js`, `apps/web/src/features/auth/*-page.tsx`, `features/auth/auth-visual.tsx`,
  `apps/web/src/app/auth-layout.tsx`, `components/ui/**`, `designs/screens.ts`, `scripts/lint/**`,
  `eslint.config.mjs` (baseline `90/14/1/69` не растить), `Backups/**`, production/секреты
- **Docs impact (по `docs/DOCS_SYSTEM.md`):** spec/plan статусы, ADR 0119/индексы, CURRENT (Signal Lab Auth V2,
  AppLock slot, счётчики тестов, residual), ARCHITECTURE (design contract/AppLock), `apps/web/AGENTS.md`,
  `designs/signal-lab/README.md`, журнал, карточка, BOARD, handoff; `docs:index && docs:check && team:check`.

## Non-goals

- Не менять Signal (default/fallback): `designs/signal/**`, `signal*.css`, `theme.js`, старые auth-страницы,
  `auth-visual.tsx`, классы `.fa-auth*`, legacy-оверлей `.auth-page--lock`/`AuthBackdrop`/`AuthOrbit`.
- Не менять API/БД/миграции/`@nexter/contracts`; только существующие `/api/v1/auth/*` и схемы.
- Не менять маршруты/стражи/`resolveDesignScreenId`/`designs/screens.ts`; `returnUrl` не вводить.
- Не менять `app/auth-layout.tsx`, `designs/signal-lab/shell.tsx`, Settings V3/Files V2, глобальные стили;
  не добавлять примитивы в `components/ui/*` (Feather-примитивы — в `designs/signal-lab/auth/`).
- Не внедрять Feather в Signal по умолчанию; не делать мобильный редизайн (достаточно отсутствия
  горизонтального overflow на 390px); не менять security-гейты, rate-limit, TOTP/recovery-крипту, PBKDF2 PIN,
  idle-lock, strict-аудит; не логировать PIN/коды/пароли/секреты.
- Не ослаблять существующие acceptance-тесты и Signal-проверки; не коммитить `Backups/design-preview/**`.

## Ключевые решения (фиксировано)

- Только Signal Lab: `designs/signal-lab/index.tsx` добавляет `screens` для 6 `auth.*` id и
  `AppLock: SignalLabAppLock`; все селекторы `html[data-design='signal-lab']`; пакет не импортирует
  `@/lib/api`/`fetch`.
- AppLock: `DesignModule.AppLock?: ComponentType<DesignAppLockProps>` (`view: 'unlock' | 'setup'`), рендер
  оверлея вынесен из `LockProvider` в `RootLayout` (`AppLockHost`); `lib/app-lock-state.tsx` — состояние/действия,
  `lib/app-lock.tsx` — `LegacyAppLock` с побайтово прежним DOM/классами/лейблами; Signal без `AppLock` → legacy.
- Данные: core-адаптер `features/auth/auth-v2-data.ts` (обёртки над `apiPost`/`apiFetch`, существующие схемы
  `@nexter/contracts`, `toRussianError`), без новых endpoint'ов/полей.
- Визуал C Feather: белый фон всегда (включая `signal-dark`), ink `#0a0a0a`, Inter/Inter Tight, поля/кнопка
  62px, карточка 400px, 2FA-ячейки 58.3×62, PIN-капсула 272×64, клавиатура 58×58, success-круг 56px, мягкий
  синий focus-ring без тёмных рамок; живой `NexterLogo` 24×24 через существующий прод-компонент
  (`continuous = !reduced`), без дублирования `nexter-logo-demo.js`.
- Копирайт C: login meta «Шаг 1 из 2», h1 «Вход в Nexter»; 2FA meta «Шаг 2 из 2», h1 «Подтвердите вход»,
  foot «Код обновляется каждые 30 секунд»; unlock «С возвращением», «Nexter · заблокировано», «Забыли код?
  Сбросить и выйти», success «Разблокировано»/«Сейчас откроем рабочее пространство.»; удалённые строки
  («Личный кабинет», «Только для владельца кабинета», аватар, «Код хранится только на этом устройстве», foot
  на login/unlock) отсутствуют.
- Поведение: login/2FA — 280ms success-задержка, прежние редиректы и ошибки `toRussianError`; PIN — авто-отправка
  на 6-й цифре, 5 попыток → 30s cooldown, success 450ms → `clearLocked()`, сброс — inline-confirm →
  `resetPinAndLogout()` (`POST /auth/logout` + `queryClient.clear()` + `/login`); setup PIN → немедленная блокировка.
- Осознанные отклонения от прототипа: «Забыли пароль?»/«Резервный код» — реальные ссылки; ошибки сервера —
  `toRussianError`; демо-валидация пароля не переносится; `settings-v3-fallback.spec.ts` — единственное
  осознанное обновление ожидания копирайта lock.

## Реализация / QA / релиз (deployed, 2026-12-31)

- **Коммиты:** `dc623a8` (auth-v2-data + Feather model), `50ddb46` (DesignModule.AppLock + split app-lock), `6102a7a`
  (Feather UI primitives/motion), `dbdf1ae` (Feather layout/login/2FA), `9a47a96` (setup/recovery/reset), `ffc09ec`
  (Feather app-lock unlock/PIN setup), `dafaf5a` (e2e `auth-v2*`), `139cc88` (fix QA: `authV2ErrorReason`/
  `authV2ErrorMatches` + `details.reason` → `TOTP_ALREADY_ENABLED` → `/dashboard`, `feather-focus.ts` focus-trap/
  success-фокус, удалён `shotsDir`), `d8cdf7d` (fix e2e: стабилизация `auth-v2-fallback` login-focus), `c43381c`
  (docs `docs: prepare T-042 Auth V2 Feather release`, 31 файл +2364/−66). Fast-forward `c192475 → c43381c`, push
  `c192475..c43381c main -> main`, HEAD = `origin/main` = `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`.
- **QA (круг 2, `139cc88`): PASS** — `docs/state/handoffs/2026-12-31-T-042-review.md`; 0 Critical/High; Low-флейк
  существующего ассерта (border transition) стабилизирован `d8cdf7d`. Круг 1: CHANGES_REQUESTED (1 Medium AC5 + 2 Low) —
  все закрыты в `139cc88`.
- **Проверки QA:** web unit **113 файлов / 564 теста PASS**; typecheck web/e2e + root PASS; `lint` PASS (eslint 0/0,
  boundaries 20/20, baseline **90/14/1/69**, guard **981**, `design:check` 2); web/api build PASS; `format:check` PASS;
  Playwright Edge `auth-v2`, `auth-v2-lock`, `auth-v2-fallback`, `settings-v3-fallback` **16/16 PASS**; регрессия
  `auth`/`auth-scene`/`logo`/`design-platform` PASS без правок; `themes`/`files`/`files-v2*` PASS; визуал/DOM
  1920×1080/1440×900/390×844, light/dark, reduced-motion, 0 ошибок консоли. Playwright discovery: **38 спеков / 68 тестов**
  (было 35/58). Не проверялось: полный root `build`/`test` (запускались web/api build, typecheck web/e2e/root, web unit,
  Playwright); авторизованный production auth-flow без кредов.
- **Production deploy (2026-12-31):** deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, created
  `2026-12-31T04:21:16.243Z`, commit `c43381c`, imageDigest `sha256:f40795fe230023fddaf99d8e2abb5d4634aee116d2c3c1db2d08669343595821`),
  `Migrations applied` без новых миграций, app start `04:23:11Z`, `/ready` succeeded; схема 69/88 без изменений.
  Pre-deploy backup `Backups/prod/dumps/nexter-2026-12-31T04-15-08-956Z.dump.enc` (encrypted 38 918 327 Б SHA-256
  `9e1dfd44…`; plaintext 38 918 292 Б SHA-256 `f3e88cbb…`; round-trip OK; `pg_restore --list` 684 строки / TOC 669 /
  TABLE DATA 100 / SCHEMA 2; restore в disposable БД PASS 11.7 c: 88 таблиц/69 миграций, users=1, files=3,
  transactions=987, audit_log=14374, file_folders=0, orphans=0; объекты `0068` на месте; идемпотентный migrate → 69;
  plaintext/temp/БД удалены; orphan-туннель убит, порт 55439 свободен). Rollback target: `9548afe3-7f97-49ab-abc9-a59d6617991c`
  @ `c192475` (`sha256:3bdf3f5f…`, Railway `REMOVED`) и `feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230`
  (`sha256:594cd6a0…`, `REMOVED`). Ассеты byte-equal: `index-DSnyO0ay.js` 2 045 009 Б / `index-CRUF1Z6Y.css` 529 254 Б /
  lazy `index-BOm69giY.js` 220 625 Б / `index-CI5HK2Z9.css` 524 167 Б; `/login` body 575 Б. Smoke: `/health` 200,
  `/ready` 200, `/health` html → 302 `/health/nutrition`; маркеры `sl-auth` (137 JS/334 CSS), `sl-auth--lock`,
  `sl-auth-logo`, `Шаг 1 из 2`, `Шаг 2 из 2`, `Вход в Nexter`, `Подтвердите вход`, `С возвращением`,
  `Nexter · заблокировано`, `Забыли код?`, `/api/v1/auth/login`, `/api/v1/auth/2fa`; Playwright 3/3
  (signal-lab/signal/invalid), deep links `/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`,
  `/files`, `/settings/*` → 200 SPA; неавторизованные API → 401 `AUTH_REQUIRED`; `/ui-config.js`/`/theme.js` no-store.
- **Residual:** авторизованный production auth-flow (вход, 2FA, recovery, app-lock) без кредов не проверялся — покрыт
  локальным QA/e2e; production mutations не выполнялись; recovery-ссылки — реальные (`/reset-password`, `/recovery`);
  фокус PIN/2FA success исправлен `139cc88`; legacy-паритет app-lock (cooldown/PIN `maxLength`).
- **Документы:** spec `deployed` (`deployed:` metadata, «Релиз»), plan `done`, сводный handoff
  `docs/state/handoffs/2026-12-31-T-042.md` (DONE), BOARD «Недавно завершены», CURRENT/INDEX, `apps/web/AGENTS.md`,
  `apps/e2e/AGENTS.md`, `signal-lab/README.md`, справочники, ADR 0119 (production evidence), journal.

## Acceptance criteria

- [x] **AC1 (Signal нетронут).** `designs/signal/**`, `signal*.css`, `public/theme.js`, `features/auth/*-page.tsx`,
      `auth-visual.tsx`, legacy app-lock DOM/классы/лейблы не изменены; при `data-design=signal` рендерятся прежние
      `.fa-auth` и `.auth-page--lock`; `auth.spec.ts`, `auth-scene.spec.ts`, `logo.spec.ts`, `design-platform.spec.ts`
      проходят без изменения ожиданий; `.sl-auth` в Signal не появляется.
- [x] **AC2 (Signal Lab только).** `designs/signal-lab/index.tsx` экспортирует `screens` для 6 auth id и `AppLock`;
      все 6 маршрутов рендерят Feather-экраны в оболочке (`.sl-auth`, `.sl-auth-top`, `.sl-auth-card`, `.sl-auth-logo`),
      старый `.fa-auth`/`.auth-scene` отсутствуют; `pnpm design:check` PASS.
- [x] **AC3 (Визуал C · Feather).** Белый фон `#ffffff` (включая `data-theme=signal-dark`), ink, Inter/Inter Tight,
      без градиентов/авроры/орбит; геометрия/радиусы/тени по spec; плавающие подписи; focus-ring мягкий синий без
      тёмных рамок; ошибки — красная рамка/кольцо; живой логотип 24×24 (статичный при reduced-motion); meta-подписи
      по таблице; удалённые строки отсутствуют.
- [x] **AC4 (Login/2FA).** Валидация полей, show/hide, серверные ошибки, loading/disabled/`aria-busy`, success 280ms
      и редиректы `requires2fa → /2fa`, `requires2faSetup → /setup-2fa`, иначе `/dashboard`; ссылки работают;
      2FA — 6 ячеек (ввод/автопереход/Backspace/стрелки/вставка), пустой код/ошибка/очистка/фокус, success → `/dashboard`.
- [x] **AC5 (Остальные auth-экраны).** `/setup` (3 состояния, сила пароля, коды, `/setup-2fa`, initialized),
      `/setup-2fa` (QR, секрет, 6 цифр, редиректы `AUTH_REQUIRED`/`TOTP_ALREADY_ENABLED`, ошибки), `/recovery`
      (код → `/dashboard`), `/reset-password` (форма/несовпадение/новые коды/«Войти») — Feather-стиль, существующие
      поля/лейблы/логика/ошибки сохранены; сквозной e2e на реальном API проходит.
- [x] **AC6 (App-lock Feather).** В Signal Lab слот `AppLock` рендерит Feather unlock/setup; Signal — legacy без
      изменений. Unlock: капсула+клавиатура+физклавиатура, авто-отправка, маска, ошибки «Неверный код. Осталось
      попыток: N.»/«Слишком много попыток. Подождите 30 секунд.» + cooldown 30s, busy, success 450ms → разблокировка,
      inline-confirm сброса (отмена/подтверждение → логаут → `/login`, PIN/флаг очищены). Setup: валидация 6 цифр/
      несовпадение/ошибка, «Сохранить и заблокировать» → немедленный unlock; «Отмена» закрывает; лейблы «Код блокировки»,
      «Новый код блокировки», «Повторите код блокировки», «Сохранить и заблокировать» сохранены.
- [x] **AC7 (Доступность/адаптив).** Клавиатура/ARIA по §8 spec; контраст AA; Tab-порядок; focus-ring без тёмных
      рамок; reduced-motion (логотип статичен, shake/spinner/transition отключены); 1920×1080 и 1440×900 — ключевые
      состояния помещаются (для длинных форм допустим вертикальный скролл); 390×844 — без горизонтального overflow;
      0 ошибок консоли/сети в e2e.
- [x] **AC8 (Тесты/гейты).** Новые unit/SSR (`feather-model.test.ts`, `feather-ui.test.tsx`) и 3 e2e-спека
      (`auth-v2`, `auth-v2-lock`, `auth-v2-fallback`) + helper; осознанно обновлён `settings-v3-fallback.spec.ts`;
      Signal-спеки без правок; `format:check`, `lint` (eslint 0/0, boundaries 20/20, baseline 90/14/1/69,
      signal-only guard, `design:check`), `typecheck` web/e2e, `test` web, `build` web,
      `docs:index && docs:check && team:check` — PASS; новые файлы <600 строк; API/БД/контракты не изменены.
- [x] **AC9 (Документация).** ADR 0119 (`accepted` + production evidence) + `docs/adr/INDEX.md`/`README.md` (next 0120);
      spec/plan в `docs/work/` (`deployed`/`done`, `deployed:` metadata; «Релиз»); `CURRENT.md`, `apps/web/AGENTS.md`,
      `apps/e2e/AGENTS.md`, `docs/reference/{ARCHITECTURE,OPERATIONS,TROUBLESHOOTING}.md`,
      `designs/signal-lab/README.md`, `docs/agent/{CONTEXT_MANIFEST,PITFALLS}.md`, `docs/journal/2026-12.md`, карточка
      (`done`), BOARD «Недавно завершены», handoff `2026-12-31-T-042.md` (DONE), `docs/INDEX.md`/`INDEX.generated.md` —
      обновлены docs-curator (release); `docs:index`/`docs:check`/`team:check`/`format:check` PASS.
- [x] **AC10 (Релиз).** QA PASS (0 Critical/0 High) получен; platform-security: свежий encrypted backup
      `nexter-2026-12-31T04-15-08-956Z.dump.enc` (restore-check PASS), rollback target (T-041 `9548afe3…`/`c192475` и
      `feb5231c…`/`8ad2230`), fast-forward `c192475 → c43381c`, push `main`, deploy
      `b2d57cbf-035e-4734-97a6-c74e0217236c` `SUCCESS`, production smoke PASS (read-only); схема 69/88 без изменений;
      T-042 `done`. Авторизованный production auth-flow без кредов не проверялся (покрыт локальным QA/e2e).

## Проверки (verification commands)

```bash
# web unit / typecheck / build
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 design:check

# e2e (после сборки web+api; DB-backed — NEXTER_TEST_DB=1, DATABASE_URL с test в имени, SETUP_TOKEN, AUTH_ENCRYPTION_KEY)
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test \
  tests/auth-v2.spec.ts tests/auth-v2-lock.spec.ts tests/auth-v2-fallback.spec.ts
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/settings-v3-fallback.spec.ts
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test \
  tests/auth.spec.ts tests/auth-scene.spec.ts tests/logo.spec.ts tests/design-platform.spec.ts

# общие гейты
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 test
npx pnpm@10.20.0 build
npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check
```

## Риски / заметки

- Регрессия app-lock Signal при выносе оверлея из `LockProvider` в `RootLayout`: legacy JSX/классы/копирайт
  копировать дословно; `auth.spec.ts`/`logo.spec.ts`/`auth-scene.spec.ts` — без правок ожиданий.
- Контракт `AppLock` (ADR 0119) — архитектурное изменение: ADR до кода (готов, `accepted`), опциональное поле
  не ломает Signal/пакеты/тесты.
- Пересечение с T-041 (`index.tsx`, `styles.css`, e2e-счётчики): T-041 уже в `main`/production; ветка T-042 — от
  `main` после T-041; T-041 не трогать.
- Осознанное обновление `settings-v3-fallback.spec.ts`: только ожидание копирайта блокировки Signal Lab
  («Приложение заблокировано» → «С возвращением» + `.sl-auth--lock`/«Nexter · заблокировано»), проверки усилить.
- Копирайт не-C экранов (meta/заголовки setup/setup-2fa/recovery/reset, meta setup-оверлея) — значения по умолчанию
  из существующих eyebrow; правки владельца — строками без изменения архитектуры.
- Feather всегда светлый (включая `data-theme=dark`); проверить, что dark-правила signal-lab не перебивают `.sl-auth*`.
- Длинные формы на 900px — проверить геометрию/скролл; 390×844 — без горизонтального overflow.
- Не менять `designs/signal/**`, `signal*.css`, `theme.js`, старые auth-страницы, `app/auth-layout.tsx`; в
  `designs/signal-lab/**` не импортировать `@/lib/api` и не вызывать `fetch`; запрещённые токены `studio`/`ui2`/`data-ui`/`UI_V2`
  не использовать.
- Production deploy — только Lead/platform-security после QA PASS (Task 8): свежий encrypted backup → rollback target
  T-041 → fast-forward merge → deploy → smoke; production-логин QA не выполняет без явного окна владельца. Выполнено
  2026-12-31: backup/restore-check → `c192475 → c43381c` → deployment `b2d57cbf…` `SUCCESS` → smoke PASS.

## История статусов

| Дата       | Статус      | Кто                                            | Комментарий / ссылка                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ----------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-31 | in_progress | docs-curator / team-lead                       | Task 0 (docs bootstrap) выполнен: spec `docs/work/specs/2026-12-31-auth-v2-feather-design.md`, план `docs/work/plans/2026-12-31-auth-v2-feather.md`, ADR 0119 `docs/adr/0119-app-lock-design-slot.md` (`accepted`), карточка, BOARD, локальная запись в CURRENT, INDEX, CONTEXT_MANIFEST; ветка `feat/T-042-auth-feather` от `main` `c192475` после T-041; реализация — Tasks 1–8 (frontend-engineer), production — T-041 без изменений                                                                                                                                                                                                                                                                                                   |
| 2026-12-31 | in_review   | frontend-engineer / qa-reviewer / docs-curator | Tasks 1–7 выполнены (8 коммитов `dc623a8..139cc88`, включая QA-фиксы); QA **PASS** (круг 2 на `139cc88`, 0 Critical/High; 1 Low-флейк — отдельный тест-коммит; `docs/state/handoffs/2026-12-31-T-042-review.md`); Task 8 pre-deploy docs обновлены (`docs/state/handoffs/2026-12-31-T-042.md`, spec/plan `in_review`, `deployed: null`, AC1–AC8 `[x]`, AC9 in_review, AC10 pending); production остаётся T-041; впереди deploy (backup → rollback target T-041 → merge/deploy → smoke → `done`)                                                                                                                                                                                                                                           |
| 2026-12-31 | done        | platform-security / team-lead / docs-curator   | Low-флейк стабилизирован `d8cdf7d`; pre-deploy backup `nexter-2026-12-31T04-15-08-956Z.dump.enc` (restore-check PASS); fast-forward `c192475 → c43381c` (10 коммитов, docs `c43381c`, diff 64 файла +6958/−425), push `main`; deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, commit `c43381c`, image `sha256:f40795fe…`), схема 69/88 без изменений; smoke PASS (маркеры `sl-auth`/`sl-auth--lock`/`sl-auth-logo`, Playwright 3/3, deep links 200, 401 API); rollback-цель T-041 (`9548afe3…`/`c192475`, `feb5231c…`/`8ad2230`, `REMOVED`); QA PASS AC1–AC10; docs release обновлены (spec `deployed`, plan `done`, handoff `2026-12-31-T-042.md` DONE, ADR 0119 evidence, CURRENT/INDEX/справочники/журнал); T-042 `done` |
