# Nexter — Agent Guide

Рабочий контракт AI-агента в этом репозитории. Читай перед любой задачей.
Правила команды — `agents/PROTOCOL.md`; актуальное состояние — `docs/state/CURRENT.md`;
карта входа — `docs/START_HERE.md`; каталог документов — `docs/INDEX.md`.

> **«Создай новую команду» / bootstrap team / `/team-bootstrap`:** немедленно прочитай
> `agents/BOOTSTRAP.md` и выполни его шаги. Каталог `agents/` — переносимая система правил команды
> (роли, протокол, шаблоны, bootstrap). Адаптеры `.opencode/agents/*` и `.opencode/commands/team-*`
> генерируются из `agents/` командой `pnpm team:sync`; не редактируй их вручную.

## Что это

Приватное **однопользовательское** приложение личных финансов: крипто-ledger и FIFO-лоты,
некастодиальные DEX-свопы (BSC первый, Ethereum второй; WalletConnect/Tangem), портфель/токены/ордера/журнал,
бумажные торговые роботы, независимая бумажная Песочница (пресеты + исторические прогоны),
личные финансы BYN с курсами НБРБ, задачи/заметки/привычки/сейф/файлы, DeepSeek-настройки и Viber-аудиозаметки.
UI на русском; первичная навигация и заголовки разделов — на английском; базовая крипто-валюта — USD.
Стек: pnpm-монорепо, NestJS 11 + Fastify, PostgreSQL 17 + Drizzle, React 19 + Vite + TanStack, TypeScript strict.

- Один deployable-сервис `@nexter/api` (Railway) + PostgreSQL; он же раздаёт SPA. Отдельного worker-процесса нет: фоновые задачи идут in-process под advisory locks.
- Удалённые модули (ADR 0090/0098): `ИИ-торговля`, бэктест ботов, live-режим Песочницы и Stage 3. Не воссоздавать; таблицы `ai_*`, `bot_backtest_runs` и спящие колонки `backtestDefault*` не трогать без ADR/бэкапа.

## Порядок чтения

- `AGENTS.md` (этот файл) → `docs/START_HERE.md` → `docs/state/CURRENT.md`.
- Далее: `docs/reference/ARCHITECTURE.md` → `docs/agent/PITFALLS.md` → `apps/api/AGENTS.md` / `apps/web/AGENTS.md`.
- Методика ведения документации — `docs/DOCS_SYSTEM.md`; контекст/границы — `docs/agent/CONTEXT_MANIFEST.md`; нештатные ситуации — `docs/runbooks/README.md`.
- Для работы в команде: `agents/PROTOCOL.md`, своя роль в `agents/roles/`, task-карточка в `docs/state/tasks/`.

## Непреложные правила

1. Никаких приватных ключей, seed-фраз, ключей подписи или биржевого исполнения на сервере.
2. Нет публичной регистрации.
3. Кошелёк некастодиальный (WalletConnect/Tangem), allowlist; исполнение только за симуляцией, step-up TOTP, per-chain флагами и kill switch. Не ослаблять гейты.
4. Деньги — только decimal-строки / Postgres `numeric`; никогда JS number/float для денег.
5. Каждая мутация аудируется (в той же транзакции); критичные пути — `strict: true`.
6. Ledger append-only; исправления — новыми транзакциями. `audit_log` защищён append-only триггером.
7. Никаких секретов в коде, промптах, логах, скриншотах, отчётах.
8. Production-доступ — только с явного одобрения владельца на конкретную операцию; сначала шифрованный бэкап и зафиксированный rollback.
9. Изменения схемы/данных требуют ADR, миграции и ревью.
10. Деструктивные миграции — только с бэкапом и явным одобрением.
11. Тесты, typecheck и lint должны проходить до merge.
12. Не меняй acceptance-тесты, чтобы скрыть регрессию.
13. Не выдумывай финансовую/налоговую логику.
14. UI-копия — русская; идентификаторы/комментарии — английские.
15. BSC первый, Ethereum второй; токены/кошельки/роутеры/executor/селекторы свопов — allowlist; шаг step-up TOTP > $500.
16. RPO 1 час, RTO 4 часа; известные residual-риски фиксируются в `docs/state/CURRENT.md`.
17. Никакой сторонней аналитики/трекеров.
18. Если неясно — остановись и спроси.

Детали песочницы, роботов, свопов, ledger — в `docs/reference/*`, `docs/runbooks/*` и `docs/agent/PITFALLS.md`.

## Структура репозитория

```text
apps/api                NestJS/Fastify API + раздача SPA; 23 модуля в src/modules
apps/web                React 19 + TanStack Router/Query + Tailwind; features/*
apps/e2e                Playwright acceptance tests
packages/contracts      общие Zod-схемы и типы API/web
packages/db             Drizzle-схема, миграции, backup/restore/provision скрипты
packages/config         корневой env-лоадер
packages/strategies     реестр 14 стратегий (Zod-параметры)
packages/sandbox-core   независимый paper-движок (без импортов apps/*/AI/trading-bots)
agents/                 Team OS: роли, протокол, bootstrap, шаблоны команд (канон)
.opencode/              адаптеры OpenCode (генерируются из agents/)
docs/                   START_HERE, state, journal, project, adr, runbooks, agent, archive, superpowers
```

## Команды

Используй `npx pnpm@10.20.0`, если pnpm не установлен глобально.

```bash
npx pnpm@10.20.0 install
npx pnpm@10.20.0 dev                 # build:packages + dev всех пакетов
npx pnpm@10.20.0 build
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 test
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 db:generate
npx pnpm@10.20.0 db:migrate
npx pnpm@10.20.0 team:sync && npx pnpm@10.20.0 team:check
npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check
```

DB-backed e2e в `apps/api/test` требуют `NEXTER_TEST_DB=1`, `DATABASE_URL`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY` и локальный/CI Postgres; без флага они пропускаются. После правок `packages/contracts` собирай пакет перед typecheck API/web (`pnpm build:packages`).

## Конвенции

- TypeScript strict; English identifiers/comments; Russian UI copy; английские primary nav/секции.
- Zod для валидации входов/выходов; контракты — в `@nexter/contracts` (pair with `apiFetch`), без `any` в API-слое фронта.
- Drizzle напрямую, без репозиториев сверх существующих сервисов; деньги — decimal.
- Небольшие сфокусированные изменения; один worktree/ветка на задачу (`feat/T-###-slug`, `fix/...`, `docs/...`).
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; длинные журналы — 20 строк + `Ещё`.
- Фоновые сервисы — `setInterval` + advisory locks; не добавляй отдельный worker без ADR.

## Работа команды и завершение задач

- Роли, RACI, статусы, SLA и watchdog — `agents/PROTOCOL.md`. Доска — `docs/state/BOARD.md`, карточки — `docs/state/tasks/T-###-*.md`, отчёты — `docs/state/handoffs/`.
- **Никакого «тихого завершения»:** работа не завершена, пока нет handoff-файла, обновлённого BOARD и структурированного сообщения Lead (`[T-###][DONE|BLOCKED|NEEDS_DECISION]`). Только Team Lead переводит задачу в `done`.
- Параллельная работа — только после фиксации контрактов; один файл в единицу времени редактирует один агент.

## Документация: где что писать

- **Актуальное состояние** — `docs/state/CURRENT.md` (единственный срез; обновляется при релизах/значимых изменениях; без хронологии деплоев).
- **История/evidence** — `docs/journal/YYYY-MM.md` (короткие записи по шаблону `agents/templates/journal-entry.md`).
- **Архитектурные «почему»** — ADR в `docs/adr/` (шаблон `agents/templates/adr.md`; индекс — `docs/adr/INDEX.md`).
- **Требования/планы** — новые активные: `docs/work/specs/` и `docs/work/plans/` (frontmatter со статусом); после завершения/отмены — в `docs/archive/work/`; старые (до 2026-12-26) — `docs/archive/superpowers/`.
- **Эксплуатация** — `docs/runbooks/*`, `docs/reference/OPERATIONS.md`.
- **Каталог** — `docs/INDEX.md` (курируемый); `docs/INDEX.generated.md` генерируется `pnpm docs:index`.
- **Команда** — `agents/**` (канон); после правок ролей/команд — `pnpm team:sync`.
- **Архив** — `docs/archive/` (вся история: `decisions.md`, `agent-guide-2026-11.md`, `reviews/`, `specs-v1/`, `superpowers/`, `work/` и др. — не актуальная правда). Ничего не удаляй безвозвратно — переноси в архив с пометкой.
- Перед завершением задачи с изменениями документации/команды: `pnpm docs:check && pnpm team:check`.

## Definition of Done

- Acceptance criteria задачи выполнены; scope соблюдён.
- Unit/integration/E2E тесты добавлены/обновлены и проходят.
- `format:check`, `lint`, `typecheck`, `test`, `build` проходят (или зафиксировано, почему проверка не запускалась).
- Миграция (если есть) проверена, есть ADR и план backup/restore/rollback.
- Аудит мутаций написан; ошибки обработаны; UI-копия русская; секретов нет.
- `docs/state/CURRENT.md` (если изменилось текущее состояние), запись в `docs/journal/YYYY-MM.md`, ADR/spec-статус, runbook обновлены; handoff + BOARD + отчёт Lead сформированы.
- Для swap/vault/import/bot/sandbox — ревью `platform-security`; feature flag и rollback-план где применимо; Stage 3 остаётся удалённым (ADR 0098).
