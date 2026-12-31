---
id: auth-v2-feather-plan-2026-12-31
type: plan
title: 'Auth V2 · Feather в Signal Lab — implementation plan'
status: done
completed: 2026-12-31
date: 2026-12-31
owner: frontend-engineer
spec: docs/work/specs/2026-12-31-auth-v2-feather-design.md
adr: [0117, 0119]
deployed: '2026-12-31: commit c43381c, deployment b2d57cbf-035e-4734-97a6-c74e0217236c @ c43381c4ca62bc1e128a09b375d19aa6fe814a1f, image sha256:f40795fe230023fddaf99d8e2abb5d4634aee116d2c3c1db2d08669343595821, bundle index-DSnyO0ay.js + index-CRUF1Z6Y.css + signal-lab index-BOm69giY.js + index-CI5HK2Z9.css, no migrations (69 migrations / 88 tables)'
tags: [frontend, auth, design-platform, signal-lab, app-lock, accessibility]
---

# Auth V2 · Feather (Signal Lab) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking. Исполнитель кода — `frontend-engineer`; независимая приёмка — `qa-reviewer`; документация —
> `docs-curator`; production deploy — `platform-security`/Lead после QA PASS и одобрения владельца.
>
> **Статус: `done` / `deployed`** (2026-12-31) — Task 0 (docs bootstrap) выполнен; **Tasks 1–7 выполнены**
> (10 коммитов `dc623a8..c43381c`, включая `d8cdf7d` — стабилизация e2e-ассерта), **QA PASS** (круг 2 на `139cc88`,
> 0 Critical/High), Task 8: Step 1 (QA) — выполнен, Step 2 (docs pre-deploy) — выполнен; **Step 3–4
> (deploy/backup/rollback/smoke/release-факты) — выполнены 2026-12-31**. Ветка `feat/T-042-auth-feather` от `main`
> (`c192475`) → fast-forward `c192475 → c43381c` (push `c192475..c43381c main -> main`; HEAD = `origin/main` =
> `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`). Production: deployment `b2d57cbf-035e-4734-97a6-c74e0217236c`
> (`SUCCESS`, created `2026-12-31T04:21:16.243Z`, commit `c43381c`, imageDigest `sha256:f40795fe…`), схема 69 миграций /
> 88 таблиц без изменений, backup/restore-check/rollback/smoke PASS. Реализация — **только Signal Lab**; Signal
> (default/fallback), API/БД/контракты и security-гейты не изменены.
>
> **Task card:** `docs/state/tasks/T-042-auth-v2-feather.md`. **Spec:** `docs/work/specs/2026-12-31-auth-v2-feather-design.md`.
> **ADR 0119:** `docs/adr/0119-app-lock-design-slot.md`. **Визуальный источник:** gitignored-песочница
> `Backups/design-preview/auth-v2/concept-c.{html,css}`, `assets/*`, `README.md`, `shots/c-*.png` (не коммитить).

## Фактическое выполнение (2026-12-31, deployed/done)

| Task                                              | Статус      | Коммит / факт                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Task 0 — docs bootstrap                           | done        | spec/plan/ADR 0119/карточка/BOARD/CURRENT/INDEX (рабочее дерево, без коммита)                                                                                                                                                                                                                                            |
| Task 1 — core-адаптер + Feather-модель            | done        | `dc623a8` — `features/auth/auth-v2-data.ts`, `designs/signal-lab/auth/feather-model.ts` + `feather-model.test.ts`; в `139cc88` добавлены `authV2ErrorReason`/`authV2ErrorMatches` + `auth-v2-data.test.ts`                                                                                                               |
| Task 2 — AppLock slot + split app-lock            | done        | `50ddb46` — `designs/contract.ts` (`DesignAppLockProps`, `AppLock?`), `lib/app-lock-state.tsx`, `lib/app-lock.tsx` (`LegacyAppLock`), `app/root-layout.tsx` (`AppLockHost`)                                                                                                                                              |
| Task 3 — Feather-примитивы + motion               | done        | `6102a7a` — `feather-motion.ts`, `feather-shell.tsx`, `feather-field.tsx`, `feather-code-input.tsx`, `feather-pin.tsx`, `feather-controls.tsx`, `feather-ui.test.tsx`; в `139cc88` — `feather-focus.ts` (`useFocusTrap`)                                                                                                 |
| Task 4 — layout + login + 2FA + CSS ч.1           | done        | `dbdf1ae` — `auth-layout.tsx` (Feather-оболочка), `login-screen.tsx`, `two-factor-screen.tsx`, `index.tsx`, CSS-секция `T-042 Auth V2 · Feather`                                                                                                                                                                         |
| Task 5 — setup/setup-2fa/recovery/reset + CSS ч.2 | done        | `9a47a96` — 4 экрана, `index.tsx` (все 6 `auth.*`), CSS ч.2                                                                                                                                                                                                                                                              |
| Task 6 — Feather app-lock + `AppLock` + CSS ч.3   | done        | `ffc09ec` — `app-lock.tsx`, `app-lock-unlock.tsx`, `app-lock-setup.tsx`, `index.tsx` (`AppLock: SignalLabAppLock`), CSS ч.3                                                                                                                                                                                              |
| Task 7 — e2e/аудит/полировка                      | done        | `dafaf5a` — `auth-v2-helpers.ts`, `auth-v2.spec.ts`, `auth-v2-lock.spec.ts`, `auth-v2-fallback.spec.ts`, осознанное обновление `settings-v3-fallback.spec.ts`; `139cc88` — фиксы QA (Medium `TOTP_ALREADY_ENABLED` через `details.reason`, focus-trap/success-фокус, удалён `shotsDir`)                                  |
| Task 8 Step 1 — QA-ревью                          | done (PASS) | `docs/state/handoffs/2026-12-31-T-042-review.md`: круг 1 CHANGES_REQUESTED (1 Medium AC5 + 2 Low) → круг 2 PASS на `139cc88` (0 Critical/High; 1 Low-флейк существующего ассерта)                                                                                                                                        |
| Task 8 Step 2 — docs (pre-deploy)                 | done        | pre-deploy docs (spec/plan `in_review`, карточка/handoff, CURRENT/BOARD/INDEX/справочники/AGENTS/README/журнал); release-факты внесены 2026-12-31 (spec `deployed`, plan `done`, карточка/BOARD `done`, ADR 0119 evidence)                                                                                               |
| Task 8 Step 3–4 — deploy/backup/rollback/smoke    | done        | backup `nexter-2026-12-31T04-15-08-956Z.dump.enc` (restore-check PASS) → rollback target T-041 (`9548afe3…`/`c192475`, `feb5231c…`/`8ad2230`) → fast-forward `c192475 → c43381c` → deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` `SUCCESS` (commit `c43381c`) → smoke PASS → T-042 `done`; схема 69/88 без изменений |

**Фактические проверки (QA, круг 2 на `139cc88`):** web unit **113 файлов / 564 теста PASS**; typecheck web/e2e +
root PASS; `lint` PASS (eslint 0/0, boundaries self-test 20/20, baseline **90/14/1/69**, signal-only guard **981**,
`design:check` 2); web build + api build PASS; `format:check` PASS; Playwright Edge `auth-v2`, `auth-v2-lock`,
`auth-v2-fallback`, `settings-v3-fallback` **16/16 PASS**; регрессия `auth`, `auth-scene`, `logo`, `design-platform`
PASS без правок; `themes`, `files`, `files-v2*` PASS; визуал/DOM 1920×1080/1440×900/390×844, light/dark,
reduced-motion, 0 ошибок консоли. Playwright discovery: **38 спеков / 68 тестов** (было 35/58). Полный root
`build`/`test` не запускался (запускались web/api build, typecheck web/e2e/root, web unit, Playwright); production deploy —
выполнен 2026-12-31 (`b2d57cbf…`/`c43381c`), smoke PASS; авторизованный production auth-flow без кредов не проверялся.

**Отклонения/решения (итог):** `authV2ErrorReason`/`authV2ErrorMatches` (матч `error.code` ИЛИ `details.reason` для
`409 CONFLICT + TOTP_ALREADY_ENABLED` → `/dashboard`); `useFocusTrap` + фокус на success-блоке/заголовке и возврат
фокуса; `resetPinAndLogout` очищает lock-флаг; scoped `!important` только под `html[data-design='signal-lab'] .sl-auth*`;
пустой `.sl-auth-status` скрыт; label `top:31px`; SSR `maxLength`; legacy-паритет cooldown/PIN `maxLength`;
`settings-v3-fallback.spec.ts` — единственное осознанное обновление ожидания (Feather lock). Low-флейк
`auth-v2-fallback` login-focus (border transition) стабилизирован `d8cdf7d` (ожидание `border-top-color`/
`box-shadow` до замера computed styles). Production deploy `b2d57cbf…`/`c43381c` `SUCCESS`, smoke PASS; детали:
`docs/state/handoffs/2026-12-31-T-042.md`, `docs/state/handoffs/2026-12-31-T-042-review.md`.

**Goal:** Перенести утверждённый Concept C · Feather в Signal Lab для всех 6 auth-экранов и локального
app-lock (unlock + PIN setup), не меняя Signal fallback, API/БД/контракты и security-гейты.

**Architecture:** `DesignModule.screens` уже поддерживает 6 auth screen id — Signal Lab добавляет Feather-экраны
в `designs/signal-lab/auth/*`, `SignalLabAuthLayout` становится Feather-оболочкой (`FeatherShell`), данные — через
новый core-адаптер `features/auth/auth-v2-data.ts` (без `@/lib/api` в пакете). Для app-lock в контракт
добавляется опциональный слот `DesignModule.AppLock` (ADR 0119); рендер оверлея выносится из `LockProvider`
в `RootLayout` (`AppLockHost`), legacy-UI Signal остаётся `LegacyAppLock` с прежним DOM; Signal Lab отдаёт
Feather-оверлей через `AppLock`. Все стили — scoped `html[data-design='signal-lab'] .sl-auth*`.

**Tech Stack:** React 19, Vite, TanStack Router/Query, TypeScript strict, Vitest (node SSR `renderToStaticMarkup`),
Playwright (`apps/e2e`), ESLint boundaries + self-test, `design:check`, Prettier.

**Spec:** `docs/work/specs/2026-12-31-auth-v2-feather-design.md`
**ADR:** 0117 (existing), 0119 (`docs/adr/0119-app-lock-design-slot.md`, `accepted`)

## Global Constraints

- **Старт от main:** ветка `feat/T-042-auth-feather` создана от `main` `c192475` после T-041 (production
  `feb5231c…`/`8ad2230`); T-041 не переписывается; реализация — только Signal Lab, Signal fallback не меняется.
- **Только Signal Lab:** все новые CSS-селекторы — `html[data-design='signal-lab'] ...`; `pnpm design:check` PASS;
  `designs/signal-lab/**` не импортирует `@/lib/api`/`fetch`. Signal (`designs/signal/**`, `signal*.css`,
  `public/theme.js`, старые `features/auth/*-page.tsx`, `auth-visual.tsx`, legacy app-lock DOM) не менять.
- **API/БД/контракты:** только существующие endpoint'ы/схемы; `packages/**`, `apps/api/**`, миграции, флаги — нет.
  Новый фронтенд-контракт: `features/auth/auth-v2-data.ts` (сигнатуры §4 spec), `DesignAppLockProps`/`AppLock?`.
- **Палитра/геометрия C:** `#ffffff` фон, ink `#0a0a0a`, ink-soft `#26262b`, muted `#66666f`, line `#e3e3e7`,
  line-strong `#c9c9d0`, fill `#f5f5f6`, fill-hover `#ececef`, error `#b42318`, focus `#1f4fff`, ok `#0d6b3f`;
  карточка 400px; поля/кнопка 62px, radius 16/999; 2FA-ячейки 58.3×62 gap 10; PIN-капсула 272×64, клавиши 58×58,
  клавиатура gap 16/10; success-круг 56px; Inter/Inter Tight (глобальные woff2, новых шрифтов нет); без
  градиентов/background-image/авроры/орбит/glass/тяжёлых теней; Feather всегда белый и в `data-theme=dark`.
- **Focus/ошибки:** поля/PIN — `0 0 0 2px rgba(31,79,255,.8), 0 0 0 6px rgba(31,79,255,.18)`; малые (ячейки,
  клавиши, ссылки, кнопки, eye) — `0 0 0 1.5px rgba(31,79,255,.85), 0 0 0 4px rgba(31,79,255,.18)`; ошибка —
  `rgba(180,35,24,.8)` + ореол `.14`; `outline:none`; никаких тёмных border/outline/box-shadow при focus.
- **Копирайт C буквально:** login meta «Шаг 1 из 2», h1 «Вход в Nexter»; 2FA meta «Шаг 2 из 2», h1
  «Подтвердите вход», foot «Код обновляется каждые 30 секунд»; unlock «С возвращением», «Nexter · заблокировано»,
  «Забыли код? Сбросить и выйти», success «Разблокировано»/«Сейчас откроем рабочее пространство.»; удалены
  «Личный кабинет», «Только для владельца кабинета», аватар, «Код хранится только на этом устройстве», foot на login/unlock.
- **Поведение:** login/2FA — 280ms success-задержка и прежние редиректы; ошибки — `toRussianError` + прежние
  fallback-строки; PIN: авто-отправка на 6-й цифре, 5 попыток → 30s cooldown, success 450ms → `clearLocked()`,
  сброс → `POST /auth/logout` + `queryClient.clear()` + `/login`; setup PIN → немедленная блокировка.
- **Файлы <600 строк** (`max-lines`); новые e2e-спеки <600; `FILE_SIZE_BASELINE`/`eslint` baseline `90/14/1/69`
  не менять (router не растёт); в коде/тестах нет запрещённых `signal-only-guard` токенов (`studio`, `ui2`, `data-ui`, `UI_V2`).
- **Тесты:** не ослаблять; `auth.spec.ts`/`auth-scene.spec.ts`/`logo.spec.ts`/`design-platform.spec.ts` — без
  изменений ожиданий; единственное осознанное обновление — `settings-v3-fallback.spec.ts` (копирайт lock Signal Lab).
- **Коммиты:** Conventional Commits с `(T-042)`; push/deploy — только Lead/platform-security после QA PASS.

## Review Focus

1. **Переключение дизайна/fallback:** `signal-lab` → Feather на всех 6 auth-маршрутах и lock/setup overlay;
   `signal` (default, `?nexter-design=signal`, invalid/ошибка загрузки) → старые `.fa-auth`/`.auth-page--lock`
   без следов Feather; переключение без перезагрузки; CSS Signal Lab не протекает в Signal.
2. **Реальный auth-флоу в Signal Lab:** setup → коды → setup-2fa → dashboard; logout → login (валидация, show/hide,
   ошибки, loading) → 2FA (ячейки, вставка, ошибка/очистка, success) → dashboard; recovery и reset-password
   (новые коды → вход новым паролем); никаких двойных submit/потери редиректов.
3. **App-lock паритет:** setup PIN (валидация, немедленная блокировка), unlock (клавиатура/физклавиатура/вставка,
   авто-отправка, маска, ошибки/счётчик, cooldown, success), inline-confirm сброса (отмена/подтверждение,
   logout), reload-locked, и **Signal legacy lock не изменился** (`auth.spec.ts`).
4. **Доступность/клавиатура/reduced-motion:** focus-ring синий без тёмных рамок на всех контролах; Tab-порядок;
   Enter/стрелки/Backspace/paste; `aria-invalid`/`aria-describedby`/`role=alert`/`aria-busy`/`aria-pressed`/dialog;
   reduced-motion (статичный логотип, без shake/spinner-анимации); тёмная тема остаётся белой Feather; 390px без overflow.
5. **Изоляция/тесты:** `design:check` (scoping, без api/fetch), `designs/signal/**` и `signal*.css` не тронуты,
   API/схемы не тронуты, существующие Signal-спеки проходят без правок, `settings-v3-fallback` обновлён осознанно
   и усилен, новые спеки покрывают реальный API, файлы <600, lint/tsc/build/format зелёные.

---

## File map

| Путь                                                                                                                           | Действие                                 | Ответственность                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/work/specs/2026-12-31-auth-v2-feather-design.md`                                                                         | Create (docs-curator, Task 0 — done)     | Spec (из `integration-spec.md`), frontmatter `status: in_progress`                                                                                                                     |
| `docs/work/plans/2026-12-31-auth-v2-feather.md`                                                                                | Create (docs-curator, Task 0 — done)     | Этот план (`status: in_progress`, owner `frontend-engineer`)                                                                                                                           |
| `docs/adr/0119-app-lock-design-slot.md`                                                                                        | Create (docs/AA, Task 0 — done)          | ADR 0119 (`accepted`); `docs/adr/INDEX.md`, `docs/adr/README.md` (next 0120)                                                                                                           |
| `docs/state/tasks/T-042-auth-v2-feather.md`                                                                                    | Create (docs-curator, Task 0 — done)     | Карточка T-042 (`in_progress`, owner `frontend-engineer`)                                                                                                                              |
| `docs/state/BOARD.md`, `docs/state/CURRENT.md`, `docs/agent/CONTEXT_MANIFEST.md`, `docs/INDEX.md`                              | Modify (Task 0 — done; Task 8 — release) | Активная задача в BOARD, локальная запись о разработке в CURRENT, каталог/контекст                                                                                                     |
| `apps/web/src/features/auth/auth-v2-data.ts`                                                                                   | Create                                   | Core-адаптер: `authV2Login/VerifyTwoFactor/VerifyRecoveryCode/ResetPassword/FetchStatus/Setup/StartTwoFactorSetup/EnableTwoFactor`, `authV2ErrorCode`, `authV2IsInvalidCredentials`    |
| `apps/web/src/designs/contract.ts`                                                                                             | Modify                                   | `DesignAppLockProps`, `DesignModule.AppLock?` (ADR 0119)                                                                                                                               |
| `apps/web/src/lib/app-lock-state.tsx`                                                                                          | Create                                   | Storage/контекст/провайдер: `locked, hasPin, setupOpen, lock, openSetup, closeSetup, removePin, resetPin, clearLocked, verifyPin, savePin, resetPinAndLogout`; без рендера оверлея     |
| `apps/web/src/lib/app-lock.tsx`                                                                                                | Modify                                   | Реэкспорт `LockProvider`/`useAppLock`; `LegacyAppLock({view})` — прежний Signal DOM/классы/лейблы (побайтово)                                                                          |
| `apps/web/src/app/root-layout.tsx`                                                                                             | Modify                                   | `AppLockHost` (composition root): `design.module.AppLock` или `LegacyAppLock` по `setupOpen`/`locked`                                                                                  |
| `apps/web/src/designs/signal-lab/auth/feather-motion.ts`                                                                       | Create                                   | `useFeatherReducedMotion()` (matchMedia `reduce` + Signal-префа `motion=reduce`)                                                                                                       |
| `apps/web/src/designs/signal-lab/auth/feather-model.ts`                                                                        | Create                                   | Чистые хелперы: meta по pathname, валидация login, нормализация/раскладка кода, PIN-хелперы, тексты ошибок lock                                                                        |
| `apps/web/src/designs/signal-lab/auth/feather-model.test.ts`                                                                   | Create                                   | Unit-тесты модели                                                                                                                                                                      |
| `apps/web/src/designs/signal-lab/auth/feather-shell.tsx`                                                                       | Create                                   | `FeatherShell` (`.sl-auth`/`.sl-auth--lock`, top с `NexterLogo` 24×24 + meta, body/card)                                                                                               |
| `apps/web/src/designs/signal-lab/auth/feather-field.tsx`                                                                       | Create                                   | `FeatherField`, `FeatherPasswordField` (плавающая подпись, eye, error/aria)                                                                                                            |
| `apps/web/src/designs/signal-lab/auth/feather-code-input.tsx`                                                                  | Create                                   | `FeatherCodeInput` (6 ячеек, paste/стрелки/Backspace, ARIA)                                                                                                                            |
| `apps/web/src/designs/signal-lab/auth/feather-pin.tsx`                                                                         | Create                                   | `FeatherPinCapsule` (точки+нативный input), `FeatherKeypad` (3×4, backspace)                                                                                                           |
| `apps/web/src/designs/signal-lab/auth/feather-controls.tsx`                                                                    | Create                                   | `FeatherAlert`, `FeatherSubmitButton`, `FeatherSuccess`, `FeatherConfirm`, SVG-иконки (eye/check/backspace)                                                                            |
| `apps/web/src/designs/signal-lab/auth/feather-ui.test.tsx`                                                                     | Create                                   | SSR-тесты примитивов (shell/field/code/pin/keypad/alert/submit)                                                                                                                        |
| `apps/web/src/designs/signal-lab/auth/login-screen.tsx`                                                                        | Create                                   | `SignalLabLoginScreen` (`auth.login`)                                                                                                                                                  |
| `apps/web/src/designs/signal-lab/auth/two-factor-screen.tsx`                                                                   | Create                                   | `SignalLabTwoFactorScreen` (`auth.2fa`)                                                                                                                                                |
| `apps/web/src/designs/signal-lab/auth/recovery-screen.tsx`                                                                     | Create                                   | `SignalLabRecoveryScreen` (`auth.recovery`)                                                                                                                                            |
| `apps/web/src/designs/signal-lab/auth/reset-password-screen.tsx`                                                               | Create                                   | `SignalLabResetPasswordScreen` (`auth.reset-password`)                                                                                                                                 |
| `apps/web/src/designs/signal-lab/auth/setup-screen.tsx`                                                                        | Create                                   | `SignalLabSetupScreen` (`auth.setup`, 3 состояния, сила пароля)                                                                                                                        |
| `apps/web/src/designs/signal-lab/auth/setup-2fa-screen.tsx`                                                                    | Create                                   | `SignalLabSetup2faScreen` (`auth.setup-2fa`, QR/секрет/enable)                                                                                                                         |
| `apps/web/src/designs/signal-lab/auth/app-lock.tsx`                                                                            | Create                                   | `SignalLabAppLock({view})` — switch unlock/setup                                                                                                                                       |
| `apps/web/src/designs/signal-lab/auth/app-lock-unlock.tsx`                                                                     | Create                                   | Feather unlock: PIN-капсула, клавиатура, попытки/cooldown, success, inline-confirm сброса                                                                                              |
| `apps/web/src/designs/signal-lab/auth/app-lock-setup.tsx`                                                                      | Create                                   | Feather setup PIN: 2 поля, валидация, `savePin`, отмена, footnote                                                                                                                      |
| `apps/web/src/designs/signal-lab/auth-layout.tsx`                                                                              | Modify (rewrite)                         | Feather-оболочка `FeatherShell` + meta по pathname; применяет Signal-префы                                                                                                             |
| `apps/web/src/designs/signal-lab/index.tsx`                                                                                    | Modify                                   | `screens` для 6 `auth.*` + `AppLock: SignalLabAppLock` (сохранить `files`/`settings.*`)                                                                                                |
| `apps/web/src/designs/signal-lab/styles.css`                                                                                   | Modify                                   | Секция `T-042 Auth V2 · Feather` в конце: токены `--sl-auth-*`, shell/fields/code/pin/keypad/success/confirm/responsive/reduced-motion; все селекторы `html[data-design='signal-lab']` |
| `apps/web/src/designs/signal-lab/README.md`                                                                                    | Modify                                   | Описание Auth V2 · Feather, AppLock, отката                                                                                                                                            |
| `apps/e2e/tests/auth-v2-helpers.ts`                                                                                            | Create                                   | `resetAuthTables`, `enableSignalLab`, `fillCode`, `readRecoveryCodes`                                                                                                                  |
| `apps/e2e/tests/auth-v2.spec.ts`                                                                                               | Create                                   | DB-backed: full Signal Lab auth flow (setup/reset/recovery/login/2FA/setup-2fa)                                                                                                        |
| `apps/e2e/tests/auth-v2-lock.spec.ts`                                                                                          | Create                                   | DB-backed: Feather setup PIN + unlock (keypad/физклавиатура/ошибка/success/inline-confirm сброса)                                                                                      |
| `apps/e2e/tests/auth-v2-fallback.spec.ts`                                                                                      | Create                                   | Без БД: Signal fallback intact, design switch, белый в dark, logo 24×24/reduced-motion, focus-ring, 390px                                                                              |
| `apps/e2e/tests/settings-v3-fallback.spec.ts`                                                                                  | Modify                                   | Осознанно: ожидание «Приложение заблокировано» → «С возвращением» + `.sl-auth--lock`/«Nexter · заблокировано»                                                                          |
| `apps/web/AGENTS.md`, `docs/state/CURRENT.md`, `docs/reference/ARCHITECTURE.md`, `docs/journal/2026-12.md`, task/BOARD/handoff | Modify (Task 8)                          | Документация/релиз                                                                                                                                                                     |

**Не трогать:** `apps/api/**`, `packages/**`, `designs/signal/**`, `signal*.css`, `public/theme.js`,
`features/auth/*-page.tsx`, `features/auth/auth-visual.tsx`, `components/ui/**`, `designs/screens.ts`,
`scripts/lint/**`, `eslint.config.mjs` (router не растёт).

---

### Task 0: Docs bootstrap на ветке T-042 (docs-curator / Lead, до кода) — выполнено 2026-12-31

**Files:**

- Create: `docs/work/specs/2026-12-31-auth-v2-feather-design.md`, `docs/work/plans/2026-12-31-auth-v2-feather.md`, `docs/adr/0119-app-lock-design-slot.md`, `docs/state/tasks/T-042-auth-v2-feather.md`
- Modify: `docs/adr/INDEX.md`, `docs/adr/README.md` (next `0120`), `docs/state/BOARD.md`, `docs/state/CURRENT.md`, `docs/agent/CONTEXT_MANIFEST.md`, `docs/INDEX.md`, `docs/INDEX.generated.md`

- [x] **Step 1:** Перенесены `Backups/design-preview/auth-v2/integration-spec.md` → spec-путь (frontmatter: `status: in_progress`), `integration-plan.md` → plan-путь (`status: in_progress`, owner `frontend-engineer`); черновые пометки песочницы заменены на активный статус и ссылки; приложение A вынесено в ADR.
- [x] **Step 2:** Создан `docs/adr/0119-app-lock-design-slot.md` (`status: accepted`, 2026-12-31); обновлены `docs/adr/README.md` (следующий номер `0120`) и `docs/adr/INDEX.md` (`docs:index`).
- [x] **Step 3:** Создана карточка T-042 по `agents/templates/task.md` (AC из spec, scope, проверки, контекст-пак), строка в `BOARD.md` («Активные задачи», `in_progress`), локальная запись в `CURRENT.md`; ветка `feat/T-042-auth-feather` создана от `main` после T-041 (`8ad2230`). Production-факты T-041 не менялись; T-042 не в production.
- [x] **Step 4:** `node scripts/docs/index.mjs`, `docs:check`, `team:check`, `format:check` → PASS. Коммит `docs(team): add T-042 Auth V2 Feather spec, ADR 0119 and plan (T-042)` — за Lead (по указанию docs-curator не коммитил; docs-коммит позже дополнится в Task 8).

---

### Task 1: Core-адаптер auth + Feather-модель (TDD)

**Files:**

- Create: `apps/web/src/features/auth/auth-v2-data.ts`
- Create: `apps/web/src/designs/signal-lab/auth/feather-model.ts`, `feather-model.test.ts`

**Interfaces (Produces):**

- `authV2Login`, `authV2VerifyTwoFactor`, `authV2VerifyRecoveryCode`, `authV2ResetPassword`, `authV2FetchStatus`,
  `authV2Setup`, `authV2StartTwoFactorSetup`, `authV2EnableTwoFactor`, `authV2ErrorCode(error): string | null`,
  `authV2IsInvalidCredentials(error): boolean` — точные сигнатуры в §4 spec.
- `resolveFeatherAuthMeta(pathname: string): string` — нормализует хвостовые `/`; возвращает `'Шаг 1 из 2'` (`/login`),
  `'Шаг 2 из 2'` (`/2fa`), `'Первый запуск'` (`/setup`), `'Два фактора'` (`/setup-2fa`),
  `'Восстановление доступа'` (`/recovery`), `'Сброс пароля'` (`/reset-password`), иначе `''`.
- `validateLoginFields(email: string, password: string): { email?: string; password?: string }` — trims email;
  `'Введите email'`, `'Проверьте формат email'` (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), `'Введите пароль'`.
- `normalizeCodeDigits(raw: string, maxLength = 6): string`; `applyCodeCellInput(cells: readonly string[], index: number, raw: string): string[]`
  (копия массива 6 ячеек; в ячейку `index` — последняя цифра raw или `''`); `applyCodePaste(raw: string): string[]` (6 цифр → 6 ячеек);
  `codeFromCells(cells: readonly string[]): string` (склейка).
- `appendPinDigit(pin: string, digit: string): string` (только `/\d/`, максимум 6); `removePinDigit(pin: string): string`.
- `lockErrorText(kind: 'short' | 'wrong' | 'cooldown', attempts?: number): string` →
  `'Введите 6 цифр'` / `` `Неверный код. Осталось попыток: ${5 - (attempts ?? 0)}.` `` /
  `'Слишком много попыток. Подождите 30 секунд.'`.

- [x] **Step 1: Написать падающие тесты** `feather-model.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  appendPinDigit,
  applyCodeCellInput,
  applyCodePaste,
  lockErrorText,
  normalizeCodeDigits,
  removePinDigit,
  resolveFeatherAuthMeta,
  validateLoginFields,
} from './feather-model';

describe('Feather auth model', () => {
  it('maps auth paths to step meta', () => {
    expect(resolveFeatherAuthMeta('/login')).toBe('Шаг 1 из 2');
    expect(resolveFeatherAuthMeta('/2fa/')).toBe('Шаг 2 из 2');
    expect(resolveFeatherAuthMeta('/setup')).toBe('Первый запуск');
    expect(resolveFeatherAuthMeta('/setup-2fa')).toBe('Два фактора');
    expect(resolveFeatherAuthMeta('/recovery')).toBe('Восстановление доступа');
    expect(resolveFeatherAuthMeta('/reset-password')).toBe('Сброс пароля');
    expect(resolveFeatherAuthMeta('/unknown')).toBe('');
  });
  it('validates login fields like the approved prototype', () => {
    expect(validateLoginFields('', '')).toEqual({
      email: 'Введите email',
      password: 'Введите пароль',
    });
    expect(validateLoginFields('owner@', 'secret')).toEqual({ email: 'Проверьте формат email' });
    expect(validateLoginFields(' owner@nexter.app ', 'secret')).toEqual({});
  });
  it('edits the 6-cell code', () => {
    expect(normalizeCodeDigits('12a3', 4)).toBe('123');
    const empty = ['', '', '', '', '', ''];
    expect(applyCodeCellInput(empty, 0, '7')).toEqual(['7', '', '', '', '', '']);
    expect(applyCodeCellInput(['1', '2', '3', '4', '5', '6'], 2, '9')).toEqual([
      '1',
      '2',
      '9',
      '4',
      '5',
      '6',
    ]);
    expect(applyCodeCellInput(['1', '2', '3', '4', '5', '6'], 2, 'x')).toEqual([
      '1',
      '2',
      '',
      '4',
      '5',
      '6',
    ]);
    expect(applyCodePaste('12-34 56 78')).toEqual(['1', '2', '3', '4', '5', '6']);
  });
  it('appends/removes PIN digits and formats lock errors', () => {
    expect(appendPinDigit('246', '8')).toBe('2468');
    expect(appendPinDigit('246810', '1')).toBe('246810');
    expect(appendPinDigit('246', 'x')).toBe('246');
    expect(removePinDigit('2468')).toBe('246');
    expect(lockErrorText('short')).toBe('Введите 6 цифр');
    expect(lockErrorText('wrong', 1)).toBe('Неверный код. Осталось попыток: 4.');
    expect(lockErrorText('cooldown')).toBe('Слишком много попыток. Подождите 30 секунд.');
  });
});
```

- [x] **Step 2:** `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/auth/feather-model.test.ts` → FAIL (модуль не найден).
- [x] **Step 3:** Реализовать `feather-model.ts` (чистые функции, без React) и `auth-v2-data.ts` (обёртки `apiPost`/`apiFetch` с существующими схемами `@nexter/contracts`; `authV2ErrorCode` — `error instanceof ApiError ? error.code : null`, импорт `ApiError` из `@/lib/api`; `authV2IsInvalidCredentials` — `=== 'INVALID_CREDENTIALS'`).
- [x] **Step 4:** Тест PASS; `npx pnpm@10.20.0 --filter @nexter/web typecheck` PASS. Commit:
      `git add apps/web/src/features/auth/auth-v2-data.ts apps/web/src/designs/signal-lab/auth/feather-model.* && git commit -m "feat(web): add auth V2 data adapter and Feather model (T-042)"`

---

### Task 2: Слот `AppLock` в контракте + разделение app-lock + хост в `RootLayout` (Signal без изменений)

**Files:**

- Modify: `apps/web/src/designs/contract.ts`
- Create: `apps/web/src/lib/app-lock-state.tsx`
- Modify (rewrite): `apps/web/src/lib/app-lock.tsx`
- Modify: `apps/web/src/app/root-layout.tsx`

**Interfaces (Produces):**

- `DesignAppLockProps = { view: 'unlock' | 'setup' }`; `DesignModule.AppLock?: ComponentType<DesignAppLockProps>`.
- `AppLockContextValue = { locked: boolean; hasPin: boolean; setupOpen: boolean; lock: () => void;
openSetup: () => void; closeSetup: () => void; removePin: () => void; resetPin: () => void;
clearLocked: () => void; verifyPin: (pin: string) => Promise<boolean>; savePin: (pin: string) => Promise<void>;
resetPinAndLogout: () => Promise<void> }`.
- `lib/app-lock-state.tsx`: `LockProvider({ children })`, `useAppLock()` (реэкспортируются из `lib/app-lock.tsx`).
- `lib/app-lock.tsx`: `LegacyAppLock({ view }: DesignAppLockProps)` — прежний `LockShell`/`UnlockScreen`/`SetupScreen`.
- `app/root-layout.tsx`: внутренний `AppLockHost` (не экспортируется).

- [x] **Step 1:** В `contract.ts` добавить `DesignAppLockProps` и опциональное поле `AppLock?: ComponentType<DesignAppLockProps>` (остальные поля не трогать).
- [x] **Step 2:** Создать `lib/app-lock-state.tsx`: перенести `PIN_KEY`, `LOCKED_KEY`, `LAST_ACTIVITY_KEY`, `readStoredPin`, `readLocked`, `readLastActivity`, `writeLastActivity`, `writeLocked`, idle-lock эффект, storage-подписку, `lock/openSetup/removePin/resetPin/clearLocked`, `verifyPin` (бывший `unlock`: `verifyLockPin` + `writeLastActivity`), `savePin` (как сейчас: `createLockPin`, `setHasPin`, `setSetupOpen(false)`, `writeLocked(true)`, `setLocked(true)`), `setupOpen`/`closeSetup`. Добавить `resetPinAndLogout`:
  ```ts
  const resetPinAndLogout = useCallback(async () => {
    resetPin();
    try {
      await apiPost('/api/v1/auth/logout', {});
    } finally {
      queryClient.clear();
      await navigate({ to: '/login' });
    }
  }, [navigate, queryClient, resetPin]);
  ```
  `LockProvider` возвращает только `<AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>` — оверлеи больше не рендерит.
- [x] **Step 3:** Переписать `lib/app-lock.tsx`: импорт `useAppLock` из `./app-lock-state`; реэкспорт `LockProvider`, `useAppLock`, типа контекста. Перенести JSX `LockShell`/`UnlockScreen`/`SetupScreen` **дословно** (те же классы, `FormError`, `Input`/`Button`, тексты, `useConfirm`-диалог, `delay(240)`, 5 попыток/30 с, `autoFocus`, `auth-code-input`, `auth-panel-link`, `auth-shake`) в `LegacyAppLock({ view })`: `view==='unlock'` → прежний контент `UnlockScreen` (`verifyPin`, `clearLocked`, `resetPinAndLogout` из контекста), `view==='setup'` → прежний `SetupScreen` (`savePin`, `closeSetup`). Сохранить импорт `FormError` из `@/features/auth/form-helpers` (allowlist-ребро).
- [x] **Step 4:** В `app/root-layout.tsx` добавить `AppLockHost` и отрендерить его в `RootLayoutContent` внутри `NotificationsPanelProvider` после `<Shell>`:
  ```tsx
  function AppLockHost() {
    const appLock = useAppLock();
    const design = useDesign();
    const LockView = design.module.AppLock;
    if (appLock.setupOpen)
      return LockView ? <LockView view="setup" /> : <LegacyAppLock view="setup" />;
    if (appLock.locked)
      return LockView ? <LockView view="unlock" /> : <LegacyAppLock view="unlock" />;
    return null;
  }
  ```
- [x] **Step 5:** Проверки: `npx pnpm@10.20.0 --filter @nexter/web typecheck` PASS; `npx pnpm@10.20.0 --filter @nexter/web test` PASS (существующие unit не ломаются); `grep -n "Приложение заблокировано\|auth-orbit" apps/web/src/lib/app-lock.tsx` — legacy-разметка на месте. Commit:
      `git add apps/web/src/designs/contract.ts apps/web/src/lib/app-lock-state.tsx apps/web/src/lib/app-lock.tsx apps/web/src/app/root-layout.tsx && git commit -m "feat(web): add design AppLock slot and split app-lock state from legacy UI (T-042)"`

---

### Task 3: Feather-примитивы и motion-хук (SSR test-first)

**Files:**

- Create: `apps/web/src/designs/signal-lab/auth/feather-motion.ts`
- Create: `apps/web/src/designs/signal-lab/auth/feather-shell.tsx`
- Create: `apps/web/src/designs/signal-lab/auth/feather-field.tsx`
- Create: `apps/web/src/designs/signal-lab/auth/feather-code-input.tsx`
- Create: `apps/web/src/designs/signal-lab/auth/feather-pin.tsx`
- Create: `apps/web/src/designs/signal-lab/auth/feather-controls.tsx`
- Create: `apps/web/src/designs/signal-lab/auth/feather-ui.test.tsx`

**Interfaces (Produces):**

- `useFeatherReducedMotion(): boolean` — `window.matchMedia('(prefers-reduced-motion: reduce)').matches` (с подпиской на `change`, SSR-safe `false`) **или** `useSignalPreferences().motion === 'reduce'`.
- `FeatherShell({ meta, overlay?: boolean, children }: { meta: string; overlay?: boolean; children: ReactNode })` —
  `<div class="sl-auth">` (или `sl-auth sl-auth--lock` + `role="dialog" aria-modal="true" aria-label="Блокировка Nexter"`);
  `<header class="sl-auth-top">` с `<NexterLogo continuous={!reduced} className="sl-auth-logo" />` + `span.sl-auth-word` «Nexter» + `span.sl-auth-meta` `{meta}`; `<main class="sl-auth-body">` → `<div class="sl-auth-card">{children}</div>`.
- `FeatherField({ id, label, value, onChange, type?, error?, disabled?, autoFocus?, inputMode?, maxLength?, autoComplete?, inputRef?, trailing? })` —
  `<div class="sl-auth-field [has-value] [is-invalid]">`, `<input class="sl-auth-input">`, `<label class="sl-auth-label" for={id}>{label}</label>`,
  trailing-слот, `<p class="sl-auth-field-error" id={`${id}-error`}>{error}</p>`; `aria-invalid={error ? 'true':'false'}`,
  `aria-describedby` только при ошибке; `placeholder=" "`; `autoComplete="off"` по умолчанию.
- `FeatherPasswordField({ id, label, value, onChange, error?, disabled?, autoFocus?, autoComplete? })` — `FeatherField` с eye-кнопкой
  (`type="button"`, `aria-pressed`, `aria-label` «Показать пароль»/«Скрыть пароль», `class="sl-auth-eye"`), `type=password|text`.
- `FeatherCodeInput({ legend, value, onChange, invalid?, success?, disabled?, errorId? })` — `value: string` (до 6 цифр, по индексу),
  `<fieldset class="sl-auth-code [is-invalid] [is-success]">` + `<legend class="sr-only">{legend}</legend>` + 6 `<input class="sl-auth-cell">`
  (`inputMode="numeric"`, `maxLength={1}`, `autoComplete="off"`, `aria-label={`Цифра ${i+1} из 6`}`, `aria-invalid`, `value={value[i] ?? ''}`);
  автопереход, Backspace-назад, ArrowLeft/Right, paste 6 цифр, focus-select; `onChange` получает склеенную строку.
- `FeatherPinCapsule({ inputId, value, error?, busy?, disabled?, inputRef, onChange, onComplete })` — `<div class="sl-auth-pin [is-error] [is-busy]">`
  с 6 `.sl-auth-pin-dot` (`is-filled` для `i < value.length`) и нативным `<input class="sl-auth-pin-native" type="password" inputMode="numeric"
maxLength={6} pattern="[0-9]{6}" autoComplete="off" autoFocus aria-label={undefined} id={inputId}>`; `<label class="sr-only" htmlFor={inputId}>Код блокировки</label>`;
  `onChange` — только цифры (`replace(/\D/g,'').slice(0,6)`), `onComplete(next)` при длине 6.
- `FeatherKeypad({ disabled?, onDigit, onBackspace })` — `<div class="sl-auth-keypad" role="group" aria-label="Цифровая клавиатура">`:
  кнопки 1–9, spacer `aria-hidden`, 0, backspace (`aria-label="Удалить цифру"`, SVG), `type="button"`.
- `FeatherAlert({ children })` → `<p class="sl-auth-alert" role="alert">{children}</p>`;
  `FeatherSubmitButton({ type?: 'submit' | 'button'; loading?, loadingLabel?, done?, doneLabel?, disabled?, children })` → `<button class="sl-auth-submit [is-loading|is-done]"
type={type ?? 'submit'} disabled={loading || disabled || done} aria-busy={loading || done ? 'true' : undefined}>` + spinner (CSS `::before`) + label;
  `FeatherSuccess({ title, subtitle })` → `<div class="sl-auth-success" role="status">` с кругом-галочкой 56px;
  `FeatherConfirm({ text, cancelLabel?, confirmLabel?, onCancel, onConfirm, busy? })` → `<div class="sl-auth-confirm" role="group" aria-label="Подтверждение выхода">`
  с текстом и кнопками «Отмена» (ghost) / «Сбросить и выйти» (solid).

- [x] **Step 1: Написать падающие SSR-тесты** `feather-ui.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FeatherShell } from './feather-shell';
import { FeatherField, FeatherPasswordField } from './feather-field';
import { FeatherCodeInput } from './feather-code-input';
import { FeatherKeypad, FeatherPinCapsule } from './feather-pin';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';

describe('Feather primitives', () => {
  it('renders the shell with live logo, wordmark and step meta', () => {
    const html = renderToStaticMarkup(
      <FeatherShell meta="Шаг 1 из 2">
        <h1>Вход в Nexter</h1>
      </FeatherShell>,
    );
    expect(html).toContain('class="sl-auth"');
    expect(html).toContain('sl-auth-logo');
    expect(html).toContain('aria-label="Nexter"');
    expect(html).toContain('>Nexter<');
    expect(html).toContain('>Шаг 1 из 2<');
    expect(html).toContain('Вход в Nexter');
  });
  it('renders an accessible field with floating label and error wiring', () => {
    const html = renderToStaticMarkup(
      <FeatherField
        id="sl-login-email"
        label="Email"
        value=""
        onChange={() => undefined}
        error="Введите email"
      />,
    );
    expect(html).toContain('for="sl-login-email"');
    expect(html).toContain('>Email<');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="sl-login-email-error"');
    expect(html).toContain('id="sl-login-email-error"');
    expect(html).toContain('Введите email');
  });
  it('renders a password field with an eye toggle and pressed state', () => {
    const html = renderToStaticMarkup(
      <FeatherPasswordField
        id="sl-login-password"
        label="Пароль"
        value="secret"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('type="password"');
    expect(html).toContain('aria-label="Показать пароль"');
    expect(html).toContain('aria-pressed="false"');
  });
  it('renders six code cells with labels and invalid state', () => {
    const html = renderToStaticMarkup(
      <FeatherCodeInput
        legend="Код из приложения-аутентификатора"
        value=""
        onChange={() => undefined}
        invalid
      />,
    );
    for (let i = 1; i <= 6; i += 1) expect(html).toContain(`aria-label="Цифра ${i} из 6"`);
    expect(html.match(/maxlength="1"/g)).toHaveLength(6);
    expect(html).toContain('aria-invalid="true"');
  });
  it('renders the pin capsule and a 12-key keypad with labeled backspace', () => {
    const pin = renderToStaticMarkup(
      <FeatherPinCapsule
        inputId="sl-pin"
        value="246"
        inputRef={{ current: null }}
        onChange={() => undefined}
        onComplete={() => undefined}
      />,
    );
    expect(pin.match(/sl-auth-pin-dot is-filled/g)).toHaveLength(3);
    expect(pin).toContain('id="sl-pin"');
    const pad = renderToStaticMarkup(
      <FeatherKeypad onDigit={() => undefined} onBackspace={() => undefined} />,
    );
    expect(pad).toContain('aria-label="Цифровая клавиатура"');
    expect(pad).toContain('aria-label="Удалить цифру"');
    expect(pad.match(/<button/g)).toHaveLength(11);
  });
  it('renders alert/loading submit semantics', () => {
    expect(renderToStaticMarkup(<FeatherAlert>Ошибка</FeatherAlert>)).toContain('role="alert"');
    const button = renderToStaticMarkup(
      <FeatherSubmitButton loading loadingLabel="Проверяем…">
        Войти
      </FeatherSubmitButton>,
    );
    expect(button).toContain('disabled');
    expect(button).toContain('aria-busy="true"');
    expect(button).toContain('Проверяем…');
  });
});
```

- [x] **Step 2:** `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/auth/feather-ui.test.tsx` → FAIL.
- [x] **Step 3:** Реализовать файлы примитивов по интерфейсам выше (инлайн-SVG eye/eye-off/check/backspace в `feather-controls.tsx`/`feather-pin.tsx`; без `@/lib/api`/`fetch`; без Tailwind-классов — только `sl-auth-*` + `sr-only`).
- [x] **Step 4:** Тест PASS; `npx pnpm@10.20.0 --filter @nexter/web typecheck` PASS. Commit:
      `git add apps/web/src/designs/signal-lab/auth/feather-motion.ts apps/web/src/designs/signal-lab/auth/feather-shell.tsx apps/web/src/designs/signal-lab/auth/feather-field.tsx apps/web/src/designs/signal-lab/auth/feather-code-input.tsx apps/web/src/designs/signal-lab/auth/feather-pin.tsx apps/web/src/designs/signal-lab/auth/feather-controls.tsx apps/web/src/designs/signal-lab/auth/feather-ui.test.tsx && git commit -m "feat(web): add Feather auth UI primitives and motion hook (T-042)"`

---

### Task 4: Feather `AuthLayout` + Login + 2FA + CSS (часть 1)

**Files:**

- Modify (rewrite): `apps/web/src/designs/signal-lab/auth-layout.tsx`
- Create: `apps/web/src/designs/signal-lab/auth/login-screen.tsx`, `two-factor-screen.tsx`
- Modify: `apps/web/src/designs/signal-lab/index.tsx` (map `auth.login`, `auth.2fa`)
- Modify: `apps/web/src/designs/signal-lab/styles.css` (новая секция `T-042 Auth V2 · Feather`, часть 1)

**Interfaces (Produces):**

- `SignalLabLoginScreen()`, `SignalLabTwoFactorScreen()` (компоненты для `screens`; `screenId` игнорируют).
- `SignalLabAuthLayout({ children })` — `useRouterState` pathname → `resolveFeatherAuthMeta(pathname)` → `<FeatherShell meta={meta}>{children}</FeatherShell>`; сохраняет `useSignalPreferences` + `applySignalPreferences` в эффекте.

**Login (логика):** states `email, password, showPassword, fieldErrors, error, loading`; submit:
`const trimmed = email.trim(); const errors = validateLoginFields(trimmed, password); if (errors.email || errors.password) { setFieldErrors(errors); return; } setLoading(true); setError('');
try { const result = await authV2Login({ email: trimmed, password }); await new Promise((r) => window.setTimeout(r, 280));
if (result.requires2fa) await navigate({ to: '/2fa' }); else if (result.requires2faSetup) await navigate({ to: '/setup-2fa' }); else await navigate({ to: '/dashboard' }); }
catch (err) { setError(toRussianError(err, 'Не удалось войти. Попробуйте ещё раз.')); if (authV2IsInvalidCredentials(err)) setFieldErrors({ email: ' ', password: ' ' }); }
finally { setLoading(false); }` — поле пустое в `fieldErrors` означает «красное без текста» (реализовать `invalid`-флагом или отдельным `formInvalid`; допустимо `fieldErrors.email !== undefined`). Очищать field/form ошибки при вводе. Разметка: `<h1 class="sl-auth-title">Вход в Nexter</h1>`, `<p class="sl-auth-sub">…</p>`, `<form class="sl-auth-form" onSubmit noValidate autoComplete="off">`, `FeatherField` email (`id="sl-login-email"`), `FeatherPasswordField` (`id="sl-login-password"`), `{error ? <FeatherAlert>{error}</FeatherAlert> : null}`, `FeatherSubmitButton loading={loading} loadingLabel="Проверяем…">Войти</FeatherSubmitButton>`, ссылки: ряд `.sl-auth-links` (`Link` `/reset-password` «Забыли пароль?», dot, `Link` `/recovery` «Резервный код»), ряд `.sl-auth-links sl-auth-links--muted` (`span` «Первый запуск?», `Link` `/setup` «Создать кабинет»). `autoFocus` на email.

**2FA (логика):** `code` (строка 6 ячеек, пустые = `''`), `error, loading, done, invalid, success`; `FeatherCodeInput legend="Код из приложения-аутентификатора"`; submit: если `code.replace(/\D/g,'').length < 6` → `setInvalid(true); setError('Введите все шесть цифр'); focus first empty`; иначе `setLoading(true); try { await authV2VerifyTwoFactor(code); setSuccess(true); setDone(true); await delay(280); await navigate({ to: '/dashboard' }); } catch (err) { setError(toRussianError(err, 'Не удалось подтвердить код.')); setInvalid(true); setSuccess(false); setCode(''); focus first; } finally { setLoading(false); }`. Разметка: h1 «Подтвердите вход», sub «Введите шесть цифр из приложения-аутентификатора.», ячейки, alert, `FeatherSubmitButton` (`done` → `doneLabel="Готово"`), ссылки: «Назад ко входу» → `/login`, dot, «Резервный код» → `/recovery`; foot `.sl-auth-foot` «Код обновляется каждые 30 секунд».

**CSS часть 1 (в конец `styles.css`, все селекторы `html[data-design='signal-lab']`):**
токены `--sl-auth-*` на `html[data-design='signal-lab'] .sl-auth` (white/ink/ink-soft/muted/line/line-strong/fill/fill-hover/error/focus/ok + `--sl-auth-ring`, `--sl-auth-ring-sm`, `--sl-auth-ring-error`, `--sl-auth-ring-error-sm`, `--sl-auth-soft-error`, `--sl-auth-soft-ok`); `.sl-auth` (min-height 100dvh, flex column, background `#fff`, color ink, `color-scheme: light`, Inter, position relative); `.sl-auth--lock` (fixed inset 0, z-index 100, overflow-y auto, overscroll-behavior contain); `.sl-auth-top` (padding 34px clamp(24px,3.2vw,48px) 0; flex space-between; gap 16px); `.sl-auth-brand` (inline-flex, gap 4px, align center, ink, no underline); `.sl-auth-logo` (width/height 24px, flex none); `.sl-auth-word` (Inter Tight 16/500, line-height 1); `.sl-auth-meta` (12.5/500 muted); `.sl-auth-body` (flex 1, center, padding 16px 24px 86px); `.sl-auth-card` (width 100%, max-width 400px, text-align center); `.sl-auth-title` (Inter Tight 40/500/1.05/-0.03em, ink, margin 0); `.sl-auth-title--unlock` 34px; `.sl-auth-sub` (margin-top 12px; 15/1.55 muted); `.sl-auth-caption` (margin-top 10px; 12.5/1.4 muted); `.sl-auth-form` (flex column, gap 16px, margin-top 32px, text-align left); `.sl-auth-field` (relative); `.sl-auth-input` (100%, height 62px, padding 24px 20px 6px, border 1px solid transparent, radius 16px, background fill, 15.5/1.4 ink, transition background/border/box-shadow); `.sl-auth-input--pw` padding-right 56px; `:focus` (`outline:none; background:#fff; border-color:transparent; box-shadow: var(--sl-auth-ring)`); invalid (`.sl-auth-field.is-invalid .sl-auth-input` background #fff, border error, soft-error; + `:focus` ring-error); `.sl-auth-label` (absolute, top 50%, left 20px, translateY(-50%), 15px muted, pointer-events none, transition transform 180ms ease-out, color 180ms ease); `.sl-auth-field:focus-within .sl-auth-label, .sl-auth-field.has-value .sl-auth-label` (translateY(calc(-50% - 14px)) scale(.78), ink-soft); invalid label error; `.sl-auth-eye` (absolute top 50% right 10px, 42×42, radius 50%, muted, translateY(-50%), active scale .93, focus-visible bg rgba(31,79,255,.07) + ring-sm, hover `#e9e9ec` ink, disabled opacity .4); `.sl-auth-field-error` (margin-top 7px, padding 0 20px, 12.5/1.4 error); `.sl-auth-alert` (padding 0 8px, 13/1.45 error, center); `.sl-auth-submit` (inline-flex center gap 10px, width 100%, height 62px, margin-top 6px, radius 999px, background ink, #fff, 15.5/500, letter-spacing .005em, transition background/transform/opacity; hover `#202024`; active scale .98; focus-visible outline none + ring; disabled opacity .42; `.is-loading:disabled` opacity .72 cursor progress; `.is-done` background ok opacity 1); `.sl-auth-links` (flex center gap 14px margin-top 20px; muted-модификатор — 12.5px muted, margin-top 14px); `.sl-auth-dot` (3×3 radius 50% line-strong); `.sl-auth-link` (padding 4px 2px, radius 6px, 13.5/500/1.4 ink-soft, underline line-strong offset 4px, hover muted, focus-visible bg rgba(31,79,255,.07)+ring-sm); `.sl-auth-foot` (margin-top 22px, 12.5/1.45 muted); `.sl-auth-code` (grid 6×1fr gap 10px, border 0, padding 0, margin 0, min-width 0); `.sl-auth-cell` (width 100%, height 62px, padding 0, border 1px solid transparent, radius 16px, background fill, center, Inter Tight 24/500/1 ink, caret-color focus; `:focus` white + ring-sm; `.is-invalid` cell white + border error + soft-error / focus ring-error-sm; `.is-success` cell white + border ok + soft-ok); `.sl-auth-error`/`--small` etc.; `@media (max-width: 480px)` уменьшить `.sl-auth-top`/`.sl-auth-body` padding; `@media (prefers-reduced-motion: reduce)` и `html[data-design='signal-lab'][data-motion='reduce'] .sl-auth *` — transition/animation 0.01ms, spinner `animation:none;border-right-color:currentColor;opacity:.6`; `.sl-auth-submit.is-loading::before` spinner (`nx-spin` keyframes — объявить unscoped `@keyframes sl-auth-spin`).

- [x] **Step 1:** Записать в `styles.css` секцию part 1 (см. выше) — **сначала** стили (TDD-подход для визуала: e2e в Task 7).
- [x] **Step 2:** Переписать `auth-layout.tsx` на `FeatherShell`; создать `login-screen.tsx`, `two-factor-screen.tsx`; добавить в `index.tsx` mapping `'auth.login': SignalLabLoginScreen, 'auth.2fa': SignalLabTwoFactorScreen` (остальные auth id пока без override — временное состояние ветки до Task 5).
- [x] **Step 3:** Проверки: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/auth` PASS; `typecheck` PASS; `build` PASS; `npx pnpm@10.20.0 design:check` PASS. Commit:
      `git add apps/web/src/designs/signal-lab/auth-layout.tsx apps/web/src/designs/signal-lab/auth/login-screen.tsx apps/web/src/designs/signal-lab/auth/two-factor-screen.tsx apps/web/src/designs/signal-lab/index.tsx apps/web/src/designs/signal-lab/styles.css && git commit -m "feat(web): add Feather auth layout, login and 2FA screens in Signal Lab (T-042)"`

---

### Task 5: Остальные auth-экраны (setup, setup-2fa, recovery, reset-password) + CSS (часть 2)

**Files:**

- Create: `apps/web/src/designs/signal-lab/auth/setup-screen.tsx`, `setup-2fa-screen.tsx`, `recovery-screen.tsx`, `reset-password-screen.tsx`
- Modify: `apps/web/src/designs/signal-lab/index.tsx` (добавить `auth.setup`, `auth.setup-2fa`, `auth.recovery`, `auth.reset-password`)
- Modify: `apps/web/src/designs/signal-lab/styles.css` (часть 2: `.sl-auth-qr`, `.sl-auth-secret`, `.sl-auth-codes`, `.sl-auth-strength*`, `.sl-auth-success`, `.sl-auth-check`)

**Поведение и разметка (сохранить существующие тексты/лейблы/поля/ошибки; см. таблицу UX spec):**

- `SignalLabSetupScreen`: `useQuery({ queryKey: ['auth-status'], queryFn: authV2FetchStatus, retry: false })`; состояния:
  (a) `status.data?.initialized` → h1 «Nexter уже настроен», sub, `Link class="sl-auth-submit"` «Перейти ко входу» → `/login`, foot;
  (b) `recoveryCodes.length > 0` → h1 «Сохраните коды восстановления», sub, `.sl-auth-codes` (2 колонки `<code>`), foot «Коды сохранены? После продолжения они больше не будут показаны.», `FeatherSubmitButton` type button «Я сохранил коды — продолжить» → `navigate({to:'/setup-2fa'})`, hint;
  (c) форма: h1 «Создание кабинета», sub; `FeatherField` Email (`type=email`), `FeatherField` «Токен настройки» (`type=password`), `FeatherField` «Пароль (минимум 12 символов)» (`type=password`, `minLength=12`), блок силы пароля (3 сегмента: `score 1` — `#c9871a`, `score 2` — `#1f4fff`, `score 3` — `#0d6b3f`, пустой — `#e3e3e7`; подпись «Сила пароля: …» — существующая `passwordStrengthLabel`), `FeatherField` «Повторите пароль» (`type=password`, `minLength=12`); проверка `password !== confirm` → alert «Пароли не совпадают»; `authV2Setup({setupToken,email,password})` → `setRecoveryCodes`; ошибка → `toRussianError(err, 'Не удалось создать владельца.')`; loading «Создаём…»; links «Уже есть кабинет?» + «Войти» → `/login`; hint.
- `SignalLabSetup2faScreen`: `started` ref; на mount `authV2StartTwoFactorSetup()` → `qrDataUrl`/`secret`; ошибки: `authV2ErrorCode(err)==='AUTH_REQUIRED'` → `navigate('/login')`; `'TOTP_ALREADY_ENABLED'` → `navigate('/dashboard')`; иначе alert `toRussianError(err, 'Не удалось начать настройку 2FA.')`; h1 «Включите 2FA», sub; `.sl-auth-qr` (img 176×176 alt «QR-код для TOTP» | текст «Готовим QR-код…»); секрет: «Если QR не читается, введите секрет вручную:» + `<code class="sl-auth-secret">`; `FeatherCodeInput legend="Код из приложения"`; submit `authV2EnableTwoFactor(code)` → `/dashboard`; ошибка → `toRussianError(err, 'Не удалось включить 2FA.')`; loading «Проверяем…»; кнопка disabled без `qrDataUrl`; links «Назад ко входу» → `/login` + «После включения понадобится код при каждом входе»; hint «Сохраните секрет в надёжном месте. Резервные коды созданы при регистрации владельца.»
- `SignalLabRecoveryScreen`: h1 «Резервный код», sub; `FeatherField` «Резервный код» (`placeholder "XXXX-XXXX"` — допустимо без placeholder, плавающая подпись); submit `authV2VerifyRecoveryCode(code)` → `/dashboard`; ошибка `toRussianError(err, 'Не удалось использовать код восстановления.')`; loading «Проверяем…»; links «Назад ко входу» → `/login`, «Сбросить пароль» → `/reset-password`; hint «Резервный код используется один раз. После входа сгенерируйте новые коды в Настройках → Безопасность.»
- `SignalLabResetPasswordScreen`: форма (h1 «Новый пароль», sub, поля Email, Код восстановления, Новый пароль (минимум 12 символов), Повторите пароль; проверка совпадения → alert «Пароли не совпадают»; `authV2ResetPassword` → `setNewCodes`; ошибка `toRussianError(err, 'Не удалось сбросить пароль.')`; loading «Меняем…»; links «Назад ко входу», «Резервный код»; hint «После сброса старые коды восстановления перестанут действовать — сохраните новые.»); success (h1 «Пароль обновлён», sub, `.sl-auth-codes` коды, `Link class="sl-auth-submit"` «Войти» → `/login`, foot «Новые коды восстановления показываются один раз. Храните их офлайн.»).

**CSS часть 2:** `.sl-auth-qr` (fill, radius 16, padding 12, display flex center; img width 176 height 176 display block); `.sl-auth-secret` (display block, margin-top 6px, padding 10px 12px, radius 12px, background fill, font mono 12.5px, text-align center, user-select all, word-break break-all); `.sl-auth-codes` (grid 2 cols gap 7px margin 12px 0; code: background fill, border 1px solid line, radius 10px, padding 8px, center, mono 12px, letter-spacing .04em); `.sl-auth-strength` (margin-top -4px; bars flex gap 4px; bar height 4px flex 1 radius 2px background line; `.is-strong` ok, `.is-medium` focus-blue, `.is-weak` `#c9871a`; label 12.5 muted); `.sl-auth-success` (flex column center; check 56×56 radius 50% background ink color #fff, margin-bottom 22px); `.sl-auth-check` SVG 24×24; заголовок success как `.sl-auth-title--unlock`.

- [x] **Step 1:** Реализовать 4 экрана по спецификации (переиспользуют `FeatherShell`-обёртку через layout; внутри — `FeatherField`/`FeatherCodeInput`/`FeatherSubmitButton`/`FeatherAlert`, `Link` из `@tanstack/react-router`, `toRussianError` из `@/lib/error-messages`, адаптер `@/features/auth/auth-v2-data`).
- [x] **Step 2:** Добавить CSS часть 2; обновить `index.tsx` (все 6 auth id).
- [x] **Step 3:** Проверки: `vitest run src/designs/signal-lab/auth` PASS; `typecheck`; `build`; `design:check`. Commit:
      `git add apps/web/src/designs/signal-lab/auth/setup-screen.tsx apps/web/src/designs/signal-lab/auth/setup-2fa-screen.tsx apps/web/src/designs/signal-lab/auth/recovery-screen.tsx apps/web/src/designs/signal-lab/auth/reset-password-screen.tsx apps/web/src/designs/signal-lab/index.tsx apps/web/src/designs/signal-lab/styles.css && git commit -m "feat(web): add Feather setup, recovery and reset password screens (T-042)"`

---

### Task 6: Feather app-lock (unlock + setup) + регистрация `AppLock` + CSS (часть 3)

**Files:**

- Create: `apps/web/src/designs/signal-lab/auth/app-lock.tsx`, `app-lock-unlock.tsx`, `app-lock-setup.tsx`
- Modify: `apps/web/src/designs/signal-lab/index.tsx` (`AppLock: SignalLabAppLock`)
- Modify: `apps/web/src/designs/signal-lab/styles.css` (часть 3: `.sl-auth-pin*`, `.sl-auth-keypad*`, `.sl-auth-confirm*`, `.sl-auth-btn-*`, `.sl-auth-success`)

**Interfaces:**

- `SignalLabAppLock({ view }: DesignAppLockProps)` — `view === 'setup' ? <FeatherLockSetup/> : <FeatherLockUnlock/>`.
- `FeatherLockUnlock()` — `useAppLock()` (`verifyPin`, `clearLocked`, `resetPinAndLogout`), `useBodyScrollLock(true)`, `useFeatherReducedMotion()`; локальный state: `pin, error, busy, shake, success, failedAttempts, cooldownUntil, now, confirmOpen, confirmBusy`; refs на input и reset-link.
- `FeatherLockSetup()` — `useAppLock()` (`savePin`, `closeSetup`), `useBodyScrollLock(true)`; state `pin, confirm, error, busy`.

**Unlock поведение (точно как legacy/прототип):**

- `submit(value = pin)`: guard `busy/success/cooldown>0`; `isValidLockPin(value)` иначе `error='Введите 6 цифр'`; `busy=true; error=''`; `const ok = await verifyPin(value)`; `!ok` → `attempts = failedAttempts+1; setFailedAttempts(attempts); setShake(true); setTimeout(clear shake, 500); setPin(''); if (attempts >= 5) { setCooldownUntil(Date.now()+30_000); setNow(Date.now()); setError('Слишком много попыток. Подождите 30 секунд.'); } else setError(\`Неверный код. Осталось попыток: ${5 - attempts}.\`)`; `ok`→`setSuccess(true); setError(''); await delay(450); clearLocked();`(finally busy=false). Cooldown:`setInterval(250ms)`пока`cooldownUntil > now`; `cooldownSeconds = Math.max(0, ceil((cooldownUntil-now)/1000))`, текст статуса `Подождите ${n} с`.
- Ввод: `FeatherPinCapsule` (`inputId="sl-auth-pin"`), `onChange(next)` → `setPin(next)`, очистка ошибки, если `next.length===6 && !busy && !success && cooldownSeconds===0` → `void submit(next)`; `FeatherKeypad`: digit → `appendPinDigit`, back → `removePinDigit`, очистка ошибки; физическая клавиатура: `window.keydown` (только при `!busy && !success && cooldown===0`; цифра → append, Backspace → remove; игнор если `ctrl/meta/alt`, `defaultPrevented`, target input/textarea/contentEditable; если target — сама pin-капсула, работает обычный `onChange`); Enter в форме: если 6 цифр → submit, иначе error «Введите 6 цифр»; `autoFocus` на native input.
- Вид pin: `<FeatherShell overlay meta="Заблокировано">` → `<h1 class="sl-auth-title sl-auth-title--unlock">С возвращением</h1>` + `<p class="sl-auth-caption">Nexter · заблокировано</p>` + `<form class="sl-auth-form sl-auth-form--pin">` (капсула, alert, keypad) + `.sl-auth-links sl-auth-links--single` с кнопкой-ссылкой «Забыли код? Сбросить и выйти» (`aria-expanded`, `aria-controls="sl-auth-reset-confirm"`); `FeatherConfirm` (id на обёртке) при `confirmOpen`: текст «Сбросить код блокировки и выйти из аккаунта?», «Отмена» → закрыть и вернуть фокус на ссылку, «Сбросить и выйти» → `confirmBusy; try { await resetPinAndLogout(); } finally { setConfirmBusy(false) }`. При открытии confirm — фокус на «Отмена».
- Вид success: `<FeatherShell overlay meta="Готово">` → `<FeatherSuccess title="Разблокировано" subtitle="Сейчас откроем рабочее пространство." />`; `role="status" aria-live="polite"`.

**Setup поведение:** `<FeatherShell overlay meta="Блокировка">` → h1 «Код блокировки», sub «Придумайте 6 цифр для быстрой разблокировки. Код хранится только на этом устройстве.»; `FeatherField` «Новый код блокировки» (`id="sl-lock-new"`, type password, inputMode numeric, maxLength 6, autoFocus) и «Повторите код блокировки» (`id="sl-lock-repeat"`, type password, inputMode numeric, maxLength 6) — ввод только цифры; `FeatherSubmitButton loading={busy} loadingLabel="Сохраняем…">Сохранить и заблокировать</FeatherSubmitButton>`; `button type="button" class="sl-auth-link"` «Отмена» (`closeSetup`, disabled busy); footnote «Это экран приватности, а не замена паролю и 2FA. Он скрывает данные от случайных глаз, но не защищает от злоумышленника с доступом к устройству.». `submit`: не 6 цифр → «Код должен состоять из 6 цифр.»; `pin !== confirm` → «Коды не совпадают.»; `savePin(pin)` (ошибка → message или «Не удалось сохранить код.»); finally busy=false.

**CSS часть 3:** `.sl-auth-form--pin` (gap 14px, margin-top 24px); `.sl-auth-pin` (relative, flex center, gap 18px, width 272px, height 64px, margin 0 auto, border 1px solid transparent, radius 999px, background fill, cursor pointer, transition background/border/box-shadow/opacity; `:focus-within` white + ring; `.is-busy` opacity .55; `.is-error` white + border error + soft-error, `:focus-within` ring-error); `.sl-auth-pin-dot` (12×12 radius 50% background line-strong, transition background/box-shadow/transform; `.is-filled` ink + scale 1.16; `.is-error .sl-auth-pin-dot` transparent + inset 0 0 0 1.5px error); `.sl-auth-pin-native` (absolute inset 0 z-index 2, 100%, transparent, color transparent, caret transparent, font-size 16px, cursor pointer, `:focus outline none`, radius 999px); `.sl-auth-keypad` (grid 3×58px, width max-content, margin auto, column-gap 16px, row-gap 10px); клавиши (58×58 radius 50%, background fill, Inter Tight 22/500/1 ink, transition background/transform/color; active scale .93; focus-visible outline none + ring-sm; disabled color `#8c8c96`; hover fill-hover; `.sl-auth-keypad-gap` 58×58); `.sl-auth-confirm` (flex column center, gap 12px, margin-top 16px, padding 16px 18px, radius 20px, background fill; `.sl-auth-confirm-text` 12.5/1.45 ink-soft); `.sl-auth-confirm-actions` (flex center gap 10px); `.sl-auth-btn-ghost` (38px, padding 0 14px, radius 999px, 13/500 ink-soft; active bg fill-hover; hover fill-hover); `.sl-auth-btn-solid` (38px, padding 0 18px, radius 999px, bg ink, #fff, 13/500; active scale .97; hover `#26262b`); оба focus-visible outline none + ring-sm; `.sl-auth-success` (flex column center, padding-top 12px; `.sl-auth-check` 56×56 circle bg ink color #fff margin-bottom 22px; sub margin-top 10px). `@keyframes sl-auth-shake` (10/90 ±2px, 20/80 ±4px, 30/50/70 ±7px, 40/60 ±7px — из `auth-shake`, 320-500ms, отключается reduced-motion) + `.sl-auth-pin.is-shake { animation: sl-auth-shake 320ms cubic-bezier(0.36,0.07,0.19,0.97) both; }`.

- [x] **Step 1:** Создать `app-lock.tsx`, `app-lock-unlock.tsx`, `app-lock-setup.tsx`; добавить `AppLock: SignalLabAppLock` в `index.tsx`; добавить CSS часть 3.
- [x] **Step 2:** Проверки: `vitest run src/designs/signal-lab/auth` PASS; `typecheck`; `build`; `design:check`; `grep -rn "@/lib/api\|fetch(" apps/web/src/designs/signal-lab/auth` — пусто. Commit:
      `git add apps/web/src/designs/signal-lab/auth/app-lock.tsx apps/web/src/designs/signal-lab/auth/app-lock-unlock.tsx apps/web/src/designs/signal-lab/auth/app-lock-setup.tsx apps/web/src/designs/signal-lab/index.tsx apps/web/src/designs/signal-lab/styles.css && git commit -m "feat(web): add Feather app-lock unlock and PIN setup screens (T-042)"`

---

### Task 7: E2E-приёмка, fallback-регрессия, визуальный/геометрический аудит и полировка

**Files:**

- Create: `apps/e2e/tests/auth-v2-helpers.ts`
- Create: `apps/e2e/tests/auth-v2.spec.ts` (DB-backed, <600 строк)
- Create: `apps/e2e/tests/auth-v2-lock.spec.ts` (DB-backed, <600 строк)
- Create: `apps/e2e/tests/auth-v2-fallback.spec.ts` (без БД)
- Modify: `apps/e2e/tests/settings-v3-fallback.spec.ts` (осознанное обновление 1 ожидания)
- Fix: возможные правки экранов/CSS по итогам прогонов (без ослабления проверок)

**Helper (`auth-v2-helpers.ts`):**

- `resetAuthTables()` — `truncate table prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade` (как в `settings-v3-helpers.ts`).
- `enableSignalLab(page)` — `page.addInitScript(() => localStorage.setItem('nexter-design', 'signal-lab'))` (или `?nexter-design=signal-lab` на первом goto; initScript надёжнее для всех переходов).
- `fillCode(page, code)` — клик по `getByLabel('Цифра 1 из 6')`, затем `page.keyboard.type(code)` (проверяет авто-переход).
- `readRecoveryCodes(page)` — `page.locator('.sl-auth-codes code').allTextContents()` (trim).
- `resetTotpStep()` — `update users set last_totp_step = null` (как в `auth.spec.ts`).

**`auth-v2.spec.ts` (один сквозной сценарий, реальный API, `enableSignalLab`):**

1. `/setup`: `.sl-auth` видим, `.fa-auth`/`.auth-scene` count 0; meta «Первый запуск»; h1 «Создание кабинета»; ссылки «Войти»; заполнить токен/email/пароль/повтор (сначала несовпадающий повтор → alert «Пароли не совпадают»; исправить) → «Создать владельца».
2. Коды: h1 «Сохраните коды восстановления»; `.sl-auth-codes code` ≥ 2; запомнить коды; клик «Я сохранил коды — продолжить».
3. `/setup-2fa`: meta «Два фактора», h1 «Включите 2FA», QR `img[alt="QR-код для TOTP"]` видим, секрет из `code`; `fillCode(generateSync({secret}))`; «Включить 2FA» → `/dashboard`, `data-design=signal-lab`.
4. Logout в Signal Lab shell (`getByRole('button', { name: 'Выйти' }).first()` или rail) → `/login`; Feather: meta «Шаг 1 из 2», h1 «Вход в Nexter»; нет «Личный кабинет»/«Только для владельца кабинета»; пустой submit → field errors «Введите email»/«Введите пароль», `aria-invalid=true`; email `owner@` → «Проверьте формат email»; show/hide: toggle `aria-pressed=false` → click → `true`, `aria-label="Скрыть пароль"`, input `type=text` → click обратно; заполнить неверный пароль (`wrong-password-123`) → alert `role=alert` «Неверный email или пароль» (toRussianError), оба поля красные.
5. «Забыли пароль?» → `/reset-password`: meta «Сброс пароля», h1 «Новый пароль»; заполнить email, один recovery code, новый пароль, повтор (сначала несовпадение → alert «Пароли не совпадают»), исправить → submit → h1 «Пароль обновлён», новые коды (`.sl-auth-codes code`), «Войти» → `/login`.
6. Login новым паролем → `/2fa`: meta «Шаг 2 из 2» (нет «Шаг 1 из 2»), h1 «Подтвердите вход», foot «Код обновляется каждые 30 секунд»; пустой submit → alert «Введите все шесть цифр» + `aria-invalid`; `fillCode('000000')` → «Подтвердить» → alert с текстом сервера (toRussianError), ячейки очищены (`Цифра 1 из 6` value ''); `resetTotpStep()`; `fillCode(generateSync({secret}))` → «Подтвердить» → `/dashboard`.
7. Logout → `/recovery` (или ссылка с login): meta «Восстановление доступа», h1 «Резервный код»; использовать новый код из reset-кодов → «Восстановить доступ» → `/dashboard`.

**`auth-v2-lock.spec.ts` (DB-backed, `enableSignalLab`; helper setup owner через default Signal или сразу Signal Lab setup — допустимо `setupOwner` как в settings-v3-helpers для скорости, затем `page.goto('/settings/security?nexter-design=signal-lab')`):**

- Открыть V3 «Доступ» (`expandAll`), «Установить код» → Feather setup overlay: `.sl-auth--lock[role="dialog"][aria-label="Блокировка Nexter"]`, meta «Блокировка», h1 «Код блокировки»; поля «Новый код блокировки»/«Повторите код блокировки»; «Отмена» закрывает (overlay count 0); снова открыть: ввести `12345`/`12345` → alert «Код должен состоять из 6 цифр.»; `123456`/`654321` → «Коды не совпадают.»; `123456`/`123456` → «Сохранить и заблокировать» → сразу Feather unlock overlay.
- Unlock: meta «Заблокировано», h1 «С возвращением», caption «Nexter · заблокировано», нет «Код хранится только на этом устройстве»; `.sl-auth-logo canvas` видим; keypad `role=group` «Цифровая клавиатура»; нажать клавиши 2,4,6 → 3 `.sl-auth-pin-dot.is-filled`; backspace → 2; очистить; ввести с клавиатуры/клавиш `000000` → авто-отправка → alert содержит «Неверный код. Осталось попыток: 4.», маска очищена; `page.keyboard.type('123456')` (фокус в input после ошибки; или клик по капсуле) → success-вью: текст «Разблокировано», meta «Готово», «Сейчас откроем рабочее пространство.»; overlay закрывается (dialog count 0), страница настроек доступна.
- Сброс: `page.keyboard.press('Shift+L')` (фокус вне input) → overlay; «Забыли код? Сбросить и выйти» → `role=group` «Подтверждение выхода» видим, фокус на «Отмена»; «Отмена» → скрыт, фокус вернулся на ссылку; снова открыть → «Сбросить и выйти» → `/login`, `localStorage['nexter-lock-pin-v1']`/`nexter-app-locked-v1` отсутствуют, Feather login виден.

**`auth-v2-fallback.spec.ts` (без БД, без `NEXTER_TEST_DB`):**

- Default Signal `/login`: `.fa-auth`/`.fa-auth-brand` видимы, `.sl-auth` count 0, `.auth-logo` canvas анимируется (2 кадра различаются).
- `?nexter-design=signal-lab`: `data-design=signal-lab`; `.sl-auth` видим, `.fa-auth` 0; meta «Шаг 1 из 2»; h1 «Вход в Nexter»; нет «Личный кабинет»/«Только для владельца кабинета»; `.sl-auth-card` width 400 (1440×900); поля/кнопка height 62; `.sl-auth-logo` 24×24 в левом верхнем углу (boundingBox), 2 кадра различаются; фон `.sl-auth` `rgb(255,255,255)`; ни у одного элемента внутри `.sl-auth` нет `background-image` (gradient) — обход `getComputedStyle`.
- Ошибка/фокус (route-mock `**/api/v1/auth/login` → 401 envelope `{error:{code:'INVALID_CREDENTIALS', message:'Invalid credentials'}}`): пустой submit → field errors; валидные email+пароль → alert «Неверный email или пароль.», поля `aria-invalid`; Tab до Email: computed `boxShadow` содержит `rgb(31, 79, 255)`/`rgba(31, 79, 255`, нет тёмных border/outline; кнопка «Войти» focus-visible — синий ring без `outline`.
- `/2fa?nexter-design=signal-lab`: meta «Шаг 2 из 2», нет «Шаг 1 из 2», 6 ячеек `Цифра N из 6`, foot «Код обновляется каждые 30 секунд»; пустой submit → «Введите все шесть цифр»; `fillCode` через вставку (`navigator.clipboard`/paste event) — 6 цифр распределены.
- Reduced motion (`page.emulateMedia({ reducedMotion: 'reduce' })` + reload): `.sl-auth-logo canvas` кадр не меняется за 400ms, при этом непустые пиксели есть; на обычном — меняется.
- Dark theme + Signal Lab (`addInitScript` `nexter-theme=signal-dark`): `.sl-auth` фон остаётся `rgb(255,255,255)`, ink текст тёмный; на `/login` нет `.fa-auth`.
- 390×844: `/login` (signal-lab) `scrollWidth - clientWidth <= 0`; нет горизонтального overflow у `.sl-auth-keypad` (проверить на `/2fa`/lock нельзя без БД — достаточно login/2FA/стилевой проверки ширины клавиатуры по CSS в QA).
- `?nexter-design=signal` после signal-lab: возвращает `.fa-auth`, `.sl-auth` 0; `data-design=signal`.

**`settings-v3-fallback.spec.ts` (обновление):** строку `await expect(page.getByText('Приложение заблокировано')).toBeVisible();` заменить на:

```ts
await expect(page.locator('.sl-auth--lock')).toBeVisible();
await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
await expect(page.getByText('Nexter · заблокировано')).toBeVisible();
```

(остальные шаги — `getByLabel('Код блокировки').fill('123456')`, `getByRole('dialog')` count 0 — без изменений).

- [x] **Step 1:** Написать helper и 3 новых спека (как выше) **до** финальной полировки; обновить `settings-v3-fallback.spec.ts`.
- [x] **Step 2:** Собрать `@nexter/web` и `@nexter/api` (`packages/contracts` не менялись, пересборка не требуется):
      `npx pnpm@10.20.0 --filter @nexter/web build && npx pnpm@10.20.0 --filter @nexter/api build` (Playwright раздаёт `apps/web/dist` и `apps/api/dist/main.js`).
- [x] **Step 3:** Целевые прогоны на одноразовой тестовой БД (`NEXTER_TEST_DB=1`, `DATABASE_URL` с `test` в имени, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`; окружение — как в T-040):
  ```bash
  npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/auth-v2.spec.ts tests/auth-v2-lock.spec.ts tests/auth-v2-fallback.spec.ts
  npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/settings-v3-fallback.spec.ts
  npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/auth.spec.ts tests/auth-scene.spec.ts tests/logo.spec.ts tests/design-platform.spec.ts
  ```
  Expected: все PASS; failures чинить в экранах/CSS/тестах (не ослаблять ожидания; если тест выявил расхождение с утверждённым C — приоритет у spec/прототипа).
- [x] **Step 4:** Визуальный/геометрический аудит (Playwright/screenshots, 1920×1080 и 1440×900, light + dark):
      login (покой/focus/error/loading), 2FA (покой/error/loading/done), unlock (покой/typing/error/success/confirm), setup (форма/коды/initialized), setup-2fa, recovery, reset (форма/успех); проверить: белый фон, Inter/Inter Tight, отсутствие gradient/background-image, радиусы/высоты/ширины (400/62/58.3/272/58/56), отсутствие тёмных рамок в focus/error, контраст AA (скрипт как в прототипе), 0 ошибок консоли/страницы, 390×844 без горизонтального overflow.
- [x] **Step 5:** Финальные гейты:
  ```bash
  npx pnpm@10.20.0 format:check
  npx pnpm@10.20.0 lint            # eslint 0/0, boundaries 20/20, baseline 90/14/1/69, signal-only guard, design:check
  npx pnpm@10.20.0 typecheck
  npx pnpm@10.20.0 --filter @nexter/web test
  npx pnpm@10.20.0 --filter @nexter/web build
  ```
  Expected: PASS; web test — существующие + новые (зафиксировать число файлов/тестов в handoff).
- [x] **Step 6:** Commit тестов и полировки:
      `git add apps/e2e/tests/auth-v2-helpers.ts apps/e2e/tests/auth-v2.spec.ts apps/e2e/tests/auth-v2-lock.spec.ts apps/e2e/tests/auth-v2-fallback.spec.ts apps/e2e/tests/settings-v3-fallback.spec.ts <исправленные web-файлы> && git commit -m "test(e2e): cover Auth V2 Feather screens, app-lock and Signal fallback (T-042)"`

---

### Task 8: QA-ревью → документация → production deploy (после зелёных гейтов Task 7)

**Роли:** QA — `qa-reviewer`; docs — `docs-curator`; deploy — `platform-security` + Lead (только после QA PASS и явного одобрения владельца — одобрение уже дано).

- [x] **Step 1 (QA):** Независимое ревью ветки: AC1–AC10 из spec, diff против `main`, проверка scoped CSS/`design:check`, отсутствие изменений в Signal/API/БД, прогон/подтверждение гейтов и e2e (включая Signal-регрессию), визуальный аудит 1920/1440 light/dark. Артефакт: `docs/state/handoffs/2026-12-31-T-042-review.md` (VERDICT PASS/FAIL, 0 Critical/0 High; Low — исправить или зафиксировать).
- [x] **Step 2 (docs-curator, pre-deploy `in_review`):** после QA PASS обновлены: `docs/work/specs/2026-12-31-auth-v2-feather-design.md` и `docs/work/plans/2026-12-31-auth-v2-feather.md` (`in_review`, `deployed: null`; AC1–AC8 `[x]`, AC9 docs in_review, AC10 deploy pending; секция «Реализация и QA»), `docs/state/CURRENT.md` (Signal Lab Auth V2 · Feather in_review, AppLock slot, счётчики ветки web 113/564, e2e 38/68, guard 981, baseline 90/14/1/69, residual; production T-041 не тронут), `apps/web/AGENTS.md`, `apps/e2e/AGENTS.md`, `apps/web/src/designs/signal-lab/README.md`, `docs/reference/{ARCHITECTURE,OPERATIONS,TROUBLESHOOTING}.md`, `docs/agent/{CONTEXT_MANIFEST,PITFALLS}.md`, `docs/journal/2026-12.md` (запись T-042), карточка T-042 (`in_review`), `docs/state/BOARD.md` («Ожидают ревью/приёмки»), handoff `docs/state/handoffs/2026-12-31-T-042.md`, `docs/INDEX.md`/`INDEX.generated.md`, root `AGENTS.md`/`README.md`. Проверки: `docs:index && docs:check && team:check && format:check` → PASS. **После deploy (Step 3–4):** финальные release-факты — spec `deployed` (`deployed:` metadata), план `done`, карточка/BOARD `done`, ADR 0119 evidence деплоя, перенос spec/plan в `docs/archive/work/` — отдельным шагом release.
- [x] **Step 3 (platform-security/Lead, deploy — выполнено 2026-12-31):**
  1. Свежий encrypted backup БД: `Backups/prod/dumps/nexter-2026-12-31T04-15-08-956Z.dump.enc` (decrypt round-trip + `pg_restore --list` 684 строки / TOC 669 / TABLE DATA 100 / SCHEMA 2; restore в disposable БД PASS 11.7 c: 88 таблиц/69 миграций, users=1, files=3, transactions=987, audit_log=14374, file_folders=0, orphans=0; plaintext удалён, orphan-туннель убит, порт 55439 свободен).
  2. Зафиксирован rollback target: T-041 `9548afe3-7f97-49ab-abc9-a59d6617991c` @ `c192475` (`sha256:3bdf…`) и `feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230` (`sha256:594c…`), оба Railway `REMOVED`; `main` fast-forward `c192475 → c43381c` (10 коммитов, diff 64 файла +6958/−425), push `c192475..c43381c main -> main`, Railway deploy `b2d57cbf-035e-4734-97a6-c74e0217236c` `SUCCESS` (commit `c43381c`, image `sha256:f40795fe…`, `Migrations applied` без новых миграций, app start `04:23:11Z`, `/ready` succeeded).
  3. Production smoke (read-only) PASS: `/health` 200, `/ready` 200 db ok, `/health` html → 302 `/health/nutrition`; маркеры `sl-auth` (137 JS/334 CSS), `sl-auth--lock`, `sl-auth-logo`, `Шаг 1 из 2`, `Шаг 2 из 2`, `Вход в Nexter`, `Подтвердите вход`, `С возвращением`, `Nexter · заблокировано`, `Забыли код?`, `/api/v1/auth/login`, `/api/v1/auth/2fa` в lazy бандле; Playwright 3/3 (signal-lab/signal/invalid); deep links `/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`, `/files`, `/settings/*` → 200 SPA; неавторизованные API → 401 `AUTH_REQUIRED`; `/ui-config.js`/`/theme.js` no-store; ассеты byte-equal. Интерактивный вход/2FA/lock на production не выполнялся без отдельного окна владельца — покрыто локальным e2e на одноразовой БД; residual зафиксирован.
  4. Deploy/backup/rollback/smoke факты записаны в журнал/handoff/CURRENT; T-042 переведена в `done` (Lead).

---

## Проверки (сводка)

| Команда                                                                                     | Ожидание                                                                                                          |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npx pnpm@10.20.0 --filter @nexter/web test`                                                | PASS; существующие + новые `feather-model.test.ts`, `feather-ui.test.tsx`                                         |
| `npx pnpm@10.20.0 --filter @nexter/web typecheck` / `--filter @nexter/e2e typecheck`        | PASS                                                                                                              |
| `npx pnpm@10.20.0 --filter @nexter/web build`                                               | PASS; signal-lab lazy chunk включает auth-экраны                                                                  |
| `npx pnpm@10.20.0 format:check`                                                             | PASS                                                                                                              |
| `npx pnpm@10.20.0 lint`                                                                     | PASS; eslint 0/0; boundaries selftest 20/20; baseline **90/14/1/69**; signal-only guard; `design:check` 2 дизайна |
| `npx pnpm@10.20.0 design:check`                                                             | PASS; все селекторы `html[data-design='signal-lab']`; пакет без `@/lib/api`/`fetch`                               |
| Playwright: `auth-v2.spec.ts`, `auth-v2-lock.spec.ts`, `auth-v2-fallback.spec.ts`           | PASS                                                                                                              |
| Playwright: `settings-v3-fallback.spec.ts` (обновлён)                                       | PASS                                                                                                              |
| Playwright: `auth.spec.ts`, `auth-scene.spec.ts`, `logo.spec.ts`, `design-platform.spec.ts` | PASS без изменений                                                                                                |
| `npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check` | PASS (Task 8)                                                                                                     |

## Docs impact

- `docs/adr/0119-app-lock-design-slot.md` (+ `docs/adr/INDEX.md`, `docs/adr/README.md` next 0120).
- `docs/work/specs/2026-12-31-auth-v2-feather-design.md`, `docs/work/plans/2026-12-31-auth-v2-feather.md` (статусы).
- `docs/state/CURRENT.md` — Signal Lab Auth V2 · Feather (6 auth-экранов + app-lock), `DesignModule.AppLock` (ADR 0119), тесты/счётчики, residual.
- `apps/web/AGENTS.md` — Signal Lab Auth V2, AppLock slot, контракт `auth-v2-data.ts`, список e2e.
- `docs/reference/ARCHITECTURE.md` — design contract § (AppLock), Auth V2 screens.
- `apps/web/src/designs/signal-lab/README.md` — Auth V2 · Feather, AppLock, откат.
- `docs/journal/2026-12.md`, карточка `docs/state/tasks/T-042-auth-v2-feather.md`, `docs/state/BOARD.md`, `docs/state/handoffs/2026-12-31-T-042.md` (+ QA review handoff).

## Риски/примечания для исполнителя

- Не менять `designs/signal/**`, `signal*.css`, `public/theme.js`, `features/auth/*-page.tsx`, `auth-visual.tsx`; `app/auth-layout.tsx` не трогаем.
- Legacy `lib/app-lock.tsx` DOM/классы/лейблы/тексты копировать дословно (регрессия `auth.spec.ts`/`logo.spec.ts`).
- В коде/тестах не использовать `studio`, `ui2`, `data-ui`, `UI_V2` (signal-only-guard).
- В `designs/signal-lab/**` не импортировать `@/lib/api` и не вызывать `fetch` (даже в не-index файлах — конвенция ADR 0117; проверять grep).
- `NexterLogo` сам уважает `prefers-reduced-motion` только на момент создания; `continuous={!reduced}` из `useFeatherReducedMotion` обязателен (и для префы `motion=reduce`).
- `.sl-auth` всегда `color-scheme: light`; проверить в `data-theme=dark` (QA).
- Если `settings-v3-fallback.spec.ts` падает на других шагах после перехода на Feather-лок — чинить UI (сохранять лейблы/семантику), а не ослаблять тест.
