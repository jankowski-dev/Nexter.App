---
id: design-platform-2026-12-27
type: spec
status: in_progress
date: 2026-12-27
owner: team-lead
adr: [docs/adr/0117-pluggable-design-packs.md]
plan: docs/work/plans/2026-12-27-design-platform.md
deployed: null
supersedes: []
supersededBy: []
tags: [frontend, design-system, architecture, themes]
---

# Платформа переключаемых дизайнов — design

> **HISTORICAL, NOT CURRENT** — Phase 1 (фундамент) реализован 2026-12-27 в ветке `feat/design-platform` (T-035, ADR 0117); production не деплоился. Актуальное состояние — `docs/state/CURRENT.md`, журнал — `docs/journal/2026-12.md`.

## Intent

Владелец хочет быстро разрабатывать и подключать новые дизайны, которые могут менять не только цвета/шрифты, но и структуру оболочки, навигацию и страницы. Новый дизайн должен быть **опциональным**: Signal всегда остаётся встроенным запасным вариантом, переключение обратимо в один клик/по URL.

После чистки Signal-only (ADR 0116) нужно заложить фундамент, чтобы новые дизайны не превратились в нового «Studio/UI 2.0»: без веток `if (design === ...)` по фичам, без утечек CSS между дизайнами и без дублирования бизнес-логики.

## Goals (Phase 1 — фундамент)

- **Контракт дизайна:** манифест (`id`, `name`, `description`, `version`, `themes`), опциональные `themePreview`/`settings`, обязательные `Shell` и `AuthLayout`, опциональная карта `screens` для замены любого экранного компонента (включая auth/settings/trading/finance/workspace/health/dashboard/import).
- **Реестр дизайнов:** автодискавери `apps/web/src/designs/<slug>/manifest.json` + `index.tsx`; встроенный `signal`; валидация id/манифеста; ленивая загрузка модуля выбранного дизайна.
- **Runtime-переключение:** выбор дизайна (`nexter-design` в localStorage) независим от темы light/dark; смена дизайна без перезагрузки; при ошибке загрузки/неизвестном id — автоматический fallback на `signal`; prepaint `theme.js` выставляет `data-design` до первой отрисовки; `data-design` больше не хардкодится в `applyDocumentAppearance`.
- **Escape hatch:** `?nexter-design=<id>` на любом URL валидирует id, сохраняет выбор, убирает параметр из URL и применяет дизайн; даже если новый дизайн сломан/скрывает настройки, можно одной ссылкой вернуться на `signal`.
- **Signal как первый пакет:** `SignalShell`, `SignalAuthLayout` перенесены в `designs/signal/`; `root-layout` рендерит `Shell` активного дизайна, `auth-layout` — `AuthLayout` активного дизайна; `DesignScreen` на уровне layout-точки подменяет экран по `id`, иначе рендерит текущую Signal-страницу. Визуал и поведение Signal Light/Dark — 1:1.
- **CSS-контракт:** Signal сохраняет встроенные стили как fallback (вынос всего Signal CSS в пакет — следующий этап); новый дизайн обязан импортировать собственный `styles.css`, все селекторы которого (кроме `@keyframes`/`@font-face`/`@property`) начинаются с `html[data-design='<id>']`; `pnpm design:check` проверяет это и запрещает прямые импорты `@/lib/api`/`fetch` в новых дизайнах.
- **Настройки:** в `Настройки → Интерфейс` появляется секция «Дизайн» со списком установленных дизайнов (доступная через `DesignPicker` из `designs/ui`); текущие Signal-предпочтения остаются для `signal`, для нового дизайна может быть свой компонент `Settings` (иначе пусто); тема Light/Dark остаётся общей.
- **Инструменты:** `pnpm design:new <slug>` создаёт заготовку пакета (`manifest.json`, `index.tsx`, `styles.css`, `README.md`); `pnpm design:check` входит в `pnpm lint`; dev-only галерея `/_design` показывает примитивы и активный дизайн.
- **Проверки:** unit-тесты реестра/загрузки/fallback/предпочтений/`DesignScreen`/`DesignPicker`; e2e на Signal-темы, секцию «Дизайн» и escape hatch; полный набор гейтов зелёный.

## Non-goals (Phase 1)

- Реализация конкретного нового дизайна (начнётся после присланных референсов, отдельными задачами).
- Изменение API/БД/миграций/бизнес-логики/security-гейтов.
- Полный вынос 25k строк Signal CSS и всех Signal-классов из TSX в семантические хуки/пакет (Phase 2; фундамент лишь фиксирует контракт и не даёт новым дизайнам протекать друг в друга).
- Хранение дизайнов на сервере/в БД или установка внешних пакетов из интернета в runtime.
- Production-деплой (после реализации — отдельное решение владельца).

## Anti-goals

- `useDesign()`/`if (design === ...)` внутри фич и страниц.
- Дублирование бизнес-логики/запросов в дизайн-паках.
- Неограниченные глобальные CSS-селекторы нового дизайна, ломающие Signal.
- Удаление/недоступность Signal как запасного варианта.
- Новые UI2/Studio-флаги или серверные kill switch для дизайнов.

## Constraints

- `apps/web` React 19 + Vite + TanStack Router/Query + Tailwind CSS 4; TypeScript strict, без `any` в API-слое.
- UI-копия русская; идентификаторы/комментарии английские.
- `theme.js` остаётся zero-dependency pre-paint скриптом с `no-store`; `/ui-config.js` не меняется.
- ESLint boundary: `features/*` не импортируют другие `features/*`; `components/lib` не импортируют `features/*` (кроме allowlist); `designs/` — композиционный слой (может импортировать `components`/`lib`/`contracts`, для Signal — существующие зависимости).
- Guard `scripts/lint/signal-only-guard.mjs` продолжает запрещать токены Studio/UI 2.0; активные файлы не содержат `nexter-ui-version`, `uiV2`, `data-ui` и т.п.; миграционные исключения не расширяются.
- CSS нового дизайна изолирован `html[data-design='<id>']`; id соответствует `^[a-z][a-z0-9-]{0,31}$`; зарезервированные id (`studio`, `ui2`, `ui-v2`, `legacy`) запрещены.
- Никаких изменений production/секретов/БД в рамках Phase 1.

## Acceptance Criteria

- [ ] `designs/` содержит `contract.ts`, `screens.ts`, `registry.ts`, `preferences.ts`, `bootstrap.ts`, `provider.tsx`, `ui/design-picker.tsx`, `gallery.tsx`, `signal/{manifest.json,index.tsx,shell.tsx,auth-layout.tsx}`.
- [ ] `main.tsx` загружает активный дизайн до рендера и оборачивает приложение в `DesignProvider`; `root-layout` рендерит `Shell` активного дизайна и передаёт `navigation`/`notifications`; `auth-layout` — `AuthLayout` активного дизайна; `DesignScreen` подменяет экраны через `resolveDesignScreenId(pathname)`.
- [ ] `theme.js` читает `nexter-design`, валидирует slug и выставляет `data-design` до отрисовки; `applyDocumentAppearance` не сбрасывает дизайн на `signal`.
- [ ] Смена дизайна через `writeDesignId`/`DesignPicker` работает без перезагрузки; неизвестный id/ошибка загрузки откатывают на `signal`; `?nexter-design=<id>` работает как escape hatch.
- [ ] Signal визуально не изменился: существующие `themes.spec.ts` и Signal-style e2e проходят; новые e2e проверяют секцию «Дизайн» и `?nexter-design=signal`.
- [ ] `pnpm design:new <slug>` создаёт валидную заготовку, `pnpm design:check` проверяет манифесты/изоляцию CSS/запреты и включён в `pnpm lint`; dev-галерея `/_design` доступна в dev-сборке и отсутствует в production-роутере.
- [ ] Unit-тесты реестра, fallback, предпочтений, `DesignScreen`, `DesignPicker` и `design:check` проходят; `format:check`, `lint`, `typecheck`, `test`, `build`, `docs:check`, `team:check` — PASS.
- [ ] Spec/ADR/план/карточка/handoff/журнал/BOARD/CURRENT обновлены; секреты/production не затронуты.

## UX / ошибки / пустые состояния

- В `Настройки → Интерфейс` новая строка «Дизайн»: карточки установленных дизайнов с `aria-pressed`; выбор сразу применяет дизайн; Signal отображается всегда.
- Если активный дизайн не загрузился: приложение остаётся на Signal; выбор в localStorage нормализуется на `signal`; в консоль пишется предупреждение без секретов.
- Неизвестный `?nexter-design=foo`: игнорируется (fallback `signal`), параметр удаляется из URL, приложение работает.
- Дизайн без `Settings`-компонента: в интерфейсных настройках показывается только общий выбор дизайна/темы; Signal-предпочтения не показываются для чужого дизайна.
- Дизайн без переопределённого экрана: рендерится встроенный Signal-экран (частичное внедрение допустимо).

## API / контракты / модель данных

- Backend/контракты `@nexter/contracts` не меняются; предпочтение дизайна хранится только в `localStorage` (`nexter-design`).
- `DesignManifest`, `DesignModule`, `DesignShellProps`, `DesignAuthLayoutProps`, `DesignScreenId`, `DesignScreenComponent`, `LoadedDesign` — в `apps/web/src/designs/contract.ts` / `screens.ts`.
- `ThemePreference` остаётся `'signal' | 'signal-dark'` (совместимость с `nexter-theme`); `design` и `theme` — независимые измерения.

## Security / audit / rollback

- Дизайн-паки исполняются в браузере в составе SPA; они не получают новых серверных прав, не меняют API/CSRF/сессии/секреты. `design:check` запрещает прямым новым дизайнам импортировать `@/lib/api` и использовать `fetch`.
- Escape hatch `?nexter-design=` не является повышением привилегий: это локальная настройка отображения; допустимые id ограничены установленными манифестами.
- Rollback: изменения только в ветке `feat/design-platform` (код+docs); production не деплоится в рамках задачи. Откат кода — revert коммитов ветки; данные/БД не затрагиваются.

## Открытые вопросы

- Phase 2 (после подтверждения фундамента): вынос Signal CSS/классов в семантические хуки и пакет, извлечение view-model хуков для новых экранов, ленивое выгружение неактивных стилей, визуальная регрессия скриншотами.
