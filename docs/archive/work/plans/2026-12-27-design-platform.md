# Design Platform Foundation — Implementation Plan

> **HISTORICAL, NOT CURRENT** — план Phase 1 (фундамент) выполнен 2026-12-27: T-035 `done` в ветке `feat/design-platform` (ADR 0117); production не затронут. Следующий этап — новый дизайн по референсам владельца.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить фундамент платформы переключаемых дизайнов: реестр/контракт, runtime-переключение с fallback на Signal, `DesignScreen`-подмену экранов, выбор дизайна в настройках, escape hatch, инструменты `design:new`/`design:check` и dev-галерею — без изменения визуала Signal и без production-деплоя.

**Architecture:** Дизайн — отдельный пакет `apps/web/src/designs/<id>/` с `manifest.json` и `index.tsx` (`Shell`, `AuthLayout`, `screens`, optional `Settings`). Ядро рендерит активный пакет через `DesignProvider`; `DesignScreen` подменяет экран по `id` из pathname, иначе рендерит Signal-представление. Signal остаётся встроенным пакетом и fallback.

**Tech Stack:** React 19, TypeScript strict, Vite (`import.meta.glob`), TanStack Router/Query, Vitest, Playwright, Node ESM scripts.

**Spec:** `docs/work/specs/2026-12-27-design-platform-design.md` · **ADR:** `docs/adr/0117-pluggable-design-packs.md`

## Global Constraints

- UI-копия русская; идентификаторы/комментарии английские; без `any` в API/контрактах.
- Backend, `@nexter/contracts`, БД, миграции, security-гейты не меняются.
- Signal Light/Dark визуально 1:1; `scripts/lint/signal-only-guard.mjs` должен проходить.
- Активный дизайн: `localStorage['nexter-design']`; тема: существующий `nexter-theme`; fallback — `signal`.
- Новый дизайн: `styles.css` scoped под `html[data-design='<id>']`; без `@/lib/api`/`fetch`; id `^[a-z][a-z0-9-]{0,31}$`, запрещены `studio`, `ui2`, `ui-v2`, `legacy`.
- Production не деплоится; ветка `feat/design-platform`.

## Review Focus

- Неизвестный/битый `nexter-design` в localStorage или `?nexter-design=bad` → приложение работает на Signal, `data-design='signal'`, параметр/значение нормализуются.
- Ошибка динамического импорта модуля дизайна → fallback на Signal без белого экрана.
- Переключение дизайна на лету не должно ломать `data-theme`/`data-page-scope`/тему Signal и не должно требовать перезагрузки.
- `DesignScreen` без провайдера/без override рендерит fallback (Signal), не падает в unit-тестах.
- Новый дизайн не может оставить пользователя без выхода: `?nexter-design=signal` работает на любом URL.

---

### Task 1: Контракт, экранные ID, реестр и предпочтения

**Files:**

- Create: `apps/web/src/designs/contract.ts`, `apps/web/src/designs/screens.ts`, `apps/web/src/designs/registry.ts`, `apps/web/src/designs/preferences.ts`
- Create tests: `apps/web/src/designs/registry.test.ts`, `apps/web/src/designs/preferences.test.ts`
- Modify: `apps/web/src/lib/ui-preferences.ts`, `apps/web/src/lib/ui-preferences.test.ts`

- [ ] Написать `contract.ts` с типами `DesignManifest`, `DesignModule`, `DesignShellProps`, `DesignAuthLayoutProps`, `DesignScreenComponent`, `LoadedDesign`.
- [ ] Написать `screens.ts`: `DESIGN_SCREEN_IDS`, `resolveDesignScreenId(pathname)` (все маршруты router).
- [ ] Написать `registry.ts`: `createDesignRegistry({manifests, loaders, defaultId})`, `designRegistry` через `import.meta.glob('./*/manifest.json')` и `import.meta.glob('./*/index.tsx')`; валидация манифестов/дублей/загрузчиков; кэш загрузки.
- [ ] Написать `preferences.ts`: `readDesignId`, `writeDesignId`, `subscribeDesignPreference`, `resolveRequestedDesignId` (URL `?nexter-design=` + localStorage), `DESIGN_STORAGE_KEY='nexter-design'`.
- [ ] Обновить `ui-preferences.ts`: `applyDocumentAppearance(appearance, designId?)` не хардкодит `signal`; не сбрасывает дизайн, если аргумент не передан; обновить тесты.
- [ ] Тесты: registry (валидация, resolve unknown, load cache/failure), preferences (default, persist, URL override, invalid fallback, миграция неизвестного значения).
- [ ] Запустить `npx pnpm@10.20.0 --filter @nexter/web test -- src/designs src/lib/ui-preferences.test.ts` (или vitest run) — PASS.

### Task 2: Runtime-провайдер, bootstrap и theme.js

**Files:**

- Create: `apps/web/src/designs/bootstrap.ts`, `apps/web/src/designs/provider.tsx`
- Create test: `apps/web/src/designs/provider.test.tsx`
- Modify: `apps/web/src/main.tsx`, `apps/web/public/theme.js`

- [ ] `bootstrap.ts`: `preloadActiveDesign(registry)` — URL override, load, fallback Signal при ошибке/unknown, выставить `document.documentElement.dataset.design`, нормализовать localStorage.
- [ ] `provider.tsx`: `DesignProvider` (initial + подписка `subscribeDesignPreference`, ленивая загрузка при смене, fallback Signal при ошибке), `useDesign`, `useOptionalDesign`, `DesignScreen` (`id`, `fallback`).
- [ ] `main.tsx`: bootstrap асинхронно грузит активный дизайн до `createRoot`, оборачивает дерево в `DesignProvider`.
- [ ] `theme.js`: читает `nexter-design` (валидный slug), ставит `root.dataset.design = design`; Signal-переменные/атрибуты применяет только для `signal`; сохраняет `data-theme`, `data-page-scope`, migration `nexter-theme`/`nexter-ui-version`.
- [ ] Тесты: статический рендер `DesignScreen` с fake-дизайном (override/fallback/без провайдера), `useDesign`; `preloadActiveDesign` с fake registry (успех/fallback), при необходимости вынести чистые функции.
- [ ] Проверка типов/тестов.

### Task 3: Signal как встроенный пакет и интеграция layout

**Files:**

- Create: `apps/web/src/designs/signal/manifest.json`, `apps/web/src/designs/signal/index.tsx`, `apps/web/src/designs/signal/shell.tsx`, `apps/web/src/designs/signal/auth-layout.tsx`
- Delete: `apps/web/src/app/signal-shell.tsx`, `apps/web/src/app/signal-auth-layout.tsx`
- Modify: `apps/web/src/app/root-layout.tsx`, `apps/web/src/app/auth-layout.tsx`

- [ ] Перенести `SignalShell` в `designs/signal/shell.tsx`, принимает `navigation` и `notifications` из контракта; убрать внутренний вызов `visibleMainNavigation` и импорт `NotificationBell`.
- [ ] Перенести `SignalAuthLayout` в `designs/signal/auth-layout.tsx`, принимает `children` вместо `<Outlet/>`.
- [ ] `designs/signal/index.tsx`: `export const design: DesignModule = { Shell, AuthLayout }`; `manifest.json` id `signal`, themes light/dark.
- [ ] `root-layout.tsx`: `useDesign`, рендер `design.module.Shell`, передача `navigation={visibleMainNavigation()}`, `notifications={<NotificationBell unreadCount={unreadCount}/>}`, `applyDocumentAppearance(..., designId)`; `AuthLayout` рендерит `design.module.AuthLayout` вокруг `Outlet` (fallback wrapper).
- [ ] Проверить, что Signal-классы/разметка/стили не изменились (unit + e2e `themes`, `auth-scene`, `auth`).

### Task 4: Подмена экранов и escape hatch в UI

**Files:**

- Create: `apps/web/src/designs/ui/design-picker.tsx`, `apps/web/src/designs/ui/design-picker.css`
- Create test: `apps/web/src/designs/ui/design-picker.test.tsx`
- Modify: `apps/web/src/app/root-layout.tsx` (DesignScreen вокруг Outlet), `apps/web/src/app/auth-layout.tsx` (DesignScreen для auth), `apps/web/src/features/settings/interface-settings-page.tsx`
- Modify: `apps/e2e/tests/themes.spec.ts` (+ новый `apps/e2e/tests/design-platform.spec.ts`)

- [ ] В `root-layout` и `auth-layout` обернуть `Outlet` в `DesignScreen id={resolveDesignScreenId(pathname)} fallback={<Outlet/>}` (с `useRouterState` для pathname).
- [ ] `DesignPicker` — презентационный список карточек (`aria-label`, `aria-pressed`), `DesignSwitcher` — обёртка с `useDesign`/`writeDesignId`; стили на `--nx-*` с fallback, не зависеть от Signal-классов.
- [ ] В `interface-settings-page.tsx`: строка `Дизайн` с `DesignSwitcher`; для `signal` оставить текущие Signal-предпочтения; для другого дизайна рендерить `module.Settings` при наличии, иначе не показывать Signal-предпочтения; тема Light/Dark остаётся.
- [ ] Unit-тест `DesignPicker` (active, labels, click callback).
- [ ] E2E: `themes.spec.ts` проверяет секцию «Дизайн» с Signal active; новый `design-platform.spec.ts`: `?nexter-design=unknown` → fallback signal и параметр удалён; `?nexter-design=signal` → сохранён; `data-design='signal'`.

### Task 5: Инструменты design:new/design:check и dev-галерея

**Files:**

- Create: `scripts/design/new.mjs`, `scripts/design/check.mjs`, `apps/web/src/designs/gallery.tsx`
- Modify: `package.json`, `apps/web/src/app/router.tsx` (dev-only `/_design` route)
- Maybe test: `scripts/design` self-check (dry run/new in temp dir)

- [ ] `scripts/design/new.mjs`: валидация slug, отказ при существующей папке, генерация `manifest.json`, `index.tsx` (Shell/AuthLayout, scoped styles import), `styles.css` (scoped starter tokens), `README.md`; `--help`.
- [ ] `scripts/design/check.mjs`: проверка manifest.json, соответствия id папке, `index.tsx`, `styles.css`, scoped-селекторов CSS (с рекурсией в @media/@supports, исключения @keyframes/@font-face/@property), запрет `@/lib/api`/`fetch`/`useStudioDesign`/`useSignalDesign` в новых дизайнах, `signal` — legacy exception для стилей; понятные ошибки.
- [ ] `package.json`: `design:new`, `design:check`, добавить `design:check` в `lint`.
- [ ] `gallery.tsx`: dev-страница с `DesignSwitcher` и примитивами (`Button`, `Input`, `Badge`, `Card`, `Switch`, `SegmentedControl` если просто), показывающая активный дизайн/манифест; роут `/_design` только при `import.meta.env.DEV`.
- [ ] Проверить `node scripts/design/check.mjs` PASS, `node scripts/design/new.mjs --help`; при необходимости создать временный дизайн, прогнать check/tsc, удалить.

### Task 6: Документация, финальные проверки, handoff

**Files:**

- Modify: `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md`, `docs/state/CURRENT.md`, `docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/adr/README.md` (следующий 0118)
- Create: `docs/state/tasks/T-035-design-platform-foundation.md`, `docs/state/handoffs/2026-12-27-T-035.md`

- [ ] Зафиксировать архитектуру/команды в `apps/web/AGENTS.md` и `ARCHITECTURE.md`.
- [ ] Прогнать `format:check`, `lint` (ESLint + boundaries + signal-only guard + design:check), `typecheck`, `test` (web + затронутые пакеты), `build`, `docs:index`/`docs:check`/`team:check`.
- [ ] Playwright: существующие темы + auth-scene/auth + `design-platform.spec.ts`; при возможности полный прогон не обязателен для foundation, зафиксировать что запускалось.
- [ ] Обновить CURRENT/BOARD/журнал/handoff; закоммитить ветку `feat/design-platform`; production не трогать.
