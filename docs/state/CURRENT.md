# Nexter — актуальное состояние (единственный «текущий срез»)

> Обновлено: 2026-12-27 (в `refactor/file-structure-rework` влит `origin/main`: 120 коммитов — Signal/UI 2.0, Health, Sandbox V2, finance/trading redesign; конфликты разрешены, локальная структурная переработка сохранена. **Merged-состояние не задеплоено**; production-факты ниже — последний зафиксированный в этом файле деплой 2026-12-12, обновить после факта).
> История изменений — `docs/journal/YYYY-MM.md`; решения — `docs/adr/`; правила — `AGENTS.md`.
> Upstream-контекст `docs/context/` (2026-12-26) и новые upstream-планы/спеки (2026-12-14…26) перенесены в `docs/archive/` — это история, не активная правда.
> Не добавляй сюда хронологию деплоев — только актуальные факты. Устаревшее переноси в журнал/архив.

## 1. Продукт

- Приватное **однопользовательское** приложение личных финансов: без публичной регистрации и мультитенантности (`users_singleton_unique`).
- UI на русском; первичная навигация и заголовки разделов — на английском; базовая крипто-валюта — USD, личные финансы — BYN.
- Основные контуры: крипто-ledger и FIFO-лоты (dust write-off); свопы DEX (BSC первый, Ethereum второй; некастодиально через WalletConnect/Tangem); портфель/токены/ордера/журнал/статистика; бумажные роботы; бумажная Песочница (Sandbox V2: пресеты + исторические прогоны + отчёты); личные финансы BYN (счета, категории, журнал, статистика, капитал-аккаунты); задачи/заметки/привычки/сейф/файлы; уведомления/Viber-аудиозаметки; ИИ-настройки DeepSeek; Health-раздел «Здоровье» (Питание/Тренировки/Привычки/Статистика; флаг `HEALTH_ENABLED`, ADR 0114).
- Внешний Viber-бот — в отдельном репозитории `Nexter.Bot`; API вызывает `/api/v1/bot/*` по `BOT_API_TOKEN`.
- Удалённые модули (ADR 0090/0098): `ИИ-торговля`, бэктест роботов, live-режим Песочницы и Stage 3. Таблицы `ai_*`, `bot_backtest_runs` и колонки `backtestDefault*`/часть `automation_*` остаются спящими — не использовать и не удалять без ADR/бэкапа.

## 2. Топология

- **Один deployable-сервис** `@nexter/api` (Railway): NestJS 11 + Fastify, раздаёт собранный React SPA из `apps/web/dist` и API `/api/v1`. Отдельного worker-процесса нет: фоновые задачи — in-process интервальные сервисы под PostgreSQL advisory locks (котировки, история, индексер, swap tracker/reconciler/repair, pending-orders/protection, paper-боты, капитал-алерты, снапшоты, sandbox replay worker thread).
- **API-модули:** 24 каталога в `apps/api/src/modules` (включая `health` — `/health`, `/ready` и `health-data` — `/api/v1/health/*`); `app.module.ts` подключает 23 доменных модуля напрямую, `market-data` — через `WatchlistModule`.
- **PostgreSQL 17** (Drizzle ORM). Merged-состояние 2026-12-27: **68 миграций** (последняя `0067_health_section`), **87 таблиц**, **16 доменных файлов схемы** (`packages/db/src/schema/*.ts` + re-export `index.ts`). Аддитивные миграции: `0066_owner_ui_finance` (`trade_groups.hidden_at`, `finance_accounts.include_in_capital`), `0067_health_section` (5 health-таблиц + 5 колонок `habits`: `icon`, `color`, `schedule_mode`, `schedule_days`, `note`). DDL существующих таблиц не переписывался.
- **Production (последний зафиксированный в `CURRENT.md` деплой — 2026-12-12; merged-состояние ожидает деплоя):** 66 миграций (последняя `0065_files.sql`), `/health` и `/ready` 200, bundle `assets/index-_grPtD4E.js`, deploy `da46f24` / `18f816a5-3012-4849-b1fe-b66e13d13f38` (rollback-образ `a0a3610c-a4d4-4a87-adca-7c56c46f8d89`, `e5e3a57`). В `docs/archive/context-2026-12-26/current-state.md` (HISTORICAL, upstream) зафиксирован более поздний прод-срез 2026-12-26: deploy `cc216e19-cf21-42bc-86de-1a550bc01e45` (`0a37b2b`), 68 миграций, `HEALTH_ENABLED=true`, bundle `assets/index-CZRou28S.js`; перед деплоем merged-состояния сверить с Railway и обновить раздел по факту.
- **Роли БД:** приложение ходит под `nexter_app` (SELECT/INSERT/UPDATE + ограниченный DELETE); миграции pre-deploy — под owner-ролью (`MIGRATION_DATABASE_URL`). `audit_log` защищён append-only триггером.
- **Внешние зависимости:** DexScreener, CoinGecko (в production нет API-ключа — возможны 429), GeckoTerminal (дневные свечи), KyberSwap Aggregator, BSC/Ethereum RPC, NBRB, DeepSeek, WalletConnect Cloud, Viber-бот.

## 3. Навигация и UI (актуальная IA)

- **Первичная навигация:** **Dashboard** (`/dashboard`) · **Trading** (`/trading/*`) · **Finance** (`/finance/*`) · **Workspace** (`/workspace/*`) · **Здоровье** (`/health/*`, только при `HEALTH_ENABLED=true`) · **Settings** (`/settings/*`).
- **Темы (ADR 0115):** `Signal` (по умолчанию, светлая), `Signal Dark`, `Studio`. Классические Light/Dark/Financial удалены; сохранённые значения мигрируют в `theme.js` до отрисовки. Signal всегда работает в UI 2.0; Studio — с опциональным UI 2.0 и серверным kill switch `UI_V2_ENABLED` (legacy Studio — путь отката). `/ui-config.js` и `/theme.js` отдаются `no-store`; флаги `__NEXTER_UI_V2_ENABLED__`, `__NEXTER_HEALTH_ENABLED__`.
- **UI 2.0 scope (`data-ui-scope`):** `settings-workspace` (`/settings*`, `/workspace*`, `/health*`), `trading-finance` (`/trading*`, `/dashboard`, `/import`, `/finance*`); auth/lock-экраны вне scope. Дизайн — общие примитивы `apps/web/src/components/ui/*` и семантические `--nx-*` токены (без самодельных контролов; историческая справка — `docs/archive/context-2026-12-26/ui-kit-rules.md`).
- **Trading:** `Обзор` (`/trading`, alias `/trading/overview`), `Токены` (`/trading/tokens`), `Ордера` (`/trading/orders`), `Журнал` (`/trading/journal`), `Статистика` (`/trading/statistics`), `Роботы` (`/trading/robots`), `Песочница` (`/trading/sandbox`: UI 2.0 — `SandboxV2Page` (журнал/визард/отчёт/библиотека/токены), legacy UI — `SandboxPage` (`Стратегии` + `Прогон`)). `/trading/operations` → редирект на `/trading/journal`; `/swap` → `/trading`.
- **Finance:** `Обзор` (`/finance`, `/finance/overview`), `Журнал` (`/finance/journal`), `Счета` (`/finance/accounts`; внутри — `Счета / Категории`), `Статистика` (`/finance/statistics`). `/finance/operations` → `/finance/journal`; `/finance/categories` → `/finance/accounts?section=categories`; `/finance/statistics?view=crypto` → `/trading/statistics`.
- **Workspace:** `Задачи` (`/workspace/tasks`), `Заметки` (`/workspace/notes`), `Секреты` (`/workspace/secrets`, Vault: клиентское AES-256-GCM шифрование), `Файлы` (`/workspace/files`, серверное хранилище в Postgres, до 10 МБ/файл, без шифрования — выбор владельца).
- **Здоровье (`/health` → `/health/nutrition`, при `HEALTH_ENABLED=true`):** вкладки `Питание / Тренировки / Привычки / Статистика`; данные только реальные (owner-scoped, strict audit, привычки soft-archive). При `HEALTH_ENABLED=false` пункт навигации скрыт, UI показывает disabled-экран, data-API отдаёт `404 HEALTH_DISABLED`; `GET /api/v1/health/status` остаётся доступным (auth). `GET /health` вне `/api/v1` — liveness JSON для probe и `302 → /health/nutrition` для браузерного HTML (`Accept: text/html`); `GET /ready` — БД.
- **Settings:** безопасность, интерфейс (темы Signal/Signal Dark/Studio + Signal-предпочтения: плотность/акцент/тикер/live/motion/reset), ИИ, аккаунты, аудит, система, качество данных, общие, бухгалтерия, финансы и курсы, рынок, трейдинг, роботы, токены, стратегии, задачи, уведомления, экспорт, Viber, данные, диагностика.
- **Легаси-маршруты** и старые вкладки «Крипты» (`/portfolio#...`, 6–7 вкладок) — **устарели**; см. `docs/archive/agent-guide-2026-11.md` с осторожностью.

## 4. Ключевые инварианты (детали — в `AGENTS.md`)

- Нет приватных ключей/seed/подписи на сервере; подпись только в кошельке владельца.
- Деньги — decimal-строки и Postgres `numeric`, без JS float.
- Каждая мутация аудируется; ledger append-only; исправления — новыми операциями.
- Свопы: allowlist кошельков/роутеров/executor/селекторов, проверка calldata/симуляция/minOut/price-impact/gas, step-up TOTP > $500, per-chain флаги, kill switch (`SWAP_KILL_SWITCH`). Проверки повторяются на сервере. Kyber build идёт без провайдерской gas-estimation (`enableGasEstimation: false`) — первый ERC-20 sell возвращает `APPROVAL_REQUIRED` (ADR 0112).
- Paper-боты и песочница изолированы от реального ledger (`bot_*`, `sandbox_*`); `@nexter/sandbox-core` не импортирует `apps/*`, AI и trading-bots. Live-режим и Stage 3 удалены (ADR 0098).
- Стратегии — код-реестр в `packages/strategies` (14 стратегий, Zod-параметры); live-автоторговля отсутствует.
- Секреты — только env/зашифрованные настройки; Vault шифруется в браузере; файлы хранятся в Postgres без шифрования.
- Health (ADR 0114): только owner-scoped личные метрики, strict audit (`health.*`), привычки только soft-archive (без hard delete), additive-миграция; не медицинская рекомендация и не финансовая логика.
- UI: legacy-ветки Studio не ломать; Signal всегда UI 2.0; общие UI Kit примитивы и `--nx-*` токены; `health`-роуты lazy.

## 5. Известные проблемы и остаточные риски (на 2026-12-27)

- **Бэкапы/PITR:** скрипты шифрованного дампа (`packages/db/scripts/backup.mjs`), restore-drill и CI-проверки есть; **расписание** ежедневного бэкапа/PITR в репозитории не подтверждено — в `docs/reference/OPERATIONS.md` §4 зафиксировано как residual. RPO 1 час одним ручным дампом не обеспечивается. Перед деплоем merged-состояния — свежий шифрованный бэкап и запись rollback-плана.
- **Наблюдаемость:** pino-логи, Sentry в API (traces 0.1), страницы диагностики в UI; метрик/трейсинга/алертов на 5xx и свежесть данных нет; веб не отправляет ошибки в Sentry.
- **Масштабируемость:** in-memory rate limit в `main.ts` (кроме DB-backed auth-лимитов) не распределён; фоновая обработка в процессе API; polling на фронте; single-replica топология.
- **Тесты (merged-состояние):** `apps/e2e/tests` — **30 спеков / 44 Playwright-теста**; `apps/api/test` — 33 `*.e2e.spec.ts` (включая `health-data.e2e.spec.ts`, `health-disabled.e2e.spec.ts`, `tasks-list.e2e.spec.ts`); `apps/api/src` — 79 `*.spec.ts`; `apps/web/src` — 112 тест-файлов; `packages/contracts/src` — 11 тест-файлов. DB-backed e2e в `apps/api/test` требуют `NEXTER_TEST_DB=1` и локальный/CI Postgres (без флага пропускаются). До merge локальные прогоны 2026-12-27: DB-backed API PASS (96 файлов/590 passed, 3 skipped; флейк `afterAll` изолированно PASS); upstream-архив 2026-12-26: web 113/595, полный Playwright 44/44 на `nexter_test_pw`. **На merged-ветке полный `test`/Playwright не перепроверялись — requires verification перед релизом**; coverage-гейтов и нагрузочных тестов нет.
- **Код и структура (итог merge 2026-12-27; поведение/API/схема поверх merged-состояния не менялись):**
  - Удалены мёртвые артефакты: `apps/worker/` отсутствует (фоновые задачи — in-process под advisory locks); `packages/ui/` удалён (workspace 8 проектов; `cn()` — `apps/web/src/lib/utils.ts`).
  - API-фасады + доменные подмодули сохранены после merge (публичные API/DI/контракты/аудит/security-гейты 1:1):
    - `swap/swap.service.ts` (174) + `swap-service/*` (17 файлов); `swap/swap-tracking.service.ts` (91) + `swap-tracking/*` (5 файлов);
    - `imports/notion-import.service.ts` (115) + `notion-import.{parser,preview,commit,commit-ledger,rollback,control}.ts`;
    - `accounting/ledger.service.ts` (279) + `ledger.{postings,fifo,trade-groups,reporting,types}.ts` + `ledger.dust.ts` + `dust-policy.ts`;
    - `finance/finance.service.ts` (186) + `finance.{accounts,categories,transactions,transfers,journal,summary,shared,types}.ts` + `finance-statistics.ts`;
    - `trading-bots/trading-bots.service.ts` (144) + `trading-bots.{bots,bots-write,positions,trades,stats,telemetry,shared}.ts`;
    - `watchlist/watchlist.service.ts` (130) + `watchlist.{entries,groups,discovery,chart,icon,shared}.ts`;
    - `auth/auth.service.ts` (220) + `auth.{setup,login,sessions,recovery,shared}.ts`.
  - Web: `features/import/import-page.tsx` (219) + `import-page/*` (10) сохранены; `apps/web/src/lib/api.ts` 1404 → `lib/api/` (`core.ts` 161 + 18 доменных модулей + `index.ts` + `boundaries.test.ts`) сохранён; `strategy-params` — в `lib/strategy-params.ts`. `features/trade/token-trade-drawer.tsx` и `features/testing/testing-page.tsx` временно возвращены к upstream-монолитам (3907 и 1114 строк) из-за 120-коммитного дрейфа — наша разбивка (`token-trade-drawer/*` 13 модулей, `testing-page/*` 6) отложена.
  - Данные/контракты: `packages/db/src/schema/index.ts` → re-export **16 доменных файлов** (87 таблиц, включая `health.ts`); `packages/contracts/src` → **24 доменные подпапки** (включая `health/`) + `index.ts` barrel; compatibility-шимы удалены.
  - Фичи: **24 каталога** (9 routed: `auth`, `dashboard`, `finance`, `health`, `import`, `settings`, `trades`, `trading`, `workspace`; 14 nested-used; `reports/reports-page.tsx` из upstream сейчас без импортов — orphan, требует проверки/отдельной задачи, не удалять без решения). Маршруты и UI соответствуют IA; кластер имён `trade`/`trades`/`trading` и обёртка `components/robots-tab.tsx` сохранены.
  - Границы (ESLint-плагин `nexter`, `eslint.config.mjs`): `FEATURE_CROSS_IMPORT_BASELINE` 51, `API_INTERNAL_CROSS_IMPORT_BASELINE` 11, `COMPONENT_FEATURE_COMPOSITION_ALLOWLIST` 1, `FILE_SIZE_BASELINE` 42 (заморожены; self-test `scripts/lint/boundaries-selftest.mjs` — 20 проверок в `pnpm lint`). После возврата upstream-монолитов ожидаемы `max-lines` warning'и (`token-trade-drawer.tsx` 3907 > baseline 1192; `testing-page.tsx` 1114 > 600) — не поднимать baseline молча; переразбить/обновить baseline отдельной задачей с ревью. `pnpm lint` на merged-ветке — requires verification.
- **Health residual (ADR 0114, низкий риск):** в нескольких Health-путях guard читает состояние до транзакции (гонка только single-owner); дублирующие индексы `health_measurements_user_date_idx`/`health_meal_plan_entries_user_date_idx` намеренно оставлены (кандидат на отдельную migration cleanup); `audit_log` хранит Health-метрики в `before`/`after` (owner-only).
- **Известные pre-existing проблемы (upstream 2026-12-26, требуют проверки на merged):** в полном `apps/api/test/swap.e2e.spec.ts` есть несвязанное падение `links a swap to selected close groups` (порядок `closeGroupIds`); targeted swap/approval-тесты проходят — отдельный API-батч. `features/reports/reports-page.tsx` из upstream не импортируется текущей IA (orphan) — не удалять без решения владельца/Lead.
- **Данные:** файлы/вложения в Postgres (рост БД/бэкапов); retention только у `bot_*`; `audit_log`, `external_api_calls`, `market_history` растут бессрочно; Health-таблицы/колонки additive (5 таблиц + 5 колонок `habits`).
- **Флаги:** `UI_V2_ENABLED` (default true; kill switch только для Studio — Signal всегда UI 2.0), `HEALTH_ENABLED` (default false; в upstream-архиве прод `true` — сверить), `SANDBOX_ENABLED` (default true), swap-флаги (`SWAP_ENABLED=false`, `SWAP_EXECUTION_ENABLED=false`, `SWAP_ETHEREUM_EXECUTION_ENABLED=false`, `SWAP_KILL_SWITCH=false`), `RECONCILIATION_ENABLED=false`, `SWAP_RECONCILER_ENABLED=false` (dry-run), `BOT_RUNNER_ENABLED=true`, `MARKET_QUOTES_ENABLED=true`.
- **Документация:** переработана 2026-12-26 по `docs/DOCS_SYSTEM.md`; после merge 2026-12-27 актуализирована под 120-коммитное состояние (24 модуля/фичи, 68 миграций/87 таблиц, Health, UI 2.0/темы, Sandbox V2, архив `context-2026-12-26`). ADR 0112–0115 из upstream — в исходном upstream-формате (без нормализованного frontmatter); `docs/adr/README.md` всё ещё указывает следующий номер 0112 — отдельная задача docs-curator/analyst. Полный drift-аудит справочников — регулярная обязанность docs-curator.
- **Зависимости:** один DEX-агрегатор (KyberSwap); CoinGecko без API-ключа; игнорируемая CVE `GHSA-fc5q-39xc-vjpf` (picomatch, нет патча) — принятый риск, см. `docs/reference/SECURITY.md`.

## 6. Проверка актуальности

```bash
pnpm docs:check && pnpm team:check     # документация/команда (без сборки)
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Перед изменением этого файла: обнови дату, перенеси устаревшие факты в журнал, не превращай `CURRENT.md`
в хронологию. Если факт нельзя подтвердить кодом/командой — помечай «requires verification».
