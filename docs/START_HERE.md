# START HERE — быстрый вход в проект Nexter

Цель этого файла — за 10–15 минут дать новому агенту или разработчику полную рабочую картину:
что за проект, как он устроен, где актуальная правда и как безопасно вносить изменения.

## 1. Что это

**Nexter** — приватное однопользовательское (single-owner) веб-приложение для личных финансов:
крипто-портфель и FIFO-ledger, некастодиальные DEX-свопы (BSC, Ethereum) через WalletConnect/Tangem,
бумажные торговые роботы, независимая бумажная «Песочница» (Sandbox V2: исторические прогоны стратегий),
личные финансы в BYN, задачи/заметки/привычки/секреты/файлы, уведомления/Viber-аудиозаметки, DeepSeek-настройки
и Health-раздел «Здоровье» (`/health/nutrition`, флаг `HEALTH_ENABLED`, ADR 0114).
UI на русском, основная навигация и заголовки разделов — на английском. Темы (ADR 0116): только Signal (по умолчанию)
и Signal Dark; Studio, UI 2.0 и классические Light/Dark/Financial удалены. Дизайн — только общие примитивы `components/ui/*`
и `--nx-*` токены.
**Стек:** pnpm-монорепо, NestJS 11 + Fastify, PostgreSQL 17 + Drizzle, React 19 + Vite + TanStack, TypeScript strict.

## 2. Порядок чтения (обязательный минимум)

| Шаг | Документ                                    | Зачем                                                                                                                             |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `AGENTS.md`                                 | Непреложные правила, команды, Definition of Done, правило вызова bootstrap команды                                                |
| 2   | `docs/state/CURRENT.md`                     | Единственный актуальный срез: топология, 24 модуля/фичи, production T-041 `8ad2230` (69 миграций/88 таблиц), Health, флаги, риски |
| 3   | `docs/reference/ARCHITECTURE.md`            | Как устроены слои, ledger, свопы, боты, песочница, фоновые задачи                                                                 |
| 4   | `docs/agent/PITFALLS.md`                    | Грабли, на которые уже наступали (деньги, Drizzle, кошельки, даты, тесты)                                                         |
| 5   | `apps/api/AGENTS.md` и `apps/web/AGENTS.md` | Локальная карта бэкенда/фронта: модули, фичи, тесты, границы                                                                      |
| 6   | `docs/INDEX.md`                             | Курируемый каталог всей документации (полный машинный список — `docs/INDEX.generated.md`)                                         |
| 7   | `docs/DOCS_SYSTEM.md`                       | Как ведётся, обновляется, проверяется и архивируется документация                                                                 |
| 8   | `docs/agent/CONTEXT_MANIFEST.md`            | Что входит в контекст, как добирать знания, границы полноты                                                                       |

Дальше — по задаче: `docs/reference/README.md` (ARCHITECTURE, DATA_MODEL, API, SECURITY, OPERATIONS, TRADING_BOTS, TROUBLESHOOTING),
`docs/runbooks/*`, ADR в `docs/adr/INDEX.md`, активные спецификации и планы в `docs/work/`.

## 3. Команда агентов

Если владелец говорит **«создай новую команду»** или запускает `/team-bootstrap` — читай
`agents/BOOTSTRAP.md`. Правила взаимодействия — `agents/PROTOCOL.md`, роли — `agents/roles/*.md`,
рабочая доска — `docs/state/BOARD.md`, задачи — `docs/state/tasks/`, отчёты — `docs/state/handoffs/`.
Каталог `agents/` — канон; `.opencode/agents/*` и `.opencode/commands/team-*` генерируются `pnpm team:sync`.

## 4. Как вносить изменения (краткий алгоритм)

1. Прочитай `AGENTS.md`, `docs/DOCS_SYSTEM.md`, `docs/state/CURRENT.md`, `docs/agent/CONTEXT_MANIFEST.md` и релевантный модульный гайд.
2. Для команды: задача в `docs/state/tasks/T-###-*.md` (шаблон `agents/templates/task.md`), ветка/worktree.
3. Схема/контракты/архитектура/безопасность → сначала ADR (`agents/templates/adr.md`), затем код.
4. Деньги — только `numeric`/decimal-строки; мутации — с аудитом; ledger append-only; UI-копия русская.
5. Тесты: unit рядом с кодом, DB/e2e — в `apps/api/test` (нужен `NEXTER_TEST_DB=1` и локальный Postgres), Playwright — `apps/e2e` (38 спеков/68 тестов в ветке T-042; production T-041 — 35/58; собирай `apps/web/dist` перед прогоном).
6. Проверки: `pnpm format:check`, `pnpm lint` (включая signal-only guard), `pnpm typecheck`, `pnpm test`, `pnpm build`,
   плюс `pnpm docs:check` и `pnpm team:check` при изменении документации/команды.
7. Документы: обнови `docs/state/CURRENT.md` (если изменилось текущее состояние), запись в
   `docs/journal/YYYY-MM.md`, ADR/spec-статус; старое — в `docs/archive/`, не удаляй безвозвратно.
8. Health-фича (`HEALTH_ENABLED`) и Signal-темы — см. ADR 0114/0116; UI 2.0/Studio удалены, signal-only guard и security-гейты не ослаблять.

## 5. Что читать под конкретный тип задачи

| Задача                      | Документы                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Backend/API/DB              | `apps/api/AGENTS.md`, `docs/reference/{ARCHITECTURE,DATA_MODEL,API}.md`, `packages/db/README.md`, `packages/contracts/README.md`                                                                                                                                                                                                                                                                       |
| Frontend/UI                 | `apps/web/AGENTS.md`, `docs/agent/PITFALLS.md`, `docs/reference/API.md`                                                                                                                                                                                                                                                                                                                                |
| Свопы/трейдинг              | `docs/reference/ARCHITECTURE.md` §6, `docs/reference/SECURITY.md`, `docs/runbooks/swap*.md`, ADR 0092–0101, 0111–0112                                                                                                                                                                                                                                                                                  |
| Боты/стратегии/песочница    | `docs/reference/TRADING_BOTS.md`, `docs/runbooks/sandbox.md`, `packages/strategies/README.md`, `packages/sandbox-core/README.md`                                                                                                                                                                                                                                                                       |
| Финансы/задачи/заметки/сейф | `docs/reference/ARCHITECTURE.md` §8–10, `docs/reference/DATA_MODEL.md`                                                                                                                                                                                                                                                                                                                                 |
| Здоровье (Health)           | ADR 0114, `docs/reference/{API,DATA_MODEL,SECURITY,OPERATIONS}.md`, `docs/runbooks/railway.md`                                                                                                                                                                                                                                                                                                         |
| Signal-темы / дизайн        | ADR 0116/0117, `docs/runbooks/design-new.md`, `apps/web/AGENTS.md`, `docs/state/CURRENT.md` §3; Files V2 (T-041 production `8ad2230`) — ADR 0118, `designs/signal-lab/README.md`; Auth V2 · Feather (T-042 `in_review`, не production) — ADR 0119, `designs/signal-lab/README.md`, `docs/state/handoffs/2026-12-31-T-042.md`; историческая справка — `docs/archive/context-2026-12-26/ui-kit-rules.md` |
| Эксплуатация/деплой/бэкапы  | `docs/reference/OPERATIONS.md`, `docs/runbooks/{operations,railway,restore,security-incident}.md`                                                                                                                                                                                                                                                                                                      |
| Документация/команда        | `docs/DOCS_SYSTEM.md`, `agents/README.md`, `agents/PROTOCOL.md`, `agents/BOOTSTRAP.md`                                                                                                                                                                                                                                                                                                                 |
| Контекст и границы          | `docs/agent/CONTEXT_MANIFEST.md` — что читать обязательно, как добирать контекст, известные пробелы                                                                                                                                                                                                                                                                                                    |

## 6. Нештатные ситуации — куда идти

Сначала остановить изменение/запись, сообщить Team Lead и владельцу; production-действия — только с явного одобрения владельца.
Полная карта — [`docs/runbooks/README.md`](runbooks/README.md).

| Ситуация                                            | Runbook                                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Инцидент безопасности/утечка/компрометация аккаунта | [`security-incident.md`](runbooks/security-incident.md)                                                                               |
| Потерян TOTP или пароль/коды владельца              | [`auth-recovery.md`](runbooks/auth-recovery.md)                                                                                       |
| Сбой деплоя/откат/rollback                          | [`operations.md`](runbooks/operations.md), [`railway.md`](runbooks/railway.md)                                                        |
| Восстановление БД/бэкапа                            | [`restore.md`](runbooks/restore.md)                                                                                                   |
| Своп завис/сбой/allowlist/kill switch               | [`swap.md`](runbooks/swap.md), [`swap-reconciler.md`](runbooks/swap-reconciler.md)                                                    |
| Расхождение ledger с сетью                          | [`reconciliation.md`](runbooks/reconciliation.md)                                                                                     |
| Импорт/песочница/cutover                            | [`notion-import.md`](runbooks/notion-import.md), [`sandbox.md`](runbooks/sandbox.md), [`clean-cutover.md`](runbooks/clean-cutover.md) |
| Пробел в знаниях/устаревший документ                | `docs/DOCS_SYSTEM.md`, `docs-curator`                                                                                                 |
| Аудит проекта / проверка слабых мест                | [`audit.md`](runbooks/audit.md), шаблон `agents/templates/audit-report.md`                                                            |

## 7. Важно про исторические документы

`docs/archive/` (журнал решений `decisions.md`, прежний `agent-guide-2026-11.md`, `superpowers/*`,
`specs-v1/*`, `reviews/*`, `phase-reports/*`, `mega-prompt-v2.1.md`, `uat-mvp1.md`, `context-2026-12-26/` и др.) — **не является
актуальной правдой** и помечено баннерами `HISTORICAL, NOT CURRENT`. Актуальное состояние — только
`docs/state/CURRENT.md`, действующие справочники `docs/reference/*`, `docs/runbooks/*`, `docs/adr/*` и код.
При расхождении верь коду и `docs/state/CURRENT.md`, а расхождение исправляй (или сообщи Lead/Docs Curator).
