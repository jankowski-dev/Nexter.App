---
id: auth-v2-feather-2026-12-31
type: spec
title: 'Auth V2 · Feather в Signal Lab — вход, 2FA, восстановление и разблокировка'
status: deployed
date: 2026-12-31
owner: analyst-architect
adr: [0117, 0119]
plan: docs/work/plans/2026-12-31-auth-v2-feather.md
deployed: '2026-12-31: commit c43381c, deployment b2d57cbf-035e-4734-97a6-c74e0217236c @ c43381c4ca62bc1e128a09b375d19aa6fe814a1f, image sha256:f40795fe230023fddaf99d8e2abb5d4634aee116d2c3c1db2d08669343595821, bundle index-DSnyO0ay.js + index-CRUF1Z6Y.css + signal-lab index-BOm69giY.js + index-CI5HK2Z9.css, no migrations (69 migrations / 88 tables)'
supersedes: []
supersededBy: []
tags: [frontend, auth, design-platform, signal-lab, app-lock, accessibility]
---

# Auth V2 · Feather в Signal Lab — design (T-042)

> Владелец утвердил **C · Feather** и разрешил выкат в продакшн после финальных правок (внесены и проверены).
> Источник истины по визуалу и копирайту — gitignored-песочница `Backups/design-preview/auth-v2/`:
> `concept-c.html`, `concept-c.css`, `assets/base.css`, `assets/nexter-logo-demo.js`, `README.md`
> (правки владельца v2/v3), `shots/c-*.png` (login/2fa/unlock/focus/error/loading/success, 1920×1080 и
> 1440×900; прототип `TOTAL 1019 | PASS 1019 | FAIL 0`). Не коммитить `Backups/design-preview/**`.
>
> **Статус: `deployed`** (2026-12-31) — T-042 `done`: реализация Tasks 1–7 завершена (ветка `feat/T-042-auth-feather` от
> `main` `c192475`, 10 коммитов `dc623a8..c43381c`), **QA PASS** (круг 2 на `139cc88`, 0 Critical/High; Low-флейк
> `auth-v2-fallback` login-focus стабилизирован `d8cdf7d`; см. `docs/state/handoffs/2026-12-31-T-042-review.md`),
> документация Task 8 обновлена docs-curator (`docs/state/handoffs/2026-12-31-T-042.md`, DONE);
> production deploy выполнен: fast-forward `c192475 → c43381c`, deployment
> `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, commit `c43381c`), схема 69 миграций / 88 таблиц без изменений,
> backup/restore-check/rollback/smoke PASS. Реализация — **только Signal Lab**; Signal (default/fallback), API/БД/контракты
> и `designs/screens.ts` не изменены. Детали реализации/QA/отклонений — §«Реализация и QA» и §«Релиз» ниже.
>
> Связанные документы: ADR 0117 (pluggable design packs), ADR 0119 (`docs/adr/0119-app-lock-design-slot.md`),
> T-040 spec (`docs/work/specs/2026-12-30-settings-v3-integration-design.md`), T-041 spec
> (`docs/work/specs/2026-12-30-files-v2-integration-design.md`), `docs/state/CURRENT.md`, `apps/web/AGENTS.md`,
> `apps/web/src/designs/signal-lab/README.md`. План: `docs/work/plans/2026-12-31-auth-v2-feather.md`;
> карточка: `docs/state/tasks/T-042-auth-v2-feather.md`.

## Intent

Текущие страницы входа/2FA/восстановления и оверлей блокировки в Signal Lab — это старая копия Signal:
тёмная аврора/орбиты/неон, сплит-лейаут с брендом слева, плотные формы и отдельный тёмный `LockShell`.
Владелец утвердил **суперминималистичный Feather**: строго белый фон, чёрные шрифты UI kit (Inter / Inter Tight),
лёгкие поля-капсулы с плавающими подписями, чёрная кнопка-капсула, мягкий синий focus-ring без тёмных рамок,
живой canvas-логотип Nexter 24×24 в левом верхнем углу, плавающая подпись шага справа сверху
(«Шаг 1 из 2» на входе, «Шаг 2 из 2» на 2FA, «Заблокировано» на разблокировке).

Задача T-042 переносит утверждённый Concept C · Feather в продакшн **только для Signal Lab**, расширяя его единым
стилем на все auth-экраны (login, 2FA, setup, setup-2fa, recovery, reset-password) и на локальный PIN-оверлей
app-lock (unlock + setup PIN), **не меняя Signal (default/fallback)**, API, БД, контракты и security-гейты.

## Goals

- Перевести **все 6 auth-маршрутов** в Signal Lab на Feather-стиль и копирайт C: `/login`, `/2fa`, `/setup`,
  `/setup-2fa`, `/recovery`, `/reset-password` — через существующий контракт `DesignModule.screens`
  (screen id уже есть в `designs/screens.ts`: `auth.login`, `auth.2fa`, `auth.setup`, `auth.setup-2fa`,
  `auth.recovery`, `auth.reset-password`). Логику, API-вызовы, редиректы и состояние сохранить 1:1.
- Заменить `SignalLabAuthLayout` (сейчас — сплит-копия Signal с `fa-auth-brand`) на Feather-оболочку:
  белый экран, шапка (живой `NexterLogo` 24×24 + слово «Nexter», справа meta-подпись шага), центрированная
  карточка 400px без рамки/тени/градиента.
- **App-lock (локальный PIN)**: показать Feather-разблокировку и Feather-настройку PIN только в Signal Lab;
  Signal fallback оставить прежним (`LockShell` с авророй/орбитой, `.auth-page--lock`). Для этого — аддитивный
  слот `DesignModule.AppLock?: ComponentType<DesignAppLockProps>` (ADR 0119) и вынос рендера оверлея из
  `LockProvider` в composition-root (`RootLayout`), с сохранением legacy-DOM/классов/лейблов Signal без изменений.
- Сохранить/перенести все реальные потоки и тексты: login (email/пароль, show/hide, ошибки, loading,
  redirect `requires2fa` → `/2fa`, `requires2faSetup` → `/setup-2fa`, иначе `/dashboard`), 2FA (6 цифр,
  ошибки/loading/success → `/dashboard`), setup (статус initialized / форма / коды восстановления → `/setup-2fa`),
  setup-2fa (QR/секрет/enable → `/dashboard`), recovery (`/recovery` → `/dashboard`), reset-password
  (форма/новые коды → `/login`), app-lock (PIN setup → немедленная блокировка; авто-отправка на 6-й цифре;
  5 попыток → 30 с cooldown; ошибки/«Осталось попыток»; success; сброс PIN → логаут → `/login`).
- Использовать существующий прод-компонент `NexterLogo` (`components/nexter-logo.tsx` + `nexter-logo-engine.ts`),
  **не дублировать** JS-порт `nexter-logo-demo.js`. Логотип непрерывный (`continuous`), при
  `prefers-reduced-motion: reduce` или Signal-префе `motion=reduce` — статичный rest-кадр без CLS (24×24).
- Белый Feather-экран **всегда светлый** (включая `data-theme=signal-dark`): собственные токены Feather,
  `color-scheme: light`, без градиентов/авроры/неона/стекла/тяжёлых теней.
- Доступность: мягкий синий focus-ring (`rgba(31,79,255,.8)` + ореол `.18`; малые элементы — 1.5px + ореол 4px),
  **без тёмных border/outline/box-shadow**; ошибки — красная рамка + красное кольцо; контраст WCAG AA; полная
  клавиатура/ARIA (`aria-invalid`, `aria-describedby`, `role=alert`, `aria-busy`, `aria-pressed`, статус-регионы).
- Покрыть unit/SSR-тестами (модель, примитивы) и Playwright: новые `auth-v2*.spec.ts`, осознанное обновление
  затронутого `settings-v3-fallback.spec.ts`; Signal-спеки (`auth`, `auth-scene`, `logo`, `design-platform`)
  проходят **без изменения ожиданий**.
- После QA PASS → docs-curator → platform-security: свежий encrypted backup, rollback target, push/deploy, smoke.

## Non-goals

- **Не менять Signal** (default/fallback): `designs/signal/**`, `signal*.css`, `public/theme.js`, старые
  `features/auth/*-page.tsx`, `auth-visual.tsx`, старые классы `.fa-auth*`, `.auth-page--lock`/`auth-scene`/
  `AuthBackdrop`/`AuthOrbit` — без изменений. Старый dark-оверлей блокировки остаётся для Signal.
- Не менять API/БД/миграции/`@nexter/contracts`: никаких новых endpoint'ов, полей, флагов, Zod-схем.
  Используются существующие `/api/v1/auth/{login,2fa/verify,2fa/setup,2fa/enable,recovery/verify,password/reset,status,setup,logout}`.
- Не менять маршруты/стражей/`resolveDesignScreenId`/`designs/screens.ts`: все 6 auth screen id уже существуют.
  `returnUrl`/post-login deep-link не вводим (в приложении его нет — сохраняем текущие цели редиректов).
- Не менять `app/auth-layout.tsx` (общий `DesignScreen` + `AuthVisualProvider` остаются), не вводить
  `useDesign()`/`if (design === ...)` в фичах; выбор UI — только через контракт дизайна.
- Не менять `designs/signal-lab/shell.tsx` (rail/topbar), Settings V3/Files V2, `theme.js`, глобальные
  `styles.css`/`signal*.css`; не добавлять новых общих UI-kit примитивов в `components/ui/*`
  (Feather-примитивы живут в пакете `designs/signal-lab/auth/`).
- Не менять анимации/логику `auth-visual` для Signal и не переносить state-анимации `lit/ok/error` в Feather
  (в проде `NexterLogo` их и не рисует; в Feather логотип — непрерывный morph, как в утверждённом C и в rail).
- Не внедрять Feather в Signal по умолчанию (владелец утвердил C для Signal Lab; глобальный перевод Signal —
  отдельное решение/задача, если владелец захочет).
- Не делать мобильный редизайн/новый мобильный шелл: достаточно отсутствия горизонтального overflow на 390px
  и вменяемой колонки ≤400px; приёмка визуала — 1920×1080 и 1440×900.
- Не менять демо-моки прототипа (мокап приложения, демо-бар, hash-навигация) — в прод не переносятся.
- Не менять security-гейты, rate-limit, TOTP/recovery-крипту, PBKDF2 PIN (`app-lock-crypto.ts`), idle-lock,
  `strict`-аудит; не логировать PIN/коды/пароли/секреты.

## Anti-goals

- Не менять `designs/signal/**`, `signal*.css`, `public/theme.js`, старые auth-страницы и legacy-DOM оверлея
  Signal (кроме рефакторинга размещения кода с побайтово тем же рендером/классами/лейблами).
- Не добавлять `@/lib/api`/`fetch` в `designs/signal-lab/**` (данные — через core-адаптер
  `features/auth/auth-v2-data.ts`).
- Не писать CSS вне `html[data-design='signal-lab']`; не использовать hex/rgba вне токенов Feather-секции
  (кроме заданных утверждённых значений палитры C в `--sl-auth-*`).
- Не оставлять на Feather-экранах удалённые владельцем строки: «Личный кабинет», «Только для владельца
  кабинета», аватар-кружок, «Код хранится только на этом устройстве», нижняя подпись `.cc-foot` на login/unlock;
  не показывать «Шаг 1 из 2» на 2FA.
- Не ослаблять существующие acceptance-тесты; не удалять Signal-проверки; не менять `eslint` baseline
  `90/14/1/69`, `scripts/lint/boundaries-selftest.mjs`, счётчики e2e «в минус».
- Не поднимать `FILE_SIZE_BASELINE` (router не растёт — новых маршрутов нет); новые файлы <600 строк.
- Не коммитить `Backups/design-preview/**`, скриншоты QA, секреты, production-доступ.
- Не использовать запрещённые `signal-only-guard` токены (`studio`, `ui2`, `data-ui`, `UI_V2`, …) в коде/тестах.
- Не менять `settings-v3-fallback.spec.ts` иначе как осознанно: единственное ожидание, привязанное к старой
  блокировке Signal Lab («Приложение заблокировано»), заменяется на Feather-копирайт + более сильные проверки.

## Constraints

- **Только фронтенд:** `apps/web/**`, `apps/e2e/**`; документация — через docs-curator
  (`docs/work/{specs,plans}`, `docs/adr/0119-app-lock-design-slot.md`, `docs/state/**`,
  `docs/journal/2026-12.md`, `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md`,
  `designs/signal-lab/README.md`).
- **Только Signal Lab:** все новые селекторы начинаются с `html[data-design='signal-lab']`; `pnpm design:check`
  обязан проходить; пакет не импортирует `@/lib/api`/`fetch`.
- **Палитра/токены C (утверждены):** white `#ffffff`; ink `#0a0a0a`; ink-soft `#26262b`; muted `#66666f`;
  line `#e3e3e7`; line-strong `#c9c9d0`; fill `#f5f5f6`; fill-hover `#ececef`; error `#b42318`;
  focus `#1f4fff`; ok `#0d6b3f`; радиус полей/ячеек 16px, кнопок/капсул 999px; поле/кнопка 62px;
  карточка 400px; шрифты `Inter` (body) и `Inter Tight` (заголовки), уже self-hosted в `styles.css`.
- **Focus-ring:** поля/PIN — `0 0 0 2px rgba(31,79,255,.8), 0 0 0 6px rgba(31,79,255,.18)`; малые
  (2FA-ячейки, клавиши, ссылки, кнопки, eye) — `1.5px rgba(31,79,255,.85)` + `0 0 0 4px rgba(31,79,255,.18)`;
  ошибка — `rgba(180,35,24,.8)` + ореол `.14` (поле/PIN 2px/6px, малое 1.5px/4px); `outline: none`.
  Никаких тёмных рамок/outline при focus/active/hover.
- **Копирайт C (точные строки):** login — meta «Шаг 1 из 2», h1 «Вход в Nexter», sub «Введите данные владельца,
  чтобы продолжить.»; 2FA — meta «Шаг 2 из 2», h1 «Подтвердите вход», sub «Введите шесть цифр из
  приложения-аутентификатора.», foot «Код обновляется каждые 30 секунд»; unlock — meta «Заблокировано»/«Готово»,
  h1 «С возвращением», caption «Nexter · заблокировано», ссылка «Забыли код? Сбросить и выйти», success
  «Разблокировано» + «Сейчас откроем рабочее пространство.». Остальные экраны — существующий продакшн-копирайт
  (см. таблицу UX), meta — из существующих eyebrow.
- **Тесты:** не ослаблять; новые unit/SSR в `designs/signal-lab/auth/*.test.*`; e2e — 3 новых спека + helper;
  все проверки из `AGENTS.md` (format, lint, typecheck, test, build, design:check, docs:check/team:check).
- **Файлы:** каждый новый `.ts/.tsx` < 600 строк (`max-lines`), e2e-спеки < 600 строк.
- **Git/деплой:** ветка `feat/T-042-auth-feather` создана от актуального `main` после T-041
  (`8ad2230`, production `feb5231c`); коммиты Conventional Commits с `(T-042)`; push/deploy — только
  Lead/platform-security после QA PASS и явного одобрения владельца (одобрение на выкат уже есть).

## Ключевые решения

### 1. Scope: только Signal Lab; Signal — нетронутый fallback

- Все изменения UI/CSS — в `designs/signal-lab/**` (+ core-адаптер и app-lock-инфраструктура, см. §3) и под
  `html[data-design='signal-lab']`.
- Signal (default/fallback) остаётся прежним: сплит `.fa-auth`, старый dark app-lock `.auth-page--lock`.
  Мгновенный fallback — переключение на Signal (`Настройки → Интерфейс → Дизайн`, `?nexter-design=signal`).
- Обоснование: принцип проекта (T-037/T-038/T-040) — Signal fallback не трогать; владелец утвердил C для
  Signal Lab; глобальный перевод Signal — отдельное решение.

### 2. Auth-экраны: `DesignModule.screens` + Feather `AuthLayout`

- `designs/screens.ts` **уже** содержит нужные id (`auth.login`, `auth.2fa`, `auth.setup`, `auth.setup-2fa`,
  `auth.recovery`, `auth.reset-password`) и маршруты (`/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`,
  `/reset-password`). `app/auth-layout.tsx` уже рендерит `<DesignScreen id={resolveDesignScreenId(pathname)}
fallback={<Outlet />} />`; при наличии override Signal-страница (`features/auth/*-page.tsx`) не монтируется.
- `designs/signal-lab/index.tsx` добавляет `screens`: 6 auth id → 6 компонентов `designs/signal-lab/auth/*-screen.tsx`.
  Компоненты принимают `DesignScreenProps`, но `screenId` не используют.
- `SignalLabAuthLayout` переписывается на Feather-оболочку `FeatherShell`:
  - `<div class="sl-auth">` (белый фон, min-height 100dvh, flex column);
  - `<header class="sl-auth-top">` — слева `NexterLogo` (24×24, `continuous = !reduced`) + слово «Nexter»
    (gap 4px из-за ~5px прозрачного поля canvas), справа `meta` (`.sl-auth-meta`, 12.5px/500 muted);
  - `<main class="sl-auth-body">` → `<div class="sl-auth-card">` (max-width 400px, center).
  - `meta` определяется по `pathname` (см. таблицу §UX); путь нормализуется (снять хвостовые `/`).
  - `SignalLabAuthLayout` по-прежнему применяет Signal-предпочтения (`useSignalPreferences` +
    `applySignalPreferences` в эффекте), чтобы `data-motion`/переменные совпадали с Signal Lab.
- `AuthVisualProvider` в `app/auth-layout.tsx` остаётся для Signal-страниц; Feather-экраны `useAuthVisual`
  не вызывают (в Feather логотип непрерывный; `lit/state` прод-`NexterLogo` игнорирует).

### 3. App-lock: аддитивный слот `DesignModule.AppLock` (ADR 0119)

**Проблема.** `LockProvider` рендерит оверлей внутри `root-layout` (вне маршрутов/`DesignScreen`), а старый
`LockShell`/`UnlockScreen`/`SetupScreen` жёстко зашиты в `lib/app-lock.tsx` и связаны с `signals`-стилями.
CSS-только не подходит (нужны точки-маска, круглая клавиатура, success-вью, авто-сабмит, inline-confirm);
`if (design === 'signal-lab')` в `lib` нарушает принцип «core не знает о дизайнах».

**Решение (ADR 0119 — `docs/adr/0119-app-lock-design-slot.md`, additive contract extension):**

- `designs/contract.ts`: `export interface DesignAppLockProps { view: 'unlock' | 'setup' }`;
  `DesignModule.AppLock?: ComponentType<DesignAppLockProps>` (опционально; Signal его не задаёт).
- `lib/app-lock.tsx` разделяется без изменения поведения Signal:
  - `lib/app-lock-state.tsx` (новый) — storage/константы, `AppLockContext` (расширяется:
    `locked, hasPin, setupOpen, lock, openSetup, closeSetup, removePin, resetPin, clearLocked,
verifyPin(pin), savePin(pin), resetPinAndLogout()`), `LockProvider` (только состояние/действия, **без
    рендера оверлея**; `resetPinAndLogout` внутри: `resetPin()` → `POST /api/v1/auth/logout` → `finally
queryClient.clear() + navigate('/login')`); реэкспорт из `lib/app-lock.tsx` сохраняет все текущие импорты
    (`LockProvider`, `useAppLock`).
  - `lib/app-lock.tsx` — legacy-презентация Signal: `LegacyAppLock({ view }: DesignAppLockProps)` с
    **побайтово прежним DOM/классами/лейблами/копирайтом** (`LockShell`, `.auth-page--lock`, `AuthBackdrop`,
    `AuthOrbit`, `BrandMark`, `NexterLogo`, `FormError`, `Input`/`Button`, `useBodyScrollLock`, `useConfirm`).
    Allowlist-ребро `lib/app-lock.tsx → features/auth/form-helpers` сохраняется (форма объявления/импорта не
    переезжает в другой файл).
  - `app/root-layout.tsx` — `AppLockHost` (composition root, внутри `LockProvider`, использует `useAppLock()` +
    `useDesign()`): при `setupOpen` рендерит `design.module.AppLock ? <AppLock view="setup"/> :
<LegacyAppLock view="setup"/>`; иначе при `locked` — `view="unlock"`; иначе `null`. `AppLockHost`
    добавляется в `RootLayoutContent` после `<Shell>` (fixed z-index 100, как раньше).
- Signal Lab: `designs/signal-lab/auth/app-lock.tsx` — `SignalLabAppLock({ view })`:
  - `view='unlock'` → Feather разблокировка (`app-lock-unlock.tsx`);
  - `view='setup'` → Feather настройка PIN (`app-lock-setup.tsx`).
    Оба используют `useAppLock()` (actions/state), `useBodyScrollLock(true)`, `useFeatherReducedMotion()`;
    логика попыток/cooldown/валидации — как в legacy/прототипе (см. §UX), крипта — существующая
    `verifyLockPin`/`createLockPin`.
- Signal: `design.AppLock` отсутствует → `LegacyAppLock` → существующие `auth.spec.ts`/`logo.spec.ts`
  проходят без правок.
- Рассмотренные альтернативы: (a) CSS-only — отклонено (нет функциональности); (b) проверка
  `data-design`/`useDesign` внутри `lib/app-lock` — отклонено (core знает дизайн, хуже тестируется);
  (c) синтетические screen id `lock.unlock`/`lock.setup` — отклонено (ломает семантику ADR 0117 «screen
  по pathname»); (d) рендер оверлея из `SignalLabShell` — отклонено (хрупко: shell не смонтирован на
  auth-роутах, дублирование с провайдером, сложно с reload-locked). Принят явный слот `AppLock`.

### 4. Данные: core-адаптер `features/auth/auth-v2-data.ts` (без изменений API)

Пакет Signal Lab не импортирует `@/lib/api`/`fetch` (ADR 0117, `design:check`). Новый адаптер (без JSX):

```ts
export async function authV2Login(input: {
  email: string;
  password: string;
}): Promise<LoginResponse>;
export async function authV2VerifyTwoFactor(code: string): Promise<TwoFactorVerifyResponse>;
export async function authV2VerifyRecoveryCode(code: string): Promise<TwoFactorVerifyResponse>;
export async function authV2ResetPassword(input: {
  email: string;
  recoveryCode: string;
  newPassword: string;
}): Promise<RecoveryCodesResponse>;
export async function authV2FetchStatus(): Promise<AuthStatusResponse>;
export async function authV2Setup(input: {
  setupToken: string;
  email: string;
  password: string;
}): Promise<SetupResponse>;
export async function authV2StartTwoFactorSetup(): Promise<TwoFactorSetupResponse>;
export async function authV2EnableTwoFactor(code: string): Promise<TwoFactorVerifyResponse>;
export function authV2ErrorCode(error: unknown): string | null; // ApiError.code | null
export function authV2IsInvalidCredentials(error: unknown): boolean; // code === 'INVALID_CREDENTIALS'
```

Используются существующие схемы `@nexter/contracts` (`loginResponseSchema`, `twoFactorVerifyResponseSchema`,
`recoveryCodesResponseSchema`, `authStatusResponseSchema`, `setupResponseSchema`,
`twoFactorSetupResponseSchema`) и `apiPost`/`apiFetch` из `@/lib/api`. Ошибки — `toRussianError` из
`@/lib/error-messages` (можно импортировать в пакет; это не `@/lib/api`). Никаких новых полей/эндпоинтов.

### 5. Общий Feather-стиль для всех auth-экранов

- Применяем Feather к **всем** 6 auth-маршрутам (не только login/2FA/recovery), чтобы не было разнобоя после
  выхода/сброса/первого запуска. Для экранов вне утверждённых C-макетов сохраняем **существующие тексты/поля/
  кнопки/ссылки**, меняем только оболочку/контролы на Feather-примитивы:
  - общие примитивы: `FeatherShell`, `FeatherField` (капсула 62px, radius 16, fill `#f5f5f6`, плавающая подпись),
    `FeatherPasswordField` (eye-кнопка 42×42, `aria-pressed`, `aria-label` «Показать пароль»/«Скрыть пароль»),
    `FeatherCodeInput` (6 капсул 58.3×62, gap 10), `FeatherSubmitButton` (чёрная капсула 62px, spinner, «Готово»),
    `FeatherAlert` (`role="alert"`), `FeatherPinCapsule` + `FeatherKeypad` (круглые клавиши 58×58, gap 16/10),
    `FeatherSuccess` (чёрный круг 56px с галочкой), `FeatherConfirm` (inline-подтверждение сброса PIN).
  - плавающая подпись: `<label for>` внутри поля; в покое по центру, при `:focus-within` или `.has-value`
    поднимается (`transform 180ms ease-out`, reduced motion — без анимации); `placeholder=" "`; ошибка — красная
    подпись под полем (`aria-describedby`), класс `.is-invalid`, `aria-invalid="true"`.
- **Мета/заголовки не-C экранов** (решение по умолчанию, использует существующие eyebrow, не выдумывает новые
  слова):

| Маршрут           | Screen id             | Meta (справа сверху)   | h1                                                                      |
| ----------------- | --------------------- | ---------------------- | ----------------------------------------------------------------------- |
| `/login`          | `auth.login`          | Шаг 1 из 2             | Вход в Nexter                                                           |
| `/2fa`            | `auth.2fa`            | Шаг 2 из 2             | Подтвердите вход                                                        |
| `/setup`          | `auth.setup`          | Первый запуск          | Создание кабинета / Сохраните коды восстановления / Nexter уже настроен |
| `/setup-2fa`      | `auth.setup-2fa`      | Два фактора            | Включите 2FA                                                            |
| `/recovery`       | `auth.recovery`       | Восстановление доступа | Резервный код                                                           |
| `/reset-password` | `auth.reset-password` | Сброс пароля           | Новый пароль / Пароль обновлён                                          |
| lock unlock       | `AppLock view=unlock` | Заблокировано / Готово | С возвращением / Разблокировано                                         |
| lock setup        | `AppLock view=setup`  | Блокировка             | Код блокировки                                                          |

- **Отклонения от демо-прототипа (осознанные, для сохранения реальных потоков):**
  - «Забыли пароль?» на login — реальная ссылка на `/reset-password` (в прототипе — toggle-заметка); ниже
    сохраняем реальные ссылки «Резервный код» → `/recovery` и «Первый запуск? Создать кабинет» → `/setup`.
  - «Резервный код» на 2FA — реальная ссылка на `/recovery` (в прототипе — toggle-заметка).
  - Ошибки сервера — реальные `toRussianError` (например, `INVALID_CREDENTIALS` → «Неверный email или пароль.»,
    `TOTP_INVALID` → «Неверный код. Попробуйте ещё раз.»), а не демо-строки прототипа.
  - login-валидация пустых полей/формата email — как в прототипе (демо-правило «пароль короче 6 знаков = неверный»
    НЕ переносится; неверные креды определяет сервер).
  - На 2FA неверный код/пустой код: клиентская проверка «Введите все шесть цифр» (прототип), очистка ячеек
    после серверной ошибки (прототип), фокус на первую ячейку.
  - Lock: сообщения об ошибках и cooldown — продакшн-семантика и тексты (см. §UX), а не демо-«Неверный код»;
    success delay 450ms (в legacy 240ms — только для Feather; видимость success-вью и стабильность e2e);
    сброс PIN — inline-confirm из прототипа (вместо глобального `useConfirm`-диалога legacy; семантика та же:
    сброс PIN + `POST /auth/logout` + очистка кэша + `/login`).

### 6. Живой логотип

- Использовать `NexterLogo` (`components/nexter-logo.tsx`), `className="sl-auth-logo"`, `continuous={!reduced}`,
  где `reduced = useFeatherReducedMotion()` — `prefers-reduced-motion: reduce` (matchMedia + подписка на
  `change`) **или** Signal-префа `motion === 'reduce'` (`useSignalPreferences`).
- Размер 24×24 CSS (фиксированный слот, без CLS; canvas ~5px прозрачного поля — gap бренда 4px).
  `role="img" aria-label="Nexter"` (даёт сам `NexterLogo`). Цвета `#ff3d81`→`#6d5bff` на белом — как в
  утверждённом C; под reduced-motion движок рисует статичный rest-кадр (как `setActive(false)`), анимации нет.
- Никакого дублирования `nexter-logo-demo.js`; `nexter-logo-engine.ts` не меняется.

### 7. Темы/шрифты

- Feather-экраны всегда светлые: собственные токены `--sl-auth-*` объявлены на `html[data-design='signal-lab'] .sl-auth`
  (не зависят от `data-theme`), `color-scheme: light`; `data-theme=dark` не переопределяет `.sl-auth*`
  (существующие dark-правила signal-lab нацелены на `.fa-auth*`/`.fa-*` и не матчатся).
- Шрифты: `Inter`/`Inter Tight` уже подключены глобально (`styles.css` @font-face, self-hosted woff2) — новых
  шрифтов/файлов не добавляем. `font-family: 'Inter', ...`; заголовки — `'Inter Tight', ...` (40px/500/1.05/-0.03em;
  unlock 34px). Без градиентов/background-image, без авроры/орбит/звёзд/glassmorphism/тяжёлых теней.

### 8. Доступность и клавиатура

- Focus: мягкий синий ring (значения §Constraints), `outline: none`; на ошибке — красное кольцо; на
  hover/active/focus геометрия кнопок/полей не меняется (только цвет/тень; active scale допустим как в
  прототипе); `:focus-visible` для кнопок/ссылок/клавиш, `:focus` для полей/капсул.
- Login: Tab: Email → Пароль → eye → Войти → ссылки; Enter submit; `aria-invalid`/`aria-describedby`; ошибки
  `role="alert"`; loading — кнопка disabled + `aria-busy="true"` + spinner + «Проверяем…»; show/hide —
  `type=password|text`, `aria-pressed`, `aria-label`.
- 2FA: fieldset/legend (sr-only) «Код из приложения-аутентификатора»; 6 input'ов `inputMode=numeric`,
  `autoComplete=off`, `maxLength=1`, `aria-label="Цифра N из 6"`; автопереход, Backspace (на пустой — назад),
  стрелки ←/→, вставка 6 цифр из буфера, focus-select; ошибка `role="alert"`, красные ячейки, очистка.
- PIN: нативная капсула-input поверх точек (прозрачный текст, `inputMode=numeric`, `maxLength=6`,
  `pattern="[0-9]{6}"`, `autoComplete=off`, sr-only label «Код блокировки» — сохраняем продакшн-лейбл для
  совместимости e2e/скринридеров), `autoFocus`; клавиатура `role="group" aria-label="Цифровая клавиатура"`,
  кнопки 1–9/0/backspace (`aria-label="Удалить цифру"`), spacer; физическая клавиатура (цифры/Backspace) на
  `window.keydown` при открытом оверлее и `target` не input/textarea/contentEditable; Enter при 6 цифрах;
  авто-отправка на 6-й цифре; ошибка — `role="alert"`, красная рамка/кольцо, shake (отключается reduced motion),
  очистка маски, фокус в input; cooldown — `role="status" aria-live="polite"`.
- Overlay: `role="dialog" aria-modal="true" aria-label="Блокировка Nexter"`, `useBodyScrollLock(true)`; заголовок
  h1/h2 по вью; success — смена заголовка/статуса (`aria-live`/`role="status"`), фокус остаётся в диалоге;
  inline-confirm — `role="group" aria-label="Подтверждение выхода"`, при открытии фокус на «Отмена», при отмене
  возврат на ссылку.
- `prefers-reduced-motion: reduce` **и** `[data-motion='reduce']`: отключить transitions/animations (shake,
  spinner — статичный, плавающая подпись — без transition), логотип статичен.
- Контраст: все тексты/placeholder'ы ≥ 4.5:1 (muted `#66666f` на `#fff` ≈ 5.7:1; error `#b42318` на `#fff` ≈ 6.4:1;
  белый на ink `#0a0a0a` — 19:1); проверяется скриптом/QA.

### 9. Адаптивность

- Приёмка — 1920×1080 и 1440×900 (desktop-first, как прототип): без вертикального/горизонтального скролла на
  login/2FA/unlock и основных состояниях; для длинных setup/setup-2fa/reset допускается вертикальная прокрутка
  страницы, но без горизонтального overflow.
- Базовая узкая раскладка: карточка `width:100%; max-width:400px`, тело `padding: 16px 24px 86px`; на ≤480px —
  уменьшенные отступы; 390×844: `scrollWidth <= clientWidth`, клавиатура 3×58 + gap 16 = 206px помещается.
- Проверка 390×844 обязательна (общий репозиторный стандарт), мобильный редизайн — non-goal.

## UX / состояния и ошибки

### Таблица экранов

| Экран                                     | Состав (Feather)                                                                                                                                                                                                                                                                                                                                           | Состояния/ошибки                                                                                                                                                                                                                                                                                                                                                                  | Ссылки/переходы                                                                                                                                                                                      |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login (`/login`)                          | meta «Шаг 1 из 2»; h1 «Вход в Nexter»; sub; поля Email, Пароль (eye); alert; кнопка «Войти»                                                                                                                                                                                                                                                                | клиент: «Введите email», «Проверьте формат email», «Введите пароль» (под полем, поля красные, `aria-invalid`); сервер: alert `toRussianError(err, 'Не удалось войти. Попробуйте ещё раз.')`, при `INVALID_CREDENTIALS` оба поля красные; loading «Проверяем…» + spinner + disabled/`aria-busy`; success 280ms → `requires2fa ? /2fa : requires2faSetup ? /setup-2fa : /dashboard` | «Забыли пароль?» → `/reset-password`; «Резервный код» → `/recovery`; «Первый запуск?» + «Создать кабинет» → `/setup`. Нет «Личный кабинет»/«Только для владельца кабинета»/hint.                     |
| 2FA (`/2fa`)                              | meta «Шаг 2 из 2»; h1 «Подтвердите вход»; sub; 6 ячеек; alert; кнопка «Подтвердить»; foot «Код обновляется каждые 30 секунд»                                                                                                                                                                                                                               | пустой код → «Введите все шесть цифр» + красные ячейки, фокус на первую пустую; сервер: alert `toRussianError(err, 'Не удалось подтвердить код.')`, ячейки очищаются/краснеют, фокус на 1-ю; loading «Проверяем…», ячейки disabled; success кнопка «Готово» + зелёные ячейки, 280ms → `/dashboard`                                                                                | «Назад ко входу» → `/login`; «Резервный код» → `/recovery`. Нет «Шаг 1 из 2».                                                                                                                        |
| Setup (`/setup`)                          | meta «Первый запуск»; 3 состояния: форма (Email, Токен настройки, Пароль (минимум 12 символов), сила пароля 3 сегмента + подпись, Повторите пароль, «Создать владельца»); коды восстановления (сетка кодов, «Я сохранил коды — продолжить»); «Nexter уже настроен» + «Перейти ко входу»                                                                    | несовпадение паролей → alert «Пароли не совпадают» (существующее); сервер → `toRussianError(err, 'Не удалось создать владельца.')`; loading «Создаём…»; query `['auth-status']` (`authV2FetchStatus`) как раньше                                                                                                                                                                  | форма: «Уже есть кабинет?» + «Войти» → `/login`; коды → `/setup-2fa`. Существующие подсказки/тексты сохраняются (Feather-стиль, не серые коробки)                                                    |
| Setup 2FA (`/setup-2fa`)                  | meta «Два фактора»; h1 «Включите 2FA»; sub; QR-карточка 176×176 (или «Готовим QR-код…»); секрет (mono, select-all); fieldset «Код из приложения» — 6 ячеек; alert; кнопка «Включить 2FA»                                                                                                                                                                   | mount `authV2StartTwoFactorSetup`: `AUTH_REQUIRED` → `/login`; `TOTP_ALREADY_ENABLED` → `/dashboard`; иначе alert `toRussianError(err, 'Не удалось начать настройку 2FA.')`; submit: `authV2EnableTwoFactor`, ошибка → `toRussianError(err, 'Не удалось включить 2FA.')`; loading «Проверяем…»; кнопка disabled без QR/при loading                                                | «Назад ко входу» → `/login`; подпись «После включения понадобится код при каждом входе»; hint «Сохраните секрет…»                                                                                    |
| Recovery (`/recovery`)                    | meta «Восстановление доступа»; h1 «Резервный код»; sub; поле «Резервный код» (`XXXX-XXXX`); alert; кнопка «Восстановить доступ»                                                                                                                                                                                                                            | ошибка → `toRussianError(err, 'Не удалось использовать код восстановления.')`; loading «Проверяем…»                                                                                                                                                                                                                                                                               | «Назад ко входу» → `/login`; «Сбросить пароль» → `/reset-password`; hint существующий                                                                                                                |
| Reset password (`/reset-password`)        | meta «Сброс пароля»; форма: h1 «Новый пароль», sub, Email, Код восстановления, Новый пароль (минимум 12 символов), Повторите пароль, alert, «Сохранить пароль»; success: h1 «Пароль обновлён», sub, сетка новых кодов, Link-кнопка «Войти»                                                                                                                 | несовпадение → alert «Пароли не совпадают»; сервер → `toRussianError(err, 'Не удалось сбросить пароль.')`; loading «Меняем…»; все существующие лейблы/подсказки сохраняются                                                                                                                                                                                                       | форма: «Назад ко входу» → `/login`, «Резервный код» → `/recovery`; success: «Войти» → `/login`                                                                                                       |
| App-lock unlock (`AppLock view='unlock'`) | overlay `role=dialog`; meta «Заблокировано» → «Готово»; h1 «С возвращением»; caption «Nexter · заблокировано»; PIN-капсула 272×64 (6 точек, gap 18) + прозрачный input; alert; клавиатура 3×4 (58×58, gap 16×10); ссылка «Забыли код? Сбросить и выйти»; inline-confirm; success-вью (круг 56px, «Разблокировано», «Сейчас откроем рабочее пространство.») | не 6 цифр/Enter → «Введите 6 цифр» (существующее); неверный → shake + «Неверный код. Осталось попыток: N.» после 1–4; 5-я ошибка → «Слишком много попыток. Подождите 30 секунд.» + cooldown 30s, статус «Подождите N с»; busy — «Проверяем…», капсула/клавиши disabled, opacity .55; success → 450ms → `clearLocked()`; ошибка/успех — очистка/сброс как в legacy                 | reset → inline confirm «Сбросить код блокировки и выйти из аккаунта?» / «Отмена» / «Сбросить и выйти» → `resetPinAndLogout()` → `/login`. Нет аватара/«Код хранится только на этом устройстве»/foot. |
| App-lock setup (`AppLock view='setup'`)   | meta «Блокировка»; h1 «Код блокировки»; sub «Придумайте 6 цифр для быстрой разблокировки. Код хранится только на этом устройстве.»; 2 капсулы «Новый код блокировки»/«Повторите код блокировки»; alert; кнопка «Сохранить и заблокировать»; «Отмена»; footnote о приватности (существующий текст)                                                          | «Код должен состоять из 6 цифр.», «Коды не совпадают.», ошибка сохранения (Error.message/«Не удалось сохранить код.»); loading «Сохраняем…»; после `savePin` — сразу unlock-оверлей (legacy-поведение)                                                                                                                                                                            | «Отмена» → `closeSetup()`                                                                                                                                                                            |

### Копирайт C (проверяется буквально)

- Login: нет «Личный кабинет», нет «Только для владельца кабинета», meta ровно «Шаг 1 из 2», h1 «Вход в Nexter».
- 2FA: meta ровно «Шаг 2 из 2», нет «Шаг 1 из 2», foot «Код обновляется каждые 30 секунд».
- Unlock: нет аватара/кружка и нет «Код хранится только на этом устройстве»; есть «С возвращением»,
  «Nexter · заблокировано», «Забыли код? Сбросить и выйти»; meta «Заблокировано»; нет нижней `.cc-foot`.

### Ошибки/пустые состояния общие

- Ошибка отображения формы — `.sl-auth-alert` (`role="alert"`, красный `#b42318`, 13px, центр); ошибка поля —
  `.sl-auth-field-error` под капсулой (12.5px, `padding 0 20px`, id для `aria-describedby`).
- Отправка: кнопка `disabled`, `aria-busy="true"`, spinner + loading-текст; повторный клик/Enter не шлёт второй
  запрос (guard по `loading`/`busy`).
- Ошибки входа/2FA/PIN очищаются при вводе (login — при изменении полей; 2FA — при вводе/вставке; PIN — при
  вводе цифры/Backspace/клике по клавише).
- Loading-задержки: login/2FA/setup-2fa — существующие 280ms success-задержки (login/2FA), setup-2fa — без
  задержки; app-lock success — 450ms (Feather).

## Влияние на API / схему / контракты / безопасность

- **API/БД/миграции:** нет. Ноль изменений в `apps/api/**`, `packages/**`, `packages/db/**`.
- **Контракты фронтенда:** новый core-адаптер `features/auth/auth-v2-data.ts` (сигнатуры в §4); новый
  опциональный слот `DesignModule.AppLock` + `DesignAppLockProps` (ADR 0119); новые классы `.sl-auth-*` и токены
  `--sl-auth-*` (scoped). `designs/screens.ts`/router не меняются (screen id уже есть; новых маршрутов нет).
- **Security:** гейты, rate-limit, TOTP/recovery, PBKDF2 (`createLockPin`/`verifyLockPin`), idle-lock,
  `clearLocked`, logout/`queryClient.clear()` — без изменений семантики. PIN/коды/пароли не логируются, не
  попадают в URL/localStorage (кроме существующего `nexter-lock-pin-v1` хэша). Никаких секретов/новых env.
- **Rollback:** чисто фронтенд (без схемы/данных). Немедленный UI-fallback — выбрать Signal /
  `?nexter-design=signal` (Signal UI не тронут). Кодовый откат — убрать auth-экраны и `AppLock` из
  `designs/signal-lab/index.tsx` (вернётся Signal-fallback), `git revert` коммитов T-042; production-откат —
  предыдущий deployment/образ (T-041) после свежего encrypted backup.
- **Deploy:** после QA PASS + docs-curator → platform-security/Lead: свежий encrypted backup (`Backups/prod/...`),
  зафиксированный rollback target (deployment/commit/image T-041), push `main`, Railway deploy, smoke:
  `/login?nexter-design=signal-lab` → 200, `data-design=signal-lab`, в HTML/JS маркеры `.sl-auth`/`sl-auth-logo`,
  ленивый signal-lab chunk грузится; `/login?nexter-design=signal` и `/login` → старый `.fa-auth` (без `.sl-auth`);
  invalid design → Signal fallback; все auth deep links (`/2fa`, `/setup`, `/setup-2fa`, `/recovery`,
  `/reset-password`) → 200 SPA HTML; неавторизованные API → 401; favicon 404 — pre-existing. Интерактив
  (вход/2FA/lock) — локальный e2e на одноразовой БД (production-логин QA не выполняет без явного окна владельца).

## Acceptance Criteria

- [x] **AC1 (Signal нетронут).** `designs/signal/**`, `signal*.css`, `public/theme.js`, `features/auth/*-page.tsx`,
      `auth-visual.tsx`, legacy app-lock DOM/классы/лейблы не изменены; при `data-design=signal` (default,
      `?nexter-design=signal`, invalid → fallback) рендерятся прежние `.fa-auth` и `.auth-page--lock .auth-orbit`;
      существующие `auth.spec.ts`, `auth-scene.spec.ts`, `logo.spec.ts`, `design-platform.spec.ts` проходят **без
      изменения ожиданий**; `.sl-auth` в Signal не появляется.
- [x] **AC2 (Signal Lab только).** `designs/signal-lab/index.tsx` экспортирует `screens` для 6 auth id и
      `AppLock`; при `data-design=signal-lab` все 6 маршрутов рендерят Feather-экраны внутри Feather-оболочки
      (`.sl-auth`, `.sl-auth-top`, `.sl-auth-card`, `.sl-auth-logo`), старый `.fa-auth`/`.auth-scene` отсутствуют;
      `pnpm design:check` PASS (CSS scoped, пакет без `@/lib/api`/`fetch`).
- [x] **AC3 (Визуал C · Feather).** Белый фон `#ffffff` (включая `data-theme=signal-dark`), ink `#0a0a0a`,
      шрифты Inter/Inter Tight; нет градиентов/background-image/авроры/неона/орбит; поля/кнопка 62px,
      radius 16/999, карточка 400px; поля с плавающей подписью (покой/фокус/ввод/ошибка); кнопка-капсула чёрная;
      2FA-ячейки 58.3×62 gap 10; PIN-капсула 272×64 + круглая клавиатура 58px; success-круг 56px; focus-ring
      мягкий синий без тёмных border/outline/box-shadow; ошибка — красная рамка/кольцо; живой canvas-логотип
      24×24 в левом верхнем углу (login/2FA/unlock), без CLS, анимируется, `aria-label="Nexter"`; при
      `prefers-reduced-motion`/`data-motion=reduce` — статичный кадр; meta-подписи по таблице; удалённые строки
      отсутствуют (проверка копирайта C).
- [x] **AC4 (Login/2FA функциональность).** Вход: email/пароль, show/hide (`aria-pressed`/`aria-label`),
      клиентская валидация пустых/формата email, серверные ошибки `toRussianError`, loading/disabled/`aria-busy`,
      success 280ms и редиректы `requires2fa → /2fa`, `requires2faSetup → /setup-2fa`, иначе `/dashboard`, все
      ссылки (`/reset-password`, `/recovery`, `/setup`) работают. 2FA: 6 ячеек (ввод/автопереход/Backspace/стрелки/
      вставка 6 цифр), пустой код/ошибка/очистка/фокус, ошибка сервера, loading, success «Готово» → `/dashboard`.
- [x] **AC5 (Остальные auth-экраны).** `/setup` (3 состояния, сила пароля, коды восстановления, переход на
      `/setup-2fa`, initialized-состояние), `/setup-2fa` (QR, ручной секрет, 6-значный код/enable, редиректы
      `AUTH_REQUIRED`/`TOTP_ALREADY_ENABLED`, ошибки), `/recovery` (код → `/dashboard`), `/reset-password`
      (форма/несовпадение/новые коды/«Войти») — Feather-стиль, существующие поля/лейблы/логика/ошибки сохранены,
      сквозной e2e-сценарий на реальном API проходит.
- [x] **AC6 (App-lock Feather).** В Signal Lab: `AppLock` слот рендерит Feather unlock/setup; Signal — legacy
      без изменений. Unlock: PIN-капсула+клавиатура+физическая клавиатура, авто-отправка на 6-й цифре, маска/очистка,
      ошибки «Неверный код. Осталось попыток: N.»/«Слишком много попыток. Подождите 30 секунд.» + cooldown 30s,
      busy, success-вью 450ms → разблокировка, inline-confirm сброса (отмена/подтверждение → логаут → `/login`,
      PIN/флаг очищены); Setup: валидация 6 цифр/несовпадение/ошибка, «Сохранить и заблокировать» → немедленный
      unlock-оверлей; «Отмена» закрывает; лейблы «Код блокировки», «Новый код блокировки», «Повторите код
      блокировки», «Сохранить и заблокировать» сохранены; удалённые строки отсутствуют.
- [x] **AC7 (Доступность/адаптив).** Клавиатура/ARIA по §8; контраст AA; Tab-порядок; focus-ring без тёмных
      рамок; reduced-motion (логотип статичен, shake/spinner/transition отключены); 1920×1080 и 1440×900 — экраны
      и ключевые состояния (focus/error/loading/success/confirm, setup/setup-2fa/reset) помещаются без
      горизонтального/вертикального скролла (кроме допустимого вертикального на длинных формах); 390×844 — нет
      горизонтального overflow; 0 ошибок консоли/сети в e2e.
- [x] **AC8 (Тесты/гейты).** Новые unit/SSR-тесты (модель/примитивы) и 3 e2e-спека (`auth-v2`, `auth-v2-lock`,
      `auth-v2-fallback`) + helper; осознанно обновлён `settings-v3-fallback.spec.ts` (только ожидание старой
      блокировки → Feather-копирайт + усиленные проверки); Signal-спеки без правок; `format:check`, `lint`
      (0/0, boundaries 20/20, baseline 90/14/1/69, signal-only guard, design:check), `typecheck` web/e2e, `test`
      web, `build` web, `docs:index && docs:check && team:check` — PASS; новые файлы <600 строк; API/БД/контракты
      не изменены.
- [x] **AC9 (Документация).** ADR 0119 (`docs/adr/0119-app-lock-design-slot.md`, `accepted` + production evidence) +
      `docs/adr/INDEX.md`/`README.md` (следующий номер 0120); spec/plan в `docs/work/` со статусами (`deployed`/`done`,
      `deployed:` metadata); `docs/state/CURRENT.md`, `docs/reference/{ARCHITECTURE,OPERATIONS,TROUBLESHOOTING}.md`,
      `apps/web/AGENTS.md`, `apps/e2e/AGENTS.md`, `designs/signal-lab/README.md`, `docs/agent/{CONTEXT_MANIFEST,PITFALLS}.md`,
      `docs/journal/2026-12.md`, карточка T-042 (`done`), BOARD («Недавно завершены»), handoff `2026-12-31-T-042.md`
      (DONE), `docs/INDEX.md`/`INDEX.generated.md` — обновлены docs-curator (release). Перенос spec/plan в
      `docs/archive/work/` — как у T-040/T-041 после релиза (очередь архивации, см. `docs/INDEX.md`).
- [x] **AC10 (Релиз).** QA PASS (0 Critical/0 High) получен (круг 2, `139cc88`, Low-флейк стабилизирован `d8cdf7d`);
      platform-security/Lead: свежий encrypted backup (`nexter-2026-12-31T04-15-08-956Z.dump.enc`, restore-check PASS),
      rollback target (T-041 `9548afe3…`/`c192475` и `feb5231c…`/`8ad2230`), fast-forward `c192475 → c43381c`, push,
      deploy `b2d57cbf-035e-4734-97a6-c74e0217236c` `SUCCESS`, production smoke PASS (read-only, см. §«Релиз»);
      миграций нет (69/88 без изменений). T-042 `done`; production mutations не выполнялись, авторизованный prod-flow
      без кредов не проверялся (покрыт локальным e2e).

## Реализация и QA (2026-12-31; deployed)

- **Ветка/коммиты:** `feat/T-042-auth-feather` от `main` `c192475` (после T-041) → fast-forward `c192475 → c43381c`
  (push `c192475..c43381c main -> main`; HEAD = `origin/main` = `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`):
  `dc623a8` (auth-v2-data + Feather model), `50ddb46` (DesignModule.AppLock + split app-lock state/legacy), `6102a7a`
  (Feather UI primitives/motion), `dbdf1ae` (Feather layout/login/2FA), `9a47a96` (setup/recovery/reset), `ffc09ec`
  (Feather app-lock unlock/PIN setup), `dafaf5a` (e2e `auth-v2*`), `139cc88` (fix QA: `authV2ErrorReason`/
  `authV2ErrorMatches` (`details.reason` для `TOTP_ALREADY_ENABLED` → `/dashboard`), `feather-focus.ts` focus-trap/
  фокус на success, удалён `shotsDir`), `d8cdf7d` (fix e2e: стабилизация `auth-v2-fallback` login-focus — ожидание
  `border-top-color`/`box-shadow` до замера computed styles), `c43381c` (docs `docs: prepare T-042 Auth V2 Feather release`,
  31 файл +2364/−66). Diff `c192475..c43381c` — 64 файла +6958/−425; API/БД/контракты/`designs/signal/**`/`signal*.css`/
  `theme.js`/`router.tsx`/`screens.ts` не изменены.
- **Реализация (только Signal Lab + core-инфраструктура):** `designs/signal-lab/index.tsx` — 6 auth screen id
  (`auth.login`, `auth.2fa`, `auth.setup`, `auth.setup-2fa`, `auth.recovery`, `auth.reset-password`) + `AppLock`;
  `designs/signal-lab/auth/*` (feather-model, feather-motion, feather-shell, feather-field, feather-code-input,
  feather-pin, feather-controls, feather-focus, login/two-factor/setup/setup-2fa/recovery/reset-password screens,
  app-lock + app-lock-unlock + app-lock-setup, unit/SSR-тесты); `SignalLabAuthLayout` — Feather-оболочка
  (`FeatherShell`: белый фон всегда, живой `NexterLogo` 24×24, Inter/Inter Tight, карточка 400px); scoped CSS
  секция `T-042 Auth V2 · Feather`; core-адаптер `features/auth/auth-v2-data.ts` (старые `/api/v1/auth/*` и схемы
  `@nexter/contracts`); `DesignModule.AppLock` (ADR 0119), `lib/app-lock-state.tsx` + `LegacyAppLock` в
  `lib/app-lock.tsx`, `AppLockHost` в `app/root-layout.tsx`. Signal (`designs/signal/**`, `signal*.css`,
  `theme.js`, старые `features/auth/*-page.tsx`), API/БД/контракты, `designs/screens.ts`, `router.tsx` не изменены.
- **QA (независимо, `qa-reviewer`):** **PASS** — круг 1: CHANGES_REQUESTED (1 Medium AC5 `TOTP_ALREADY_ENABLED`,
  2 Low: focus после success/trap, `shotsDir`), все findings закрыты в `139cc88`; круг 2 на `139cc88`: AC1–AC8 PASS,
  Low-флейк `auth-v2-fallback` login-focus стабилизирован `d8cdf7d`; AC9 (docs release) и AC10 (deploy/smoke) закрыты
  2026-12-31. Отчёт: `docs/state/handoffs/2026-12-31-T-042-review.md`.
- **Проверки QA (круг 2):** web unit **113 файлов / 564 теста PASS**; typecheck web/e2e + root PASS; `lint` PASS
  (eslint 0/0, boundaries self-test 20/20, baseline **90/14/1/69**, signal-only guard **981** файл, `design:check`
  2 дизайна); web build + api build PASS; `format:check` PASS; Playwright Edge `auth-v2`, `auth-v2-lock`,
  `auth-v2-fallback`, `settings-v3-fallback` — **16/16 PASS** (1+3+6+6; повтор после флейка); регрессия `auth`,
  `auth-scene`, `logo`, `design-platform` — PASS без правок ожиданий; `themes`, `files`, `files-v2*` — PASS; визуал/DOM
  1920×1080/1440×900/390×844, light/dark, reduced-motion, focus/ошибки/overflow, 0 ошибок консоли; QR/секрет/коды/
  сила пароля проверены. Playwright discovery после T-042: **38 спеков / 68 тестов** (было 35/58). **Не проверялось:**
  полный root `build`/`test` (запускались web/api build, typecheck web/e2e/root, web unit, Playwright); авторизованный
  production auth-flow (вход, 2FA, recovery, app-lock) без кредов — покрыт локальным QA/e2e; production mutations не
  выполнялись.
- **Осознанные отклонения/решения по итогам QA:** `authV2ErrorReason`/`authV2ErrorMatches` матчат `error.code` ИЛИ
  `details.reason` (API отдаёт `409 CONFLICT` + `details.reason: TOTP_ALREADY_ENABLED`, unit `auth-v2-data.test.ts`);
  `useFocusTrap` (`feather-focus.ts`) — capture Tab/Shift+Tab в оверлее setup/unlock, фокус на success-блоке/заголовке
  и возврат фокуса после закрытия; `resetPinAndLogout` очищает lock-флаг (`writeLocked(false)`/`setLocked(false)`);
  scoped `!important` только под `html[data-design='signal-lab'] .sl-auth*`; пустой `.sl-auth-status` скрыт; label
  `top:31px` (не зависит от error-параграфа); SSR `maxLength`; legacy-паритет: после истечения 30с cooldown
  `failedAttempts` остаётся 5, `maxLength=6` применяется к сырому вводу PIN-setup; `settings-v3-fallback.spec.ts` —
  единственное осознанное обновление ожидания (Feather lock, 3 усиливающих assertions).
- **Остаточные риски (Low, не блокируют):** флейк существующего ассерта `auth-v2-fallback.spec.ts` login-focus
  (`border-top-color` читается во время 180ms transition после `fill()`) — **стабилизирован `d8cdf7d`** (ожидание
  `border-top-color`/`box-shadow` до замера computed styles);
  `auth-v2-lock`/`auth-v2` — DB-backed, требуют `NEXTER_TEST_DB=1`; production-логин/2FA под реальными кредами не
  проверяются (локальный e2e на одноразовой БД); recovery-ссылки ведут на `/reset-password` и `/recovery` (реальные
  ссылки) — сохранено.
- **Rollback (UI, без схемы):** переключение на Signal / `?nexter-design=signal` (Signal не тронут) или `git revert`
  коммитов T-042; production-откат — redeploy образа T-041 (`9548afe3-7f97-49ab-abc9-a59d6617991c`/`c192475`,
  `sha256:3bdf…` или `feb5231c-36f8-437f-a55c-d0e1b36647b3`/`8ad2230`, `sha256:594c…`; оба Railway `REMOVED`).
  Миграций/изменений API/БД нет; схема остаётся 69/88.

## Релиз (deployed, 2026-12-31)

- **Git:** docs-коммит `c43381c` (`docs: prepare T-042 Auth V2 Feather release`, 31 файл, +2364/−66), fast-forward
  `c192475 → c43381c`, push `c192475..c43381c main -> main`; HEAD = `origin/main` =
  `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`. В `main` все 10 коммитов T-042 (`dc623a8`, `50ddb46`, `6102a7a`,
  `dbdf1ae`, `9a47a96`, `ffc09ec`, `dafaf5a`, `139cc88`, `d8cdf7d`, `c43381c`); diff `c192475..c43381c` — 64 файла
  +6958/−425. T-042 frontend-only: API/БД/контракты/`designs/signal/**`/`signal*.css`/`theme.js`/`router.tsx`/`screens.ts`
  не изменены, миграций нет.
- **Pre-deploy encrypted backup:** `Backups/prod/dumps/nexter-2026-12-31T04-15-08-956Z.dump.enc` (gitignored; encrypted
  38 918 327 Б SHA-256 `9e1dfd447c7fe9e9e8394c55e7b4a6119fecd9f6ced0b76fae9d555e14c91bee`; plaintext 38 918 292 Б
  SHA-256 `f3e88cbbaf7a6e8955686bc652006928f734a0ac15ed2f2d0f67e1d69b9615f2`; decrypt round-trip OK;
  `pg_restore --list` 684 строки / TOC 669 / TABLE DATA 100 / SCHEMA 2; **реальный restore в disposable БД PASS
  (11.7 c):** public tables 88, migrations 69, users=1, files=3, transactions=987, audit_log=14374, file_folders=0,
  orphans=0; объекты `0068` на месте; идемпотентный migrate на restored copy → 69; plaintext/temp/БД удалены;
  orphan-туннель убит, порт 55439 свободен).
- **Deployment:** `b2d57cbf-035e-4734-97a6-c74e0217236c` — `SUCCESS`, created `2026-12-31T04:21:16.243Z`, commit
  `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`, imageDigest
  `sha256:f40795fe230023fddaf99d8e2abb5d4634aee116d2c3c1db2d08669343595821`; preDeploy `Migrations applied`
  (без новых миграций), app start `2026-12-31T04:23:11Z`, healthcheck `/ready` succeeded. Production schema без
  изменений: migrations 69, public tables 88, `files` v2 cols 3, `file_folders_unique_name` есть, files=3.
- **Rollback target (до деплоя):** deployment `9548afe3-7f97-49ab-abc9-a59d6617991c` (created
  `2026-12-31T01:09:17.030Z`, commit `c192475c4fab2d6605090f4bf86ba9d4f0d59e28` — docs T-041, imageDigest
  `sha256:3bdf3f5f6b32d5667a335939f1a883bfc8bc6ea0d20aa027abe9afc37802e293`, теперь Railway `REMOVED`), также
  T-041 `feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230` (образ
  `sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f`, `REMOVED`). Откат: redeploy
  `9548afe3`/`sha256:3bdf…` или `feb5231c`/`sha256:594c…` либо `git revert` коммитов T-042; миграций нет, схема 69/88
  не меняется; немедленный UI-fallback — Signal / `?nexter-design=signal`.
- **Ассеты (prod == локальная сборка HEAD, byte-equal, 200 immutable):** main JS `index-DSnyO0ay.js` 2 045 009 Б
  SHA-256 `9d138dd9e05464c0bc2d8ae602f2548558dbb3178fb8191e24a47f992c613451`; main CSS `index-CRUF1Z6Y.css` 529 254 Б
  SHA-256 `aed44ab4f595ac839ff54e9076c4c84e66f9f898d491973252fd0c82fcd895a9`; lazy Signal Lab JS `index-BOm69giY.js`
  220 625 Б SHA-256 `90be35d8e33dce0583b06460fcb585be8cb5fb60225d6b65f7407fa29d166722`; lazy Signal Lab CSS
  `index-CI5HK2Z9.css` 524 167 Б SHA-256 `685087def69cb19e3984b6003c14d95165234862f052b9de70745436ef72d086`;
  `/login` body 575 Б SHA-256 `6121b29873a149badb61ea111b530524cc3dbe9b464dc8c4e698cc2fea059e7f` byte-equal;
  `/theme.js` 4 889 Б SHA-256 `d96bf5d7e5bcdf99169ca3ef859d1703b530ffb015c17e7450ac5ed364e3b2fc`; `/ui-config.js` 41 Б
  `__NEXTER_HEALTH_ENABLED__=true`.
- **Production smoke (read-only):** `/health` 200, `/ready` 200 `database: ok`, `/health` html → `302 /health/nutrition`;
  маркеры в lazy Signal Lab бандле: `sl-auth` (137 JS/334 CSS), `sl-auth--lock`, `sl-auth-logo`, `Шаг 1 из 2`,
  `Шаг 2 из 2`, `Вход в Nexter`, `Подтвердите вход`, `С возвращением`, `Nexter · заблокировано`, `Забыли код?`,
  `/api/v1/auth/login`, `/api/v1/auth/2fa`; Playwright 3/3: `/login?nexter-design=signal-lab` 200
  `data-design=signal-lab`, `.sl-auth`/нет `.fa-auth`, форма, «Шаг 1 из 2», lazy CSS/JS 200, 0 pageErrors/failed
  requests/bad responses (favicon 404 pre-existing); `/login?nexter-design=signal` 200 `signal`, `.fa-auth=1`/
  `.sl-auth=0`, lazy не грузятся, 0 errors; invalid → signal; deep links `/login`, `/2fa`, `/setup`, `/setup-2fa`,
  `/recovery`, `/reset-password`, `/files`, `/settings/*` → 200 SPA; неавторизованные API `/api/v1/settings`,
  `/api/v1/files`, `/files/stats`, `/file-folders`, `/dashboard/summary`, `/health/status`, `/auth/me` → 401
  `AUTH_REQUIRED`; `/ui-config.js`/`/theme.js` `no-store` без утечек.
- **QA/гейты:** web 113/564; typecheck web/e2e/root; `lint` (eslint 0/0, boundaries 20/20, baseline 90/14/1/69,
  signal-only guard 981, `design:check` 2); build web/api; `format:check`; Playwright `auth-v2`, `auth-v2-lock`,
  `auth-v2-fallback`, `settings-v3-fallback` 16/16 + регрессия; e2e discovery 38/68; QA PASS (круг 2); Low-флейк
  стабилизирован `d8cdf7d`.
- **Не проверялось на production:** авторизованный auth-flow (вход, 2FA, recovery, app-lock) без кредов — покрыт
  локальным QA; production mutations не выполнялись.

## Тесты: что ломается и как обновляем

| Спека/тест                                                                                                                                                                                                                    | Статус после T-042                                                                          | Комментарий                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/e2e/tests/auth.spec.ts`                                                                                                                                                                                                 | **без изменений**, должен PASS                                                              | default Signal: старые `/setup`, `/2fa`, `/login`, `/settings/security`, legacy lock `.auth-page--lock .auth-panel`, `.auth-orbit`, `.auth-logo`, «Приложение заблокировано», лейблы PIN. Обязательная регрессия рефакторинга app-lock.                                                                                               |
| `apps/e2e/tests/auth-scene.spec.ts`                                                                                                                                                                                           | без изменений, PASS                                                                         | Signal split `.fa-auth`; `.auth-visual` count 0; Dark-цвета — не трогаем.                                                                                                                                                                                                                                                             |
| `apps/e2e/tests/logo.spec.ts`                                                                                                                                                                                                 | без изменений, PASS                                                                         | `.auth-logo` в Signal анимируется; новый `.sl-auth-logo` его не заменяет.                                                                                                                                                                                                                                                             |
| `apps/e2e/tests/design-platform.spec.ts`                                                                                                                                                                                      | без изменений, PASS                                                                         | setup в default Signal; переключение дизайнов/`?nexter-design` — без изменений.                                                                                                                                                                                                                                                       |
| `apps/e2e/tests/settings-v3-fallback.spec.ts`                                                                                                                                                                                 | **осознанное обновление 1 ожидания**                                                        | В Signal Lab после «Сохранить и заблокировать» теперь Feather: `Приложение заблокировано` → `С возвращением` (+ проверить `.sl-auth--lock`, «Nexter · заблокировано»); `getByLabel('Код блокировки')` сохранён; `getByRole('dialog')` count 0 после разблокировки сохранён. Не ослаблять: добавить проверку нового заголовка/оверлея. |
| `themes.spec.ts`, `manual-flows`, `phase5`, `files*`, `signal-*`, `owner-batch`, `health`, `mobile`, `sandbox*`, `token-*`, `imports`, `statistics`, `finance`, `bots`, `swap`, `task-copy`, `trading-navigation-performance` | без изменений, PASS                                                                         | используют `/setup` в default Signal; Signal Lab auth не затрагивается (проверено grep по `.fa-auth`/lock/auth-лейблам).                                                                                                                                                                                                              |
| Unit/SSR (web)                                                                                                                                                                                                                | существующие PASS; новые добавить                                                           | `designs/provider.test.tsx` совместим с опциональным `AppLock`; новые `feather-model.test.ts`, `feather-ui.test.tsx` (SSR).                                                                                                                                                                                                           |
| Новые e2e                                                                                                                                                                                                                     | `auth-v2.spec.ts`, `auth-v2-lock.spec.ts`, `auth-v2-fallback.spec.ts`, `auth-v2-helpers.ts` | DB-backed: полный auth-флоу и app-lock в Signal Lab; без БД: fallback/логотип/reduced-motion/white-in-dark/переключение дизайна.                                                                                                                                                                                                      |

## Риски и митигации

1. **Регрессия app-lock Signal** при выносе оверлея из `LockProvider` в `RootLayout` и разделении файла.
   Митигация: legacy JSX/классы/копирайт копируются дословно; `LegacyAppLock` использует тот же контекст и
   `useConfirm`; прогон `auth.spec.ts`/`logo.spec.ts`/`auth-scene.spec.ts` без правок; ревью diff.
2. **Контракт `AppLock` (ADR 0119)** — архитектурное изменение: обязательны ADR до кода и проверка fallback
   (Signal без `AppLock`). Опциональное поле не ломает существующие пакеты/тесты.
3. **Пересечение с T-041** (`index.tsx`, `styles.css`, e2e-счётчики): T-041 уже в `main` и production
   (`8ad2230`/`feb5231c`); ветка T-042 создана от `main` после T-041; T-041 не трогаем.
4. **Осознанное изменение существующего e2e** (`settings-v3-fallback`): меняется только ожидание копирайта
   блокировки Signal Lab; фиксируется в spec/handoff/журнале; проверки не ослабляются (добавляются новые).
5. **Копирайт не-C экранов** (meta/заголовки setup/setup-2fa/recovery/reset, meta setup-оверлея) — решение по
   умолчанию из существующих eyebrow; владелец/Lead может поправить точечно (CSS/строки), не меняя архитектуру.
6. **Два набора auth-экранов** (старые Signal-страницы + новые Signal Lab) — осознанное дублирование
   презентации по ADR 0117; общий API-адаптер и e2e для обоих; старые страницы не рефакторим, чтобы не трогать
   Signal.
7. **Длинные формы (setup/setup-2fa/reset) на 900px** — проверить геометрию/скролл; при необходимости уменьшить
   вертикальные отступы `.sl-auth-body`/QR-карточки (в пределах C-эстетики), не ломая 1920.
8. **Тёмная тема**: Feather всегда светлый — проверить, что dark-правила signal-lab не перебивают `.sl-auth*`
   (селекторы не матчатся; QA на `data-theme=dark` обязателен).
9. **Специфичность/global CSS**: Tailwind preflight и старые signal-lab правила (`.fa-input`, `[data-motion] *`)
   не должны ломать новые контролы; проверка computed styles в e2e/QA; `!important` только в крайнем случае.
10. **Прототипные `auth-demo.js` тайминги/валидация** не переносятся буквально: сохраняем продакшн-ошибки/гейты;
    демо-проверки (1019) — ориентир для QA-скриптов, но не источник бизнес-логики.

## Оценка объёма и этапов

- **Файлов:** ~25–30 (web: адаптер 1, app-lock state/legacy/host 3, contract 1, signal-lab auth ~18–22 включая
  CSS-секцию; e2e: 4–5; docs: ~10). **Строк:** ~2.5–3.5 тыс. (CSS ~0.9–1.1 тыс., тесты ~0.9–1.2 тыс.).
- **Коммиты:** 6–8 (модель/адаптер; contract+app-lock; примитивы; login/2FA; остальные экраны; lock; e2e/полировка;
  docs-коммит отдельно docs-curator).
- **Этапы/роли:** docs-бутстрап (docs-curator/Lead) → FE Tasks 1–6 → FE/QA e2e+визуал Task 7 → QA-ревью →
  docs-curator → platform-security/Lead deploy+smoke. Ориентир: FE ~2.5–3.5 дня, QA ~0.5–1 день, docs ~0.5,
  deploy ~0.5 (старт — от `main` после T-041, 2026-12-31).

## Открытые вопросы

Блокирующих нет (архитектура/скоуп/подход зафиксированы выше; выкат одобрен владельцем). Неблокирующие
уточнения на подтверждение Lead/владельца (действуют значения по умолчанию):

- meta для не-C экранов: «Первый запуск» (`/setup`), «Два фактора» (`/setup-2fa`), «Восстановление доступа»
  (`/recovery`), «Сброс пароля» (`/reset-password`), «Блокировка» (setup-оверлей PIN) — взяты из существующих
  eyebrow; при желании владельца меняются строками без влияния на архитектуру.
- «Забыли пароль?» и «Резервный код» — реальные ссылки на `/reset-password` и `/recovery` (вместо demo-note
  toggle из прототипа); «Первый запуск? Создать кабинет» сохранён на login.
- Lock: inline-confirm сброса PIN (как в C) вместо глобального confirm-диалога; success-вью 450ms;
  sr-only/aria-label PIN-инпута — «Код блокировки» (продакшн-лейбл, совместимость e2e/скринридеров).
- Setup-2FA использует те же 6 ячеек кода, что и 2FA (fieldset «Код из приложения»), а не одиночный input.
- Если владелец позже захочет Feather в Signal по умолчанию — отдельная задача (сейчас Signal не трогаем).

---

## Приложение A. ADR 0119

Текст решения выделен в отдельный ADR: [`docs/adr/0119-app-lock-design-slot.md`](../../adr/0119-app-lock-design-slot.md) (`status: accepted`, 2026-12-31).
