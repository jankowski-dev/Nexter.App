# BOARD — доска задач команды

> Источник истины по статусам задач. Правила — `agents/PROTOCOL.md`.
> Обновляет Team Lead (или исполнитель по своему task scope с последующим подтверждением Lead).
> Статусы: `backlog → ready → in_progress → in_review → changes_requested → done`; отдельно `blocked`, `cancelled`.
> Только Team Lead переводит задачу в `done`. Карточки — `docs/state/tasks/T-###-*.md`.

Последнее обновление: 2026-12-29 (T-038 `in_review`: в `Signal Lab` перенесён только узкий тёмный сайдбар-rail из прототипа Cobalt Ledger — логотип, иконки разделов, выход; без панели «Выбранный актив»; QA PASS по AC1–AC4 (`docs/state/handoffs/2026-12-29-T-038-review.md`), AC5 — production deploy ожидает явного одобрения владельца; T-037 `done`; T-036 `blocked`).

## Активные задачи

> Работа 2026-12-26/27: план `docs/archive/work/plans/2026-12-26-file-structure-rework.md` завершён (T-003…T-020 и follow-up T-021…T-024 — `done`; QA/security-ревью пройдены); T-025 (синхронизация `finance.spec.ts` с IA) и T-026 (lint) — `done`. T-027 (`done`): в `main` влит `origin/main` (120 коммитов) вместе с рефакторингом, проверено и задеплоено в production (`17aa729a…`, commit `8816201`). Signal-only чистка по плану `docs/archive/work/plans/2026-12-27-signal-only-cleanup.md` (ADR 0116): T-028…T-034 — `done`; production deploy `e65ef674-18f3-4f88-9107-696e0fef80a7` (`f02273f`) SUCCESS после явного одобрения владельца, smoke PASS. T-035 (`done`): фундамент дизайн-платформы ADR 0117 влит в `main` (`1bd2960`) и задеплоен (`001626ea-0c1f-47d6-8405-fc28b8be851c`, SUCCESS, smoke PASS); ждёт референсы для первого нового дизайна.

| ID    | Задача                                                                   | Owner (роль / session)     | Статус    | Дедлайн / heartbeat | Карточка                                            |
| ----- | ------------------------------------------------------------------------ | -------------------------- | --------- | ------------------- | --------------------------------------------------- |
| T-038 | `Signal Lab`: узкий тёмный сайдбар-rail из прототипа (без крипто-панели) | team-lead (главная сессия) | in_review | 2026-12-29          | `docs/state/tasks/T-038-signal-lab-sidebar-rail.md` |

## Ожидают ревью / приёмки

| ID    | Задача                                                                                     | Исполнитель                | Ревьюер                  | Handoff                                                                                             |
| ----- | ------------------------------------------------------------------------------------------ | -------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------- |
| T-038 | `Signal Lab`: узкий тёмный sidebar (QA PASS AC1–AC4; AC5 — ждём одобрение Owner на deploy) | team-lead (главная сессия) | qa-reviewer PASS → Owner | `docs/state/handoffs/2026-12-29-T-038.md`; review: `docs/state/handoffs/2026-12-29-T-038-review.md` |

## Заблокированы

| ID    | Задача                                                             | Что нужно                                                                                                                                   | Кому эскалировано | Срок |
| ----- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ---- |
| T-036 | Cobalt UI kit + 2 варианта Trading → Overview (прототипы, desktop) | Пауза по решению владельца 2026-12-29; вернуться по запросу; прототип в `docs/archive/design/cobalt-v4/`, spec в `docs/archive/work/specs/` | не эскалировано   | —    |

## Недавно завершены

| ID    | Задача                                                                                                                                                                                       | Итог | Handoff                                   | Дата       |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------- | ---------- |
| T-037 | `Signal Lab` — отдельный пакет-копия Signal; задеплоен в production `5e73e79a-0fb1-44a6-a46e-5ae6701bdd75` (`1eeeb09`), smoke PASS; редактируемая копия в `apps/web/src/designs/signal-lab/` | done | `docs/state/handoffs/2026-12-29-T-037.md` | 2026-12-29 |
| T-001 | Перестройка документации и Team OS (agents/, docs/, скрипты, CI)                                                                                                                             | done | `docs/state/handoffs/2026-12-26-T-001.md` | 2026-12-26 |
| T-002 | Переработка справочников, runbook'ов и ADR; архив оригиналов; методика DOCS_SYSTEM                                                                                                           | done | `docs/state/handoffs/2026-12-26-T-002.md` | 2026-12-26 |
| T-003 | Удалены мёртвые `apps/worker/` и `packages/ui/` (вариант A); build/Docker/lockfile/docs                                                                                                      | done | `docs/state/handoffs/2026-12-26-T-003.md` | 2026-12-26 |
| T-004 | Инвентаризация фич фронта (22 каталога); удалены 6 orphan-файлов (−393)                                                                                                                      | done | `docs/state/handoffs/2026-12-26-T-004.md` | 2026-12-26 |
| T-005 | Развязаны кросс-фичевые импорты (`testing ↔ sandbox`, `trading-page → testing`)                                                                                                              | done | `docs/state/handoffs/2026-12-26-T-005.md` | 2026-12-26 |
| T-006 | Разбить `apps/web/src/lib/api.ts` на доменные модули (core + 18 доменов, 156 экспортов)                                                                                                      | done | `docs/state/handoffs/2026-12-26-T-006.md` | 2026-12-26 |
| T-007 | Разбить `token-trade-drawer.tsx` (2248→1192; контейнер + 13 модулей 1:1)                                                                                                                     | done | `docs/state/handoffs/2026-12-26-T-007.md` | 2026-12-26 |
| T-009 | Доменные подпапки в `packages/contracts/src` (26 модулей, barrel)                                                                                                                            | done | `docs/state/handoffs/2026-12-26-T-009.md` | 2026-12-26 |
| T-010 | Drizzle-схема разбита на 15 доменных файлов (82 таблицы, re-export barrel)                                                                                                                   | done | `docs/state/handoffs/2026-12-26-T-010.md` | 2026-12-26 |
| T-011 | `swap.service.ts` → фасад 174 + 17 подмодулей (QA + security PASS)                                                                                                                           | done | `docs/state/handoffs/2026-12-26-T-011.md` | 2026-12-26 |
| T-013 | `notion-import.service.ts` → фасад + 5 подмодулей (QA + security PASS)                                                                                                                       | done | `docs/state/handoffs/2026-12-26-T-013.md` | 2026-12-26 |
| T-019 | Линтер границ + max-lines baseline (51 web / 11 API; self-test 17)                                                                                                                           | done | `docs/state/handoffs/2026-12-26-T-019.md` | 2026-12-26 |
| T-021 | Починить date-sensitive тест `market-data.service.spec.ts` (только тест)                                                                                                                     | done | `docs/state/handoffs/2026-12-26-T-021.md` | 2026-12-26 |
| T-022 | Убраны compatibility-шимы contracts; spec читает доменные пути (14/14)                                                                                                                       | done | `docs/state/handoffs/2026-12-26-T-022.md` | 2026-12-26 |
| T-008 | Разбиты `testing-page.tsx` (592) и `import-page.tsx` (219) + 16 модулей, markup 1:1                                                                                                          | done | `docs/state/handoffs/2026-12-26-T-008.md` | 2026-12-26 |
| T-023 | `FILE_SIZE_BASELINE`: token-trade-drawer 1192, swap.service убран, 51 запись, selftest 18                                                                                                    | done | `docs/state/handoffs/2026-12-26-T-023.md` | 2026-12-26 |
| T-014 | `ledger.service.ts` → фасад 268 + 5 модулей + тест (QA PASS)                                                                                                                                 | done | `docs/state/handoffs/2026-12-26-T-014.md` | 2026-12-26 |
| T-012 | `swap-tracking.service.ts` → фасад 91 + 5 подмодулей (QA + security PASS)                                                                                                                    | done | `docs/state/handoffs/2026-12-26-T-012.md` | 2026-12-26 |
| T-015 | `finance.service.ts` → фасад 175 + 8 модулей + spec (QA PASS)                                                                                                                                | done | `docs/state/handoffs/2026-12-26-T-015.md` | 2026-12-26 |
| T-016 | `trading-bots.service.ts` → фасад 156 + 7 модулей (QA + security PASS)                                                                                                                       | done | `docs/state/handoffs/2026-12-26-T-016.md` | 2026-12-26 |
| T-017 | `watchlist.service.ts` → фасад 130 + 6 модулей + spec (QA PASS)                                                                                                                              | done | `docs/state/handoffs/2026-12-26-T-017.md` | 2026-12-26 |
| T-018 | `auth.service.ts` → фасад 220 + 5 модулей + 2 spec (QA + security PASS)                                                                                                                      | done | `docs/state/handoffs/2026-12-26-T-018.md` | 2026-12-26 |
| T-024 | `FILE_SIZE_BASELINE` 51→42 (9 записей удалено), selftest 20 checks, §14 (QA PASS)                                                                                                            | done | `docs/state/handoffs/2026-12-26-T-024.md` | 2026-12-26 |
| T-020 | Финал: справочники/CURRENT/гайды, метрики «до/после», план в архиве (QA PASS)                                                                                                                | done | `docs/state/handoffs/2026-12-26-T-020.md` | 2026-12-26 |
| T-025 | `finance.spec.ts` синхронизирован с IA Finance; Playwright 16/16 PASS (QA PASS)                                                                                                              | done | `docs/state/handoffs/2026-12-27-T-025.md` | 2026-12-27 |
| T-026 | Удалён неиспользуемый импорт `unlink`; lint 0 errors / 0 warnings (QA PASS)                                                                                                                  | done | `docs/state/handoffs/2026-12-27-T-026.md` | 2026-12-27 |
| T-027 | Merge `origin/main` (120 коммитов) + рефакторинг; Playwright 44/44; production deploy `17aa729a…` SUCCESS                                                                                    | done | `docs/state/handoffs/2026-12-27-T-027.md` | 2026-12-27 |
| T-028 | Baseline, ADR 0116 и защитные проверки Signal-only чистки                                                                                                                                    | done | `docs/state/handoffs/2026-12-27-T-028.md` | 2026-12-27 |
| T-029 | UI 2.0 удалён из API/контрактов/env; темы только Signal/Signal Dark                                                                                                                          | done | `docs/state/handoffs/2026-12-27-T-029.md` | 2026-12-27 |
| T-030 | CSS Signal-only: селекторы, удаление legacy/Studio/UI2-правил (−33% строк, −38% `!important`)                                                                                                | done | `docs/state/handoffs/2026-12-27-T-030.md` | 2026-12-27 |
| T-031 | Удалены Studio/legacy из shell, auth, настроек и UI-примитивов                                                                                                                               | done | `docs/state/handoffs/2026-12-27-T-031.md` | 2026-12-27 |
| T-032 | Удалены legacy-страницы/компоненты фич и orphan-файлы (`reports`, `robots-tab`, `trades-panel`, `TokenBlock`)                                                                                | done | `docs/state/handoffs/2026-12-27-T-032.md` | 2026-12-27 |
| T-033 | Unit/e2e тесты переписаны на Signal-only; `themes.spec.ts`; signal-only guard                                                                                                                | done | `docs/state/handoffs/2026-12-27-T-033.md` | 2026-12-27 |
| T-034 | Финальные гейты, документация и production deploy `e65ef674…` (`f02273f`) SUCCESS; smoke PASS                                                                                                | done | `docs/state/handoffs/2026-12-27-T-034.md` | 2026-12-27 |
| T-035 | Фундамент дизайн-платформы: реестр/контракт/переключатель/Signal-пакет/DesignPicker/escape hatch/design:new+check/галерея; production deploy `001626ea…` (`1bd2960`) SUCCESS; smoke PASS     | done | `docs/state/handoffs/2026-12-27-T-035.md` | 2026-12-27 |

## Правила ведения борда

- Строка задачи появляется при создании карточки; статус меняется вместе с карточкой.
- «Зависшие» задачи (нет heartbeat/отчёта дольше SLA) подсвечиваются Lead в разделе «Заблокированы» или переназначаются.
- Завершённые задачи остаются в «Недавно завершены» (последние 10–15) и в журнале; полная история — в `docs/journal/`.
- Перед началом нового этапа Lead сверяет борд и убирает устаревшие строки.
