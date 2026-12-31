# Nexter

Приватное однопользовательское (single-owner) приложение личных финансов: крипто-портфель и FIFO-ledger,
некастодиальные DEX-свопы (BSC, Ethereum) через WalletConnect/Tangem, бумажные торговые роботы,
независимая бумажная «Песочница» (Sandbox V2: исторические прогоны стратегий), личные финансы в BYN,
задачи/заметки/привычки/сейф/файлы, уведомления/Viber-аудиозаметки, DeepSeek-настройки
и Health-раздел «Здоровье» (`/health/nutrition`, флаг `HEALTH_ENABLED`, ADR 0114).
Темы (ADR 0116): только Signal (default, светлая) и Signal Dark; Studio, UI 2.0 и классические Light/Dark/Financial удалены.
Дизайн — общий UI Kit (`components/ui/*`, `--nx-*` токены).

> **Актуальное состояние проекта и правила работы** — в [`docs/state/CURRENT.md`](docs/state/CURRENT.md)
> и [`AGENTS.md`](AGENTS.md). Быстрый вход для агента/разработчика: [`docs/START_HERE.md`](docs/START_HERE.md).
> Каталог документации: [`docs/INDEX.md`](docs/INDEX.md). Правила AI-команды: [`agents/README.md`](agents/README.md).

## Стек

- Node.js 22.12+ (в Docker/CI — 24), pnpm 10.20, TypeScript strict
- NestJS 11 + Fastify, PostgreSQL 17 + Drizzle ORM, Zod-контракты (`packages/contracts`)
- React 19 + Vite + TanStack Router/Query + Tailwind CSS 4
- Vitest, Supertest, Playwright; Railway + Docker; Cloudflare R2 для бэкапов (план)

## Структура репозитория

```text
apps/api       NestJS API; в production раздаёт собранный SPA
apps/web       React SPA
apps/e2e       Playwright acceptance tests
packages/      contracts, db, config, strategies, sandbox-core
agents/        Team OS: роли AI-команды, протокол, bootstrap, шаблоны (переносимо вместе с проектом)
docs/          START_HERE, state, journal, work, reference, adr, runbooks, agent, archive
.opencode/     адаптеры OpenCode (генерируются из agents/ командой pnpm team:sync)
```

Примечание: фоновые задачи работают внутри API под advisory locks (отдельного worker-процесса нет).
Актуальное состояние (2026-12-31; production T-042 Auth V2 · Feather в Signal Lab — deployment `b2d57cbf-035e-4734-97a6-c74e0217236c`/commit `c43381c`, 69 миграций/88 таблиц, backup/restore-check/rollback/smoke PASS; T-041 Files V2 `8ad2230`/`feb5231c` + `9548afe3…`/`c192475` — предыдущий релиз/rollback-цель, `REMOVED`): 24 API-модуля, 23 web-фичи, 69 миграций/88 таблиц, 38 e2e-спеков/68 тестов, web unit 113 файлов/564 теста, signal-only guard 981.
Auth V2 · Feather: 6 auth-экранов + Feather app-lock (ADR 0119, слот `DesignModule.AppLock`), только Signal Lab; Signal — default/fallback (`.fa-auth`, `LegacyAppLock`); handoff — `docs/state/handoffs/2026-12-31-T-042.md`;
основные продукты/модули и известные остаточные риски (бэкапы/PITR, наблюдаемость и др.) — в `docs/state/CURRENT.md`.
Upstream-контекст `docs/context/` (2026-12-26) — в `docs/archive/context-2026-12-26/` (HISTORICAL).

## Быстрый старт

1. Скопируйте `.env.example` в `.env` и заполните `DATABASE_URL` и секреты (см. `.env.example`).
2. Запустите PostgreSQL: `docker compose up -d postgres`.
3. Установите зависимости и миграции:

```bash
npx pnpm@10.20.0 install
npx pnpm@10.20.0 db:migrate
npx pnpm@10.20.0 dev
```

Web: http://localhost:5173 · API health: http://localhost:3000/health · readiness: http://localhost:3000/ready
(для браузерного HTML `/health` редиректит на `/health/nutrition`; флаги UI/Health — `/ui-config.js`, `no-store`).
Swagger (`/api/docs`) доступен только при `ENABLE_DOCS=true` и `NODE_ENV=development|test`.

## Основные команды

```bash
npx pnpm@10.20.0 build
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 test
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 test:e2e
npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check
```

DB-backed e2e и браузерные auth-тесты требуют отдельную тестовую БД (`NEXTER_TEST_DB=1`, имя БД содержит `test`, хост localhost) — никогда не запускайте их на базе с реальными данными. Подробности — в `docs/START_HERE.md` и `docs/reference/OPERATIONS.md`.

## Документация и AI-команда

- [`docs/START_HERE.md`](docs/START_HERE.md) — с чего начать за 10 минут.
- [`docs/state/CURRENT.md`](docs/state/CURRENT.md) — что происходит в проекте сейчас (единственный актуальный срез).
- Стек и темы (ADR 0116): Signal/Signal Dark; общий UI Kit (`apps/web/src/components/ui/*`, `--nx-*`).
- [`docs/INDEX.md`](docs/INDEX.md) — каталог документации; [`docs/INDEX.generated.md`](docs/INDEX.generated.md) — полный автосписок.
- [`agents/README.md`](agents/README.md) — как устроена команда агентов. Новая сессия + фраза «создай новую команду» → агент выполняет [`agents/BOOTSTRAP.md`](agents/BOOTSTRAP.md) и восстанавливает ту же команду на любой машине.
- Архив/история: `docs/archive/` (все прежние документы, включая upstream Context Pool `context-2026-12-26/`), `docs/journal/` (новые записи), `docs/adr/` (реестр решений).

## Безопасность (кратко)

Нет публичной регистрации; ключи и seed никогда не попадают на сервер; подпись — только в кошельке владельца.
Свопы — allowlist, симуляция, step-up TOTP > $500, per-chain флаги, kill switch. Все мутации аудируются,
`audit_log` append-only. Vault шифруется в браузере. Секреты — только в переменных окружения.
Полные правила и инварианты: [`AGENTS.md`](AGENTS.md), [`docs/reference/SECURITY.md`](docs/reference/SECURITY.md).
