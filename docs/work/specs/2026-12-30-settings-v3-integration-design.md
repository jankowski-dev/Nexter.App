---
id: settings-v3-integration-2026-12-30
type: spec
title: 'Settings V3 «Слои» + Concept B header в Signal Lab'
status: deployed
date: 2026-12-30
owner: analyst-architect
adr: [0117]
plan: docs/work/plans/2026-12-30-settings-v3-integration.md
deployed: '2026-12-30: commit 532dcad, deployment 3ad5c286-9a74-4ef5-83f2-796a958525c5 @ 532dcadf6cd64413e3de00d17b7b500c04ebf518, image sha256:c3aa3157377f99fb58f633e3e644a732da4fbc71da95db5464c3a00e45e386bf, bundle index-K4xstIac.js + index-CRUF1Z6Y.css + signal-lab index-CqxDPvdj.css + index-DCA-gaMa.js, no migration'
supersedes: []
supersededBy: []
tags: [frontend, settings, design-platform, signal-lab, ia, ui-kit]
---

# Settings V3 «Слои» + Concept B header — design (T-040)

> Владелец утвердил финальный визуальный референс **V3 «Слои»** и тёмную командную шапку **Concept B**
> (2026-12-30) и дал задание на интеграцию в продакшн. Источник истины по визуалу и копирайту:
> `Backups/design-preview/settings-v2/content-lab/README.md`, `variant-3.html/css/js`, `lab-select.*`,
> `lab-time.*`, `lab-core.js`, `lab-data.js` (песочница `Backups/` gitignored, не коммитить).
> Карточка: `docs/state/tasks/T-040-settings-v3-integration.md`; план: `docs/work/plans/2026-12-30-settings-v3-integration.md`.
> При расхождении с ранними картами `settings-v2/{ia-map,editable-map,save-model}.md` приоритет у финальных
> утверждённых файлов `content-lab/*` и решений владельца, зафиксированных ниже.
>
> **Статус: `deployed`** (2026-12-30) — реализовано в ветке `feat/T-040-settings-v3` (10 коммитов + docs `532dcad`),
> QA PASS AC1–AC10, 3 Low исправлены в `7cc3a10`; production deploy выполнен 2026-12-30: deployment
> `3ad5c286-9a74-4ef5-83f2-796a958525c5` (`SUCCESS`, commit `532dcad`), backup/rollback/smoke PASS; T-040 `done`.
> Детали — [QA и реализация](#qa-и-реализация-2026-12-30-deployed) и [Релиз](#релиз-production-deploy-2026-12-30).

## Intent

Текущие «Настройки» — 21 страница в общем Signal-фрейме (`SignalSettingsFrame`): 12 редактируемых и 9
read-only/хаб/действия, дубли полей (`notificationsPollSeconds`, `robotGroupId`), нативные `<select>`/`input[type=time]`,
разные модели сохранения (SaveBar, отдельные кнопки, мгновенные переключатели) и визуально перегруженные
read-only блоки. Владелец хочет получить в **Signal Lab** единый рабочий экран настроек V3:

- тёмная командная шапка Concept B: динамический заголовок активного раздела, 10 вкладок 5×2, только
  «Свернуть все / Развернуть все» и primary «Сохранить настройки»; без поиска/Ctrl+K, статистики и «Настройки»;
- контент сразу с секций-аккордеонов (по умолчанию свёрнуты), только редактируемые поля и действия;
- единые контролы UI kit: кнопки, segmented, кастомные Select и TimePicker без нативных OS-меню;
- **Signal остаётся нетронутым default/fallback** (как T-037/T-038): все изменения — в пакете `signal-lab`
  и под `html[data-design='signal-lab']`.

## Goals

- Интегрировать V3 в `apps/web/src/designs/signal-lab/` через контракт дизайн-пакетов ADR 0117
  (`design.screens` override настроечных экранов); Signal-модуль не получает screens-override и рендерит
  прежние Signal-страницы/фрейм без изменений.
- Реализовать 10 разделов V3: **Общие, Интерфейс, Задачи, Заметки, Трейдинг, Финансы, Оповещения,
  ИИ-функции, Данные, Доступ** — с маршрутами, аккордеонами, полями и сохранением по таблицам ниже.
- Ввести переиспользуемые UI-kit примитивы `SelectMenu` (combobox + портал-listbox) и `TimePicker`
  (триггер 36px + портал-listbox 48 слотов 00:00–23:30) в `apps/web/src/components/ui/*`.
- Сохранить функциональность и доступ: ничего не потерять из редактируемых настроек и действий;
  read-only страницы остаются доступными по существующим URL (не входят в V3-навигацию).
- Сохранить черновики при переключении разделов, показывать dirty/pending/success/error, не дублировать поля.
- Покрыть unit/component/Playwright-тестами, `design:check`, lint/typecheck/build/format/docs; выполнить
  визуальный QA на 1920/1440 light/dark для Signal Lab и регрессию Signal.
- После QA PASS → docs-curator → platform-security deploy в production (свежий encrypted backup, rollback,
  smoke) — отдельным шагом Lead/platform-security, не frontend-исполнителем.

## Non-goals

- Изменения API, `/api/v1/*`, Zod-контрактов `@nexter/contracts`, схемы БД, миграций, прав/аудита — нет.
- Изменения Signal: `designs/signal/**`, общие `signal*.css`, старые Signal-страницы/фрейм настроек и их
  визуал/поведение — не трогать. Signal-навигация (9/8 пунктов), page scope (`settings-workspace` уже
  покрывает `/settings*`) и `public/theme.js` не меняются.
- Новый пункт первичной навигации `System` или перенос read-only страниц в новый `/system`-хаб — не делаем
  (нет одобрения владельца; отдельная возможная задача).
- Мобильный редизайн/новый мобильный шелл; достаточно отсутствия горизонтального переполнения и
  адаптивного схлопывания сетки (прототип desktop-first).
- Поиск/Ctrl+K, статистика секций, «живой экран», промо-ссылки, кросс-ссылки на другие разделы настроек,
  read-only таблицы/бейджи/карточки внутри V3 — запрещены референсом.
- Удаление старых Signal-страниц/маршрутов или их переписывание; редизайн разделов Trading/Finance/Tasks вне
  Settings; изменение прототипов V1/V2/V4.

## Anti-goals

- Не использовать `useDesign()`/`if (design === ...)` внутри `features/*` и не дублировать маршруты
  условными страницами — только `DesignModule.screens` через `DesignScreen`.
- Не менять `signal*.css`, `designs/signal/**`, `theme.js` и общие стили Signal; все новые стили V3 —
  только в пакете `signal-lab` и с селекторами, начинающимися с `html[data-design='signal-lab']`.
- Не оставлять нативные `<select>` и `<input type="time">` в V3 и не открывать OS-меню.
- Не показывать в V3 read-only блоки/таблицы/бейджи, вложенные карточки и промо/кросс-ссылки; не дублировать
  поля (`notificationsPollSeconds`, `robotGroupId`, `autosaveIntervalSeconds`); не выносить primary-save в контент.
- Не ослаблять acceptance-тесты, не удалять старые Signal-проверки, не добавлять новые lint-исключения
  (кроме минимального обновления `FILE_SIZE_BASELINE` для `app/router.tsx`, если он вырастет).
- Не коммитить `Backups/design-preview/**`, скриншоты QA, секреты и production-доступ.

## Constraints

- Только фронтенд: `apps/web/**`, `apps/e2e/**`, `eslint.config.mjs` (только запись baseline для `router.tsx`
  при необходимости), `scripts/lint/boundaries-selftest.mjs` — только если меняются замороженные счётчики
  (не планируется), документация по `docs/DOCS_SYSTEM.md`.
- UI-копия — русская; идентификаторы/комментарии — английские. Избегать запрещённых `signal-only-guard`
  слов (в т.ч. `studio`, `ui2`, `data-ui`) в коде/тестах.
- Деньги/курсы — decimal-строки (как в существующих API-вызовах); без JS-float для денежных расчётов.
- `SelectMenu`/`TimePicker` — общие примитивы `components/ui/*`; их CSS не должен менять существующие
  `.ui-select`/`.ui-input`/Signal-стили (только новые классы `.nx-select-menu*`, `.nx-time-picker*`).
- V3 CSS — только scoped `html[data-design='signal-lab']`; `pnpm design:check` обязан проходить.
- Обязательные проверки: `format:check`, `lint` (eslint + boundaries selftest 20/20 + signal-only guard +
  design:check), `typecheck` web/e2e, `test` web, `build` web, `docs:index && docs:check && team:check`,
  целевые Playwright-спеки + новый V3-спек на одноразовой тестовой БД.
- Файлы >600 строк запрещены (warning `max-lines`); новые файлы держать <600 строк, при необходимости делить.

## Ключевые решения

### 1. Где живёт V3 (только Signal Lab)

- **Контракт:** `apps/web/src/designs/contract.ts` уже поддерживает `DesignModule.screens` и
  `DesignScreen` (`DesignsProvider` → `design.module.screens[screenId]`, иначе Signal-fallback `<Outlet/>`).
- **Решение:** `apps/web/src/designs/signal-lab/index.tsx` экспортирует `screens`:
  - 10 канонических id настроек → одна и та же функция `SignalLabSettingsScreen` (важно: один и тот же
    component type для всех разделов, чтобы React сохранял состояние/черновики при переходе между
    `/settings/*` внутри Signal Lab);
  - 5 merged legacy id (`settings.market`, `settings.tokens`, `settings.bots`, `settings.viber`,
    `settings.export`) → `SignalLabSettingsLegacyRedirect` (клиентский редирект `Navigate` на канонический
    путь + `?group=`).
- **Код V3:** `apps/web/src/designs/signal-lab/settings/*` (презентация, состояние, секции) + CSS в конце
  `apps/web/src/designs/signal-lab/styles.css` (единый файл, проверяется `design:check`).
- **Данные:** пакет не импортирует `@/lib/api` и не вызывает `fetch` (ADR 0117). Общие хуки настроек —
  `@/features/settings/use-settings` (`useSettings`, `useUpdateSettings`, `useTokenSettings`,
  `useUpdateTokenSettings`); для финансов/AI/Viber/экспорта/сессий/групп токенов добавляется core-адаптер
  `apps/web/src/features/settings/settings-v3-data.ts` (хуки/мутации поверх существующих `@/lib/api`).
  Core остаётся без проверок дизайна; `features/settings` не импортирует `designs/*`.
- **Signal:** `designs/signal/index.tsx` не меняется (нет `screens`); старые Signal-страницы, фрейм, URL и
  визуал не трогаем. `DesignScreen` для signal-lab подменяет рендер только на перечисленных screen id;
  остальные страницы (включая legacy read-only настройки) рендерятся Signal-fallback.

### 2. Маршруты и URL-состояние (решение: path-маршруты, не `?section`)

Канонические пути V3 (совпадают с существующими, где возможно):

| Раздел V3  | Путь                      | Screen id (`screens.ts`) | Примечание                                                             |
| ---------- | ------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| Общие      | `/settings/general`       | `settings.general`       | существует                                                             |
| Интерфейс  | `/settings/interface`     | `settings.interface`     | default для `/settings` (как сейчас)                                   |
| Задачи     | `/settings/tasks`         | `settings.tasks`         | существует; Signal-страница не меняется                                |
| Заметки    | `/settings/notes`         | `settings.notes`         | **новый** путь/id; для Signal — fallback-редирект на `/settings/tasks` |
| Трейдинг   | `/settings/trading`       | `settings.trading`       | `?group=swap\|market\|tokens\|robot`                                   |
| Финансы    | `/settings/finance`       | `settings.finance`       |                                                                        |
| Оповещения | `/settings/notifications` | `settings.notifications` | `?group=inapp\|viber`                                                  |
| ИИ-функции | `/settings/ai`            | `settings.ai`            |                                                                        |
| Данные     | `/settings/data`          | `settings.data`          | `?group=export\|import`                                                |
| Доступ     | `/settings/security`      | `settings.security`      | путь `/settings/security` сохранён; вкладка/заголовок «Доступ»         |

- `/settings` → `/settings/interface` (существующий редирект, оба дизайна) — сохраняем, не меняем дефолт.
- Активный раздел определяется `screenId`/pathname (deep link и reload работают); вкладки — ссылки на
  канонические пути. `?section=` не используется.
- `?group=<group-id>` — необязательный deep link: при загрузке соответствующая секция-аккордеон
  открывается (остальные свёрнуты); при переключении раздела аккордеоны сбрасываются в collapsed, URL
  очищается от `group` переходом на путь раздела. Для `/settings/trading`, `/settings/notifications`,
  `/settings/data` в router добавляется `validateSearch` с `group?: string`.
- **Legacy-пути в Signal Lab** (через `SignalLabSettingsLegacyRedirect`, без изменения Signal-маршрутов):
  - `/settings/market` → `/settings/trading?group=market`
  - `/settings/tokens` → `/settings/trading?group=tokens`
  - `/settings/bots` → `/settings/trading?group=robot`
  - `/settings/viber` → `/settings/notifications?group=viber`
  - `/settings/export` → `/settings/data?group=export`
    Это функциональные deep-link редиректы только для signal-lab (старые закладки/e2e не теряют доступ);
    для Signal эти URL по-прежнему открывают прежние Signal-страницы без редиректов.
- **Read-only legacy-страницы** (`/settings/accounts`, `/settings/accounting`, `/settings/strategies`,
  `/settings/audit`, `/settings/system`, `/settings/data-quality`, `/settings/diagnostics`):
  - **не входят** в 10 разделов V3 и не показываются в V3-навигации/контенте;
  - остаются доступными по существующим URL без редиректов и 404: в Signal — в старой навигации настроек
    как раньше; в Signal Lab — прямым URL (Signal-fallback страница); данные/API не меняются;
  - новые `/system`-хаб и пункт первичной навигации не вводим (нет одобрения владельца, не ломаем
    Signal-навигацию 9/8 и e2e). Если владелец позже захочет видимый хаб — отдельная задача.
- `/settings/notes` для Signal: новый маршрут с fallback-компонентом `<Navigate to="/settings/tasks" replace />`
  (Signal-страница задач не меняется; для Signal Lab `DesignScreen` подменяет экран до рендера fallback).
- `designs/screens.ts`: добавить `'settings.notes'` в `DESIGN_SCREEN_IDS` и `'/settings/notes': 'settings.notes'`
  в `EXACT_SCREENS`; существующие 21 settings-id сохраняются (Signal не ломается). Обновить `screens.test.ts`.

### 3. Маппинг старых страниц/контролов → разделы V3

| Старая страница (Signal)                                                                                                               | V3-раздел / секция-аккордеон                                        | Что переносится                                                                                                                                                | Что убирается из V3                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/settings/general`                                                                                                                    | Общие → «Время и регион» (`time`), «Стоимость покупки» (`purchase`) | timezone, includeGasInCostBasis                                                                                                                                | read-only бейджи USD/FIFO, ссылка на безопасность                                                                                                   |
| `/settings/interface`                                                                                                                  | Интерфейс → `look`, `tone`, `behavior`, `poll`, `chain`             | дизайн, тема, плотность, акцент, цвета данных, тикер, live, Reduce motion, 4 poll-интервала (без notifications), сеть BSC/Ethereum                             | `notificationsPollSeconds` (канон — Оповещения), сводка «Текущая тема…» в подвале (перенести смысл в подписи/состояния)                             |
| `/settings/tasks`                                                                                                                      | Задачи → `deadlines`; Заметки → `notes-store`                       | taskReminderLeadMinutes, taskDefaultDueTime (TimePicker); autosaveIntervalSeconds — только в «Заметках»                                                        | autosave из «Задач», read-only ссылки на другие разделы                                                                                             |
| `/settings/trading`                                                                                                                    | Трейдинг → `swap`                                                   | 5 swap-полей                                                                                                                                                   | read-only «Сети», «Защита исполнения», ссылка на диагностику, note                                                                                  |
| `/settings/market`                                                                                                                     | Трейдинг → `market`                                                 | DEX/CoinGecko интервалы, мин. ликвидность, период графика (segmented), обновление истории (SelectMenu)                                                         | —                                                                                                                                                   |
| `/settings/tokens`                                                                                                                     | Трейдинг → `tokens`                                                 | buyGroupId, robotGroupId (SelectMenu; канон `robotGroupId` только здесь)                                                                                       | —                                                                                                                                                   |
| `/settings/bots`                                                                                                                       | Трейдинг → `robot`                                                  | 9 дефолтов нового робота                                                                                                                                       | карточка «Группа токенов для роботов» (дубль)                                                                                                       |
| `/settings/strategies`                                                                                                                 | вне V3 (legacy `/settings/strategies`)                              | —                                                                                                                                                              | read-only каталог из V3                                                                                                                             |
| `/settings/finance`                                                                                                                    | Финансы → `capital`, `rates`                                        | активные счета × 2 переключателя (`includeInCapital`, показ на Dashboard) строками (без table); курсы USD/EUR/CNY → BYN тремя строками                         | read-only статусы/бейджи «НБРБ/вручную», кнопки «Обновить из НБРБ»/«Вернуть НБРБ»/«Сохранить курсы», note; авто-refresh при stale сохраняется фоном |
| `/settings/notifications`                                                                                                              | Оповещения → `inapp`                                                | 3 in-app switch + notificationsPollSeconds                                                                                                                     | —                                                                                                                                                   |
| `/settings/viber`                                                                                                                      | Оповещения → `viber`                                                | 4 switch, частота (segmented), время дайджеста (TimePicker), inline «Отправить тест»                                                                           | статус/очередь/последние доставки, ссылки «Связанные настройки»                                                                                     |
| `/settings/ai`                                                                                                                         | ИИ-функции → `ai-model`, `ai-params`, `ai-audio`                    | enabled, apiKey, model, reasoning, temperature, maxTokens, fallbackToRaw, audioMaxMb + inline «Применить лимит», inline «Проверить подключение»/«Удалить ключ» | read-only бейджи подключения, «Что будет использовать ИИ», note                                                                                     |
| `/settings/security`                                                                                                                   | Доступ → `password`, `lock`, `sessions`                             | смена пароля, резервные коды (формы сразу, без «Показать форму»), автоблокировка (SelectMenu, disabled без PIN), PIN-действия, список сессий + «Отозвать»      | read-only бейдж 2FA, ссылка «Журнал аудита», note; статус PIN выражается кнопкой/действиями, без отдельного бейджа                                  |
| `/settings/data`, `/settings/export`                                                                                                   | Данные → `export`, `import`                                         | 3 датасета × CSV/JSON (flat rows), ссылка/кнопка «Открыть импорт из Notion» → `/import`                                                                        | хаб-ссылки, дубли, note                                                                                                                             |
| `/settings/accounts`, `/settings/accounting`, `/settings/audit`, `/settings/system`, `/settings/data-quality`, `/settings/diagnostics` | вне V3 (legacy URL)                                                 | —                                                                                                                                                              | read-only таблицы/дашборды/журнал/вкладки из V3                                                                                                     |

`notificationsPollSeconds` — единственное место «Оповещения → В приложении»; `robotGroupId` — единственное
место «Трейдинг → tokens»; `autosaveIntervalSeconds` — единственное место «Заметки → notes-store» (общий для
заметок/задач/сейфа, подпись сохраняем).

### 4. Сохранение (V3)

- Primary-кнопка **«Сохранить настройки»** — только в правом слоте тёмной шапки и только для разделов, у
  которых есть серверная форма: Общие, Интерфейс (только 4 poll-поля), Задачи, Заметки, Трейдинг, Финансы,
  Оповещения, ИИ-функции (AI-форма). Для **Данных** и **Доступа** кнопка не рендерится (слот пуст, только
  «Свернуть все / Развернуть все») — save-model §2/§5.
- Кнопка: `disabled = pending || !dirty`; `pending` — текст «Сохраняю…», `aria-busy="true"`, кнопка не
  размонтируется; `saved` — «Сохранено» (`role="status" aria-live="polite"`), скрывается при новой правке;
  ошибка — `role="alert"` и доступный текст (`toRussianError`); при hover/focus/active геометрия и позиция
  кнопки не меняются (`transform: none`, transition только цвет/тень, `min-width` фиксирует ширину при смене
  текста).
- Dirty считается нормализованным сравнением черновика с серверными данными; пустой `apiKey` не dirty;
  черновики хранятся в состоянии `SignalLabSettingsScreen` (общий store по разделам) и **переживают
  переключение разделов**: при возврате поля показывают черновик, Save активен. При переходе раздела
  аккордеоны сбрасываются в collapsed. Уход из Settings/закрытие вкладки при наличии черновиков
  предупреждает (TanStack Router `useBlocker` + confirm; `enableBeforeUnload`).
- После успешного сохранения черновик раздела очищается; данные обновляются в query cache (как в текущих
  мутациях).
- Матрица:

| Раздел     | Primary в шапке  | Что сохраняет                                                                                                                                                                                   | Мгновенно/локально и inline-действия                                                                                                                                                                                      |
| ---------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Общие      | да               | PATCH `/settings`: `timezone`, `includeGasInCostBasis`                                                                                                                                          | —                                                                                                                                                                                                                         |
| Интерфейс  | да (только poll) | PATCH `/settings`: 4 poll-поля                                                                                                                                                                  | дизайн (`selectDesign`), тема, плотность, акцент, тикер, live, reduce motion — сразу в localStorage; цвета данных — черновик + icon-only «Сохранить цвета»/«Сбросить» (localStorage); сеть — сразу (`wallet.selectChain`) |
| Задачи     | да               | PATCH `/settings`: `taskReminderLeadMinutes`, `taskDefaultDueTime`                                                                                                                              | — (TimePicker)                                                                                                                                                                                                            |
| Заметки    | да               | PATCH `/settings`: `autosaveIntervalSeconds`                                                                                                                                                    | —                                                                                                                                                                                                                         |
| Трейдинг   | да               | PATCH `/settings` (изменённые поля swap/market/robot) + PATCH `/settings/tokens` (если изменены группы); при обоих — оба запроса, ошибка любого показывается, успешный черновик очищается       | — (SelectMenu у tokens/графика/истории)                                                                                                                                                                                   |
| Финансы    | да               | изменённые курсы (PATCH `/finance/rates/:currency` по каждому), `includeInCapital` (PATCH `/finance/accounts/:id`), dashboard (PATCH `/finance/dashboard-accounts`); пустые изменения не шлются | авто-refresh stale-курсов на монтировании (без кнопки/статуса); без сброса к НБРБ                                                                                                                                         |
| Оповещения | да               | PATCH `/settings`: объединённые изменения inapp+viber                                                                                                                                           | «Отправить тест» inline (POST `/settings/viber/test`); не блокируется dirty                                                                                                                                               |
| ИИ-функции | да (AI-форма)    | PUT `/settings/ai`: enabled/model/reasoning/temperature/maxTokens/fallbackToRaw + apiKey (если непустой)                                                                                        | audioMaxMb: отдельный черновик + inline «Применить лимит» (PATCH `/settings`), 1–20 МБ; «Проверить подключение» disabled при dirty/pending/!enabled/!hasApiKey; «Удалить ключ» danger inline                              |
| Данные     | нет              | —                                                                                                                                                                                               | экспорт CSV/JSON (3 датасета) — inline-мутация со статусом; «Открыть импорт из Notion» → `/import`                                                                                                                        |
| Доступ     | нет              | —                                                                                                                                                                                               | смена пароля, резервные коды (формы inline, результат/ошибка inline), автоблокировка (localStorage сразу, disabled без PIN), PIN (установить/изменить/заблокировать/удалить с confirm), отзыв сессии inline               |

- Иконка-кнопки цветов: 36×36, `aria-label`/`title` «Сохранить цвета» и «Сбросить»; сохранение/сброс
  применяются сразу (без Save в шапке).
- Локальные префы «Интерфейса» визуально отделены в секциях «Дизайн и тема» / «Плотность и цвет» /
  «Поведение» (мгновенно) и «Обновление данных» (на сервере по кнопке); в help-текстах указано «на этом
  устройстве» там, где это уже было (цвета данных).

### 5. Визуальные требования V3 (обязательные к приёмке)

- **Шапка Concept B:** слева динамический заголовок активного раздела (22px на 1920×1080, 20px при
  1440×900/высоте ≤940px; без слова «Настройки», без eyebrow/крошек); без поиска/Ctrl+K/статистики;
  справа — вторичная «Свернуть все / Развернуть все» (иконка + текст) и primary «Сохранить настройки»
  (если есть save); 10 вкладок сеткой 5×2: иконка + подпись + короткая подпись, активная — тёмная
  `rgba(255,255,255,.05)`, рамка `rgba(255,255,255,.08)`, белый текст/иконка, `box-shadow:none`, не белая;
  hover неактивной `rgba(255,255,255,.03)`, активная при hover остаётся `.05`; focus ring только
  `:focus-visible` на элементе; фон шапки тёмный с сеткой 28px; контрасты из README V3.
- **Под шапкой нет page-head** (h2/описания) — контент начинается с первой секции; gap шапка→секции 14px
  (10px на 1440/низких окнах).
- **Аккордеоны:** все секции свёрнуты по умолчанию; при смене раздела — сброс в collapsed; шапка секции:
  иконка 32px, заголовок, краткое описание, шеврон 20px, без summary-чипов/бейджей, без разделительной
  линии под шапкой; collapsed-шапка 55px; padding шапки и тела симметричен 18px по горизонтали и 10px по
  вертикали; фон карточки непрозрачный (`surface` alpha 1), рамка 1px, радиус 14px; тело раскрывается
  плавно (grid rows), закрытое — `inert`/`aria-hidden="true"`.
- **Фон:** точечный radial-gradient 18px на `#main` под V3-страницей: light `rgba(14,22,38,.075)`,
  dark `rgba(255,255,255,.065)`; карточки непрозрачные; тёмная шапка сохраняет сетку 28px.
- **Сетка полей:** 2 равные колонки gap 32px; 4 поля → 2+2; нечётные — разница ≤1 (5 → 3+2, 9 → 5+4);
  без span на всю ширину; label/help слева, контрол справа по правому краю колонки; control-колонка 314px,
  gap 14px, высота контролов 36px; однополевые секции — в левой колонке (контрол по правому краю левой
  колонки, правая половина пустая); help без однословных сирот на 1920/1440 (целевые тексты — см.
  README §5a).
- **Кнопки:** единый тип UI kit (`Button`): высота 36px, padding `0 13px`, gap 6px, шрифт 13px/600, line-height
  1, radius 8px, border 1px, иконки 14×14; варианты только цветом: neutral (`secondary`), primary, danger
  (красный текст/рамка/ховер); icon-only 36×36 (padding 0, gap 0) для «Сохранить цвета»/«Сбросить»;
  hover/active/focus не меняют размеры/позицию.
- **Segmented:** контейнер 36px, padding `2px 3px`, gap 2px; опции 30px, padding `0 10px`, шрифт 12px/600,
  без обрезки/переноса; «Период графика», «Плотность», «Частота доставки», «Режим».
- **SelectMenu/TimePicker:** триггер 36px в стиле полей V3; портал в `document.body`, позиционирование с
  учётом viewport (флип вверх), hover/selected/active, галочка выбранного, light/dark; combobox/listbox
  ARIA (`aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `role=option`,
  `aria-selected`); клавиатура Enter/Space/ArrowUp/Down/Home/End/Escape/Tab; клик вне; возврат фокуса;
  TimePicker — слоты каждые 30 минут 00:00–23:30 (если текущее значение не кратно 30 — добавить его),
  скролл к выбранному при открытии.
- **Карточки/секции:** без вложенных карточек/таблиц/read-only бейджей; «Капитал и Dashboard» — 6 строк
  (активные счета) с двумя switch и подписями «В капитале»/«На Dashboard»; «Курсы для пересчёта» — 3 строки
  `USD/EUR/CNY — BYN` с нейтральным help и input 96px + суффикс `BYN`, без кнопок/статусов/футера;
  «Интерфейс» — «Дизайн»/«Тема» компактные карточки-кнопки 36px/r8/1px в равных колонках, «Плотность»/
  «Акцент» выровнены (контейнеры 36px), «Цвета данных» в левой колонке, «Сеть кошелька» BSC/Ethereum в
  левой колонке; «Данные»/«Доступ» — плоские строки без вложенных карточек; «Заметки» — одна секция.
- **Адаптив:** на ≤1220px поля/сетки в одну колонку; на узких экранах вкладки/шапка не вызывают
  горизонтального скролла страницы (проверка 390×844: `scrollWidth <= clientWidth`).

### 6. UI kit примитивы (переиспользуемые)

- `apps/web/src/components/ui/select-menu.tsx` — `SelectMenu`:
  - props: `value: string`, `options: ReadonlyArray<{ value: string; label: string; disabled?: boolean }>`,
    `onChange: (value: string) => void`, `ariaLabel: string`, `disabled?: boolean`, `placeholder?: string`,
    `className?: string`, `id?: string`;
  - кнопка-триггер `role="combobox"`, портал-listbox с опциями `role="option"`, полный keyboard/ARIA,
    клик вне/Escape/Tab, закрытие на scroll/resize, возврат фокуса; SSR-safe (портал только при open);
  - экспортирует чистую `resolveFloatingPosition(...)` для unit-теста флипа/клампа.
- `apps/web/src/components/ui/time-picker.tsx` — `TimePicker`:
  - props: `value: string` (HH:MM), `onChange: (value: string) => void`, `ariaLabel: string`,
    `disabled?: boolean`, `className?: string`;
  - экспортирует `buildTimeSlots(value?: string, stepMinutes?: number): string[]` (48 слотов + текущее
    нестандартное значение);
  - триггер 36px с иконкой часов, значением и шевроном; портал-listbox 48 слотов; клавиатура/ARIA/клик вне/
    Escape/фокус/скролл к выбранному; без `input[type=time]`.
- CSS примитивов — `select-menu.css`, `time-picker.css` рядом, только новые классы `.nx-select-menu*` /
  `.nx-time-picker*`, токены с fallback (`--sl-v3-*` → `--*` → `--nx-*` → hex), не трогать существующие
  `.ui-select`/`.ui-input`/Signal-стили.
- `Button`, `Switch`, `SegmentedControl` — существующие примитивы `components/ui/*`; в V3 используются с
  V3-классами/скоупом для геометрии (36/r8/13/600 и т.д.), без изменения их поведения в Signal.

### 7. Core-адаптер данных

`apps/web/src/features/settings/settings-v3-data.ts` (без JSX/дизайн-условий) экспортирует:

- `useSettingsV3WatchlistGroups()` — query `['watchlist-groups']` (staleTime 60s);
- `useSettingsV3Ai()` → `{ settings, save, test, clearKey }` (query `['ai-settings']`; `save` = PUT AI с
  обновлением кэша; `test` = POST test; `clearKey` = PUT `{clearApiKey:true}`);
- `useSettingsV3Finance()` → `{ rates, accounts, dashboard, save }`: query `['finance-fx-rates']`,
  `['finance-accounts']`, `['finance-dashboard-accounts']`; авто-refresh stale один раз на монтировании;
  `save(request: { rates; capital; dashboardAccountIds: string[] | null })` — последовательно PATCH курсы,
  PATCH счета `includeInCapital`, PATCH dashboard-accounts, инвалидация `finance-fx-rates`,
  `finance-accounts`, `finance-dashboard-accounts`, `finance-summary`;
- `useSettingsV3ViberTest()` — POST `/api/v1/settings/viber/test` (`sendViberTest`);
- `useSettingsV3Export()` — mutation `({ dataset, format }) => downloadExport(dataset, format, {})`
  (`dataset: 'transactions' | 'positions' | 'trade-groups'`, `format: 'csv' | 'json'`);
- `useSettingsV3Sessions()` → `{ sessions, changePassword, regenerateRecoveryCodes, revokeSession }`
  (query `['sessions']`; `changePassword` POST `/auth/password` + invalidate sessions; `regenerateRecoveryCodes`
  POST `/auth/recovery-codes`; `revokeSession` DELETE `/auth/sessions/:id` + invalidate sessions).

Пакет импортирует только эти хуки/мутации и `useSettings`/`useUpdateSettings`/`useTokenSettings`/
`useUpdateTokenSettings` из `use-settings.ts`; никаких `@/lib/api`/`fetch` в `designs/signal-lab/**`.

### 8. Модель и файлы V3

- `designs/signal-lab/settings/settings-model.ts` — типизированные константы: 10 разделов (id, label,
  short, icon, path, screenId), 25 групп (id, title, hint, icon, tone, sectionId, layout для специальных),
  карта legacy-редиректов, чистые функции `resolveSettingsV3Section(screenId)`,
  `settingsV3LegacyRedirect(screenId)`, `groupBelongsToSection(groupId, sectionId)`.
- `designs/signal-lab/settings/settings-payloads.ts` — чистые builders/валидаторы черновиков (без React):
  `GeneralDraft`, `InterfacePollDraft`, `TasksDraft`, `NotesDraft`, `TradingDraft`, `TokensDraft`,
  `NotificationsDraft`, `AiDraft`, `FinanceDraft` и функции `buildGeneralPatch`, `buildInterfacePollPatch`,
  `buildTasksPatch`, `buildNotesPatch`, `buildTradingSettingsPatch`, `buildTokenSettingsPatch`,
  `buildNotificationsPatch`, `buildAiUpdateRequest`, `buildAudioMaxMbUpdate` (возвращает `number | null` или
  ошибку), `buildFinanceSaveRequest`; `null`/пустой результат = нет изменений.
- `designs/signal-lab/settings/settings-context.tsx` — провайдер состояния V3: черновики по разделам
  (`patchDraft`, `getDraft`, `clearDraft`, `hasDrafts`), регистрация save-action активного раздела,
  состояние открытых аккордеонов (сброс при смене раздела, deep-link `group`).
- `designs/signal-lab/settings/settings-ui.tsx` — презентационные `SettingsV3Header` (заголовок, вкладки,
  toggle-all, save-слот), `SettingsV3Band` (accordion), `SettingsV3Field`, `SettingsV3ChoiceGroup`,
  `SettingsV3Status`; без router-хуков, пригодны для SSR-тестов.
- `designs/signal-lab/settings/settings-icons.tsx` — SVG-иконки V3 (порт набора из прототипа: sliders,
  palette, tasks, notes, trading, banknote, bell, ai, download, shield, globe, droplet, activity, refresh,
  chain, layers, robot, market, accounts, chat, key, wave, laptop, lock, save, check, chevronDown, upload,
  copy, x, zap, shieldCheck, sun, moon…).
- `designs/signal-lab/settings/settings-screen.tsx` — `SignalLabSettingsScreen` (+ `SignalLabSettingsLegacyRedirect`);
  рендерит провайдер, шапку, активную секцию; вызывает `useBlocker`/`enableBeforeUnload` при черновиках.
- `designs/signal-lab/settings/sections/*.tsx` — секции по группам (можно объединять малые разделы в один
  файл, но каждый файл <600 строк): `general`, `interface`, `tasks`, `notes`, `trading`, `finance`,
  `notifications`, `ai`, `data`, `access`.
- `designs/signal-lab/styles.css` — в конец файла добавляется секция `T-040 Settings V3` (все селекторы
  начинаются с `html[data-design='signal-lab']`, классы `.sl-v3-*`; токены `--sl-v3-*` на
  `html[data-design='signal-lab']` / `[data-theme='dark']`, включая canvas/dot/surface/line/field/a-*).
- `designs/signal-lab/index.tsx` — `screens` map (10 canonical → `SignalLabSettingsScreen`, 5 legacy →
  `SignalLabSettingsLegacyRedirect`); по-прежнему импортирует `./styles.css` и экспортирует `design`.

## UX / ошибки / пустые состояния

- Загрузка данных раздела: `SignalLoading`-подобная строка/скелетон в контенте («Загружаю…»); ошибка загрузки
  — сообщение с кнопкой «Повторить» (refetch), без пустых форм.
- Ошибка сохранения — `role="alert"` в шапке рядом с кнопкой и/или inline в секции; кнопка остаётся
  активной для повтора; после успеха — «Сохранено» (скрывается при новой правке).
- Пустые состояния: «Счетов нет» в капитале (без таблицы), «Доставок/сессий нет» (сессии — «Сессий нет»),
  сессии: текущая помечается «Текущая», у неё нет «Отозвать»; нет PIN — кнопка «Установить код», есть —
  «Изменить код»/«Заблокировать»/«Удалить код»; автоблокировка disabled без PIN.
- Ошибки валидации AI-аудио (не целое 1–20) и пустые/некорректные поля показываются текстом, запрос не
  отправляется; серверные ошибки (400/500) — через `toRussianError`.
- Переключение раздела при черновике: черновик сохраняется; аккордеоны нового раздела collapsed; возврат
  показывает черновик и активный Save. Уход из настроек/закрытие вкладки — подтверждение/`beforeunload`.
- Проверка «Выйти/Заблокировать»/удаление PIN — существующие confirm-диалоги/локальные действия.
- В Signal Lab при `?group=` неизвестном группе — игнорировать (все свёрнуты), без ошибок.

## API / контракты / модель данных

- API и контракты не меняются: используются существующие `GET/PATCH /api/v1/settings`, `GET/PUT
/api/v1/settings/ai`, `POST /api/v1/settings/ai/test`, `GET/PATCH /api/v1/settings/tokens`,
  `finance/fx-rates` (GET/POST refresh/PATCH per currency), `finance/accounts/:id`,
  `finance/dashboard-accounts`, `POST /api/v1/settings/viber/test`, `GET /api/v1/export/:dataset.:format`,
  `/api/v1/auth/{password,recovery-codes,sessions}` и `GET /api/v1/watchlist/groups`.
- Фронтенд-контракты, фиксируемые спецификацией: `DESIGN_SCREEN_IDS` + `'settings.notes'`; `SelectMenu`/
  `TimePicker` props и экспортируемые helper-функции; `settings-model.ts` типы/константы; типы черновиков и
  builders `settings-payloads.ts`; `settings-v3-data.ts` хуки; V3 CSS классы `.sl-v3-*`.
- `designs/screens.ts` и router: новые screen id/route `/settings/notes`; `validateSearch` `group?` для
  trading/notifications/data; существующие Signal-маршруты/страницы не удаляются.

## Security / audit / rollback

- Security-гейты, auth/app-lock, TOTP, Vault, ledger, аудит не затрагиваются; новых секретов/env нет.
  API-ключ AI остаётся write-only (не логируется, не пишется в черновик дольше текущей формы, поле
  очищается после сохранения); `apiKey` не попадает в localStorage/URL/логи.
- Rollback: изменение чисто фронтенд (без схемы/данных) — переключение на Signal (`?nexter-design=signal`),
  удаление/откат правок пакета `signal-lab`, `git revert`; production-откат — previous deployment/образ.
- Production-деплой: после QA PASS + docs-curator → platform-security с свежим encrypted backup,
  rollback target, smoke; push/deploy делает Lead/platform-security, не исполнитель.

## Acceptance Criteria

- [x] AC1: **Signal не изменён**: `designs/signal/**`, общие `signal*.css`, `public/theme.js`, старые
      Signal-страницы/фрейм настроек и их маршруты не изменены; существующие Signal-спеки
      (`signal-settings-workspace`, `themes`, `design-platform`, `phase5`, `manual-flows`, `token-settings`,
      `finance`, `dashboard-aquarium`, `owner-batch`, `auth`) проходят без ослабления ожиданий; при
      `data-design='signal'` V3 не рендерится.
- [x] AC2: **Только Signal Lab**: `designs/signal-lab/index.tsx` экспортирует `screens` для 10 канонических
      id и 5 legacy-редиректов; при `data-design='signal-lab'` `DesignScreen` рендерит V3 на всех 10 путях;
      live-переключение Signal ↔ Signal Lab в «Интерфейс → Дизайн» переключает старый фрейм ↔ V3 без
      перезагрузки; `design:check` PASS.
- [x] AC3: **Шапка Concept B**: динамический заголовок активного раздела (22px @1920, 20px @1440/низких
      окнах), без «Настройки», поиска/Ctrl+K и статистики; 10 вкладок сеткой 5×2 (иконка+подпись+short),
      активная `rgba(255,255,255,.05)`/border `.08`/белая, не белая, hover `.03`, контрасты ≥ README;
      справа только «Свернуть все / Развернуть все» и primary «Сохранить настройки» (на разделах с save);
      URL-состояние раздела через path; title/tab синхронны при загрузке/reload; `/settings` →
      `/settings/interface`.
- [x] AC4: **Контент V3**: нет заголовка/описания страницы под шапкой; секции-аккордеоны collapsed по
      умолчанию, при смене раздела сбрасываются; шапка секции содержит только иконку, заголовок, краткое
      описание, шеврон, без summary-чипов/бейджей и разделительной линии; padding симметричен 18/18,
      10/10; фон точечный 18px light/dark, карточки непрозрачные; 2 равные колонки gap 32px, 4 поля 2+2,
      нечётные ≤1, single-field в левой колонке, без span; help без однословных сирот на 1920/1440;
      «Капитал и Dashboard» — 6 строк × 2 switch, «Курсы» — 3 строки без бейджей/кнопок; «Заметки» — только
      автосохранение; «Интерфейс» — дизайн/тема в равных колонках 36/r8/1px, плотность/акцент выровнены,
      цвета данных в левой колонке с icon-only кнопками, сеть в левой колонке; в V3 нет таблиц/вложенных
      карточек/промо/кросс-ссылок.
- [x] AC5: **UI kit**: `SelectMenu` и `TimePicker` в `components/ui/*`, переиспользуемые, с unit-тестами;
      в V3 0 нативных `<select>` и `input[type=time]`; порталы, light/dark, ARIA combobox/listbox/option,
      keyboard (Enter/Space/стрелки/Home/End/Escape/Tab), клик вне, возврат фокуса, viewport-флип, слоты
      времени 00:00–23:30; кнопки действий — единая геометрия 36/0 13/6/13px 600/r8/border 1/icon 14,
      варианты neutral/primary/danger, icon-only 36×36; segmented 36px/padding 2 3/gap 2/options 30/padding
      0 10/12px 600; Save не смещается при hover/focus/active.
- [x] AC6: **Только редактируемые и канон полей**: маппинг из таблицы §3 реализован; `notificationsPollSeconds`
      только в «Оповещения → В приложении»; `robotGroupId` только в «Трейдинг → tokens»; `autosaveIntervalSeconds`
      только в «Заметки → notes-store»; дубли-карточки/read-only блоки/ссылки удалены из V3; read-only
      страницы (`accounts`, `accounting`, `strategies`, `audit`, `system`, `data-quality`, `diagnostics`)
      не входят в V3, но доступны по старым URL (без 404); старые Signal-страницы работают как раньше.
- [x] AC7: **Маршруты и deep links**: канонические пути §2 работают; новый `/settings/notes` (Signal
      редиректит на `/settings/tasks`, Signal Lab показывает V3 «Заметки»); `/settings/<market|tokens|bots|viber|export>`
      в Signal Lab редиректят на канонический раздел с `?group=`; `?group=` открывает нужный аккордеон и
      переживает reload; для Signal старые маршруты без редиректов; список read-only URL не удалён.
- [x] AC8: **Сохранение**: матрица §4 реализована; Save в шапке активного раздела с состояниями
      clean/dirty/pending/success/error, доступными `role=status/alert`/`aria-busy`; на «Данных» и «Доступе»
      кнопки Save нет; черновики переживают переключение разделов; уход из настроек/закрытие вкладки с
      черновиками предупреждает; локальные префы/цвета/сеть/интервалы интерфейса работают по §4; ошибки
      показываются текстом и не теряют черновик.
- [x] AC9: **Экраны по разделам**: Общие (2 поля), Интерфейс (design/theme/density/accent/colors/ticker/live/
      motion/4 poll/chain), Задачи (2 поля, TimePicker), Заметки (autosave), Трейдинг (swap 5, market 5 с
      segmented+SelectMenu, tokens 2 SelectMenu, robot 9), Финансы (капитал 6×2 switch, курсы 3 строки),
      Оповещения (inapp 4, viber 6 + inline «Отправить тест», segmented, TimePicker), ИИ (3 аккордеона:
      модель+ключ+действия, параметры, аудио+«Применить лимит»), Данные (3 датасета CSV/JSON + импорт),
      Доступ (пароль, резервные коды, PIN/автоблокировка, сессии) — все контролы/подписи доступны, формы
      работают и сохраняются через существующие API.
- [x] AC10: **Качество/гейты**: `design:check`, `lint` (0 errors/0 warnings; boundaries selftest 20/20;
      baseline counts 90/14/1/69 без новых исключений, кроме допустимого обновления max-lines для
      `app/router.tsx`), signal-only guard PASS, `format:check`, `typecheck` web/e2e, `web test` (новые
      unit/SSR-тесты), `web build`, `docs:index && docs:check && team:check` PASS; новый Playwright-спек
      V3 + затронутые Signal-спеки PASS на одноразовой тестовой БД; визуальный QA 1920×1080 и 1440×900
      light/dark (V3 + Signal), 0 ошибок консоли/сети.
- [x] AC11: **Документация/релиз**: по завершении обновлены `docs/state/CURRENT.md`, `apps/web/AGENTS.md`,
      `docs/reference/ARCHITECTURE.md` (если нужно), `docs/journal/2026-12.md`, spec/plan статусы, handoff,
      BOARD, карточка; push/deploy в production выполнен Lead/platform-security после QA PASS, со свежим
      encrypted backup, rollback target и smoke (не входит в объём frontend-исполнителя).
      _Закрыто 2026-12-30: документация обновлена docs-curator; production deploy `3ad5c286…`/`532dcad` SUCCESS,
      pre-deploy backup/rollback/smoke выполнены (см. «Релиз»)._

## QA и реализация (2026-12-30, deployed)

> Статус: `deployed` — код и проверки в ветке `feat/T-040-settings-v3` (10 коммитов + docs `532dcad`), влито
> fast-forward в `main` и задеплоено 2026-12-30 (`3ad5c286…`/`532dcad`). QA-ревью:
> `docs/state/handoffs/2026-12-30-T-040-review.md` — **PASS** (0 Critical / 0 High; 3 Low non-blocking, все
> исправлены в `7cc3a10`; review-файл — исторический снапшот 9 коммитов до фикса).

### Коммиты

| Коммит    | Содержание                                                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `a47fd27` | UI-kit `SelectMenu` и `TimePicker` (`components/ui/select-menu.*`, `time-picker.*`, тесты)                                                    |
| `6084104` | Модель/поля V3, чистые payload-builders, `settings.notes` в `designs/screens.ts` и router (`702→719`, baseline T-040)                         |
| `e2a1a22` | Signal Lab Settings V3 shell/context/styles (scoped CSS в конце `designs/signal-lab/styles.css`)                                              |
| `3138a42` | Секции general/interface/tasks/notes                                                                                                          |
| `0ed9c2f` | Секции trading/notifications/AI                                                                                                               |
| `84b49f8` | Секции finance/data/access                                                                                                                    |
| `a5ca745` | Полировка: заголовок шапки, форматирование курсов, перенос help                                                                               |
| `53633a2` | E2E: `settings-v3.spec.ts`, `settings-v3-fallback.spec.ts`, `settings-v3-helpers.ts`                                                          |
| `1c5bcb9` | AI API-key placeholder приведён к утверждённому `sk-...`                                                                                      |
| `7cc3a10` | Исправлены 3 Low QA: NBSP в AI help, нормализованные черновики (`settings-drafts.ts`), блокировка выхода на legacy read-only/внешние маршруты |

- Diff: 43 файла, +11342/−1 (`apps/web/**`, `apps/e2e/**`, `eslint.config.mjs` — только max-lines `app/router.tsx` 719,
  T-040); `apps/api/**`, `packages/**`, `designs/signal/**`, `signal*.css`, `public/theme.js`, старые
  `features/settings/*-page.tsx`/`signal-settings-frame.tsx` не изменены.
- Файлы V3: `designs/signal-lab/settings/{settings-model.ts,settings-model-fields.ts,settings-payloads.ts,settings-drafts.ts,settings-context.tsx,settings-ui.tsx,settings-icons.tsx,settings-screen.tsx}`,
  `sections/*` (+ `section-helpers.ts`, `index.tsx`), core-адаптер `features/settings/settings-v3-data.ts`.
- `designs/signal-lab/index.tsx`: 10 канонических `settings.*` → одна функция `SignalLabSettingsScreen`; 5 legacy →
  `SignalLabSettingsLegacyRedirect`. Signal-пакет (`designs/signal/index.tsx`), его страницы/фрейм и `theme.js` не менялись.
- Маршруты: `/settings` → `/settings/interface`; канонические `/settings/{general,interface,tasks,trading,finance,notifications,ai,data,security}`
  и новый `/settings/notes`; legacy `market/tokens/bots/viber/export` в Signal Lab → канон + `?group=`; read-only
  `accounts/accounting/strategies/audit/system/data-quality/diagnostics` доступны по старым URL (Signal-fallback), но не в V3-навигации;
  `/system`-хаба нет.

### Фактические проверки (frontend + QA)

| Проверка                                                                         | Результат                                                                                                                                           |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--filter @nexter/web test`                                                      | PASS — **100 файлов / 476 тестов** (итоговое дерево после `7cc3a10`; на QA-ревью до фикса 99/469)                                                   |
| `--filter @nexter/web typecheck`, `--filter @nexter/e2e typecheck`               | PASS                                                                                                                                                |
| `lint`                                                                           | PASS — eslint 0/0; boundaries selftest 20/20; baseline **90/14/1/69**; signal-only guard **899** файлов (на QA-ревью 897); `design:check` 2 дизайна |
| `--filter @nexter/web build`                                                     | PASS (QA: web + api build PASS)                                                                                                                     |
| `format:check`                                                                   | PASS после prettier по review-файлу и docs (проверено `prettier --check`)                                                                           |
| Playwright V3 (`settings-v3.spec.ts` + `settings-v3-fallback.spec.ts`)           | PASS — **10/10** (итоговое дерево; на QA-ревью до фикса 9/9)                                                                                        |
| Playwright сигнальной регрессии (10 спеков)                                      | PASS — 11/11 (QA)                                                                                                                                   |
| Визуальный/геометрический аудит 1920×1080 / 1440×900, light/dark, collapsed/open | PASS — 10 разделов × 80 состояний; 0 ошибок консоли/сети; 390×844 без горизонтального overflow                                                      |

QA-ревью зафиксировало 9 коммитов/41 файл (+10481/−1); после `7cc3a10` — 10 коммитов/43 файла (+11342/−1).
QA VERDICT PASS (0 Critical / 0 High; 3 Low fixed `7cc3a10`); AC11 закрыт документацией и production deploy.

### Уточнения и отклонения (подтверждены QA)

- **Notes help:** подпись «Интервал автосохранения» — «5–60 секунд. Общий для заметок и задач.» (без упоминания сейфа);
  поле одно, только в «Заметки → notes-store».
- **Save на «Данные»/«Доступ»:** кнопка в шапке не рендерится (слот только «Свернуть/Развернуть все») — по save-model §2/§5.
- **PIN labels:** сохранены production-подписи «Установить код» / «Изменить код» / «Заблокировать» / «Удалить код»
  (без отдельного read-only бейджа статуса), как зафиксировано в «Открытых вопросах».
- **Курсы:** серверные decimal-строки форматируются без шумовых хвостовых нулей (минимум 2/4 знака после точки),
  напр. `2.92100000 → 2.9210`; QA подтвердил корректность (в т.ч. `0.45091`).
- **API-ключ AI:** placeholder всегда `sk-...` (без «Сохранён — введите новый»), приведено в `1c5bcb9` к утверждённому референсу.
- **Clean Save:** при отсутствии изменений показывается «Нет изменений», кнопка disabled; dirty/pending/saved/error — по §4
  (`role=status`/`role=alert`, `aria-busy`).
- **Декомпозиция файлов:** `settings-model.ts` + `settings-model-fields.ts`, нормализация черновиков вынесена в
  `settings-drafts.ts`; все файлы < 600 строк; `app/router.tsx` — 719 строк в `FILE_SIZE_BASELINE` (тикет T-040, count 69 не менялся).

### Что не проверялось / риски

- Production deploy/backup/rollback/smoke выполнены 2026-12-30 (см. «Релиз»); **не проверялось на production:**
  авторизованный вход 2FA и клиентский UI Settings V3 под логином (QA проверял e2e локально), полный `pg_restore`
  во временную БД (только round-trip + `pg_restore --list`), полный Playwright 32 спека/54 теста (прогнаны V3 10/10
  и 10 Signal-регрессионных 11/11). Pre-existing production-шум: внешние RPC-ошибки BSC/Ethereum, DexScreener 429,
  favicon 404, deprecated `railway.json` warning.
- Реальные внешние вызовы DeepSeek/Viber/НБРБ не выполнялись (формы проверены через существующие API/route mocks в e2e).
- Реальный диалог `beforeunload` кликом не подтверждался — проверено `defaultPrevented === true`; точные коэффициенты контраста
  README не пересчитывались отдельно.
- Полный Playwright (32 спека) не перезапускался: прогнаны V3-спеки и 10 сигнальных регрессионных спеков; кросс-браузерно — `msedge`.

## Релиз (production deploy, 2026-12-30)

- **Commit / push:** code-коммиты T-040 `a47fd27`…`7cc3a10` (10 коммитов) + docs `532dcad`
  (`docs: prepare T-040 Settings V3 release`, 20 файлов, +2461/−41); fast-forward `main` `5c24f32 → 532dcad`,
  push `5c24f32..532dcad main -> main`; `HEAD`/`origin/main` = `532dcadf6cd64413e3de00d17b7b500c04ebf518`.
- **Pre-deploy backup:** `Backups/prod/dumps/nexter-2026-12-30T07-40-27-719Z.dump.enc` (gitignored; encrypted
  39 067 735 Б SHA-256 `03e76997883b4bd7d541b66a0a1196f6382d184ec5eafb8e6fcc52691844466a`; plaintext 39 067 700 Б
  SHA-256 `7edb56660df5b86527debfb0c09d1954ea691d16ea7302ab529cf9d3bd74d164`; decrypt round-trip OK;
  `pg_restore --list` 674 строки / TOC 659 / TABLE DATA 99 / 2 schema; plaintext удалён; Windows orphan-туннели
  завершены, порт 55439 свободен).
- **Rollback target:** deployment `663b7f2f-4e14-478a-bce5-4f88289b4b3d` (`SUCCESS`, created
  `2026-12-29T10:48:30.496Z`, commit `b164ed208771114e0b9f490d9699350d2886bff1`, imageDigest
  `sha256:3fd90892591a1c10c9a4bcbd28f05faa4f9c3cada8ceb7016d4a017e2b579434` — T-039); после нового деплоя помечен
  Railway `REMOVED` — откат через Railway rollback/redeploy образа `sha256:3fd90892…` или `git revert 5c24f32..532dcad`;
  схема/миграции не менялись — 68 миграций / 87 таблиц (read-only SQL, последняя миграция 2026-12-24); немедленный
  fallback — выбрать Signal / `?nexter-design=signal`.
- **Deployment:** `3ad5c286-9a74-4ef5-83f2-796a958525c5` — `SUCCESS` (created `2026-12-30T07:42:52.201Z`, commit
  `532dcadf6cd64413e3de00d17b7b500c04ebf518`, imageDigest
  `sha256:c3aa3157377f99fb58f633e3e644a732da4fbc71da95db5464c3a00e45e386bf`); vite build 8.31s; контейнер старт
  `07:44:17Z`; `Migrations applied` `07:44:17.978Z` без новых миграций; Nest started `07:44:23.95Z`; `/ready` succeeded.
- **Production smoke (read-only):** `/health` 200, `/ready` 200 (`database: ok`), `/health` с `Accept: text/html` →
  `302 /health/nutrition`; `/login` 200 → main JS `assets/index-K4xstIac.js` (2 037 331 Б, SHA-256
  `f76536632ebba05818b0adffca3bfdf8d548f0b60fa6b57f819d6f7ba83ee04e`), main CSS `assets/index-CRUF1Z6Y.css`
  (529 254 Б, SHA-256 `aed44ab4f595ac839ff54e9076c4c84e66f9f898d491973252fd0c82fcd895a9`), lazy CSS `signal-lab`
  `assets/index-CqxDPvdj.css` (451 026 Б, SHA-256 `4855983c66c16b90aaeefc8139eb7795b92b4d04b8d98defbcbdad7393f09a4f`),
  lazy JS V3 `assets/index-DCA-gaMa.js` (104 761 Б, SHA-256 `9355164ff75bfeca33612a8d7cb86aac70af754e5d88858c28e4375890d4178c`),
  `/theme.js` 4 889 Б SHA-256 `d96bf5d7e5bcdf99169ca3ef859d1703b530ffb015c17e7450ac5ed364e3b2fc`, `/ui-config.js` 41 Б
  SHA-256 `d426beef8dbde409ffdd9f47702c47476c2fe227dc711ca7f1eb04e2edfb4d97` (`window.__NEXTER_HEALTH_ENABLED__ = true;`);
  все ассеты 200 `immutable` и байт-в-байт с локальной сборкой HEAD; маркеры main JS: `/settings/notes`×2,
  `/settings/security`×4, `/settings/general`×4; lazy JS V3: `Нет изменений`×1, `Свернуть все`×1, `Развернуть все`×1,
  `sl-v3-`×155, `/settings/notes`×1; все 23 deep links (10 канонических + `/settings` + 7 legacy read-only + 5 legacy
  editable) → 200 SPA HTML; неавторизованные `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/health/status` →
  401 `AUTH_REQUIRED`; Playwright production (msedge, read-only): `/login?nexter-design=signal-lab` → 200
  `data-design=signal-lab`, форма входа, localStorage `signal-lab`, lazy V3 CSS/JS загружаются, 0 pageErrors/failed
  requests/HTTP≥400 (кроме pre-existing favicon 404); `/login?nexter-design=signal` → 200 `data-design=signal`,
  0 errors; invalid design → Signal fallback; `/login` default Signal.
- **Не проверялось на production:** авторизованный вход 2FA и клиентский UI Settings V3 под логином (QA проверял e2e
  локально); полный `pg_restore` во временную БД (только round-trip + `pg_restore --list`); полный Playwright
  32 спека/54 теста (прогнаны V3 10/10 и 10 Signal-регрессионных 11/11). Pre-existing production-шум: внешние
  RPC-ошибки BSC/Ethereum, DexScreener 429, favicon 404, deprecated `railway.json` warning.

## Риски и митигации

1. **Смешение Signal/Signal Lab**: забытый селектор без `html[data-design='signal-lab']` или импорт
   `@/lib/api` в пакете. Митигация: `design:check`, `signal-only-guard`, отдельный e2e «Signal fallback
   intact», code review; CSS только в конце `signal-lab/styles.css`.
2. **Дизайн-контракт `DesignScreen`**: override рендерится в `RootLayout` без route `<Outlet/>`; внутри
   экрана нужны router-хуки (`useRouterState`/`useSearch`/`useNavigate`), а «сохранение состояния» между
   разделами работает только если все 10 id маппятся на одну функцию компонента. Зафиксировано в плане
   (Task 3), покрывается e2e смены разделов с черновиком.
3. **Сложное сохранение финансов/трейдинга/AI**: несколько endpoint/частичные ошибки. Митигация: чистые
   builders в `settings-payloads.ts` + unit-тесты; мутации последовательны, ошибка показывается, успешные
   части/черновики не теряются; e2e с реальным API на тестовой БД.
4. **Черновики и `useBlocker`**: отстутствие jsdom в unit-тестах; проверить в Playwright (переключение
   разделов сохраняет черновик; уход из настроек показывает confirm; закрытие/reload — beforeunload).
5. **Размер файлов/`max-lines`**: V3 легко превысить 600 строк; делить по секциям/UI-примитивам; новые
   e2e-спеки — два файла <600 строк. `app/router.tsx` может превысить baseline 702 — допускается точечное
   обновление одной записи `FILE_SIZE_BASELINE` (count 69 не меняется), зафиксировать в handoff.
6. **Совместимость старых e2e/сигнатур**: Signal-страницы не трогаем, поэтому старые ожидания остаются;
   если новый роут/валидация search задевает Signal-спеки — чинить роутинг, а не ослаблять тесты.
7. **Копирайт/визуал**: точные тексты/отступы — из `content-lab/lab-data.js` и `variant-3.css`; QA сверяет
   скриншоты/метрики 1920/1440 light/dark; при расхождении приоритет у утверждённого прототипа.
8. **Read-only доступ**: legacy-страницы остаются, но не в V3; если владелец захочет отдельный `/system`-хаб,
   это отдельная задача (не блокирует T-040).

## Открытые вопросы

Блокирующих нет: решения по размещению (screens override пакета), маршрутам (path-маршруты, `/settings/notes`,
редиректы только для signal-lab merged-страниц), read-only (legacy direct URL), сохранению (V3 README/save-model)
и UI-kit (новые `SelectMenu`/`TimePicker`) зафиксированы в этом spec. Некритичные заметки для Lead/владельца:

- если нужен видимый хаб для read-only страниц (Status/Quality/Audit/Reference) — отдельной задачей с
  решением о пункте навигации или ссылке;
- если владелец захочет иную копию для PIN/сессий, чем текущие production-лейблы (сохранены для
  непрерывности и e2e), поправить в рамках UI-полировки после релиза.
