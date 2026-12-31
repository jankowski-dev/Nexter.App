# INDEX — курируемый путеводитель по документации

> Начните с `docs/START_HERE.md`. Полный автоматический список всех markdown-файлов —
> [`INDEX.generated.md`](INDEX.generated.md) (обновляется `pnpm docs:index`).
> Актуальное состояние проекта — только `docs/state/CURRENT.md`.
> В активной зоне — только новая/переработанная документация; вся история — в `docs/archive/` (архив, не активная правда).
> Методика ведения и обновления — [`docs/DOCS_SYSTEM.md`](DOCS_SYSTEM.md).

## Вход и правила

| Документ                                                      | Назначение                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`AGENTS.md`](../AGENTS.md)                                   | Рабочий контракт агента: инварианты, команды, DoD, правило bootstrap команды |
| [`docs/START_HERE.md`](START_HERE.md)                         | Онбординг за 10–15 минут, порядок чтения, карта задач                        |
| [`docs/DOCS_SYSTEM.md`](DOCS_SYSTEM.md)                       | Новая методика ведения/обновления/архивации документации                     |
| [`docs/state/CURRENT.md`](state/CURRENT.md)                   | Единственный актуальный срез продукта, топологии, флагов и известных проблем |
| [`docs/agent/PITFALLS.md`](agent/PITFALLS.md)                 | Проверенные грабли и подводные камни                                         |
| [`docs/agent/CONTEXT_MANIFEST.md`](agent/CONTEXT_MANIFEST.md) | Обязательный контекст, добор знаний, границы полноты                         |
| [`docs/INDEX.generated.md`](INDEX.generated.md)               | Автогенерируемый полный каталог документов                                   |

## Команда агентов (`agents/`)

| Документ                                                    | Назначение                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| [`agents/README.md`](../agents/README.md)                   | Что такое Team OS и как воспроизвести команду                      |
| [`agents/BOOTSTRAP.md`](../agents/BOOTSTRAP.md)             | Пошаговый сценарий «создай новую команду»                          |
| [`agents/PROTOCOL.md`](../agents/PROTOCOL.md)               | Роли, RACI, статусы, контракт завершения, watchdog, SLA, эскалация |
| [`agents/roles/team-lead.md`](../agents/roles/team-lead.md) | Team Lead (и остальные роли — `agents/roles/*.md`)                 |
| [`agents/templates/`](../agents/templates/)                 | Шаблоны task / handoff / journal / spec / ADR                      |

## Состояние, доска, журнал

| Документ                                           | Назначение                                                 |
| -------------------------------------------------- | ---------------------------------------------------------- |
| [`docs/state/BOARD.md`](state/BOARD.md)            | Доска задач: активные, ревью, блокеры, недавно завершённые |
| [`docs/state/tasks/`](state/tasks/README.md)       | Task-карточки `T-###-*.md`                                 |
| [`docs/state/handoffs/`](state/handoffs/README.md) | Handoff-отчёты исполнителей и ревью                        |
| [`docs/journal/2026-12.md`](journal/2026-12.md)    | Журнал изменений/решений/инцидентов (текущий месяц)        |

## Активная работа (`docs/work/`)

- [`docs/work/specs/`](work/specs/README.md) — спецификации задач (frontmatter со статусом; **`2026-12-31-auth-v2-feather-design.md` — `deployed` (QA PASS, `c43381c`/`b2d57cbf`), T-042 Auth V2 · Feather в Signal Lab**; `2026-12-30-files-v2-integration-design.md` — `deployed`, T-041 Files V2, production `8ad2230`/`feb5231c`; T-037/T-038/T-039/T-040 — `deployed`; `2026-12-30-settings-v3-integration-design.md` — `deployed`, production `532dcad`/`3ad5c286`).
- [`docs/work/plans/`](work/plans/README.md) — планы задач (**`2026-12-31-auth-v2-feather.md` — `done`/`deployed`, T-042, Tasks 0–8 выполнены**; `2026-12-30-files-v2-integration.md` — `done`/`deployed`, T-041, Tasks 1–11 выполнены; `2026-12-30-settings-v3-integration.md` — `done`/`deployed`; `2026-12-29-workspace-split-sections.md` — `done`/`deployed`; ожидают переноса в архив; в архиве — `2026-12-26-file-structure-rework.md`, `2026-12-27-signal-only-cleanup.md`, `2026-12-27-design-platform.md`; upstream-планы/спеки 2026-12-14…26 — в `docs/archive/superpowers/`).
- После завершения/отмены — переносятся в `docs/archive/work/`.
- **T-042 Auth V2 · Feather (`deployed`/`done`, 2026-12-31):** Signal Lab — 6 auth-экранов + Feather app-lock, слот `DesignModule.AppLock` (ADR 0119, `accepted`/implemented); Signal fallback не изменён; QA PASS (круг 2 на `139cc88`; Low-флейк стабилизирован `d8cdf7d`); production deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, commit `c43381c`, created `2026-12-31T04:21:16.243Z`, imageDigest `sha256:f40795fe…`), fast-forward `c192475 → c43381c` (10 коммитов, diff 64 файла +6958/−425), схема 69/88 без изменений, backup/restore-check/rollback/smoke PASS; handoff — `docs/state/handoffs/2026-12-31-T-042.md` (DONE), QA review — `docs/state/handoffs/2026-12-31-T-042-review.md`; residual — авторизованный production auth-flow без кредов не проверялся (покрыт локальным QA/e2e).
- Срез — `docs/state/CURRENT.md`; production deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`c43381c`; T-042 Auth V2 · Feather в Signal Lab + Feather app-lock; 69 миграций/88 таблиц; backup/restore-check/rollback/smoke PASS); предыдущий релиз/rollback-цель T-042 — T-041 Files V2 (`feb5231c-36f8-437f-a55c-d0e1b36647b3`/`8ad2230` и `9548afe3-7f97-49ab-abc9-a59d6617991c`/`c192475`, образы `sha256:594c…`/`sha256:3bdf…`, Railway `REMOVED`); откат — redeploy T-041 или `git revert` коммитов T-042, схема 69/88 не меняется; handoff — `docs/state/handoffs/2026-12-31-T-042.md`.

## Действующие справочники (`docs/reference/`, переработаны 2026-12-26)

| Документ                                                                                   | Назначение                                                                                                        |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| [`README.md`](reference/README.md)                                                         | Указатель справочников, владельцы, что проверять по коду                                                          |
| [`ARCHITECTURE.md`](reference/ARCHITECTURE.md)                                             | Топология, слои, 24 модуля/23 фичи, ledger/FIFO, свопы, финансы, боты, Sandbox V2, Health, фон, Signal-темы       |
| [`DATA_MODEL.md`](reference/DATA_MODEL.md)                                                 | 16 доменных файлов схемы (88 таблиц, production T-042 `c43381c`), связи, Health-таблицы, Files V2, спящие объекты |
| [`API.md`](reference/API.md)                                                               | Правила API и карта эндпоинтов по модулям (включая health-data)                                                   |
| [`SECURITY.md`](reference/SECURITY.md)                                                     | Модель угроз, меры, swap-гейты, vault, SSRF, ограничения                                                          |
| [`OPERATIONS.md`](reference/OPERATIONS.md)                                                 | Окружения, env, миграции, бэкапы, мониторинг, флаги, rollback, residual-риски                                     |
| [`TRADING_BOTS.md`](reference/TRADING_BOTS.md)                                             | Бумажные роботы, стратегии, runner, API/UI                                                                        |
| [`TROUBLESHOOTING.md`](reference/TROUBLESHOOTING.md)                                       | Диагностика типовых проблем (API, auth, свопы, Health, котировки, импорт, боты, тесты)                            |
| [`archive/context-2026-12-26/ui-kit-rules.md`](archive/context-2026-12-26/ui-kit-rules.md) | HISTORICAL: UI Kit rules 2026-12-19/20 (общие примитивы/токены) — не активная правда                              |

Локальные гайды: [`apps/api/AGENTS.md`](../apps/api/AGENTS.md), [`apps/web/AGENTS.md`](../apps/web/AGENTS.md),
[`apps/e2e/AGENTS.md`](../apps/e2e/AGENTS.md), README пакетов в `packages/*/README.md`.

## Эксплуатация (`docs/runbooks/`, переработаны 2026-12-26)

| Документ                                                         | Назначение                                                        |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| [`runbooks/README.md`](runbooks/README.md)                       | Индекс runbook'ов и правила выполнения                            |
| [`runbooks/operations.md`](runbooks/operations.md)               | Ежедневные/еженедельные проверки, deploy, rollback, rate limits   |
| [`runbooks/railway.md`](runbooks/railway.md)                     | Railway, переменные, роли БД, миграции, troubleshooting деплоя    |
| [`runbooks/restore.md`](runbooks/restore.md)                     | Бэкапы, PITR, восстановление, verification queries, restore drill |
| [`runbooks/auth-recovery.md`](runbooks/auth-recovery.md)         | Break-glass восстановление доступа владельца                      |
| [`runbooks/security-incident.md`](runbooks/security-incident.md) | Обнаружение/локализация/восстановление инцидента                  |
| [`runbooks/swap.md`](runbooks/swap.md)                           | Свопы: флаги, kill switch, allowlist, Ethereum, rollback          |
| [`runbooks/swap-reconciler.md`](runbooks/swap-reconciler.md)     | Reconciler/repair: включение, health, review API                  |
| [`runbooks/reconciliation.md`](runbooks/reconciliation.md)       | Watch-only сверка с сетью                                         |
| [`runbooks/notion-import.md`](runbooks/notion-import.md)         | Импорт Notion: preview/commit/rollback                            |
| [`runbooks/sandbox.md`](runbooks/sandbox.md)                     | Песочница: пресеты, исторические прогоны, проверка                |
| [`runbooks/clean-cutover.md`](runbooks/clean-cutover.md)         | Чистый cutover ledger (ADR 0014)                                  |
| [`runbooks/audit.md`](runbooks/audit.md)                         | Методика и алгоритм аудита проекта                                |
| [`runbooks/design-new.md`](runbooks/design-new.md)               | Новый дизайн: референсы → пакет → экраны → QA/релиз (ADR 0117)    |

## ADR (переработанный реестр, `docs/adr/`)

| Документ                              | Назначение                                                              |
| ------------------------------------- | ----------------------------------------------------------------------- |
| [`docs/adr/README.md`](adr/README.md) | Правила, формат, шаблон; следующий свободный номер — 0120               |
| [`docs/adr/INDEX.md`](adr/INDEX.md)   | Автогенерируемый индекс ADR 0001–0119 (118 ADR; номер 0091 отсутствует) |

ADR 0001–0111 нормализованы 2026-12-26 (frontmatter/status/дата/связи/source; оригиналы — `docs/archive/legacy/adr/`);
ADR 0112–0115 добавлены после merge `origin/main` (2026-12-27) в upstream-формате (без нормализованного frontmatter); 0116 — Signal-only чистка, 0117 — дизайн-платформа (2026-12-27), 0118 — Files V2: папки/корзина/избранное/квота/inline (T-041, production `8ad2230`, 2026-12-31), 0119 — `DesignModule.AppLock` (T-042 Auth V2 · Feather, `accepted` 2026-12-31, реализован в production `c43381c`/`b2d57cbf`, QA/smoke PASS).

## Архив (`docs/archive/`, только HISTORICAL, NOT CURRENT)

Вся прежняя документация и оригиналы:
[`archive/README.md`](archive/README.md) — карта архива.

- `archive/legacy/project/` — оригиналы прежних справочников (заменены `docs/reference/`);
- `archive/legacy/runbooks/` — оригиналы прежних runbook'ов (заменены `docs/runbooks/`; одноразовые cleanup-0050 и sandbox-stage-3 — только история);
- `archive/legacy/adr/` — оригиналы ADR 0001–0111 (заменены нормализованными `docs/adr/`);
- `archive/context-2026-12-26/` — upstream Context Pool 2026-12-26 (HISTORICAL: production-срез того времени, UI Kit rules, runbook, changelog);
- `archive/decisions.md`, `archive/agent-guide-2026-11.md`, `archive/superpowers/` (включая планы/спеки 2026-12-14…26), `archive/specs-v1/`, `archive/reviews/`, `archive/plans/`, `archive/phase-reports/`, `archive/sandbox-stage-3/`, `archive/mega-prompt-v2.1.md`, `archive/uat-mvp1.md`, `archive/ui-redesign.md`, `archive/AGENTS-2026-12-12-full.md`, `archive/work/`.

## Автоматические проверки

```bash
pnpm docs:check   # обязательные файлы, ссылки, бюджет AGENTS.md, индексы, team sync, запрет legacy-путей
pnpm docs:index   # перегенерировать INDEX.generated.md и docs/adr/INDEX.md
pnpm team:sync    # перегенерировать .opencode/agents/* и .opencode/commands/team-* из agents/
pnpm team:check   # проверить синхронизацию адаптеров
```
