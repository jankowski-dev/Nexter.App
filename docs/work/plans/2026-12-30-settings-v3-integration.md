---
id: settings-v3-integration-plan-2026-12-30
type: plan
title: 'Settings V3 «Слои» + Concept B header в Signal Lab — implementation plan'
status: done
completed: 2026-12-30
date: 2026-12-30
owner: analyst-architect
spec: docs/work/specs/2026-12-30-settings-v3-integration-design.md
adr: [0117]
deployed: '2026-12-30: commit 532dcad, deployment 3ad5c286-9a74-4ef5-83f2-796a958525c5 @ 532dcadf6cd64413e3de00d17b7b500c04ebf518, image sha256:c3aa3157377f99fb58f633e3e644a732da4fbc71da95db5464c3a00e45e386bf, bundle index-K4xstIac.js + index-CRUF1Z6Y.css + signal-lab index-CqxDPvdj.css + index-DCA-gaMa.js, no migration'
tags: [frontend, settings, design-platform, signal-lab, ia, ui-kit]
---

# Settings V3 «Слои» + Concept B header (Signal Lab) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking. Исполнитель — `frontend-engineer`; независимая приёмка — `qa-reviewer`; документация —
> `docs-curator`; production deploy — `platform-security`/Lead после QA PASS.

**Goal:** Встроить утверждённый Settings V3 «Слои» + тёмную командную шапку Concept B в продакшн как
**Signal Lab-only** экран настроек (10 разделов, только редактируемое, кастомные Select/TimePicker), не
меняя Signal (default/fallback) и API/БД/контракты.

**Architecture:** Используем контракт дизайн-пакетов ADR 0117: `designs/signal-lab/index.tsx` добавляет
`screens`-override для 10 канонических `settings.*` screen id (одна и та же функция `SignalLabSettingsScreen`,
чтобы состояние/черновики переживали смену раздела) и 5 legacy-id (редирект-компонент на канонический путь с
`?group=`). Signal-пакет не меняется и рендерит прежние страницы через fallback `<Outlet/>`. Весь UI V3 живёт
в `designs/signal-lab/settings/*` + scoped CSS в конце `designs/signal-lab/styles.css`; данные — через
существующие хуки `features/settings/use-settings.ts` и новый core-адаптер
`features/settings/settings-v3-data.ts` (без `@/lib/api` в пакете). Добавляются переиспользуемые UI-kit
примитивы `components/ui/select-menu.tsx` и `components/ui/time-picker.tsx` (порталы, ARIA, клавиатура).
Новый маршрут `/settings/notes` + `settings.notes`; для Signal он редиректит на `/settings/tasks`.

**Tech Stack:** React 19, Vite, TanStack Router/Query, TypeScript strict, Vitest (node/SSR `renderToStaticMarkup`),
Playwright (`apps/e2e`), ESLint boundaries + self-test, `design:check`, Prettier.

**Spec:** `docs/work/specs/2026-12-30-settings-v3-integration-design.md`
**Task card:** `docs/state/tasks/T-040-settings-v3-integration.md`
**Branch:** `feat/T-040-settings-v3` (фактическая ветка; создана Lead/worktree по протоколу)
**Визуальный источник истины:** `Backups/design-preview/settings-v2/content-lab/{README.md,variant-3.css,variant-3.js,lab-data.js,lab-core.js,lab-shell.css,lab-select.*,lab-time.*}` (gitignored, не коммитить).

## Факт выполнения (2026-12-30, done / deployed)

- **Статус:** `done`/`deployed` — Tasks 1–8 выполнены, включая Task 8 Step 6 (production deploy 2026-12-30).
  Production deployment `3ad5c286-9a74-4ef5-83f2-796a958525c5` (`SUCCESS`, created `2026-12-30T07:42:52.201Z`, commit
  `532dcadf6cd64413e3de00d17b7b500c04ebf518`, imageDigest `sha256:c3aa3157377f99fb58f633e3e644a732da4fbc71da95db5464c3a00e45e386bf`);
  fast-forward `main` `5c24f32 → 532dcad`, push `5c24f32..532dcad main -> main`; pre-deploy backup
  `nexter-2026-12-30T07-40-27-719Z.dump.enc` (round-trip + `pg_restore --list` OK); rollback target `663b7f2f…` (T-039,
  образ `sha256:3fd90892…`) помечен Railway `REMOVED` — откат образом или `git revert 5c24f32..532dcad`; схема/миграции
  не менялись (68/87); production smoke PASS (ассеты байт-в-байт, 23 deep links 200, 401 на API, Playwright read-only
  `signal-lab`/`signal`/invalid fallback; детали — spec «Релиз» и handoff).
- **Коммиты (10):** `a47fd27` (UI-kit `SelectMenu`/`TimePicker`), `6084104` (модель/payloads/route `settings.notes`),
  `e2a1a22` (shell/context/styles), `3138a42` (general/interface/tasks/notes), `0ed9c2f` (trading/notifications/AI),
  `84b49f8` (finance/data/access), `a5ca745` (polish header/rates/help), `53633a2` (e2e), `1c5bcb9` (AI placeholder `sk-...`),
  `7cc3a10` (3 Low QA fixes: AI help NBSP, normalized drafts, block legacy exits).
- **Diff:** 43 файла, +11342/−1: `apps/web/**`, `apps/e2e/**`, `eslint.config.mjs` (только `FILE_SIZE_BASELINE`
  `app/router.tsx` 719, ticket T-040, count 69 не изменён). API/DB/contracts/Signal-файлы не затронуты.
- **Фактическая декомпозиция:** `settings-model.ts` + `settings-model-fields.ts`; нормализация черновиков —
  `settings-drafts.ts` (+ тест); секции — `sections/*` + `section-helpers.ts`/`index.tsx`; e2e — `settings-v3.spec.ts`,
  `settings-v3-fallback.spec.ts`, `settings-v3-helpers.ts`.
- **QA:** `docs/state/handoffs/2026-12-30-T-040-review.md` — **PASS** (0 Critical / 0 High; 3 Low non-blocking, все
  исправлены в `7cc3a10`; review-файл — исторический снапшот 9 коммитов до фикса).
- **Проверки (итоговое дерево):** web test **100 файлов / 476 тестов PASS**; web/e2e typecheck PASS; `lint` PASS
  (eslint 0; boundaries 20/20; baseline **90/14/1/69**; signal-only guard 899; design:check 2); web build PASS;
  `format:check` PASS; Playwright V3 **10/10 PASS**; Signal-регрессия 10 спеков (11/11) PASS; визуальный/геометрический
  аудит 1920/1440 light/dark PASS, 0 ошибок консоли/сети.
- **Документы:** обновлены docs-curator (`CURRENT.md`, `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md` (scope/50 экранов),
  `docs/agent/CONTEXT_MANIFEST.md`, signal-lab README, journal, spec/plan/task card/BOARD/handoff); `docs:index`,
  `docs:check`, `team:check` — PASS. Spec — `deployed`, plan — `done`/`deployed`; остаются в `docs/work/` (перенос в
  `docs/archive/work/` — после решения Lead, как T-039).

## Global Constraints

## Global Constraints

- **Только Signal Lab:** все изменения UI/стилей настроек — под `html[data-design='signal-lab']`; Signal
  (`designs/signal/**`, `signal*.css`, `public/theme.js`, старые страницы/фрейм настроек) не менять.
- **API/БД/контракты не менять:** только существующие endpoint'ы/схемы; новые серверные поля/миграции/флаги
  запрещены.
- **Только редактируемое в V3:** без read-only таблиц/бейджей/блоков, вложенных карточек, промо- и
  кросс-ссылок; дубли полей канонизированы (`notificationsPollSeconds` → Оповещения, `robotGroupId` →
  Трейдинг/tokens, `autosaveIntervalSeconds` → Заметки); read-only legacy-страницы доступны по старым URL,
  но в V3-навигацию не входят.
- **Никаких нативных `<select>`/`input[type=time]` в V3**; только `SelectMenu`/`TimePicker` из UI kit.
- **Маршруты:** канонические пути — `/settings/{general,interface,tasks,notes,trading,finance,notifications,ai,data,security}`;
  `/settings` → `/settings/interface`; `?group=` открывает аккордеон; `/settings/notes` новый; legacy
  `/settings/{market,tokens,bots,viber,export}` в Signal Lab редиректят на канонический путь+`?group=`;
  Signal-маршруты не меняются.
- **Сохранение:** Save только в шапке; на «Данных» и «Доступе» кнопки Save нет; черновики переживают
  переключение разделов; уход из настроек с черновиком предупреждает; локальные префы/цвета/сеть — сразу,
  интервалы «Интерфейса» — по Save.
- **Геометрия V3 (обязательно):** 36px контролы/кнопки (padding `0 13px`, gap 6, 13/600, r8, border 1,
  icon 14), icon-only 36×36, segmented 36px/options 30px/padding `0 10px`, 2 колонки gap 32, control-колонка
  314px, single-field в левой колонке, padding карточек 18/18 и 10/10, фон radial-gradient 18px
  light `rgba(14,22,38,.075)` / dark `rgba(255,255,255,.065)`, карточки непрозрачные, Save не смещается.
- **Пакет не импортирует `@/lib/api` и не вызывает `fetch`** (ADR 0117); данные — из core-хуков/адаптера.
  В коде/тестах не использовать запрещённые `signal-only-guard` токены (`studio`, `ui2`, `data-ui`).
- **Файлы <600 строк** (`max-lines`); новые e2e-спеки делить на два файла; `FEATURE_CROSS_IMPORT_BASELINE`
  (90) / `API_INTERNAL_CROSS_IMPORT_BASELINE` (14) / allowlist (1) / `fileSizeBaseline` count (69) не менять.
  Допустимо только обновить max-lines запись `apps/web/src/app/router.tsx` (`702` → фактическое значение,
  ticket `T-040`), если она превысит 702; selftest-счётчики не менять.
- **Не ослаблять тесты:** Signal-спеки должны проходить без правок ожиданий; новые ожидания — только для
  новой V3-функциональности. Секреты/`apiKey` не логировать, не складывать в localStorage/URL; коммиты
  Conventional Commits с `(T-040)`; push/deploy — только Lead/platform-security после QA PASS.

## Review Focus

1. **Переключение дизайна на `/settings/interface`**: Signal → Signal Lab и обратно без перезагрузки;
   в Signal Lab рендерится V3 (не старый фрейм и не пустой экран), в Signal — старый фрейм без следов V3;
   `?nexter-design=signal` всегда возвращает Signal.
2. **Deep links и legacy URL**: `/settings/trading?group=market` после жёсткой перезагрузки открывает
   аккордеон `market`; неизвестный `group` игнорируется; в Signal Lab `/settings/market` → `/settings/trading?group=market`,
   а в Signal `/settings/market` показывает прежнюю страницу без редиректа; `/settings/notes` в Signal
   редиректит на `/settings/tasks`, в Signal Lab — V3 «Заметки»; `/settings/audit` и другие read-only URL
   не дают 404.
3. **Черновики и сохранение**: правка → переход на другой раздел → возврат сохраняет черновик и активную
   кнопку Save (аккордеоны при этом снова свёрнуты); уход из настроек/закрытие вкладки с черновиком
   предупреждает; ошибка сохранения (500/400) показывает `role=alert`, не очищает черновик; повторный Save
   работает; двойной клик не шлёт два запроса.
4. **Кастомные контролы в аккордеоне/скролле**: `SelectMenu`/`TimePicker` внутри раскрытой секции не
   обрезаются `overflow:hidden` (портал), открываются вверх у нижнего края viewport, закрываются по
   клику вне/Escape/Tab, возвращают фокус, работают с клавиатуры (Enter/Space/стрелки/Home/End), читаются
   скринридером (combobox/listbox/option/aria-selected), в тёмной теме контрастны; в V3 нет
   `<select>`/`input[type=time]`.
5. **Частичное сохранение и канон полей**: в «Трейдинге» изменения swap/market/robot и tokens сохраняются
   (ошибка одного endpoint не теряет второй черновик и показывается текстом); в «Финансах» изменения
   курсов/капитала/Dashboard уходят только при реальных отличиях; `notificationsPollSeconds` есть только в
   «Оповещениях», `robotGroupId` — только в «Трейдинг → Токены», `autosaveIntervalSeconds` — только в
   «Заметки»; на «Данных»/«Доступе» кнопки Save в шапке нет.

---

## File map

| Путь                                                                          | Действие                   | Ответственность                                                                                                                                                |
| ----------------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/components/ui/select-menu.tsx`                                  | Create                     | `SelectMenu` (combobox-триггер + портал-listbox, ARIA, клавиатура, click-outside/Escape) + `resolveFloatingPosition`                                           |
| `apps/web/src/components/ui/select-menu.css`                                  | Create                     | Стили `.nx-select-menu*` (light/dark, viewport, hover/selected, reduced-motion); не трогать `.ui-select`                                                       |
| `apps/web/src/components/ui/select-menu.test.tsx`                             | Create                     | SSR-тест триггера + unit-тест позиционирования/флипа                                                                                                           |
| `apps/web/src/components/ui/time-picker.tsx`                                  | Create                     | `TimePicker` (триггер 36px + портал-listbox 48 слотов) + `buildTimeSlots`                                                                                      |
| `apps/web/src/components/ui/time-picker.css`                                  | Create                     | Стили `.nx-time-picker*`                                                                                                                                       |
| `apps/web/src/components/ui/time-picker.test.tsx`                             | Create                     | Unit `buildTimeSlots` + SSR-тест триггера                                                                                                                      |
| `apps/web/src/designs/signal-lab/settings/settings-model.ts`                  | Create                     | 10 разделов/25 групп (метаданные из `lab-data.js`), типы, `resolveSettingsV3Section`, `settingsV3LegacyRedirect`, `groupBelongsToSection`                      |
| `apps/web/src/designs/signal-lab/settings/settings-model.test.ts`             | Create                     | Unit: порядок/пути/группы/legacy-редиректы                                                                                                                     |
| `apps/web/src/designs/signal-lab/settings/settings-payloads.ts`               | Create                     | Типы черновиков + чистые builders/парсеры (`buildGeneralPatch` … `buildFinanceSaveRequest`, `parseAudioMaxMb`)                                                 |
| `apps/web/src/designs/signal-lab/settings/settings-payloads.test.ts`          | Create                     | Unit: dirty/частичные payload'ы/пустой apiKey/валидация аудио/финансы                                                                                          |
| `apps/web/src/designs/screens.ts`                                             | Modify                     | `+ 'settings.notes'`, `EXACT_SCREENS['/settings/notes']`                                                                                                       |
| `apps/web/src/designs/screens.test.ts`                                        | Modify                     | Проверки `/settings/notes` и сохранности остальных settings-id                                                                                                 |
| `apps/web/src/app/router.tsx`                                                 | Modify                     | Маршрут `/settings/notes` (Signal fallback `<Navigate to="/settings/tasks" replace/>`), `validateSearch` `group?` для `/settings/{trading,notifications,data}` |
| `eslint.config.mjs`                                                           | Modify (при необходимости) | Только `FILE_SIZE_BASELINE` строка `apps/web/src/app/router.tsx` (702 → фактические строки, T-040)                                                             |
| `apps/web/src/features/settings/settings-v3-data.ts`                          | Create                     | Core-адаптер: хуки/мутации watchlist-groups, AI, finance, viber test, export, sessions                                                                         |
| `apps/web/src/designs/signal-lab/settings/settings-context.tsx`               | Create                     | Провайдер черновиков/аккордеонов/save-action; хуки `useSettingsV3`, `useSettingsV3SectionDraft`, `useSettingsV3SaveAction`                                     |
| `apps/web/src/designs/signal-lab/settings/settings-ui.tsx`                    | Create                     | Презентационные `SettingsV3Header`, `SettingsV3Band`, `SettingsV3Field`, `SettingsV3ChoiceGroup`, `SettingsV3Status`                                           |
| `apps/web/src/designs/signal-lab/settings/settings-ui.test.tsx`               | Create                     | SSR: заголовок/10 вкладок/5×2/aria-current, collapsed-аккордеон/inert, поле, choice group                                                                      |
| `apps/web/src/designs/signal-lab/settings/settings-icons.tsx`                 | Create                     | SVG-иконки V3 (порт набора прототипа)                                                                                                                          |
| `apps/web/src/designs/signal-lab/settings/settings-screen.tsx`                | Create                     | `SignalLabSettingsScreen` (header+workspace+секции+useBlocker) и `SignalLabSettingsLegacyRedirect`                                                             |
| `apps/web/src/designs/signal-lab/settings/sections/general-section.tsx`       | Create                     | Общие: timezone, includeGasInCostBasis                                                                                                                         |
| `apps/web/src/designs/signal-lab/settings/sections/interface-section.tsx`     | Create                     | Интерфейс: дизайн, тема, плотность, акцент, цвета, поведение, 4 poll-поля, сеть                                                                                |
| `apps/web/src/designs/signal-lab/settings/sections/tasks-section.tsx`         | Create                     | Задачи: reminder lead, TimePicker времени задачи                                                                                                               |
| `apps/web/src/designs/signal-lab/settings/sections/notes-section.tsx`         | Create                     | Заметки: autosaveIntervalSeconds                                                                                                                               |
| `apps/web/src/designs/signal-lab/settings/sections/trading-section.tsx`       | Create                     | Трейдинг: swap/market/tokens/robot (SelectMenu, segmented)                                                                                                     |
| `apps/web/src/designs/signal-lab/settings/sections/finance-section.tsx`       | Create                     | Финансы: капитал/Dashboard 6×2 switch, курсы USD/EUR/CNY                                                                                                       |
| `apps/web/src/designs/signal-lab/settings/sections/notifications-section.tsx` | Create                     | Оповещения: inapp + ViberBot (segmented, TimePicker, «Отправить тест»)                                                                                         |
| `apps/web/src/designs/signal-lab/settings/sections/ai-section.tsx`            | Create                     | ИИ: DeepSeek форма, тест/удаление ключа, параметры, аудио-лимит                                                                                                |
| `apps/web/src/designs/signal-lab/settings/sections/data-section.tsx`          | Create                     | Данные: экспорт CSV/JSON, импорт Notion                                                                                                                        |
| `apps/web/src/designs/signal-lab/settings/sections/access-section.tsx`        | Create                     | Доступ: пароль/коды, PIN/автоблокировка, сессии                                                                                                                |
| `apps/web/src/designs/signal-lab/settings/sections/*.test.tsx`                | Create                     | SSR-тесты чистых view-компонентов секций (ключевые подписи/aria/отсутствие table/native select/time)                                                           |
| `apps/web/src/designs/signal-lab/settings/settings-screen.test.tsx`           | Create (если нужно)        | Unit/SSR для чистых helper'ов экрана; router-хуки — e2e                                                                                                        |
| `apps/web/src/designs/signal-lab/index.tsx`                                   | Modify                     | `screens` map: 10 canonical → `SignalLabSettingsScreen`, 5 legacy → `SignalLabSettingsLegacyRedirect`                                                          |
| `apps/web/src/designs/signal-lab/styles.css`                                  | Modify                     | Секция `T-040 Settings V3` в конце: токены `--sl-v3-*`, command header, tabs 5×2, accordions, fields, buttons/segmented V3 scope, dot canvas, responsive       |
| `apps/web/src/designs/signal-lab/README.md`                                   | Modify                     | Описание V3-настроек и отката (после реализации)                                                                                                               |
| `apps/e2e/tests/settings-v3.spec.ts`                                          | Create                     | V3 shell/header/tabs/accordions/URL/select-time/save/формы (Signal Lab)                                                                                        |
| `apps/e2e/tests/settings-v3-fallback.spec.ts`                                 | Create                     | Signal fallback intact, переключение дизайна, legacy-редиректы/read-only URL, доступ/данные (если не помещается в первый)                                      |

Документация (Task 8, после зелёных гейтов): `docs/state/CURRENT.md`, `apps/web/AGENTS.md`,
`docs/reference/ARCHITECTURE.md` (при необходимости — baseline router/scope/IA), `docs/journal/2026-12.md`,
статусы spec/plan, `docs/state/tasks/T-040-*.md`, `docs/state/BOARD.md`, `docs/state/handoffs/2026-12-30-T-040.md`.
**Не трогать:** `apps/api/**`, `packages/**`, `apps/web/src/designs/signal/**`, `apps/web/src/signal*.css`,
`apps/web/public/theme.js`, старые `features/settings/*-page.tsx`/`signal-settings-frame.tsx`.

---

### Task 1: UI-kit `SelectMenu` и `TimePicker` (test-first)

**Files:**

- Create: `apps/web/src/components/ui/select-menu.tsx`, `select-menu.css`, `select-menu.test.tsx`
- Create: `apps/web/src/components/ui/time-picker.tsx`, `time-picker.css`, `time-picker.test.tsx`

**Interfaces (Produces):**

- `SelectMenuOption = { value: string; label: string; disabled?: boolean }`
- `SelectMenuProps = { value: string; options: ReadonlyArray<SelectMenuOption>; onChange: (value: string) => void; ariaLabel: string; disabled?: boolean; placeholder?: string; className?: string; id?: string }`
- `resolveFloatingPosition(input: { trigger: { left: number; top: number; bottom: number; width: number }; menu: { width: number; height: number }; viewport: { width: number; height: number }; minWidth?: number; gap?: number; margin?: number }): { left: number; top: number; width: number; placement: 'below' | 'above' }`
- `TimePickerProps = { value: string; onChange: (value: string) => void; ariaLabel: string; disabled?: boolean; className?: string }`
- `buildTimeSlots(value?: string, stepMinutes?: number): string[]`

- [x] **Step 1: Написать падающие тесты**

`select-menu.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SelectMenu, resolveFloatingPosition } from './select-menu';

describe('SelectMenu', () => {
  it('renders an accessible combobox trigger with the selected label and no native select', () => {
    const html = renderToStaticMarkup(
      <SelectMenu
        value="b"
        options={[
          { value: 'a', label: 'Альфа' },
          { value: 'b', label: 'Бета' },
        ]}
        onChange={() => undefined}
        ariaLabel="Группа для покупки"
      />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Группа для покупки"');
    expect(html).toContain('Бета');
    expect(html).not.toContain('<select');
  });

  it('positions the menu below and clamps it inside the viewport', () => {
    const position = resolveFloatingPosition({
      trigger: { left: 1400, top: 100, bottom: 136, width: 220 },
      menu: { width: 220, height: 200 },
      viewport: { width: 1440, height: 900 },
    });
    expect(position.placement).toBe('below');
    expect(position.left).toBe(1212);
    expect(position.top).toBe(142);
    expect(position.width).toBe(220);
  });

  it('flips above when there is no room below', () => {
    const position = resolveFloatingPosition({
      trigger: { left: 100, top: 780, bottom: 816, width: 314 },
      menu: { width: 314, height: 260 },
      viewport: { width: 1440, height: 900 },
    });
    expect(position.placement).toBe('above');
    expect(position.top).toBe(514);
  });
});
```

`time-picker.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TimePicker, buildTimeSlots } from './time-picker';

describe('buildTimeSlots', () => {
  it('builds 48 half-hour slots from 00:00 to 23:30', () => {
    const slots = buildTimeSlots('09:00');
    expect(slots).toHaveLength(48);
    expect(slots[0]).toBe('00:00');
    expect(slots[47]).toBe('23:30');
  });

  it('keeps a non-standard current value sorted into the list', () => {
    const slots = buildTimeSlots('09:15');
    expect(slots).toHaveLength(49);
    expect(slots.indexOf('09:15')).toBe(slots.indexOf('09:00') + 1);
  });
});

describe('TimePicker', () => {
  it('renders a combobox trigger with the HH:MM value and no native time input', () => {
    const html = renderToStaticMarkup(
      <TimePicker value="09:00" onChange={() => undefined} ariaLabel="Время задачи по умолчанию" />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-label="Время задачи по умолчанию"');
    expect(html).toContain('09:00');
    expect(html).not.toContain('type="time"');
  });
});
```

- [x] **Step 2: Убедиться, что тесты падают**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/components/ui/select-menu.test.tsx src/components/ui/time-picker.test.tsx`
Expected: FAIL (модули не найдены).

- [x] **Step 3: Реализовать `SelectMenu`**

`select-menu.tsx`: controlled combobox-кнопка `role="combobox"`, `aria-haspopup="listbox"`,
`aria-expanded`, `aria-controls` (id listbox при open), `aria-activedescendant` (активная опция), `aria-label`;
значение/placeholder; шеврон. Popover рендерить через `createPortal(..., document.body)` только при `open`;
позиция — `resolveFloatingPosition` (width = `clamp(max(trigger.width, 200), 0, viewport.width-16)`,
left = `clamp(trigger.left, 8, viewport.width-width-8)`, gap 6, margin 8; `top=trigger.bottom+gap`, если
не влезает снизу и сверху хватает — `above = trigger.top - menu.height - gap`). Опции — кнопки/`div`
`role="option"` c `aria-selected`, `id`, disabled; клик выбирает и закрывает, возвращает фокус на триггер.
Клавиатура на триггере/меню: Enter/Space — открыть/выбрать активную, ArrowDown/Up — открыть/перейти,
Home/End, Escape — закрыть и вернуть фокус, Tab — закрыть без preventDefault. Закрытие по `pointerdown`
вне popover/триггера, по resize и scroll (capture). `useEffect` слушателей только при `open`; SSR-safe
(`typeof document` не нужен, пока `open=false`). CSS `select-menu.css` — только классы `.nx-select-menu*`,
токены с fallbacks (`--sl-v3-surface`/`--surface`/`--nx-surface`/`#fff`, `--sl-v3-line`/`--line`/`--nx-border`/
`#dbe4ef`, `--sl-v3-ink`/`--ink`/`--nx-text`/`#0e1626`, `--sl-v3-muted`/`--muted`/`--nx-text-3`/`#5b687c`,
accent `--sl-v3-a`/`--fa-accent`/`--nx-primary`/`#1f4fff`), `prefers-reduced-motion` отключает анимацию.

- [x] **Step 4: Реализовать `TimePicker`**

`time-picker.tsx`: `buildTimeSlots(value = '', stepMinutes = 30)` генерирует `HH:MM` от 00:00 до 23:59 с шагом
(по умолчанию 30 → 48 слотов); валидное `HH:MM` значение, отсутствующее в слотах, добавляет и сортирует.
Триггер 36px: иконка часов (`ClockIcon` из `@/components/ui/icons` или локальный SVG), значение `HH:MM`,
шеврон; `role="combobox"`/`aria-haspopup="listbox"`/`aria-expanded`/`aria-controls`/`aria-label`.
Портал-listbox: те же keyboard/outside/Escape/Tab/focus-return паттерны, что у `SelectMenu`; при открытии
активная опция = выбранная, `scrollIntoView({ block: 'nearest' })`; выбранная — галочка/`aria-selected`.
`time-picker.css` — только `.nx-time-picker*`, те же токены/fallback'и.

- [x] **Step 5: Тесты зелёные; зафиксировать**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/components/ui/select-menu.test.tsx src/components/ui/time-picker.test.tsx`
Expected: PASS (6 тестов). Commit:
`git add apps/web/src/components/ui/select-menu.* apps/web/src/components/ui/time-picker.* && git commit -m "feat(web): add reusable SelectMenu and TimePicker UI-kit primitives (T-040)"`

---

### Task 2: Доменная модель V3, payload-builders, screens/router (unit test-first)

**Files:**

- Create: `apps/web/src/designs/signal-lab/settings/settings-model.ts`, `settings-model.test.ts`
- Create: `apps/web/src/designs/signal-lab/settings/settings-payloads.ts`, `settings-payloads.test.ts`
- Modify: `apps/web/src/designs/screens.ts`, `apps/web/src/designs/screens.test.ts`, `apps/web/src/app/router.tsx`
- Modify (при необходимости): `eslint.config.mjs` (`FILE_SIZE_BASELINE` router)

**Interfaces (Produces):**

- `SettingsV3SectionId = 'general' | 'interface' | 'tasks' | 'notes' | 'trading' | 'finance' | 'notifications' | 'ai' | 'data' | 'access'`
- `SettingsV3GroupId = 'time' | 'purchase' | 'look' | 'tone' | 'behavior' | 'poll' | 'chain' | 'deadlines' | 'notes-store' | 'swap' | 'market' | 'tokens' | 'robot' | 'capital' | 'rates' | 'inapp' | 'viber' | 'ai-model' | 'ai-params' | 'ai-audio' | 'export' | 'import' | 'password' | 'lock' | 'sessions'`
- `SettingsV3Section = { id: SettingsV3SectionId; label: string; short: string; description: string; icon: SettingsV3IconName; path: string; screenId: DesignScreenId; groups: readonly SettingsV3Group[] }`
- `SettingsV3Group = { id: SettingsV3GroupId; title: string; hint: string; icon: SettingsV3IconName; tone: 'blue' | 'violet' | 'teal' | 'amber' | 'rose'; layout?: 'accounts' | 'rates' | 'password' | 'sessions' | 'export' | 'import' }`
- `SETTINGS_V3_SECTIONS: readonly SettingsV3Section[]` (порядок: general, interface, tasks, notes, trading, finance, notifications, ai, data, access; 25 групп; метаданные/тексты — из `content-lab/lab-data.js`)
- `resolveSettingsV3Section(screenId: DesignScreenId | null): SettingsV3SectionId | null`
- `settingsV3LegacyRedirect(screenId: DesignScreenId | null): { to: '/settings/trading' | '/settings/notifications' | '/settings/data'; group?: SettingsV3GroupId } | null`
- `groupBelongsToSection(groupId: string, section: SettingsV3SectionId): boolean`
- Черновики/builders (`settings-payloads.ts`):
  - `GeneralDraft { timezone?: string; includeGasInCostBasis?: boolean }`
  - `InterfacePollDraft { dashboardPollSeconds?: string; portfolioPollSeconds?: string; watchlistPollSeconds?: string; reportsPollSeconds?: string }`
  - `TasksDraft { taskReminderLeadMinutes?: string; taskDefaultDueTime?: string }`
  - `NotesDraft { autosaveIntervalSeconds?: string }`
  - `TradingDraft` — 19 строковых полей: `swapDefaultSlippageBps, swapMaxSlippageBps, swapMaxPriceImpactBps, swapMaxGasUsd, swapQuoteTtlSeconds, marketQuoteIntervalSeconds, marketCoinGeckoIntervalSeconds, marketMinLiquidityUsd, chartDefaultDays, chartHistoryRefreshHours, botTickIntervalSeconds, botQuoteMaxAgeSeconds, botDefaultBudgetUsd, botDefaultMaxPositions, botDefaultPositionSizePct, botDefaultFeeBps, botDefaultSlippageBps, botDefaultDailyLossPct, botDefaultCooldownMinutes`
  - `TokensDraft { buyGroupId?: string; robotGroupId?: string }`
  - `NotificationsDraft { notifyBotStopped?: boolean; notifyPositionsClosed?: boolean; notifyTradesClosed?: boolean; notificationsPollSeconds?: string; viberNotificationsEnabled?: boolean; viberTradeClosedEnabled?: boolean; viberBotStoppedEnabled?: boolean; viberCapitalChangeEnabled?: boolean; viberFrequency?: 'instant' | 'hourly' | 'daily'; viberDigestTime?: string }`
  - `AiDraft { enabled?: boolean; model?: string; reasoning?: 'fast' | 'reasoning'; temperature?: string; maxTokens?: string; fallbackToRaw?: boolean; apiKey?: string; audioMaxMb?: string }`
  - `FinanceDraft { rates?: Partial<Record<'usd' | 'eur' | 'cny', string>>; accounts?: Record<string, { includeInCapital?: boolean; dashboard?: boolean }> }`
  - `buildGeneralPatch(settings: Settings, draft: GeneralDraft): UpdateSettingsRequest | null`
  - `buildInterfacePollPatch(settings: Settings, draft: InterfacePollDraft): UpdateSettingsRequest | null`
  - `buildTasksPatch(settings: Settings, draft: TasksDraft): UpdateSettingsRequest | null`
  - `buildNotesPatch(settings: Settings, draft: NotesDraft): UpdateSettingsRequest | null`
  - `buildTradingSettingsPatch(settings: Settings, draft: TradingDraft): UpdateSettingsRequest | null`
  - `buildTokenSettingsPatch(settings: TokenSettings, draft: TokensDraft): UpdateTokenSettingsRequest | null`
  - `buildNotificationsPatch(settings: Settings, draft: NotificationsDraft): UpdateSettingsRequest | null`
  - `buildAiUpdateRequest(settings: AiSettings, draft: AiDraft): UpdateAiSettingsRequest | null`
  - `parseAudioMaxMb(raw: string): number | null` (целое 1–20, иначе null)
  - `SettingsV3FinanceSave = { rates: Array<{ currency: FinanceFxCurrency; rate: string }>; capital: Array<{ id: string; includeInCapital: boolean }>; dashboardAccountIds: string[] | null }`
  - `buildFinanceSaveRequest(server: { accounts: readonly { id: string; includeInCapital: boolean }[]; dashboardAccountIds: readonly string[]; rates: readonly { currency: FinanceFxCurrency; rate: string }[] }, draft: FinanceDraft): SettingsV3FinanceSave | null`

- [x] **Step 1: Написать падающие unit-тесты модели и payload'ов**

`settings-model.test.ts` (ключевые проверки):

```ts
import { describe, expect, it } from 'vitest';
import {
  SETTINGS_V3_SECTIONS,
  groupBelongsToSection,
  resolveSettingsV3Section,
  settingsV3LegacyRedirect,
} from './settings-model';

describe('settings V3 model', () => {
  it('exposes the ten approved sections in order with canonical paths', () => {
    expect(
      SETTINGS_V3_SECTIONS.map((section) => [section.id, section.label, section.path]),
    ).toEqual([
      ['general', 'Общие', '/settings/general'],
      ['interface', 'Интерфейс', '/settings/interface'],
      ['tasks', 'Задачи', '/settings/tasks'],
      ['notes', 'Заметки', '/settings/notes'],
      ['trading', 'Трейдинг', '/settings/trading'],
      ['finance', 'Финансы', '/settings/finance'],
      ['notifications', 'Оповещения', '/settings/notifications'],
      ['ai', 'ИИ-функции', '/settings/ai'],
      ['data', 'Данные', '/settings/data'],
      ['access', 'Доступ', '/settings/security'],
    ]);
    expect(SETTINGS_V3_SECTIONS.flatMap((section) => section.groups)).toHaveLength(25);
  });

  it('maps canonical screen ids to sections and ignores read-only legacy ids', () => {
    expect(resolveSettingsV3Section('settings.security')).toBe('access');
    expect(resolveSettingsV3Section('settings.notes')).toBe('notes');
    expect(resolveSettingsV3Section('settings.audit')).toBeNull();
  });

  it('redirects only merged editable legacy screens for Signal Lab', () => {
    expect(settingsV3LegacyRedirect('settings.market')).toEqual({
      to: '/settings/trading',
      group: 'market',
    });
    expect(settingsV3LegacyRedirect('settings.tokens')).toEqual({
      to: '/settings/trading',
      group: 'tokens',
    });
    expect(settingsV3LegacyRedirect('settings.bots')).toEqual({
      to: '/settings/trading',
      group: 'robot',
    });
    expect(settingsV3LegacyRedirect('settings.viber')).toEqual({
      to: '/settings/notifications',
      group: 'viber',
    });
    expect(settingsV3LegacyRedirect('settings.export')).toEqual({
      to: '/settings/data',
      group: 'export',
    });
    expect(settingsV3LegacyRedirect('settings.audit')).toBeNull();
  });

  it('checks group ownership for deep links', () => {
    expect(groupBelongsToSection('market', 'trading')).toBe(true);
    expect(groupBelongsToSection('viber', 'notifications')).toBe(true);
    expect(groupBelongsToSection('viber', 'trading')).toBe(false);
  });
});
```

`settings-payloads.test.ts` — фикстуры `Settings`/`TokenSettings`/`AiSettings`/`FinanceFxCurrency`; проверки:

- `buildGeneralPatch` возвращает только изменённые `timezone`/`includeGasInCostBasis`, unchanged → `null`;
- `buildInterfacePollPatch` игнорирует `notificationsPollSeconds` и возвращает `Number` только для 4 poll-полей;
- `buildTasksPatch`/`buildNotesPatch` — частичные payload'ы, числа конвертируются, unchanged → `null`;
- `buildTradingSettingsPatch` — частичный payload (например только `swapMaxGasUsd: '7.50'`);
- `buildTokenSettingsPatch` — `''` → `null` для обеих групп, unchanged → `null`;
- `buildNotificationsPatch` — объединяет boolean/число/частоту/время, unchanged → `null`;
- `buildAiUpdateRequest` — пустой/пробельный `apiKey` не dirty и не отправляется; непустой добавляется с trim;
  temperature/maxTokens → number; unchanged → `null`;
- `parseAudioMaxMb('8') === 8`, `parseAudioMaxMb('0') === null`, `parseAudioMaxMb('21') === null`,
  `parseAudioMaxMb('1.5') === null`;
- `buildFinanceSaveRequest` — считает изменёнными только отличающиеся курсы/счета/dashboard-набор; пустой
  draft → `null`; dashboard `accountIds` — только true-флаги в порядке активных счетов.

- [x] **Step 2: Убедиться, что тесты падают**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/settings-model.test.ts src/designs/signal-lab/settings/settings-payloads.test.ts`
Expected: FAIL (модули не найдены).

- [x] **Step 3: Реализовать `settings-model.ts` и `settings-payloads.ts`**

Метаданные 10 разделов/25 групп — из `Backups/design-preview/settings-v2/content-lab/lab-data.js`
(id, label/short/desc, icon, group title/hint/tone, layout). `SettingsV3SectionId`/`SettingsV3GroupId` — как
выше. `resolveSettingsV3Section` маппит 10 канонических id; legacy redirects — 5 пар (market/tokens/bots/viber/export).
Секции:

- general: `time` (globe, blue), `purchase` (banknote, teal)
- interface: `look` (palette, violet), `tone` (droplet, rose), `behavior` (activity, teal), `poll` (refresh, blue), `chain` (chain, amber)
- tasks: `deadlines` (tasks, amber)
- notes: `notes-store` (notes, amber)
- trading: `swap` (shield, blue), `market` (market, amber), `tokens` (layers, violet), `robot` (robot, teal)
- finance: `capital` (accounts, blue, layout `accounts`), `rates` (globe, amber, layout `rates`)
- notifications: `inapp` (bell, blue), `viber` (chat, violet)
- ai: `ai-model` (key, violet), `ai-params` (sliders, blue), `ai-audio` (wave, teal)
- data: `export` (download, blue, layout `export`), `import` (upload, teal, layout `import`)
- access: `password` (key, blue, layout `password`), `lock` (lock, amber), `sessions` (laptop, teal, layout `sessions`)

Builders сравнивают значения с серверными (trim для строк; boolean; select/seg; числа — `Number(...)`;
decimal-строки — trim; `viberDigestTime`/`taskDefaultDueTime` — строки). `buildTokenSettingsPatch`: пустая
строка → `null` (как в `TokensSettingsForm`). `buildAiUpdateRequest`: `apiKey` только если `trim().length > 0`;
`temperature`/`maxTokens` — `Number`. `buildFinanceSaveRequest`: rates — сравнение trim с серверным `rate`,
capital — по каждому счёту при отличии `includeInCapital`, dashboard — собрать id счетов, где
`draft.accounts?.[id]?.dashboard ?? server.dashboardSet.has(id)` истинно, сравнить с серверным набором
(по составу); `dashboardAccountIds` = `null`, если не изменился.

- [x] **Step 4: `screens.ts` + `screens.test.ts`**

В `DESIGN_SCREEN_IDS` добавить `'settings.notes'`; в `EXACT_SCREENS` — `'/settings/notes': 'settings.notes'`.
В `screens.test.ts` добавить проверки:

```ts
expect(resolveDesignScreenId('/settings/notes')).toBe('settings.notes');
expect(resolveDesignScreenId('/settings/general')).toBe('settings.general');
expect(resolveDesignScreenId('/settings/security')).toBe('settings.security');
expect(resolveDesignScreenId('/settings/market')).toBe('settings.market');
```

- [x] **Step 5: `router.tsx` — маршрут `/settings/notes` и `validateSearch` для `group`**

Импортировать `Navigate` из `@tanstack/react-router`. Добавить helper и fallback:

```tsx
function SettingsNotesFallback() {
  return <Navigate to="/settings/tasks" replace />;
}

function parseSettingsGroupSearch(search: Record<string, unknown>): { group?: string } {
  return {
    group: typeof search.group === 'string' && search.group.length > 0 ? search.group : undefined,
  };
}
```

Добавить маршрут (рядом с `tasksSettingsRoute`):

```tsx
const settingsNotesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/notes',
  component: SettingsNotesFallback,
});
```

и включить `settingsNotesRoute` в `appLayoutRoute.addChildren([...])`. Добавить
`validateSearch: parseSettingsGroupSearch` в `tradingSettingsRoute`, `notificationsSettingsRoute`,
`dataSettingsRoute`. Существующие Signal-маршруты/компоненты не меняются.

- [x] **Step 6: Проверки и commit**

Run:
`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/settings-model.test.ts src/designs/signal-lab/settings/settings-payloads.test.ts src/designs/screens.test.ts`
Expected: PASS.
Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck` — PASS.
Если `wc -l apps/web/src/app/router.tsx` > 702 — обновить в `eslint.config.mjs` только строку
`['apps/web/src/app/router.tsx', 702, 'T-035']` на фактическое число строк с тикетом `'T-040'` (счётчик
`fileSizeBaseline` остаётся 69). Commit:
`git add apps/web/src/designs/screens.* apps/web/src/app/router.tsx apps/web/src/designs/signal-lab/settings/settings-model.* apps/web/src/designs/signal-lab/settings/settings-payloads.* eslint.config.mjs && git commit -m "feat(web): add Settings V3 model, payload builders and settings.notes route (T-040)"`

---

### Task 3: Core-адаптер данных + V3-оболочка (контекст, шапка, аккордеон, CSS)

**Files:**

- Create: `apps/web/src/features/settings/settings-v3-data.ts`
- Create: `apps/web/src/designs/signal-lab/settings/settings-context.tsx`
- Create: `apps/web/src/designs/signal-lab/settings/settings-ui.tsx`, `settings-ui.test.tsx`
- Create: `apps/web/src/designs/signal-lab/settings/settings-icons.tsx`
- Create: `apps/web/src/designs/signal-lab/settings/settings-screen.tsx`
- Modify: `apps/web/src/designs/signal-lab/index.tsx`
- Modify: `apps/web/src/designs/signal-lab/styles.css` (секция `T-040 Settings V3` в конце)

**Interfaces (Produces):**

- `features/settings/settings-v3-data.ts`:
  - `useSettingsV3WatchlistGroups()`
  - `useSettingsV3Ai(): { settings; save; test; clearKey }` (`save` — `UseMutationResult<AiSettings, Error, UpdateAiSettingsRequest>`; `test` — `UseMutationResult<AiTestResponse, Error, void>`; `clearKey` — `UseMutationResult<AiSettings, Error, void>`)
  - `useSettingsV3Finance(): { rates; accounts; dashboard; save }` (`save`: mutation `SettingsV3FinanceSave` → `void`; auto-refresh stale once)
  - `useSettingsV3ViberTest(): UseMutationResult<ViberTestResponse, Error, void>`
  - `useSettingsV3Export(): UseMutationResult<void, Error, { dataset: 'transactions' | 'positions' | 'trade-groups'; format: 'csv' | 'json' }>`
  - `useSettingsV3Sessions(): { sessions; changePassword; regenerateRecoveryCodes; revokeSession }`
- `settings-context.tsx`:
  - `SettingsV3SaveAction = { dirty: boolean; pending: boolean; saved: boolean; error: string | null; onSave: () => Promise<void> }`
  - `SettingsV3Provider({ children })` — состояние черновиков `Partial<Record<SettingsV3SectionId, Record<string, unknown>>>`,
    `openGroups: ReadonlySet<SettingsV3GroupId>`, `saveAction` snapshot; методы `getDraft(section)`,
    `patchDraft(section, patch)`, `clearDraft(section)`, `hasDrafts`, `toggleGroup(groupId)`,
    `setAllGroupsOpen(groups, open)`, `resetOpenGroups(groups?)`, `registerSaveAction(action | null)`.
  - `useSettingsV3()`, `useSettingsV3SectionDraft<T>(section): { draft: Partial<T>; patch: (patch: Partial<T>) => void; clear: () => void }`,
    `useSettingsV3SaveAction(action: SettingsV3SaveAction): void`.
- `settings-ui.tsx` (без router-хуков, SSR-совместимо):
  - `SettingsV3Header({ title, sections, activeSection, allCollapsed, onToggleAll, onNavigate, saveAction })`
  - `SettingsV3Band({ group, open, onToggle, children })`
  - `SettingsV3Field({ label, help?, children, className? })`
  - `SettingsV3ChoiceGroup<T extends string>({ ariaLabel, value, options, onChange })`
  - `SettingsV3Status` / `SettingsV3Loading` / `SettingsV3Error` (текст + кнопка «Повторить»)
- `settings-screen.tsx`:
  - `SignalLabSettingsScreen({ screenId }: { screenId: DesignScreenId })`
  - `SignalLabSettingsLegacyRedirect({ screenId }: { screenId: DesignScreenId })`
- `designs/signal-lab/index.tsx`:

  ```tsx
  export const design: DesignModule = {
    Shell: SignalLabShell,
    AuthLayout: SignalLabAuthLayout,
    screens: {
      'settings.general': SignalLabSettingsScreen,
      'settings.interface': SignalLabSettingsScreen,
      'settings.tasks': SignalLabSettingsScreen,
      'settings.notes': SignalLabSettingsScreen,
      'settings.trading': SignalLabSettingsScreen,
      'settings.finance': SignalLabSettingsScreen,
      'settings.notifications': SignalLabSettingsScreen,
      'settings.ai': SignalLabSettingsScreen,
      'settings.data': SignalLabSettingsScreen,
      'settings.security': SignalLabSettingsScreen,
      'settings.market': SignalLabSettingsLegacyRedirect,
      'settings.tokens': SignalLabSettingsLegacyRedirect,
      'settings.bots': SignalLabSettingsLegacyRedirect,
      'settings.viber': SignalLabSettingsLegacyRedirect,
      'settings.export': SignalLabSettingsLegacyRedirect,
    },
  };
  ```

- [x] **Step 1: SSR-тесты `settings-ui.test.tsx` (падающие)**

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SETTINGS_V3_SECTIONS } from './settings-model';
import { SettingsV3Band, SettingsV3Header } from './settings-ui';

const saveAction = {
  dirty: true,
  pending: false,
  saved: false,
  error: null,
  onSave: async () => undefined,
};

it('renders the dynamic section title, ten tabs and both header actions', () => {
  const html = renderToStaticMarkup(
    <SettingsV3Header
      title="Трейдинг"
      sections={SETTINGS_V3_SECTIONS}
      activeSection="trading"
      allCollapsed
      onToggleAll={() => undefined}
      onNavigate={() => undefined}
      saveAction={saveAction}
    />,
  );
  expect(html).toContain('>Трейдинг<');
  expect(html).not.toContain('>Настройки<');
  expect(html).toContain('aria-label="Разделы настроек"');
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toContain('href="/settings/trading"');
  expect(html).toContain('Развернуть все');
  expect(html).toContain('Сохранить настройки');
});

it('hides the save action when the section has no server form', () => {
  const html = renderToStaticMarkup(
    <SettingsV3Header
      title="Доступ"
      sections={SETTINGS_V3_SECTIONS}
      activeSection="access"
      allCollapsed
      onToggleAll={() => undefined}
      onNavigate={() => undefined}
      saveAction={null}
    />,
  );
  expect(html).not.toContain('Сохранить настройки');
});

it('renders a collapsed accordion with aria-expanded=false and aria-hidden body', () => {
  const group = SETTINGS_V3_SECTIONS[0]!.groups[0]!;
  const html = renderToStaticMarkup(
    <SettingsV3Band group={group} open={false} onToggle={() => undefined}>
      <span>body</span>
    </SettingsV3Band>,
  );
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('aria-controls="sl-v3-band-body-time"');
  expect(html).not.toContain('role="tablist"');
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/settings-ui.test.tsx`
Expected: FAIL (нет модуля).

- [x] **Step 3: Реализовать `settings-v3-data.ts`**

Хуки поверх существующего `@/lib/api` (через `apiFetch/apiDelete/apiPost` из `@/lib/api`):

- `useSettingsV3WatchlistGroups` — `useQuery({ queryKey: ['watchlist-groups'], queryFn: fetchWatchlistGroups, staleTime: 60_000 })`.
- `useSettingsV3Ai` — query `['ai-settings']` + `useMutation` `save` (`updateAiSettings`, `setQueryData(['ai-settings'], data)`), `test` (`testAiConnection`), `clearKey` (`updateAiSettings({ clearApiKey: true })`, `setQueryData`).
- `useSettingsV3Finance` — query `['finance-fx-rates']`, `['finance-accounts']`, `['finance-dashboard-accounts']`;
  `useRef`-guard авто-refresh при `rates.data?.stale` один раз (POST `refreshFinanceFxRates`, без UI-статуса);
  `save` mutation: loop `updateFinanceFxRate(currency,{rate:rate.trim()})` + `setQueryData`, loop
  `updateFinanceAccount(id,{includeInCapital})`, `updateFinanceDashboardAccounts({accountIds})` + `setQueryData`;
  `onSuccess` — `invalidateQueries` для `finance-fx-rates`, `finance-accounts`, `finance-dashboard-accounts`,
  `finance-summary`.
- `useSettingsV3ViberTest` — `useMutation({ mutationFn: sendViberTest })`.
- `useSettingsV3Export` — `useMutation({ mutationFn: ({dataset,format}) => downloadExport(dataset, format, {}) })`.
- `useSettingsV3Sessions` — query `['sessions']` `apiFetch('/api/v1/auth/sessions', {}, sessionsResponseSchema)`;
  `changePassword` POST `/api/v1/auth/password` + invalidate sessions; `regenerateRecoveryCodes` POST
  `/api/v1/auth/recovery-codes` (`recoveryCodesResponseSchema`); `revokeSession` DELETE `/api/v1/auth/sessions/${id}`
  - invalidate sessions.
- Импортировать типы из `@nexter/contracts` (`AiSettings`, `AiTestResponse`, `UpdateAiSettingsRequest`,
  `FinanceFxCurrency`, `SessionSummary` и т.п.); этот файл — часть core, пакет его импортирует.

- [x] **Step 4: Реализовать `settings-context.tsx`, `settings-icons.tsx`, `settings-ui.tsx`**

`settings-context.tsx`:

- `drafts` state; `patchDraft` merge; `clearDraft` delete section; `hasDrafts` — есть хотя бы один непустой объект.
- save-action без циклов ререндера: хранить актуальный `action` в `useRef`; в state держать только
  snapshot `{ dirty, pending, saved, error }`, обновлять `setSnapshot`, только если поля изменились;
  `saveAction` для контекста = snapshot + `onSave: () => actionRef.current?.onSave()`.
  `useSettingsV3SaveAction(action)` — `useEffect` с зависимостями от полей + `registerSaveAction`; cleanup
  при размонтировании сбрасывает, только если зарегистрированный action принадлежит этому разделу (или
  просто `registerSaveAction(null)` — секции не рендерятся одновременно).
- `openGroups` — `Set<SettingsV3GroupId>`; `toggleGroup`, `setAllGroupsOpen`, `resetOpenGroups(initial?)`.

`settings-ui.tsx`:

- `SettingsV3Header` разметка: `<header className="sl-v3-command">` → `.sl-v3-command-top` (h1 `.sl-v3-title`,
  `.sl-v3-command-slot`: кнопка toggle-all `.sl-v3-toggle-all` `aria-pressed?` нет — просто кнопка с иконкой
  и текстом; если `saveAction` — статус `.sl-v3-save-status` + `<Button variant="primary" className="sl-v3-save-btn" disabled={pending || !dirty} aria-busy={pending}>`), затем
  `<nav className="sl-v3-tabs" aria-label="Разделы настроек">` из 10 `<a className="sl-v3-tab" href={path} aria-current={active ? 'page' : undefined} onClick=...>`:
  иконка `.sl-v3-tab-ico`, `<b>{label}</b>`, `<small>{short}</small>`, `data-section={id}`; активная имеет
  `is-active`; `onNavigate(section.id)` при обычном клике (без meta/ctrl/shift/alt) с `preventDefault` +
  `onNavigate(section.id)` (screen вызовет navigate). Никакого поиска/счётчиков/описаний страницы.
  Кнопка toggle-all: текст `allCollapsed ? 'Развернуть все' : 'Свернуть все'`, иконка layers.
  Save-статус: `error` → `<span role="alert" className="sl-v3-save-error">`; иначе `saved` →
  `<span role="status" aria-live="polite" className="sl-v3-save-ok">Сохранено</span>`; иначе при `!dirty && !pending` →
  `<span className="sl-v3-save-idle">Нет изменений</span>`; при `pending` текст кнопки «Сохраняю…».
- `SettingsV3Band`: `<article className={`sl-v3-band tone-${group.tone}${open ? '' : ' is-collapsed'}`} data-group-id={group.id}>`;
  head `<button type="button" className="sl-v3-band-head" aria-expanded={open} aria-controls={`sl-v3-band-body-${group.id}`} onClick={onToggle}>`
  с `.sl-v3-band-ico` (иконка), `.sl-v3-band-copy` (`<b>{title}</b><small>{hint}</small>`), `.sl-v3-chev` (chevronDown);
  body `<div id=... className="sl-v3-band-body" aria-hidden={!open} inert={!open ? true : undefined}>` →
  `.sl-v3-band-inner` → `.sl-v3-band-content`. В `SettingsV3Band` не должно быть summary-бейджей/разделителя.
- `SettingsV3Field`: `<div className="sl-v3-field"><div className="sl-v3-field-copy"><div className="sl-v3-field-label">{label}</div>{help ? <p className="sl-v3-field-help">{help}</p> : null}</div><div className="sl-v3-field-ctl">{children}</div></div>`.
- `SettingsV3ChoiceGroup`: `<div className="sl-v3-choice-row" role="group" aria-label={ariaLabel}>` кнопки
  `<button type="button" className={active ? 'sl-v3-choice is-active' : 'sl-v3-choice'} aria-pressed={active} aria-label={option.ariaLabel ?? undefined} onClick={() => onChange(option.value)}>` с иконкой/`<b>`/`<small>`.
- `SettingsV3Loading({ label })`, `SettingsV3Error({ message, onRetry })` — нейтральные inline-блоки с
  `role="alert"`/`status`, кнопка «Повторить» (`Button variant="secondary"`).

`settings-icons.tsx`: портировать SVG-пути из `Backups/design-preview/settings-v2/assets/core.js` (ICONS:
sliders, palette, tasks, notes, trading, banknote, bell, ai, download, shield, globe, droplet, activity,
refresh, chain, layers, robot, market, accounts, chat, key, wave, laptop, lock, save, check, chevronDown,
upload, copy, x, zap, shieldCheck, sun, moon, info, cloud/upload); экспортировать `SettingsV3Icon({ name, size })`
с `aria-hidden="true"`, `strokeWidth=1.65`, `currentColor`.

- [x] **Step 5: Реализовать `settings-screen.tsx`**

`SignalLabSettingsScreen`:

- `const section = resolveSettingsV3Section(screenId);` если `null` — `return null`.
- Рендерить `<SettingsV3Provider><SettingsV3Workspace screenId={screenId} /></SettingsV3Provider>`; состояние
  провайдера должно переживать смену `screenId` (провайдер на верхнем уровне одного и того же компонента).
- Внутри workspace: `const navigate = useNavigate(); const search = useSearch({ strict: false }) as { group?: string };`
  эффект на `section.id`: `resetOpenGroups(validGroup ? [validGroup] : [])`, где `validGroup` =
  `typeof search.group === 'string' && groupBelongsToSection(search.group, section.id)`; группы раздела —
  `section.groups`.
- Header props: title=`section.label`, sections, activeSection=`section.id`, allCollapsed = все группы не
  открыты, onToggleAll → `setAllGroupsOpen(groupIds, allCollapsed)`, onNavigate → `navigate({ to: section.path })`.
- Контент: `<div className="sl-v3-bands">` с `SettingsV3Band` на каждую группу; внутри — компонент секции
  (`SECTION_COMPONENTS[section.id]`), который сам рендерит поля активных групп? Решение: секция получает
  `openGroups`/`toggleGroup` из контекста и рендерит `SettingsV3Band` для своих групп. Workspace просто
  рендерит `<SectionComponent />` (каждая секция знает свои группы и поля). Заголовок/аккордеон состояние
  общее в контексте.
- `useBlocker({ withResolver: true, shouldBlockFn: ({ current, next }) => hasDrafts && current.pathname !== next.pathname && !(next.pathname === '/settings' || next.pathname.startsWith('/settings/')), enableBeforeUnload: hasDrafts })`;
  при `blocker.status === 'blocked'` — через `useConfirm` спросить «Уйти без сохранения?» (`variant: 'danger'`,
  `confirmLabel: 'Уйти без сохранения'`, `cancelLabel: 'Остаться'`) и вызвать `blocker.proceed()`/`blocker.reset()`;
  защититься от повторного показа (ref/эффект только на переход `idle → blocked`).
- `SignalLabSettingsLegacyRedirect`: `const target = settingsV3LegacyRedirect(screenId); if (!target) return null; return <Navigate to={target.to} search={target.group ? { group: target.group } : undefined} replace />;`.

- [x] **Step 6: CSS V3 в `designs/signal-lab/styles.css` (в конец файла)**

Добавить секцию `/* T-040 Settings V3 */` со всеми селекторами, начинающимися с `html[data-design='signal-lab']`.
Токены на `html[data-design='signal-lab']` (и `[data-theme='dark']`): `--sl-v3-canvas` (`#e8edf5` / `#080f1b`),
`--sl-v3-surface` (`#ffffff` / `#111b2b`), `--sl-v3-surface-2` (`#f4f7fb` / `#162235`), `--sl-v3-surface-3`
(`#eaf0f7` / `#1b2a40`), `--sl-v3-field` (`#f6f8fc` / `#152033`), `--sl-v3-line` (`#dbe4ef` / `#213049`),
`--sl-v3-line-strong` (`#c5d2e2` / `#334966`), `--sl-v3-ink` (`#0e1626` / `#eef4ff`), `--sl-v3-ink-2`
(`#344054` / `#c3d0e2`), `--sl-v3-muted` (`#5b687c` / `#91a1b8`), `--sl-v3-a: var(--cobalt)`,
`--sl-v3-a-hover: var(--cobalt-deep)`, `--sl-v3-a-ice: var(--ice)`, `--sl-v3-a-soft: var(--cobalt-soft)`,
`--sl-v3-a-text: var(--cobalt)`, `--sl-v3-neg-text`, `--sl-v3-neg-soft` (свет/тьма по прототипу).

- `#main.signal-main:has(> .sl-v3-page)` — `padding: 0; background-color: var(--sl-v3-canvas); background-image: radial-gradient(var(--sl-v3-dot) 1px, transparent 1px); background-size: 18px 18px; background-attachment: local;` где dot light `rgba(14,22,38,.075)`, dark `rgba(255,255,255,.065)`.
- `.sl-v3-page` — padding `16px 24px 22px` (gap 14px), @media `(max-width:1500px)` `14px 20px 20px`, `(max-height:940px)` `12px 20px 20px` gap 10px; flex column.
- `.sl-v3-command` — портировать `.b-command`/`.b-command-top`/`.b-top-tabs`/`.b-top-tab` из `content-lab/lab-shell.css` (фон `#0b1628`, dark `#111e33`, сетка 28px, radius 18, padding 15 18 14; @max-width1500/height940 — 13/16/12 и 11/16/11; title 22/20px 600; slot min-height 40/36; tabs 5 cols, gap 6, padding-top 12/9, border-top rgba .09; tab height 48/40, padding 0 10/9, icon 28/26, иконка 17/15; label 11.5/11px 600; short 9/8.5px; active bg rgba(255,255,255,.05) border rgba(255,255,255,.08) white box-shadow none; hover `.03`; active hover remains `.05`; icon active bg rgba(255,255,255,.08)).
- `.sl-v3-save-btn`, `.sl-v3-toggle-all` — 36px, padding 0 13, gap 6, 13px/600, radius 8, border 1, icon 14;
  save min-width (например 190px) + `justify-content:center`; `transform:none`; transition только цвета/тень;
  focus-visible outline white; toggle-all — тёмная кнопка rgba(255,255,255,.07), border .16; hover .12; active .15.
- `.sl-v3-bands` gap 10; `.sl-v3-band` border 1px `--sl-v3-line`, radius 14, background `--sl-v3-surface` (opaque), overflow hidden, hover border line-strong; tone-классы (blue/violet/teal/amber/rose) с `--tone`/`--tone-soft`/`--tone-border` из `lab-shell.css` (light/dark).
- `.sl-v3-band-head` grid `32px minmax(0,1fr) 20px`, gap 12, height 55, padding 10px 18px, border-bottom 0,
  background linear-gradient по прототипу (collapsed/open), collapsed chevron rotate(-90deg), focus-visible
  outline 2px accent; icon box 32px, radius 9, border tone-border, bg surface, color tone; copy b 15.5/650
  font-display; small 11px muted; chev 20px.
- `.sl-v3-band-body` grid rows transition + opacity/visibility; collapsed `grid-template-rows:0fr; opacity:0; visibility:hidden`; `.sl-v3-band-inner` min-height 0 overflow hidden; `.sl-v3-band-content` padding 10px 18px; content controls hidden when collapsed (visibility hidden).
- `.sl-v3-fields` grid 2 cols gap 0 32px; single-field `.sl-v3-fields--single` — поле занимает первую колонку (тот же grid, без span); `.sl-v3-field` flex space-between gap 14, padding 6px 0, border-top 1px line (первый — без), `--first`/`--last`; copy flex 1; label 12.5/600; help 11px/1.45 muted max-width none; control flex 0 0 314px, justify flex-end, gap 8, height 36.
- Controls in `.sl-v3-page`: `.ui-input` height 36, radius 8, border 1px line, bg field, color ink, font 13px; focus
  border accent, shadow color-mix; `.ui-switch` — reuse существующие signal-lab стили (40×24), не ломать; `.ui-segmented` override under `.sl-v3-page`: height 36, padding 2px 3px, gap 2, radius 8, display inline-flex, flex-wrap nowrap; `.ui-segmented-option`: height 30, min-height 30, padding 0 10, font 12/600, line-height 1, white-space nowrap; `.ui-button` override under `.sl-v3-page`: height 36, padding 0 13, gap 6, radius 8, border 1px line, font 13/600, line-height 1, transition colors, transform none; icon 14px; `.sl-v3-icon-btn` 36×36 padding 0 gap 0; `.sl-v3-btn-danger` border/text `--sl-v3-neg-text`, hover soft; `.sl-v3-save-btn` primary accent; disabled states; `.sl-v3-num-input` width 96px, suffix 26px; `.sl-v3-text-input` width 314px; `.sl-v3-choice-row` gap 8; `.sl-v3-choice` height 36, padding 0 10, gap 7, border 1, radius 8, bg field; active border accent bg a-ice; `.sl-v3-colors`/`.sl-v3-color` 36px, color input 22px, hex 10px; `.sl-v3-account-*` like prototype; `.sl-v3-rate-input` 96px + suffix 26px; `.sl-v3-export-item`/`.sl-v3-session` flat rows with top border; `.sl-v3-password-form`/`.sl-v3-code-grid` flat layout; `.sl-v3-status`/loading/error inline; focus-visible rings; `@media (max-width:1220px)` поля/сетки в 1 колонку; `@media (max-width:760px)` вкладки/шапка без горизонтального overflow (tabs grid 2 колонки или wrap, header top wraps, title ellipsis, field control column auto/max-width 100%, inputs width 100% where needed).
- Учесть, что глобальные правила `signal-lab` для `.ui-input`/`.ui-button` уже имеют `!important`; V3-правила
  должны иметь достаточную специфичность (`html[data-design='signal-lab'] #main .sl-v3-page .ui-button`) и
  `!important` только там, где конкурируют с существующими `!important` (не добавлять лишние).

- [x] **Step 7: `designs/signal-lab/index.tsx` + проверки**

Добавить `screens` map (см. Interfaces). Run:
`npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/settings-ui.test.tsx`
`npx pnpm@10.20.0 --filter @nexter/web typecheck`
`npx pnpm@10.20.0 design:check`
Expected: PASS. Commit:
`git add apps/web/src/features/settings/settings-v3-data.ts apps/web/src/designs/signal-lab/ && git commit -m "feat(web): add Signal Lab Settings V3 shell, context and scoped styles (T-040)"`

---

### Task 4: Секции A — Общие, Интерфейс, Задачи, Заметки

**Files:**

- Create: `apps/web/src/designs/signal-lab/settings/sections/general-section.tsx`, `interface-section.tsx`, `tasks-section.tsx`, `notes-section.tsx`
- Create SSR-тесты `general-section.test.tsx`, `interface-section.test.tsx`, `tasks-section.test.tsx`, `notes-section.test.tsx` (или один `sections-a.test.tsx`)

**Interfaces:**

- Каждая секция экспортирует wrapper `GeneralSection`, `InterfaceSection`, `TasksSection`, `NotesSection` (использует хуки/контекст) и чистый `*View` (для SSR-тестов, props — данные/значения/колбэки).
- Использовать `SettingsV3Band`/`SettingsV3Field`/`SettingsV3ChoiceGroup`, `Input`, `Switch`, `SegmentedControl`, `TimePicker`, `SelectMenu`; кнопки — `Button`.
- Общие: один PATCH `/settings` (`buildGeneralPatch`), `useSettings`/`useUpdateSettings`; группы `time`
  (одно поле timezone в левой колонке; `aria-label="Часовой пояс (IANA)"`, `autoComplete="off"`), `purchase`
  (`Switch` `aria-label="Включать газ в стоимость покупки"`).
- Интерфейс:
  - `look`: `SettingsV3ChoiceGroup` дизайн (`useDesign()` → `manifests`, `designId`, `selectDesign`; кнопки с
    `aria-label="Дизайн Signal"` / `"Дизайн Signal Lab"`, active `aria-pressed`; начертание/иконка по V3) и
    тема (`readTheme`/`writeTheme`; кнопки «Светлая»/«Тёмная» с `aria-label="Тема Светлая"`/`"Тема Тёмная"`).
    Обе — stack-поля в равных колонках (как `v3-stack-grid`: label/help сверху, контрол 36px ниже).
  - `tone`: `Плотность` — `SegmentedControl` (`ariaLabel="Плотность"`, опции из `SIGNAL_DENSITY_OPTIONS`,
    `writeSignalPreference('density')`); `Акцент` — 4 swatch-кнопки (`aria-label="Акцент кобальт"` и т.д.,
    `aria-pressed`, 36px контейнер); `Цвета данных` — draft `accentColors` (из `readAccentColors`), два
    `input[type=color]` с `aria-label="Позитивный цвет"`/`"Негативный цвет"` + icon-only `Button` 36×36
    `aria-label`/`title="Сохранить цвета"` (`writeAccentColors`, saved-статус visually hidden `role=status`)
    и `title="Сбросить"` (`writeAccentColors(DEFAULT_ACCENT_COLORS)`), группа в левой колонке 2-го ряда.
  - `behavior`: 3 `Switch` (тикер `preferences.ticker`, live, reduceMotion) — `writeSignalPreference` сразу.
  - `poll`: 4 поля (dashboard/portfolio/watchlist/reports) — draft `InterfacePollDraft`, `buildInterfacePollPatch`,
    Save в шапке (PATCH `/settings`), help/суффикс `сек`; НЕ показывать `notificationsPollSeconds`.
  - `chain`: одно поле `Активная сеть` слева; `SettingsV3ChoiceGroup` BSC/Ethereum (`useWallet().chain`,
    `selectChain`; `aria-label` — как в прототипе/`ChainToggle`: «Сеть кошелька: BNB Smart Chain»/«Ethereum»?
    использовать `aria-pressed` и видимые `BSC`/`Ethereum` + подписи «Основная сеть»/«Вторая сеть»; для e2e
    предусмотреть доступные имена `BSC`/`Ethereum`).
  - Подписка на изменения localStorage (`subscribeUiPreference`/`subscribeSignalPreferences`) для синхронного
    UI; `resetAppearance` не нужен (в V3 нет кнопки «Сбросить оформление»; см. решение: сброс цветов —
    inline «Сбросить», общий reset — вне V3).
- Задачи: `taskReminderLeadMinutes` (Input `inputMode="numeric"`, suffix `мин`), `taskDefaultDueTime` —
  `TimePicker` (`ariaLabel="Время задачи по умолчанию"`); Save PATCH `/settings` (`buildTasksPatch`); группа
  `deadlines` одна.
- Заметки: `autosaveIntervalSeconds` (Input numeric, suffix `сек`, help «5–60 секунд. Общий для заметок,
  задач и сейфа.» — как в lab-data); Save PATCH `/settings` (`buildNotesPatch`); группа `notes-store`.

- [x] **Step 1: Написать падающие SSR-тесты view-компонентов**

Например `interface-section.test.tsx`: рендер `InterfaceSectionView` с фикстурой: содержит
`aria-label="Дизайн"` (или group), кнопки `Дизайн Signal`/`Дизайн Signal Lab`, `Тема Светлая`/`Тема Тёмная`,
`aria-label="Плотность"`, `aria-label="Акцент кобальт"`, `aria-label="Сохранить цвета"`, `aria-label="Сбросить"`,
`aria-label="Тикер в шапке"`, `aria-label="Автообновление котировок"`, `aria-label="Уменьшить анимации"`,
`aria-label="Интервал дашборда"` … и **не содержит** `Интервал уведомлений`; `GeneralSectionView` — `Часовой
пояс (IANA)`, `Включать газ в стоимость покупки`, отсутствие `Базовая валюта`/`Метод списания`/`Безопасность`;
`TasksSectionView` — `Напоминание заранее`, `Время задачи по умолчанию`, отсутствие `Интервал автосохранения`;
`NotesSectionView` — `Интервал автосохранения`, отсутствие `ИИ для заметок`/`DeepSeek`/ссылок. Run vitest
targeted → FAIL.

- [x] **Step 2: Реализовать секции**

Каждая секция:

- получает `const settingsQuery = useSettings()`; при `isPending` — `SettingsV3Loading`; при `isError` —
  `SettingsV3Error` с `refetch`; при данных — рендерит `SettingsV3Band` для своих групп с `open={openGroups.has(group.id)}`
  и `onToggle={() => toggleGroup(group.id)}` (из `useSettingsV3()`);
- черновик из `useSettingsV3SectionDraft<T>('general' | ...)`, эффективные значения = draft ?? server;
- dirty = builder(...) !== null; локальный `error`/`saved`; `useSettingsV3SaveAction({ dirty, pending, saved, error, onSave })`;
  `onSave`: `const payload = builder(...); if (!payload) return; setError(null); try { await update.mutateAsync(payload); clear(); setSaved(true); } catch (err) { setSaved(false); setError(toRussianError(err, 'Не удалось сохранить настройки')); }`;
  при любом изменении поля `setSaved(false); setError(null); patch(...)`.
- Для «Интерфейса» poll-секция использует тот же `useUpdateSettings`; локальные префы не входят в dirty;
  `useSettingsV3SaveAction` регистрируется в `InterfaceSection` только для poll dirty (или всегда, если
  данные загружены; если settings load error — не регистрировать/disabled).

- [x] **Step 3: Проверки и commit**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/sections/ src/components/ui/select-menu.test.tsx src/components/ui/time-picker.test.tsx`
`npx pnpm@10.20.0 --filter @nexter/web typecheck` → PASS. Commit:
`git add apps/web/src/designs/signal-lab/settings/sections/{general,interface,tasks,notes}-section* && git commit -m "feat(web): add Settings V3 sections general/interface/tasks/notes (T-040)"`

---

### Task 5: Секции B — Трейдинг, Оповещения, ИИ-функции

**Files:**

- Create: `apps/web/src/designs/signal-lab/settings/sections/trading-section.tsx`, `notifications-section.tsx`, `ai-section.tsx`
- Create их SSR-тесты (`sections-b.test.tsx` или по файлу)

**Interfaces:**

- `TradingSection`: 4 бэнда:
  - `swap` — 5 полей (label/help/suffix из `lab-data.js`: `swapDefaultSlippageBps`, `swapMaxSlippageBps`,
    `swapMaxPriceImpactBps`, `swapMaxGasUsd`, `swapQuoteTtlSeconds`; aria-label'ы как в текущей Signal-странице:
    «Slippage по умолчанию», «Максимальный slippage», «Максимальный price impact», «Максимальный gas», «TTL котировки»);
  - `market` — 5 полей: DEX/CoinGecko интервалы (Input numeric), мин. ликвидность (decimal input), «Период графика
    по умолчанию» (`SegmentedControl` опции 30/90/180/365 дней, `ariaLabel="Период графика по умолчанию"`),
    «Обновление истории» (`SelectMenu` 6/12/24/48 часов, `ariaLabel="Обновление истории"`);
  - `tokens` — 2 `SelectMenu`: «Группа для покупки» / «Группа для роботов» (`options = groupSelectOptions(groups)`
    или собственный `[{value:'', label:'По умолчанию (Избранное)'}, ...]`; источник — `useSettingsV3WatchlistGroups()`,
    loading/error с retry); значения из `useTokenSettings()`;
  - `robot` — 9 полей (label/help/suffix из lab-data; aria-label = title).
  - Draft: `TradingDraft` + `TokensDraft` (в одном `useSettingsV3SectionDraft<...>('trading')` под ключами
    `settings` и `tokens`? проще: два отдельных draft-слота в одном разделе через `patchDraft('trading', { ... })`
    с префиксами или один объект `{ settings: TradingDraft; tokens: TokensDraft }`). Зафиксировать:
    `TradingSectionDraft = { settings?: TradingDraft; tokens?: TokensDraft }`; helpers в секции.
  - Dirty = `buildTradingSettingsPatch` или `buildTokenSettingsPatch` не null. Save:
    ```ts
    const settingsPatch = buildTradingSettingsPatch(settingsData, draft.settings ?? {});
    const tokensPatch = buildTokenSettingsPatch(tokenData, draft.tokens ?? {});
    let savedSomething = false;
    const errors: string[] = [];
    try {
      if (settingsPatch) {
        await updateSettings.mutateAsync(settingsPatch);
        savedSomething = true;
      }
    } catch (e) {
      errors.push(toRussianError(e, 'Не удалось сохранить настройки трейдинга'));
    }
    try {
      if (tokensPatch) {
        await updateTokens.mutateAsync(tokensPatch);
        savedSomething = true;
      }
    } catch (e) {
      errors.push(toRussianError(e, 'Не удалось сохранить группы токенов'));
    }
    // очищать только успешно сохранённые части; error = errors.join(' · ') или null; saved = savedSomething && !errors.length
    ```
    `pending` = `updateSettings.isPending || updateTokens.isPending` (или локальный `saving` state на время
    последовательных вызовов, чтобы кнопка disabled на весь save).
- `NotificationsSection`: 2 бэнда:
  - `inapp`: 3 switch (aria-label «Остановка робота», «Закрытие сделок», «Закрытие всех позиций робота») +
    input «Интервал обновления списка» (suffix сек) — `notificationsPollSeconds`.
  - `viber`: 4 switch (aria-label «Отправлять уведомления в Viber» / «Закрытие сделок» / «Остановка робота» /
    «Изменение капитала»), «Частота доставки» — `SegmentedControl` (`instant/hourly/daily` → Сразу/Раз в час/
    Раз в день, `ariaLabel="Частота доставки"`), «Время дайджеста» — `TimePicker` (`ariaLabel="Время дайджеста"`,
    `disabled={frequency !== 'daily'}`) + inline `Button` «Отправить тест» (иконка bell; `useSettingsV3ViberTest()`,
    disabled при pending; результат успеха/ошибки — inline `SettingsV3Status`; не блокируется dirty).
    Подписи help из lab-data; никаких статусов/очереди/доставок/ссылок.
  - Draft `NotificationsDraft`; dirty = `buildNotificationsPatch`; Save PATCH `/settings`; pending from
    `useUpdateSettings`.
- `AiSection`: 3 бэнда:
  - `ai-model`: enabled `Switch` (aria-label «Включить ИИ-модуль»? В V3 lab-data: label «ИИ-модуль»; сохранить
    доступное имя текущей страницы «Включить ИИ-модуль» для совместимости или «ИИ-модуль»? Зафиксировать:
    label «ИИ-модуль», `aria-label="Включить ИИ-модуль"`), API key password input (`aria-label="API-ключ"`,
    placeholder `hasApiKey ? 'Сохранён — введите новый' : 'sk-...'`), «Модель» `SelectMenu` (4 опции,
    `ariaLabel="Модель DeepSeek"`), «Режим» `SegmentedControl` (Быстро/Рассуждения, `ariaLabel="Режим"`),
    inline-действия в строке ключа: «Проверить подключение» (`variant="secondary"`, disabled при `test.isPending || dirty || !data.hasApiKey || !effectiveEnabled`; title-подсказка) и «Удалить ключ» (`variant="secondary"` + `className="sl-v3-btn-danger"`, только если `hasApiKey`, `clearKey.mutateAsync`, сброс apiKey/draft и test-результата, ошибка inline). Результат теста/notice — inline `SettingsV3Status` под секцией (role status/alert).
    Порядок полей в сетке 2+2: enabled, reasoning, model, key+actions (как в `variant-3.js`: f0,f3,f2,f1).
  - `ai-params`: temperature (Input numeric, suffix `0–2`? В lab-data suffix `0–2`; `inputMode="decimal"`),
    maxTokens (suffix `ток.`), fallbackToRaw `Switch` (aria-label «Если ИИ недоступен — сохранить сырой транскрипт»).
  - `ai-audio`: audioMaxMb Input (suffix `МБ`) + inline `Button` «Применить лимит» (disabled при `!audioDirty || apply.isPending`; валидация `parseAudioMaxMb`; ошибка «Лимит аудио должен быть целым числом от 1 до 20 МБ.»; сохранение PATCH `/settings` `{ audioMaxMb }`; `audioDirty` отдельный от AI-формы).
  - Draft `AiDraft`; dirty AI-формы = `buildAiUpdateRequest` (не учитывает audioMaxMb); Save в шапке —
    `save.mutateAsync(request)`, on success `clear()`, очистить `apiKey` в draft, `setSaved(true)`; audio- dirty
    не входит в header Save (у неё своя inline-кнопка, как в save-model).
- Тесты SSR: `TradingSectionView` не содержит `<select`/`type="time"`, содержит `aria-label="Группа для покупки"`,
  `aria-label="Группа для роботов"`, `aria-label="Период графика по умолчанию"`, подписи 5 swap-полей; `NotificationsSectionView`
  содержит `aria-label="Интервал обновления списка"`, `aria-label="Частота доставки"`, `Время дайджеста`,
  `Отправить тест`, не содержит `Очередь доставки`/`Последние доставки`; `AiSectionView` содержит `API-ключ`,
  `Модель DeepSeek`, `Режим`, `Применить лимит`, `Проверить подключение`, `Удалить ключ` (при hasApiKey),
  не содержит `Модуль включён`/`Ключ сохранён` (read-only badges).

- [x] **Step 1: Написать падающие SSR-тесты секций B** (как выше), run vitest → FAIL.
- [x] **Step 2: Реализовать секции** (детали выше; loading/error/retry; draft/pending/saved/error; `useSettingsV3SaveAction`).
- [x] **Step 3: Проверки и commit**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/sections/`
`npx pnpm@10.20.0 --filter @nexter/web typecheck` → PASS. Commit:
`git add apps/web/src/designs/signal-lab/settings/sections/{trading,notifications,ai}-section* && git commit -m "feat(web): add Settings V3 trading/notifications/AI sections (T-040)"`

---

### Task 6: Секции C — Финансы, Данные, Доступ

**Files:**

- Create: `apps/web/src/designs/signal-lab/settings/sections/finance-section.tsx`, `data-section.tsx`, `access-section.tsx`
- Create их SSR-тесты

**Interfaces:**

- `FinanceSection`: `useSettingsV3Finance()` (`rates`, `accounts`, `dashboard`, `save`); 2 бэнда:
  - `capital`: активные счета `(accounts.data?.accounts ?? []).filter(a => !a.archivedAt)`; строки
    `SettingsV3Field` (6 строк при 6 счетах): label = имя счёта (+ icon по kind/валюте), help = `${kindLabel} · ${currency} · ${balance} ${currency}`
    (как текущая страница; можно сохранить), control = группа из двух `Switch` с видимыми подписями «В капитале»/
    «На Dashboard» (`aria-label` как в текущей Signal-странице/прототипе: «Учитывать счёт «<name>» в капитале»/
    «Показывать счёт «<name>» на Dashboard» — зафиксировать именно эти строки; e2e проверяет `getByRole('switch', { name: /Учитывать счёт .* в капитале/ })`).
    Без `<table>`/`role=table`; черновик `FinanceDraft.accounts[id] = { includeInCapital?, dashboard? }`.
  - `rates`: 3 стандартные строки `USD — BYN`, `EUR — BYN`, `CNY — BYN` (источник — `rates.data?.rates` по
    валютам `usd/eur/cny`; если сервер не вернул валюту — строка всё равно рендерится? В прототипе всегда 3
    строки; в API курсы обычно USD/EUR/CNY; зафиксировать: рендерить строки для currencies из
    `['usd','eur','cny']`, значение = draft ?? серверный rate ?? ''; help «Курс для пересчёта; можно изменить
    вручную.»; input `inputMode="decimal"` 96px + суффикс `BYN`; `aria-label="Курс USD к BYN"` и т.д.; без
    бейджей/кнопок/статусов/футера; авто-refresh stale уже в хуке).
  - Dirty = `buildFinanceSaveRequest(server, draft)`; Save в шапке: `save.mutateAsync(request)`, on success
    `clear`, `saved=true`; error text; loading/error states для rates/accounts/dashboard (если любой error —
    `SettingsV3Error` с retry всех).
  - Данные сервера для builder: accounts `{id, includeInCapital}`, dashboard `dashboard.data?.accountIds ?? []`,
    rates `rates.data?.rates ?? []`.
- `DataSection`: no Save action; 2 бэнда:
  - `export`: 3 строки (flat `.sl-v3-export-item`): «Транзакции» / «Позиции» / «Сделки» с описаниями из
    lab-data; кнопки «CSV» и «JSON» (`Button variant="secondary"`, `aria-label`? видимый текст CSV/JSON;
    в рамках строки; disabled при `exportMutation.isPending`); `useSettingsV3Export()`, inline статус
    «Экспорт … скачан.»/ошибка.
  - `import`: строка/действие «Открыть импорт из Notion» — `Button`/ссылка на `/import` (TanStack `Link`
    или `useNavigate`), help из lab-data; без дублирующих карточек/ссылок.
- `AccessSection`: no Save action; 3 бэнда:
  - `password` (layout password): две плоские формы без «Показать форму»:
    - «Смена пароля»: inputs «Текущий пароль» (`type=password`, autoComplete off), «Новый пароль (минимум 12
      символов)» (minLength 12), submit «Изменить пароль» (`Button variant="secondary"`), `useSettingsV3Sessions().changePassword`;
      success «Пароль изменён. Текущая сессия обновлена, остальные устройства отозваны.», error inline; после
      успеха очистить поля.
    - «Резервные коды»: input «Пароль для новых кодов», submit «Сгенерировать новые коды»; после успеха
      показать сетку кодов + подпись «Новые коды восстановления · сохраните их, старые больше не действуют»;
      ошибка inline; коды не показывать после ухода (локальное состояние).
  - `lock`: `autolock` — `SelectMenu` (options `idleLockOptions`, `value=String(idleMinutes)`,
    `ariaLabel="Таймаут автоблокировки"`, disabled `!appLock.hasPin`,
    onChange `writeIdleLockMinutes(Number(value))` сразу); PIN-строка: label «PIN-блокировка», help
    «Быстрая блокировка по Shift+L; PIN-код на устройстве.», inline-кнопки: нет PIN → «Установить код»
    (`variant="primary"`, `appLock.openSetup`); есть PIN → «Изменить код» (`secondary`, `openSetup`),
    «Заблокировать» (`secondary`, `appLock.lock`), «Удалить код» (`secondary` + `sl-v3-btn-danger`,
    `confirm({ title: 'Удалить код блокировки?', ... variant: 'danger' })` → `appLock.removePin()`); без
    read-only бейджа статуса.
  - `sessions`: `useSettingsV3Sessions().sessions`; loading/error; список flat-строк: текущая — бейдж
    «Текущая»/`aria` (сохранить бейдж как в прототипе/текущей странице), остальные — «Отозвать» (`Button secondary`,
    disabled при `revokeSession.isPending`); текст строки как в текущей странице (устройство/userAgent, IP,
    lastSeen, expires); ошибка отзыва inline; пусто — «Сессий нет».
  - `useAppLock`, `useConfirm`, `readIdleLockMinutes`/`writeIdleLockMinutes`/`subscribeUiPreference` — из core.
- SSR-тесты: `FinanceSectionView` — 3 строки курсов `USD — BYN`/`EUR — BYN`/`CNY — BYN`, `aria-label="Курс USD
к BYN"`, отсутствие `fa-table`/`НБРБ`/`вручную`/`Обновить из НБРБ`/`Сохранить курсы`, строки счетов с двумя
  switch (при фикстуре 1–6 счетов); `DataSectionView` — «Открыть импорт из Notion», кнопки CSV/JSON, нет
  вложенных карточек/ссылок «Счета и справочники»; `AccessSectionView` — «Изменить пароль», «Сгенерировать новые
  коды», «Установить код»/«Удалить код» по `hasPin`, сессии, нет «Журнал аудита»/2FA-бейджа/note.

- [x] **Step 1: Написать падающие SSR-тесты секций C** (как выше) → FAIL.
- [x] **Step 2: Реализовать секции** (детали выше; loading/error/retry; save/action states; no save-action для data/access).
- [x] **Step 3: Проверки и commit**

Run: `npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/designs/signal-lab/settings/sections/`
`npx pnpm@10.20.0 --filter @nexter/web typecheck` → PASS. Commit:
`git add apps/web/src/designs/signal-lab/settings/sections/{finance,data,access}-section* && git commit -m "feat(web): add Settings V3 finance/data/access sections (T-040)"`

---

### Task 7: E2E Playwright: V3-сценарии и регрессия Signal (test-first для shell)

**Files:**

- Create: `apps/e2e/tests/settings-v3.spec.ts` (shell, tabs, deep links, accordions, select/time, save/drafts, sections)
- Create: `apps/e2e/tests/settings-v3-fallback.spec.ts` (Signal fallback intact, design switch, legacy/read-only URLs, access/data)
- Обновлять существующие Signal-спеки **не нужно**, если Signal не затронут; если какой-то Signal-спек
  падает из-за общего изменения (например router) — чинить реализацию, а не ожидания.

> Playwright требует собранные `apps/web/dist` и `apps/api/dist`, тестовую БД (`NEXTER_TEST_DB=1`,
> `DATABASE_URL` с `test` в имени, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`), `msedge`/`chromium`; запускать
> на одноразовой БД (как `signal-settings-workspace.spec.ts`). Скриншоты — только в `SIGNAL_SHOTS_DIR`/temp,
> не коммитить.

**Сценарии `settings-v3.spec.ts`:**

1. `Signal Lab Settings V3: command header, ten tabs, collapsed accordions and URL state`
   - setup owner, `page.goto('/settings/interface?nexter-design=signal-lab')`; ждать `html[data-design="signal-lab"]`;
   - `data-page-scope="settings-workspace"`; h1 внутри V3 = «Интерфейс», нет `h1` «Настройки», нет `text=Настройки`
     как заголовка, нет поиска/Ctrl+K (`getByRole('searchbox')` 0, `Ctrl+K` ничего не открывает);
   - 10 вкладок в `nav[aria-label="Разделы настроек"]`, сетка 5 колонок × 2 ряда (вычислить `grid-template-columns`
     и bounding boxes/количество), активная вкладка `Интерфейс`: `background-color: rgba(255, 255, 255, 0.05)`,
     border-color `rgba(255, 255, 255, 0.08)`, цвет текста белый; hover на неактивной → `rgba(255,255,255,0.03)`;
     у активной при hover остаётся `.05`;
   - справа в шапке: `Развернуть все`, `Сохранить настройки`; save bbox до/после hover/focus/active совпадает
     (`Δ <= 0.5px`);
   - все секции свёрнуты: у всех `.sl-v3-band-head` `aria-expanded="false"`, раскрытых тел нет; у collapsed
     нет summary-бейджей/лишних кнопок (в `.sl-v3-band-head` только icon/title/hint/chevron);
   - `Развернуть все` → все `aria-expanded="true"`, кнопка меняет текст на `Свернуть все`; повторный клик —
     всё collapsed; переключение на вкладку `Трейдинг` → все секции свёрнуты снова (сброс);
   - вкладка `Данные`/`Доступ`: кнопки `Сохранить настройки` в шапке нет;
   - переход по вкладке `Общие` обновляет URL `/settings/general` и заголовок h1 «Общие»; reload сохраняет;
     `/settings` → `/settings/interface`;
   - на `/settings/trading?group=market` (goto/reload) открыт только `market` (его head `aria-expanded=true`),
     остальные collapsed; неизвестный group игнорируется (все collapsed);
   - `page.locator('select').count()` и `input[type="time"]` внутри `#main` = 0 на торговле/оповещениях/ИИ.
2. `Signal Lab Settings V3: custom Select and TimePicker keyboard, ARIA and portal behavior`
   - `/settings/notifications?group=viber` (или deep link): открыть `Время дайджеста` — триггер combobox;
     в listbox 48 опций (00:00…23:30), выбранная/активная; `Escape` закрывает и возвращает фокус на триггер;
     повторно открыть, `ArrowDown`, `Enter` выбирает следующий слот; клик вне закрывает; меню в viewport
     (bounding box внутри 1440×900); переключить частоту на «Раз в день» (segmented) — TimePicker enabled;
     проверить light/dark (переключить тему или открыть в dark).
   - `/settings/trading?group=tokens`: `SelectMenu` «Группа для покупки» — combobox/listbox/option,
     `aria-selected`, клавиатура Enter/Space/стрелки/Escape/Tab, клик вне; выбрать значение, затем `Сохранить
настройки` → «Сохранено»; reload → выбранное значение сохранилось (нужны watchlist groups: создать через
     API/фикстуру, как `token-settings.spec.ts`).
3. `Signal Lab Settings V3: save states, drafts and section forms`
   - `/settings/general`: кнопка Save disabled (clean, текст «Нет изменений»/аналогично); изменить timezone →
     Save enabled; перейти на вкладку `Задачи` и вернуться — поле сохраняет черновик, Save enabled; на `Задачи`
     изменить «Напоминание заранее»/время через TimePicker, вернуться и убедиться, что черновик «Задач» тоже
     сохранился; сохранить «Общие» (`PATCH` реальный) → «Сохранено» (role=status), Save снова disabled;
     reload — значение timezone применилось. Проверить ошибку: перехватить `PATCH /api/v1/settings` 500
     (`page.route`) → Save → role=alert с текстом, черновик не потерян; снять route, Save → успех.
     Проверить `useBlocker`: с черновиком уйти на `/dashboard` → диалог подтверждения (остаться/уйти).
   - `/settings/interface`: дизайн-кнопки `Дизайн Signal`/`Дизайн Signal Lab` (2 шт) и тема `Тема Светлая`/`Тёмная`
     переключают мгновенно; плотность segmented; акцент 4 swatch; цвета данных: изменить цвет → «Сохранить
     цвета»/«Сбросить» (icon-only 36×36 с aria-label); тикер/live/уменьшить анимации меняют localStorage;
     изменить poll «Интервал дашборда» → Save enabled, сохранить → значение в API/reload; убедиться, что поля
     «Интервал уведомлений» нет; сеть BSC/Ethereum переключает `wallet` (в localStorage/шапке).
   - `/settings/notes`: только «Интервал автосохранения» (1 поле), сохранить → reload; нет «ИИ для заметок».
   - `/settings/notifications`: inapp переключатель + интервал обновления списка; Viber: 4 switch, частота
     segmented, время дайджеста, «Отправить тест» (inline notice/error); сохранить обе группы одним Save →
     reload проверяет значения; проверить, что дубля poll-интервала нет в «Интерфейсе».
   - `/settings/ai`: ИИ-модуль/модель/режим/temperature/maxTokens/fallback + API-ключ (draft не сохраняется
     в localStorage); Save шлёт PUT; «Проверить подключение» disabled при dirty; после save — активна (при
     hasApiKey/enabled) / ошибка теста показывается inline; «Применить лимит» валидирует 1–20 (например 25 →
     inline ошибка, запрос не ушёл), валидное значение сохраняет отдельно; «Удалить ключ» danger inline.
   - `/settings/finance`: создать/иметь ≥2 финансовых счета (API фикстура); строк 6 или по факту — каждая с
     двумя switch (`Учитывать счёт … в капитале`, `Показывать счёт … на Dashboard`), без `<table>`; переключить
     один капитал и один Dashboard, изменить курс USD → Save активен → сохранить → reload/GET подтверждает
     (includeInCapital, dashboard-accounts, rate); проверить отсутствие кнопок «Обновить из НБРБ»/«Сохранить
     курсы»/бейджей «НБРБ»/«вручную».
   - `/settings/trading`: 4 секции, тексты полей; изменить одно swap-поле и token-группу, Save → оба endpoint
     (или проверить через reload); ошибка одного endpoint (route 500 для `/settings/tokens`) → alert, token
     черновик не потерян, swap сохранился; повторить.
4. `Signal Lab Settings V3: data export and access actions`
   - `/settings/data`: 3 датасета × CSV/JSON (export downloads, как `phase5`), «Открыть импорт из Notion» →
     `/import`; кнопки Save в шапке нет; после экспорта — inline статус.
   - `/settings/security`: формы смены пароля и резервных кодов видны сразу; сменить пароль (реальный API),
     проверить сообщение; PIN: «Установить код» → модалка (`Новый код блокировки`/`Повторите код блокировки` —
     как `auth.spec`), затем «Удалить код» с confirm-диалогом; автоблокировка SelectMenu disabled без PIN и
     активна с PIN; сессии: текущая с бейджем, чужие с «Отозвать» (создать вторую сессию через API/второй
     контекст — или проверить, что список отрисован и кнопка работает на тестовой сессии); нет ссылки «Журнал
     аудита»/2FA-бейджа; кнопки Save в шапке нет.
   - Визуальные/метрические проверки (в этих же тестах или отдельном `test`): раскрыть секцию с 4 полями
     (например `Интерфейс → Обновление данных`): 2 колонки равной ширины (diff ≤1px), поля распределены 2+2;
     single-field (`Заметки`) — левая колонка (центр контрола левее центра контента); padding карточки
     (header/body) 18px по горизонтали, 10px по вертикали (diff 0); collapsed-шапка 55px; кнопки 36px,
     padding-left/right 13px, gap 6px, radius 8px, font 13px/600, icon 14px; segmented 36px/options 30px;
     фон `#main` имеет `radial-gradient` (computed `background-image` содержит `radial-gradient`), карточка
     `background-color` alpha 1; `body`/`#main` scrollWidth <= clientWidth на 1440×900, 1920×1080 и 390×844.
5. **`settings-v3-fallback.spec.ts`:**
   - Signal fallback: без `signal-lab` (default Signal) `/settings/interface` → старый `h1.display-title`
     «Настройки», `.fa-set-nav` с 21 пунктом, `.sl-v3-page` count 0; `/settings/general` — старый
     `Включать газ в стоимость покупки` + старый SaveBar; `/settings/notes` → редирект на `/settings/tasks`
     (URL `/settings/tasks`, старая страница «Задачи и заметки»); `/settings/market` показывает старую
     страницу «Рынок и графики» без редиректа; `/settings/audit` открывается (не 404); `?nexter-design=signal`
     из V3 возвращает старый экран.
   - Переключение дизайна: на `/settings/interface` (Signal) нажать `Дизайн Signal Lab` → `data-design=signal-lab`,
     `.sl-v3-page` виден, старый `.fa-set-nav` отсутствует; в V3 нажать `Дизайн Signal` → старый фрейм, V3
     отсутствует; reload сохраняет выбор.
   - Legacy-редиректы Signal Lab: `/settings/market` → `/settings/trading` + открыт `market`; `/settings/tokens`
     → `/settings/trading` + `tokens`; `/settings/bots` → `/settings/trading` + `robot`; `/settings/viber` →
     `/settings/notifications` + `viber`; `/settings/export` → `/settings/data` + `export`; read-only
     `/settings/audit`, `/settings/system`, `/settings/data-quality`, `/settings/diagnostics`, `/settings/accounts`,
     `/settings/accounting`, `/settings/strategies` — 200/страница открывается (Signal fallback), не 404;
     `/settings` → `/settings/interface` (V3 «Интерфейс»); `/settings/notes` (Signal Lab) → V3 «Заметки».
   - Прогнать затронутые Signal-спеки без изменений: `signal-settings-workspace.spec.ts`, `themes.spec.ts`,
     `design-platform.spec.ts`, `token-settings.spec.ts`, `manual-flows.spec.ts`, `phase5.spec.ts`,
     `finance.spec.ts`, `dashboard-aquarium.spec.ts`, `owner-batch.spec.ts`, `auth.spec.ts`.

- [x] **Step 1: Написать оба спека (до финальной вычитки UI), прогнать целевые сценарии**

Run (после `npx pnpm@10.20.0 --filter @nexter/web build && npx pnpm@10.20.0 --filter @nexter/api build`,
на одноразовой тестовой БД):
`npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/settings-v3.spec.ts tests/settings-v3-fallback.spec.ts`
Expected: новые V3-сценарии изначально могут падать на незавершённых деталях — исправить реализацию, не тесты
(осознанные уточнения селекторов допустимы только при сохранении покрытия). Signal-сценарии обязаны быть PASS.

- [x] **Step 2: Прогнать затронутые Signal-спеки**

Run:
`npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test tests/signal-settings-workspace.spec.ts tests/themes.spec.ts tests/design-platform.spec.ts tests/token-settings.spec.ts tests/manual-flows.spec.ts tests/phase5.spec.ts tests/finance.spec.ts tests/dashboard-aquarium.spec.ts tests/owner-batch.spec.ts tests/auth.spec.ts`
Expected: PASS (если `signal-settings-workspace` флейкает в общем прогоне — перезапустить отдельно и
зафиксировать в handoff; не ослаблять).

- [x] **Step 3: Commit**

`git add apps/e2e/tests/settings-v3.spec.ts apps/e2e/tests/settings-v3-fallback.spec.ts && git commit -m "test(e2e): cover Signal Lab Settings V3 and Signal fallback (T-040)"`

---

### Task 8: Финальные гейты, визуальный QA, документация, handoff и релизная передача

**Files:**

- Modify (docs, после зелёных гейтов): `docs/state/CURRENT.md`, `apps/web/AGENTS.md`,
  `docs/reference/ARCHITECTURE.md` (если меняются scope/baseline/IA-описание), `docs/journal/2026-12.md`,
  `docs/state/tasks/T-040-settings-v3-integration.md`, `docs/state/BOARD.md`,
  `apps/web/src/designs/signal-lab/README.md`, статусы spec/plan (после `done` — перенос в `docs/archive/work/`).
- Create: `docs/state/handoffs/2026-12-30-T-040.md` (executor), `docs/state/handoffs/2026-12-30-T-040-review.md` (QA).

- [x] **Step 1: Полные гейты (frontend)**

Run:

```bash
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 design:check
```

Expected: PASS; зафиксировать фактические числа (web unit files/tests, lint 0 errors/0 warnings, boundaries
selftest 20/20, baseline `90/14/1/69` [или router max-lines обновлён, count 69], signal-only guard N файлов,
design:check 2 дизайна). Если `format:check` ругается — `npx pnpm@10.20.0 exec prettier --write <изменённые файлы>`
и повторить.

- [x] **Step 2: Визуальный QA (1920×1080 и 1440×900, light/dark, Signal Lab + Signal)**

Проверить V3 против `Backups/design-preview/settings-v2/content-lab/shots/` и README:

- шапка: динамический заголовок 22/20px, 10 вкладок 5×2, active `.05`, hover `.03`, контрасты, правые кнопки;
- аккордеоны: collapsed по умолчанию, сброс при смене раздела, шапка 55px, padding 18/18 и 10/10, отсутствие
  разделителя/чипов/бейджей; раскрытые «Интерфейс», «Трейдинг», «Доступ» — скролл как в README;
- фон: точки 18px light/dark, карточки непрозрачные; однополевые секции в левой колонке; 4 поля 2+2;
  кнопки/segmented/SelectMenu/TimePicker (открытые меню light/dark), «Цвета данных» icon-only 36×36,
  «Капитал и Dashboard» 6 строк, «Курсы» 3 строки, «Заметки» без ссылок, «Данные»/«Доступ» плоские;
- help-тексты: нет однословных сирот/текстов >3 строк на 1440/1920 (проверить ключевые: accent, PIN, chart-days,
  ai-fallback, ai-key);
- Signal (light/dark, 1440): старые настройки выглядят как раньше, V3 не появляется; переключение дизайна
  работает; ошибок консоли/сети нет. Результаты — в handoff (скриншоты не коммитить; можно приложить пути в
  temp/`SIGNAL_SHOTS_DIR`).

- [x] **Step 3: Независимое QA-ревью (`qa-reviewer`)**

QA проходит по AC1–AC11 спецификации: читает diff, проверяет отсутствие изменений Signal-файлов
(`git diff --stat` — только разрешённые пути), прогоняет unit/typecheck/lint/build/format/docs и целевые
Playwright-спеки на отдельной одноразовой БД; пишет `docs/state/handoffs/2026-12-30-T-040-review.md`
(PASS/замечания, максимум 2 круга правок). QA не ослабляет тесты ради зелёного.

- [x] **Step 4: Документация (`docs-curator` после QA PASS)**

- `docs/state/CURRENT.md`: §3 — Signal Lab Settings V3 (10 разделов, маршруты, legacy-редиректы signal-lab,
  read-only legacy URL, page scope не менялся), §5 — тесты/дизайн (design:check, V3 e2e, baseline router при
  изменении), без хронологии деплоев; убрать/перенести устаревшие факты о Signal Lab-настройках.
- `apps/web/AGENTS.md`: карта (`components/ui/select-menu.tsx`, `time-picker.tsx`,
  `features/settings/settings-v3-data.ts`, `designs/signal-lab/settings/*`), раздел про Signal Lab Settings V3,
  маршруты/легаси, тесты.
- `docs/reference/ARCHITECTURE.md`: дизайн-платформа/scope/IA при необходимости (settings.notes, V3 screens
  override, число экранов 49→50), baseline router если менялся.
- `apps/web/src/designs/signal-lab/README.md`: V3-настройки, где код/стили, как откатить (Signal / удалить
  screens override / `?nexter-design=signal`).
- `docs/journal/2026-12.md`: запись T-040 (что сделано, проверки, ссылки на spec/plan/handoff).
- Обновить статус spec/plan (`in_progress`/`done`), карточку T-040, BOARD; после `done` Lead — перенос
  spec/plan в `docs/archive/work/{specs,plans}/` с баннером `HISTORICAL, NOT CURRENT`; `docs:index`.
- Run: `npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check` → PASS.

- [x] **Step 5: Handoff исполнителя + сообщение Lead**

Создать `docs/state/handoffs/2026-12-30-T-040.md` по шаблону `agents/templates/handoff.md`: изменённые файлы,
фактические команды/результаты, решения/риски, обновлённые документы, следующий шаг (QA → docs-curator →
platform-security deploy). Обновить карточку/BOARD; отправить Lead `[T-040][DONE]`.

- [x] **Step 6: Production deploy (НЕ исполнитель; после QA PASS + docs + одобрения владельца)**

`platform-security`/Lead: свежий encrypted backup (`Backups/prod/...`, round-trip verify, plaintext удалить,
orphan SSH-туннель закрыть), зафиксировать rollback target (предыдущий deployment/образ), merge/push `main`,
deploy, pre-deploy migrate (новых миграций нет), smoke: `/health` 200, `/ready` 200, `/login` 200, ассеты
(хеши main JS/CSS + lazy signal-lab CSS), `/theme.js` без изменений, V3-ассеты в main/lazy bundle, deep links
10 разделов + legacy, `/settings` → `/settings/interface`, `?nexter-design=signal-lab|signal` / invalid
fallback, неавторизованные API 401; запись релиза в `CURRENT.md`/журнал; статус `done` ставит Lead.

_Выполнено 2026-12-30: deployment `3ad5c286-9a74-4ef5-83f2-796a958525c5` (`SUCCESS`, commit `532dcad`), backup
`nexter-2026-12-30T07-40-27-719Z.dump.enc` (round-trip + `--list` OK), rollback target `663b7f2f…` (T-039, `REMOVED`),
smoke PASS (ассеты/хеши, 23 deep links, 401, Playwright read-only); детали — spec «Релиз»._

---

## Self-review checklist (для исполнителя перед сдачей)

- [x] AC1–AC10 из spec закрыты и подтверждены QA; AC11 — документация обновлена, production deploy выполнен (`3ad5c286…`/`532dcad`, SUCCESS).
- [x] `git diff --stat`: нет изменений в `apps/api/**`, `packages/**`, `designs/signal/**`, `signal*.css`,
      `public/theme.js`, старых `features/settings/*-page.tsx`/`signal-settings-frame.tsx`.
- [x] `design:check` PASS; все новые селекторы в `designs/signal-lab/styles.css` начинаются с
      `html[data-design='signal-lab']`; в `designs/signal-lab/settings/**` нет импортов `@/lib/api`/`fetch`.
- [x] В V3 нет `<select>`/`input[type=time]`, `role=table` в капитале, `fa-link-card`/read-only блоков,
      дублей полей, кросс-ссылок; Save только в шапке; на «Данных»/«Доступе» Save отсутствует.
- [x] Черновики переживают переключение разделов; уход из настроек с черновиком предупреждает; ошибка
      сохранения не теряет черновик; повторный Save работает.
- [x] Signal-спеки проходят без правок ожиданий; новые e2e-спеки <600 строк; `FILE_SIZE_BASELINE` count 69
      (при обновлении router — только max-lines значение, ticket T-040).
- [x] `docs:index && docs:check && team:check`, `format:check`, `lint`, `typecheck`, `test`, `build` PASS;
      handoff, карточка, BOARD, журнал, CURRENT/AGENTS обновлены; push/deploy — только Lead/platform-security.
