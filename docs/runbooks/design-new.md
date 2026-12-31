---
type: runbook
status: current
owner: team-lead
lastVerified: 2026-12-31
verifyWith:
  - apps/web/src/designs
  - scripts/design/new.mjs
  - scripts/design/check.mjs
  - docs/adr/0117-pluggable-design-packs.md
---

# Новый дизайн: от референсов до установленного пакета

Процедура для агентов и владельца: как создать новый дизайн Nexter, который меняет оболочку,
навигацию, структуру страниц и оформление, оставаясь **опциональным** — Signal всегда доступен
как default и fallback. Архитектура — ADR 0117, контракт — `apps/web/src/designs/contract.ts`.

> Не путать с темой: `nexter-theme` (`signal` / `signal-dark`) — это Light/Dark внутри активного
> дизайна. Выбор дизайна хранится отдельно в `localStorage['nexter-design']`.

## 0. Обязательный контекст перед работой

Прочитай только это (плюс роль/протокол):

- `AGENTS.md`, `agents/PROTOCOL.md`, `docs/state/CURRENT.md` §3/§5;
- `docs/adr/0117-pluggable-design-packs.md` и `apps/web/AGENTS.md` §«Дизайн-платформа»;
- `apps/web/src/designs/contract.ts`, `screens.ts`, `provider.tsx`, `registry.ts`;
- пример встроенного пакета `apps/web/src/designs/signal/`.

Нельзя:

- менять API, `packages/contracts`, БД, миграции, security-гейты;
- добавлять `useDesign()`/`if (design === ...)` в фичи и страницы;
- импортировать в дизайн `@/lib/api` или вызывать `fetch` напрямую (данные/действия — из
  публичных хуков/контрактов ядра; при необходимости вынести view-model в отдельную задачу);
- возвращать Studio/UI 2.0-токены (`ui2-*`, `data-ui`, `useStudioDesign`, `nexter-ui-version` и т.п.);
- менять стили Signal при работе над новым дизайном (Signal-визуал 1:1);
- делать мобильную версию — дизайн **desktop-only** (owner directive 2026-12-28; мобильные макеты не проектируем);
- деплоить в production без отдельного явного одобрения владельца.

## 1. Приём стиля у владельца

Владелец присылает 1–5 референсов (картинки/описание) и что именно нравится. Зафиксируй в
`docs/work/specs/YYYY-MM-DD-design-<slug>-design.md` (по шаблону `agents/templates/spec.md`):

- название и slug будущего дизайна (`^[a-z][a-z0-9-]{0,31}$`, не `signal`/`studio`/`ui2`/`ui-v2`/`legacy`);
- что берём из референсов: палитра light/dark, типографика, плотность, радиусы/тени, иконки;
- структура оболочки: сайдбар/верхнее меню, порядок/группировка разделов;
- какие экраны меняем в первую очередь и какие оставляем на Signal-фолбэке;
- явные анти-цели (что не нравится/чего избегать).

Если референсов нет или непонятно, что именно нравится — **не начинай код**: задай один
уточняющий вопрос (что менять: только визуал или ещё структуру/навигацию; какие разделы важнее).

## 2. Создание пакета

```bash
npx pnpm@10.20.0 design:new <slug>
npx pnpm@10.20.0 design:check
```

Появятся `apps/web/src/designs/<slug>/{manifest.json,index.tsx,styles.css,README.md}`.
Заполни `manifest.json` (`name`, `description`, `version`, `themes`, `themePreview`) и
`styles.css`:

- все селекторы — под `html[data-design='<slug>']` (исключения: `@keyframes`, `@font-face`, `@property`);
- `@import` внутри `styles.css` запрещён;
- опирайся на токены `--nx-*` (primary/surface/text/border/radius/shadow/font) — их можно объявить
  в `html[data-design='<slug>']` и `[data-theme='dark']`;
- переиспользуй общие примитивы `apps/web/src/components/ui/*`; не создавай клоны контролов и
  не пиши глобальных override-селекторов без scope.

## 3. Разработка: от концепта к вертикальному срезу

1. **Концепт (2–3 направления).** Опиши/покажи владельцу варианты shell + 3–4 ключевых экранов
   (вход, Dashboard, Trading/Finance, настройки; desktop-only, без мобильной версии). Только после
   выбора направления переходи к коду.
2. **Каркас пакета.** В `index.tsx` реализуй `Shell` (использует `pathname`, `navigation`,
   `notifications`, `onLogout`, `refreshing`, `unreadCount`, `children` из `DesignShellProps`) и
   `AuthLayout` (`children`). `navigation` приходит из ядра (учитывает Health-флаг); дизайн может
   менять её расположение/группировку/вид, но не удалять доступ к разделам.
3. **Экраны.** Для смены конкретного экрана добавь компонент в `screens` с ключом `DesignScreenId`
   (`screens.ts`), например `dashboard`, `trading.overview`, `settings.interface`. Компонент
   получает `{ screenId }`; данные и действия бери из существующих хуков/ядра, не дублируй
   бизнес-логику. Без override рендерится Signal-страница — внедряй экраны волнами.
   **App-lock (ADR 0119):** оверлей локального PIN подключается опциональным слотом
   `DesignModule.AppLock?: ComponentType<DesignAppLockProps>` (`view: 'unlock' | 'setup'`); действия/состояние —
   `useAppLock()` из `lib/app-lock-state.tsx`. Если слот не задан, `AppLockHost` в `app/root-layout.tsx` рендерит
   `LegacyAppLock` (прежний Signal `.auth-page--lock`). Пример — `designs/signal-lab/auth/app-lock*.tsx` (T-042,
   production `c43381c`/`b2d57cbf`; слот `DesignModule.AppLock` используется Signal Lab, ADR 0119 `accepted`).
4. **Быстрый цикл.** В dev открой `/_design` (галерея примитивов + переключатель дизайнов) и
   `Настройки → Интерфейс → Дизайн`. Переключение мгновенное, без перезагрузки; проверь
   `?nexter-design=signal` как аварийный возврат.
5. **Desktop-only и состояния.** Только 1440×900 и 1920×1080 — мобильной версии нет и не
   проектируем (owner directive 2026-12-28). Light/dark — по решению владельца; пустые/загрузка/
   ошибка, модалки/drawer'ы, таблицы, long-контент.

## 4. Проверки

```bash
npx pnpm@10.20.0 design:check
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web build
# e2e: минимум themes + design-platform + затронутые сценарии; перед релизом — полный Playwright на тестовой БД
```

- Добавь unit-тесты на собственные компоненты/хелперы; e2e — на переключение Signal ↔ новый дизайн,
  reload, fallback и ключевые экраны.
- Проверь, что в новом пакете нет запрещённых токенов (`signal-only-guard`) и CSS scoped
  (`design:check`).
- `pnpm lint` уже включает `signal-only-guard` и `design:check`.

## 5. Установка, переключение и релиз

- Пакет автоматически обнаруживается реестром (`manifest.json` + `index.tsx`), отдельная
  регистрация не нужна. Установка = коммит папки в репозиторий; сборка делает ленивый чанк.
- Пользователь переключает дизайн в `Настройки → Интерфейс → Дизайн`; при желании можно сделать
  новый дизайн дефолтным для всех (только через `writeDesignId`/настройки, не ломая Signal fallback).
- **Production-деплой** — только после явного одобрения владельца и по `docs/runbooks/railway.md`
  (свежий backup, rollback target, smoke). До этого изменения живут в ветке и проверяются локально.
- Обязательные документы после работы: `docs/state/CURRENT.md` (§3/§5), запись в
  `docs/journal/YYYY-MM.md`, task-карточка/handoff, обновление spec/ADR при необходимости.

## Быстрая шпаргалка

| Что                    | Где/как                                           |
| ---------------------- | ------------------------------------------------- |
| Новый пакет            | `npx pnpm@10.20.0 design:new <slug>`              |
| Проверка контракта/CSS | `npx pnpm@10.20.0 design:check`                   |
| Переключатель          | `Настройки → Интерфейс → Дизайн`                  |
| Dev-галерея            | `/_design` (только dev)                           |
| Аварийный возврат      | `?nexter-design=signal`                           |
| Контракт               | `apps/web/src/designs/contract.ts`, `screens.ts`  |
| AppLock slot           | `DesignModule.AppLock` (ADR 0119), `useAppLock()` |
| Пример                 | `apps/web/src/designs/signal/`                    |
| Архитектура            | ADR 0117, ADR 0119 (AppLock slot)                 |
