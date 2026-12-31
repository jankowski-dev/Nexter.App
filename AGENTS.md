# Nexter — Agent Guide

Рабочий контракт AI-агента в репозитории; читай перед любой задачей. Правила команды — `agents/PROTOCOL.md`;
актуальное состояние — `docs/state/CURRENT.md`; вход — `docs/START_HERE.md`; каталог — `docs/INDEX.md`.

> **«Создай новую команду» / bootstrap team / `/team-bootstrap`:** прочитай `agents/BOOTSTRAP.md` и выполни шаги.
> `agents/` — канон Team OS (роли, протокол, шаблоны); `.opencode/agents/*` и `.opencode/commands/team-*`
> генерируются `pnpm team:sync`; не редактируй вручную.

## Что это

Приватное **однопользовательское** приложение личных финансов: крипто-ledger и FIFO-лоты,
некастодиальные DEX-свопы (BSC первый, Ethereum второй; WalletConnect/Tangem), портфель/токены/ордера/журнал/статистика,
бумажные торговые роботы, независимая бумажная Песочница (Sandbox V2: пресеты + исторические прогоны),
личные финансы BYN (счета, капитал-аккаунты, статистика) с курсами НБРБ, задачи/заметки/привычки/сейф/файлы,
уведомления/Viber-аудиозаметки, DeepSeek-настройки, Health-раздел «Здоровье» (`/health/nutrition`; флаг `HEALTH_ENABLED`, ADR 0114).
UI на русском; первичная навигация и заголовки разделов — на английском; базовая крипто-валюта — USD.
Темы (ADR 0116): только Signal (по умолчанию, светлая) и Signal Dark; Studio, UI 2.0 и классические
Light/Dark/Financial удалены (legacy-значения `nexter-theme` мигрируют в `theme.js`). Дизайн — только общие примитивы
`apps/web/src/components/ui/*` и семантические `--nx-*` токены, без самодельных контролов
(историческая справка — `docs/archive/context-2026-12-26/ui-kit-rules.md`). Дизайн-платформа (ADR 0117):
Signal (default/fallback) и Signal Lab (Settings V3 + Files V2 T-041, production `8ad2230`/`feb5231c`; Auth V2 T-042 `in_review`, AppLock ADR 0119, не prod).
Стек: pnpm-монорепо, NestJS 11 + Fastify, PostgreSQL 17 + Drizzle, React 19 + Vite + TanStack, TypeScript strict.

- Один deployable-сервис `@nexter/api` (Railway) + PostgreSQL; раздаёт SPA. Отдельного worker нет: фоновые задачи — in-process под advisory locks.
- Удалённые модули (ADR 0090/0098): `ИИ-торговля`, бэктест ботов, live-режим Песочницы и Stage 3. Не воссоздавать; таблицы `ai_*`, `bot_backtest_runs` и спящие колонки `backtestDefault*` не трогать без ADR/бэкапа.

## Порядок чтения

- `AGENTS.md` → `docs/START_HERE.md` → `docs/state/CURRENT.md` → `docs/reference/ARCHITECTURE.md` → `docs/agent/PITFALLS.md` → `apps/{api,web}/AGENTS.md`.
- Методика — `docs/DOCS_SYSTEM.md`; контекст/границы — `docs/agent/CONTEXT_MANIFEST.md`; нештатные ситуации — `docs/runbooks/README.md`.
- Upstream-контекст `docs/context/` перенесён в `docs/archive/context-2026-12-26/` (HISTORICAL); активная правда — `docs/state/CURRENT.md`, `docs/reference/*`, ADR.
- Команда: `agents/PROTOCOL.md`, своя роль в `agents/roles/`, карточка в `docs/state/tasks/`.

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
apps/api                NestJS/Fastify API + раздача SPA; 24 модуля в src/modules (health + health-data)
apps/web                React 19 + Vite + TanStack; 23 feature-каталога, темы Signal/Signal Dark
apps/e2e                Playwright acceptance tests (38/68; prod T-041 — 35/58)
packages/contracts      общие Zod-схемы и типы API/web (доменные подпапки)
packages/db             Drizzle-схема (16 доменных файлов, 88 таблиц), 69 миграций (prod 69/88), backup/restore/provision
packages/config         корневой env-лоадер
packages/strategies     реестр 14 стратегий (Zod-параметры)
packages/sandbox-core   независимый paper-движок (без импортов apps/*/AI/trading-bots)
agents/                 Team OS: роли, протокол, bootstrap, шаблоны команд (канон)
.opencode/              адаптеры OpenCode (генерируются из agents/)
docs/                   START_HERE, state, journal, reference, runbooks, agent, adr, work, archive (история)
```

## Команды

Используй `npx pnpm@10.20.0`, если pnpm не установлен глобально (`PNPM="npx pnpm@10.20.0"`).

```bash
$PNPM install
$PNPM dev                 # build:packages + dev всех пакетов
$PNPM build
$PNPM typecheck
$PNPM lint                # eslint + boundaries self-test + signal-only guard
$PNPM test
$PNPM format:check
$PNPM db:generate
$PNPM db:migrate
$PNPM team:sync && $PNPM team:check
$PNPM docs:index && $PNPM docs:check
```

DB-backed e2e в `apps/api/test` требуют `NEXTER_TEST_DB=1`, `DATABASE_URL`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY` и локальный/CI Postgres; без флага они пропускаются. Playwright (`apps/e2e`) требует собранный `apps/web/dist`; после правок `packages/contracts` собирай пакет перед typecheck API/web (`pnpm build:packages`).

## Конвенции

- TypeScript strict; English identifiers/comments; Russian UI copy; английские primary nav/секции.
- Zod — входы/выходы; контракты в `@nexter/contracts` (pair with `apiFetch`), без `any` в API-слое фронта; Drizzle напрямую; деньги — decimal.
- Малые сфокусированные изменения; один worktree/ветка на задачу (`feat/T-###-slug`, `fix/...`, `docs/...`).
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; длинные журналы — 20 строк + `Ещё`; фоновые сервисы — `setInterval` + advisory locks (отдельный worker — только по ADR).

## Работа команды и завершение задач

- Роли, RACI, статусы, SLA, watchdog — `agents/PROTOCOL.md`; доска — `docs/state/BOARD.md`, карточки — `docs/state/tasks/T-###-*.md`, отчёты — `docs/state/handoffs/`.
- **Никакого «тихого завершения»:** работа не завершена без handoff-файла, обновлённого BOARD и сообщения Lead (`[T-###][DONE|BLOCKED|NEEDS_DECISION]`). Только Lead переводит задачу в `done`. Параллельная работа — после фиксации контрактов; один файл в единицу времени — один агент.

## Документация: где что писать

- **Актуальное состояние** — `docs/state/CURRENT.md` (единственный срез; обновляется при релизах/значимых изменениях; без хронологии деплоев).
- **История/evidence** — `docs/journal/YYYY-MM.md` (шаблон `agents/templates/journal-entry.md`); **ADR** — `docs/adr/` (`agents/templates/adr.md`, индекс `docs/adr/INDEX.md`).
- **Требования/планы** — активные: `docs/work/{specs,plans}/` (frontmatter со статусом) → после завершения/отмены в `docs/archive/work/`; старые и upstream-планы/спеки (2026-12-14…26) — `docs/archive/superpowers/`.
- **Эксплуатация** — `docs/runbooks/*`, `docs/reference/OPERATIONS.md`; **каталог** — `docs/INDEX.md` (курируемый), `docs/INDEX.generated.md` (`pnpm docs:index`); **команда** — `agents/**` (+ `pnpm team:sync`).
- **Архив** — `docs/archive/` (`decisions.md`, `agent-guide-2026-11.md`, `reviews/`, `specs-v1/`, `superpowers/`, `work/`, `context-2026-12-26/` и др. — не актуальная правда). Ничего не удаляй безвозвратно — переноси в архив с пометкой. Перед завершением docs-задачи: `pnpm docs:check && pnpm team:check`.

## Definition of Done

- Acceptance criteria выполнены; scope соблюдён; тесты добавлены/обновлены и проходят.
- `format:check`, `lint`, `typecheck`, `test`, `build` проходят (или зафиксировано, почему не запускались).
- Миграция (если есть) проверена, есть ADR и план backup/restore/rollback; аудит мутаций написан; ошибки обработаны; UI-копия русская; секретов нет.
- `docs/state/CURRENT.md`, запись в `docs/journal/YYYY-MM.md`, ADR/spec-статус, runbook обновлены; handoff + BOARD + отчёт Lead сформированы.
- Для swap/vault/import/bot/sandbox — ревью `platform-security`; feature flag и rollback-план где применимо; Stage 3 удалён (ADR 0098).
