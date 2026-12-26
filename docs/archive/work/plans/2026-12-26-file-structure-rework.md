---
id: file-structure-rework-2026-12-26
type: plan
status: done
completed: 2026-12-26
date: 2026-12-26
owner: team-lead
spec: null
deployed: null
tags: [structure, refactor, architecture]
---

# План: переработка файловой структуры Nexter (без изменения поведения)

> **HISTORICAL, NOT CURRENT** — план завершён 2026-12-26 (все T-003…T-020 и follow-up T-021…T-024 — `done`, QA/security-ревью пройдены) и перенесён в архив по итогам T-020. Актуальное состояние — `docs/state/CURRENT.md`, итог — `docs/journal/2026-12.md`, отчёт — `docs/state/handoffs/2026-12-26-T-020.md`.
> Статус на старте: draft → in_progress (утверждён владельцем 2026-12-26); декомпозиция T-003…T-020 заведена, первая волна — T-003, T-004.
> Решение владельца (2026-12-26): non-goal подтверждён; `packages/ui` — вариант A (удалить неиспользуемый пакет).
> Основание: аудит файловой структуры 2026-12-26. Код ещё не менялся; документация и Team OS уже переработаны (T-001, T-002).
> Правила: `agents/PROTOCOL.md`, `docs/DOCS_SYSTEM.md`, `AGENTS.md`. Каждый шаг — отдельная задача с AC и проверками.

## 1. Цель

Привести файловую структуру к предсказуемой и масштабируемой: убрать мёртвые артефакты, разбить монолитные файлы,
зафиксировать границы модулей/фич правилами, сохранить поведение, API-контракты, схему БД и пользовательские сценарии без изменений.

## 2. Non-goals

- Не менять поведение продукта, UI-сценарии, API-контракты, формат ответов и схему БД.
- Не менять SQL-миграции и Drizzle-схему по существу (разбиение `schema/index.ts` — только организационное, без DDL).
- Не удалять спящие таблицы/колонки (`ai_*`, `bot_backtest_runs`, `backtestDefault*`, часть `automation_*`) — только отдельный ADR + destructive-миграция + бэкап + одобрение владельца.
- Не менять production, не запускать миграции/деплой в рамках рефакторинга.
- Не делать редизайн UI и не менять тексты интерфейса.

## 3. Baseline (2026-12-26)

| Область                                          | Факт                                                                                                                                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/worker/`                                   | только `dist/` и `node_modules/`; ссылок в конфигах/CI нет — мёртвый остаток удалённого воркера                                                                                                                                            |
| `packages/ui/`                                   | `src/cn.ts` + `src/index.ts`; импортов `@nexter/ui` из apps/packages нет, но пакет включён в `build:packages`                                                                                                                              |
| `apps/web/src/features/`                         | 22 каталога; роутер напрямую импортирует 8 (`auth,dashboard,finance,import,settings,trades,trading,workspace`); остальные — вложенные/легаси                                                                                               |
| `apps/web/src/features/trading/trading-page.tsx` | импортирует `../testing/testing-page` (кросс-фичевая связь)                                                                                                                                                                                |
| Крупные файлы API                                | `swap.service.ts` ~2932, `swap-tracking.service.ts` ~1877, `notion-import.service.ts` ~1778, `trading-bots.service.ts` ~1486, `finance.service.ts` ~1440, `ledger.service.ts` ~1405, `watchlist.service.ts` ~1176, `auth.service.ts` ~1037 |
| Крупные файлы web                                | `token-trade-drawer.tsx` ~2248, `lib/api.ts` ~1404, `testing-page.tsx` ~1277, `import-page.tsx` ~808                                                                                                                                       |
| `packages/db/src/schema/index.ts`                | 2311 строк, 82 таблицы одним файлом                                                                                                                                                                                                        |
| `packages/contracts/src/`                        | 36 плоских файлов без доменных подпапок                                                                                                                                                                                                    |
| Границы                                          | нет ESLint/dependency-cruiser запретов на кросс-фичевые/кросс-модульные импорты; лимита размера файла нет                                                                                                                                  |
| Документация                                     | `docs/reference/*`, `docs/runbooks/*`, `agents/*` актуальны; после структурных переносов их нужно обновлять                                                                                                                                |

## 4. Принципы и Definition of Done каждого шага

1. **Поведение не меняется:** рефакторинг + существующие тесты; новые тесты — только если нужны для фиксации текущего поведения.
2. **Один writer на область:** параллельные задачи не должны менять одни файлы; ветка/worktree на задачу (`refactor/T-###-slug`).
3. **Маленькие обратимые шаги:** один сервис/пакет/каталог за задачу; коммиты атомарные.
4. **Проверки:** `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`;
   для web-изменений — релевантные Playwright-спеки; после любых правок контрактов — `pnpm build:packages` перед typecheck.
   Для `packages/db`: после разбиения схемы — `pnpm --filter @nexter/db build` и проверка, что `pnpm db:generate` не создаёт новую миграцию.
5. **Ревью:** QA (`qa-reviewer`) проверяет отсутствие изменения поведения; `platform-security` — для `swap`, `auth`, `vault`, `imports`, `trading-bots`, `sandbox`, CI.
6. **Docs:** обновить `docs/reference/*` (если поменялись пути/структура), запись в `docs/journal/YYYY-MM.md`; handoff с перечнем изменённых файлов и проверок.
7. **Безопасность процесса:** никаких изменений production/секретов/миграций.

## 5. Пакеты работ и предлагаемые задачи

> ID предварительные; Team Lead заводит карточки в `docs/state/tasks/` и BOARD, уточняет зависимости/оценки.
> Параллелить можно только задачи без пересечения файлов; backend и frontend — независимые lanes.

### Phase 0 — безопасная уборка и инвентаризация

**T-003 — Удалить мёртвый `apps/worker/` и определить судьбу `packages/ui/`**

- Файлы: `apps/worker/`, `packages/ui/**`, `package.json` (`build:packages`), при необходимости `pnpm-workspace.yaml`, docs/README.
- Действия:
  1. Убедиться, что `apps/worker` нигде не используется (grep/Docker/CI/railway); удалить каталог.
  2. `packages/ui`: подтвердить отсутствие импортов `@nexter/ui`; вариант A (рекомендуется, если импортов нет и не планируется развитие):
     удалить пакет из workspace/build:packages и каталог; вариант B: оставить и явно использовать как shared UI (отдельная задача). Решение фиксирует владелец/архитектор.
  3. Обновить `docs/reference/ARCHITECTURE.md` (упоминание `packages/ui`), `README.md`, `AGENTS.md` при необходимости.
- AC: `apps/worker` отсутствует; `pnpm install`/`pnpm build:packages`/`typecheck` зелёные; нет ссылок на удалённое; тесты не затронуты.
- Риск: низкий. Проверки: `pnpm build:packages`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (или зафиксировать skipped без БД), `pnpm docs:check`.

**T-004 — Инвентаризация фич фронта и легаси-каталогов**

- Файлы: `apps/web/src/features/**`, `apps/web/src/app/router.tsx` (только если нужен импорт-аудит; без изменения маршрутов).
- Действия:
  1. Построить карту импортов `features/* → features/*`, `app/router.tsx → features/*`, страницы → подкомпоненты.
  2. Для каждого из 22 каталогов пометить: routed / nested-used / legacy-unused / duplicate (`trade`/`trades`/`trading` и т.п.).
  3. Подготовить отчёт-инвентаризацию в handoff (таблица «каталог → используется кем → решение: оставить / объединить / удалить»).
  4. Убрать только подтверждённо неиспользуемое (без изменения UI) или оформить удаление отдельной задачей, если затрагивает много импортов.
- AC: таблица инвентаризации приложена; для каждого удаления — подтверждение отсутствия импортов; `pnpm --filter @nexter/web typecheck/test/build` зелёные; маршруты и UI не меняются.

**T-005 — Развязать кросс-фичевые импорты (композиция вместо прямых связей)**

- Файлы: `apps/web/src/features/trading/trading-page.tsx` и импортируемая фича (`testing/`), при необходимости общий слой `components/` или `lib/`.
- Действия: вынести общий компонент/обёртку так, чтобы `trading-page` не импортировал внутренности другой фичи напрямую; поведение и маршруты сохранить.
- AC: запрет из T-013 (или ручная проверка до него) не нарушается; `pnpm --filter @nexter/web test`, typecheck, build; Playwright `phase5`/`studio-design` (затронутые) при возможности.

### Phase 1 — фронтенд: разбиение крупных модулей

**T-006 — Разбить `apps/web/src/lib/api.ts` на доменные модули**

- Целевое: `apps/web/src/lib/api/core.ts` (base fetch, CSRF, ошибки, Zod-parse, общие типы) + `lib/api/<domain>.ts`
  (`auth`, `accounting`, `watchlist`, `swap`, `finance`, `tasks`, `notes`, `files`, `vault`, `bots`, `sandbox`, `settings`, `notifications`, `audit`, …) + `lib/api/index.ts` с прежними публичными экспортами.
- Правила: все существующие импорты продолжают работать (re-export), поведение/валидация/ошибки не меняются; без `any`.
- AC: `lib/api.ts` удалён/стал тонким re-export; `pnpm --filter @nexter/web typecheck/test/build`; публичные сигнатуры совпадают.
- Риски: циклы импортов — решать через `core`/типы; проверять tree/imports.

**T-007 — Разбить `apps/web/src/features/trade/token-trade-drawer.tsx`**

- Файлы: каталог `features/trade/token-trade-drawer/*` (контейнер + секции: amount/quote/approval/status/...) или рядом.
- Правила: сохранить разметку, классы, тексты, данные и API-вызовы 1:1; хуки/селекторы — без изменения логики.
- AC: компонент рендерит те же состояния; `pnpm --filter @nexter/web test` + релевантные Playwright (`swap`, `phase5`); визуальная проверка ключевых состояний.

**T-008 — (опционально) Разбить `testing-page.tsx` и/или `import-page.tsx`**

- Делать после T-004/T-006; только если файлы остаются крупными и используются. AC аналогично T-007.

### Phase 2 — контракты и схема БД

**T-009 — Доменные подпапки в `packages/contracts/src`**

- Структура: `src/<domain>/*.ts` + `src/index.ts` с прежними экспортами (публичный API пакета не меняется).
- Правила: `pnpm build:packages` + typecheck API/web; никаких изменений Zod-схем по смыслу.
- AC: все прежние импорты работают (index re-exports), тесты контрактов зелёные; `git diff` не меняет семантику полей.

**T-010 — Разбить `packages/db/src/schema/index.ts` по доменам**

- Структура: `schema/{auth,accounting,market,watchlist,swap,finance,tasks,notes,files,vault,bots,sandbox,settings,audit,notifications}.ts` + `schema/index.ts` (re-export), плюс при необходимости `relations.ts`.
- Правила: **никаких изменений таблиц/колонок/индексов**; Drizzle-типы и экспорты сохранить; `drizzle.config.ts` продолжает видеть схему.
- AC: `pnpm --filter @nexter/db build`; `pnpm --filter @nexter/api typecheck`; `pnpm db:generate` **не создаёт новую миграцию** (или diff пуст); существующие тесты зелёные; отчёт с diff-проверкой.

### Phase 3 — backend: разбиение god-сервисов

> Каждый сервис — отдельная задача; поведение/публичные методы/контракты не меняются; для swap/auth — security review.
> Рекомендуемый порядок: `swap` → `swap-tracking` → `notion-import` → `ledger` → `finance` → `trading-bots` → `watchlist` → `auth`.

**T-011 — `swap.service.ts` → подмодули** (`quote`, `validate/calldata`, `build`, `approval`, `order-state`), фасад сохраняет публичный API сервиса.
**T-012 — `swap-tracking.service.ts` →** `tracker`, `replacement`, `reorg`, `confirmations`; события/статусы без изменений.
**T-013 — `notion-import.service.ts` →** `parser` (уже есть), `preview`, `commit`, `rollback`, `control`.
**T-014 — `ledger.service.ts` →** `postings`, `fifo`, `trade-groups`, `reporting` (с сохранением экспортов и DI-провайдеров).
**T-015 — `finance.service.ts` →** accounts, categories, transactions, transfers, rates, summary.
**T-016 — `trading-bots.service.ts` →** bots, trades, stats, telemetry (раннер уже отдельно).
**T-017 — `watchlist.service.ts` →** entries, groups, discovery, chart, icon.
**T-018 — `auth.service.ts` →** registration/setup, login/2fa, sessions, recovery/password (с осторожностью; security review).

- AC для каждой: публичные методы/контракты сохранены, все unit/e2e и typecheck зелёные, нет изменения поведения; при риске — добавить характеризующие тесты до переноса.

### Phase 4 — закрепление границ правилами

**T-019 — Линтер границ и лимит размера файлов**

- Ввести `dependency-cruiser` (или ESLint `no-restricted-imports`) для:
  - `features/*` не импортируют внутренности других `features/*` (кроме `components`, `lib`, общих типов);
  - API-модули не импортируют внутренние файлы других модулей напрямую (через публичные сервисы/контракты);
  - `packages/sandbox-core` не импортирует `apps/*`, AI, `trading-bots`;
  - запрет импорта удалённых/запрещённых модулей (`ai-trading`, `bot backtest`).
- Добавить предупреждение о размере файла (например, > 600–800 строк) в lint/CI или отдельный отчёт; существующие крупные файлы — в baseline-allowlist до разбиения.
- AC: правило ловит тестовый нарушитель; CI/`pnpm lint` зелёные на текущем коде; документация правил — в `docs/reference/ARCHITECTURE.md`/`apps/web/AGENTS.md`/`apps/api/AGENTS.md`.

### Phase 5 — финальная проверка и документация

**T-020 — Стабилизация, документация и отчёт**

- Обновить `docs/reference/{ARCHITECTURE,API,DATA_MODEL}.md`, `docs/agent/CONTEXT_MANIFEST.md` (если менялись ориентиры), локальные гайды, `docs/state/CURRENT.md` и запись в `docs/journal/2026-12.md`.
- Прогнать полный набор проверок; при наличии БД — DB e2e; выбрать релевантные Playwright; зафиксировать метрики «до/после» (размеры крупнейших файлов, число legacy-фич, отсутствие `apps/worker`, зелёные гейты).
- AC: итоговый отчёт в handoff; все проверки зафиксированы; открытых хвостов нет (или явные остаточные риски).

## 6. Граф зависимостей (рекомендуемый порядок)

```text
T-003 (worker/ui)  ─┐
T-004 (inventory)  ─┼─→ T-005 (cross-feature) ─→ T-019 (boundaries)
T-009 (contracts)  ─┤
T-010 (schema)     ─┤
T-006 (web api)    ─┼─→ T-007 (trade drawer) ─→ T-008 (optional pages)
T-011..T-018 (API) ─┘ (последовательно по сервисам; swap/auth — security review)
                                  └─→ T-020 (final verify/docs)
```

- Параллельно безопасно: T-003, T-004, T-009, T-010 (разные зоны), а также backend/frontend lanes.
- Не параллелить: T-006/T-005/T-007/T-008 в одних файлах; T-011/T-012 (swap) — последовательно; T-019 вводить после (или с baseline-allowlist).
- WIP-лимит: 3–4 исполнителя.

## 7. Критерии приёмки всего этапа

- [ ] `apps/worker/` удалён; судьба `packages/ui` решена и зафиксирована.
- [ ] `features` инвентаризированы; неиспользуемое легаси удалено/объединено без изменения UI/маршрутов.
- [ ] `lib/api.ts`, `token-trade-drawer.tsx`, `schema/index.ts` и минимум приоритетные god-сервисы (`swap`, `swap-tracking`, `ledger`, `notion-import`) разбиты; крупнейшие файлы заметно меньше.
- [ ] Границы модулей/фич проверяются автоматически; `lint`/`typecheck`/`test`/`build`/`docs:check`/`team:check` зелёные.
- [ ] Нет изменений поведения, API-контрактов, схемы БД и миграций; нет изменений production.
- [ ] Документация обновлена, journal/handoff/отчёт есть.

## 8. Риски и меры

| Риск                                                          | Митигация                                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Случайное изменение поведения при переносе                    | Маленькие задачи, характеризующие тесты до переноса, QA-ревью, Playwright для UI  |
| Конфликты при параллельных задачах                            | Один writer на зону, worktree/ветка, граф зависимостей, WIP-лимит                 |
| `pnpm db:generate` создаёт лишнюю миграцию после split schema | Проверка diff до merge; при импорт-циклах — вынести relations/типы                |
| Ошибки импорта/циклы в контрактах и API                       | Сначала re-export фасад, `pnpm build:packages` перед typecheck, type-only импорты |
| Ослабление security-гейтов при рефакторинге swap/auth         | Обязательное ревью `platform-security`, неизменные allowlist/валидаторы, тесты    |
| Раздувание diff и ревью                                       | Один сервис/файл за задачу; не смешивать с фичами/багфиксами                      |

## 9. Что нужно от владельца перед стартом

> Решение владельца (2026-12-26): декомпозиция и первая волна (T-003, T-004) утверждены; `packages/ui` — вариант A (удалить пакет); non-goal подтверждён. План переведён в `in_progress`.

1. Принять решение по `packages/ui`: удалить как неиспользуемый пакет или развивать как shared UI (рекомендуется удалить из сборки, если импортов нет, либо оставить с явным README-планом).
2. Утвердить приоритет и объём первой волны (рекомендуется: T-003, T-004, T-009, T-010, T-019-baseline; затем T-006/T-007/T-011/T-012/T-013/T-014).
3. Подтвердить non-goal: никаких destructive-миграций и изменений production в этом плане.

## 10. Как передать команде

После bootstrap команды Team Lead создаёт задачи T-003+ по этому плану, заполняет карточки (`agents/templates/task.md`) с AC/проверками/контекст-паком и запускает исполнителей по `agents/PROTOCOL.md`. План остаётся в `docs/work/plans/` до завершения; после завершения переносится в `docs/archive/work/plans/` с итогом в журнале.
