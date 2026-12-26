# Nexter — актуальное состояние (единственный «текущий срез»)

> Обновлено: 2026-12-27 (структурная переработка файлов завершена 2026-12-26 — T-020 `done`, план в `docs/archive/work/plans/`; 2026-12-27 — локально проверены DB-backed e2e и Playwright, `finance.spec.ts` синхронизирован с IA и Playwright 16/16 PASS (T-025), lint 0 errors/0 warnings (T-026), `AUDIT-REPORT-2026-12-06.md` удалён; продукт, API, схема БД и production не менялись).
> Последние зафиксированные product-deploy факты — 2026-12-12. Перед релизом/аудитом сверяй с Railway и кодом.
> История изменений — `docs/journal/YYYY-MM.md`; решения — `docs/adr/`; правила — `AGENTS.md`.
> Не добавляй сюда хронологию деплоев — только актуальные факты. Устаревшее переноси в журнал/архив.

## 1. Продукт

- Приватное **однопользовательское** приложение личных финансов: без публичной регистрации и мультитенантности (`users_singleton_unique`).
- UI на русском; первичная навигация и заголовки разделов — на английском; базовая крипто-валюта — USD, личные финансы — BYN.
- Основные контуры: крипто-ledger и FIFO-лоты; свопы DEX (BSC первый, Ethereum второй; некастодиально через WalletConnect/Tangem); портфель/токены/ордера/журнал/статистика; бумажные роботы; бумажная Песочница (presets + исторические прогоны); личные финансы BYN; задачи/заметки/привычки/сейф/файлы; ИИ-настройки DeepSeek; Viber-уведомления и аудиозаметки (внешний бот в отдельном репозитории `Nexter.Bot`).
- Удалённые модули (ADR 0090/0098): `ИИ-торговля`, бэктест роботов, live-режим Песочницы и Stage 3. Таблицы `ai_*`, `bot_backtest_runs` и колонки `backtestDefault*`/часть `automation_*` остаются спящими — не использовать и не удалять без ADR/бэкапа.

## 2. Топология

- **Один deployable-сервис** `@nexter/api` (Railway): NestJS 11 + Fastify, раздаёт собранный React SPA из `apps/web/dist` и API `/api/v1`.
- **PostgreSQL 17** (Drizzle ORM). Последняя миграция — `0065_files.sql`; production-факт 2026-12-12: 66 миграций, `/health` и `/ready` 200, bundle `assets/index-_grPtD4E.js`, последний зафиксированный deploy `da46f24` / `18f816a5-3012-4849-b1fe-b66e13d13f38` (rollback-образ `a0a3610c-a4d4-4a87-adca-7c56c46f8d89`, `e5e3a57`).
- **Отдельного worker-процесса нет.** Фоновые задачи — in-process интервальные сервисы под PostgreSQL advisory locks: котировки, история, индексер, swap tracker/reconciler/repair, pending-orders/protection, paper-боты, капитал-алерты, снапшоты, sandbox replay worker thread.
- **Роли БД:** приложение ходит под `nexter_app` (SELECT/INSERT/UPDATE + ограниченный DELETE); миграции pre-deploy — под owner-ролью (`MIGRATION_DATABASE_URL`). `audit_log` защищён append-only триггером.
- **Внешние зависимости:** DexScreener, CoinGecko (в production нет API-ключа — возможны 429), GeckoTerminal (дневные свечи), KyberSwap Aggregator, BSC/Ethereum RPC, NBRB, DeepSeek, WalletConnect Cloud, Viber-бот.

## 3. Навигация и UI (актуальная IA)

- Разделы: **Dashboard** (`/dashboard`) · **Trading** (`/trading/*`) · **Finance** (`/finance/*`) · **Workspace** (`/workspace/*`) · **Settings** (`/settings/*`).
- **Trading:** `Обзор` (`/trading`), `Токены` (`/trading/tokens`), `Ордера` (`/trading/orders`, read-only), `Журнал` (`/trading/journal`, вкладки `Обмен / Пополнение / Вывод`), `Роботы` (`/trading/robots`), `Песочница` (`/trading/sandbox`: `Стратегии` + `Прогон`). `/trading/operations` → редирект на `/trading/journal`; `/swap` → `/trading`.
- **Finance:** `Обзор`, `Операции`, `Счета`, `Категории`, `Статистика`; подвкладки Finance/Crypto.
- **Workspace:** `Задачи` (календарь/список, повторяющиеся серии, вложения), `Заметки` (Markdown-подобный редактор, вложения, аудио), `Секреты` (Vault: клиентское AES-256-GCM шифрование), `Файлы` (серверное хранилище в Postgres, до 10 МБ/файл, группы по типам).
- **Settings:** безопасность, интерфейс (4 темы: Светлая/Тёмная/Студия/Финансовый), ИИ, аккаунты, аудит, система, качество данных, общие, бухгалтерия, финансы и курсы, рынок, трейдинг, роботы, токены, стратегии, задачи, уведомления, экспорт, Viber, данные, диагностика.
- Легаси-маршруты и старые вкладки «Крипты» (6–7 вкладок, `/portfolio#...`) — **устарели**; см. `docs/archive/agent-guide-2026-11.md` с осторожностью.

## 4. Ключевые инварианты (детали — в `AGENTS.md`)

- Нет приватных ключей/seed/подписи на сервере; подпись только в кошельке владельца.
- Деньги — decimal-строки и Postgres `numeric`, без JS float.
- Каждая мутация аудируется; ledger append-only; исправления — новыми операциями.
- Свопы: allowlist кошельков/роутеров/executor/селекторов, проверка calldata/симуляция/minOut/price-impact/gas, step-up TOTP > $500, per-chain флаги, kill switch (`SWAP_KILL_SWITCH`). Проверки повторяются на сервере.
- Paper-боты и песочница изолированы от реального ledger (`bot_*`, `sandbox_*`); `@nexter/sandbox-core` не импортирует `apps/*`, AI и trading-bots.
- Стратегии — код-реестр в `packages/strategies` (14 стратегий, Zod-параметры); live-автоторговля отсутствует.
- Секреты — только env/зашифрованные настройки; Vault шифруется в браузере; файлы хранятся в Postgres без шифрования (осознанный выбор владельца).

## 5. Известные проблемы и остаточные риски (на 2026-12-27)

- **Бэкапы/PITR:** скрипты шифрованного дампа (`packages/db/scripts/backup.mjs`), restore-drill и CI-проверки есть; **расписание** ежедневного бэкапа/PITR в репозитории не подтверждено — в `docs/reference/OPERATIONS.md` §9 зафиксировано как residual. RPO 1 час одним ручным дампом не обеспечивается.
- **Наблюдаемость:** pino-логи, Sentry в API (traces 0.1), страницы диагностики в UI; метрик/трейсинга/алертов на 5xx и свежесть данных нет; веб не отправляет ошибки в Sentry.
- **Масштабируемость:** in-memory rate limit в `main.ts` (кроме DB-backed auth-лимитов) не распределён; фоновая обработка в процессе API; ~48 мест polling на фронте; single-replica топология.
- **Тесты:** CI поднимает Postgres и гоняет DB-backed e2e; без `NEXTER_TEST_DB=1` они пропускаются (205 skipped в обычном прогоне). Coverage-гейтов и нагрузочных тестов нет. Локальная проверка 2026-12-27 на одноразовых БД: DB-backed API — 96 файлов / 590 тестов passed, 3 skipped, 0 содержательных падений; единственный сбой — таймаут `afterAll` 10 с в `sandbox-disabled.e2e.spec.ts` под параллельной нагрузкой Playwright, изолированный повтор PASS (1/1). Полный Playwright (Chromium, 16 спек) — **16/16 passed** (5.3–5.6 мин): после T-025 `finance.spec.ts` синхронизирован с фактической IA (`/finance` — обзор, `/finance/statistics` — «Чистый капитал»/периоды/график), прежнее pre-existing падение устранено. `imports`/`phase5`/`swap` — 3/3 PASS. Проверяй фактическое состояние перед релизом.
- **Код и структура (без изменения поведения/API/схемы; итог структурной переработки 2026-12-26):**
  - Удалены мёртвые артефакты: `apps/worker/` отсутствует (фоновые задачи — in-process под advisory locks); `packages/ui/` удалён (вариант A; workspace 9 проектов; `cn()` — `apps/web/src/lib/utils.ts`).
  - API-фасады + доменные подмодули (публичные API/DI/контракты/аудит/security-гейты 1:1):
    - `swap/swap.service.ts` 2932 → 174 + `swap-service/*` (17 файлов, 43–550; крупнейший `build.ts` 550); `swap/swap-tracking.service.ts` 1877 → 91 + `swap-tracking/*` (5 файлов, 39–537);
    - `imports/notion-import.service.ts` 1778 → 115 + `notion-import.{parser,preview,commit,commit-ledger,rollback,control}.ts`;
    - `accounting/ledger.service.ts` 1405 → 268 + `ledger.{postings,fifo,trade-groups,reporting,types}.ts` (46–571);
    - `finance/finance.service.ts` 1440 → 175 + `finance.{accounts,categories,transactions,transfers,journal,summary,shared,types}.ts` (36–438; курсы — `finance-fx-rates.service.ts`);
    - `trading-bots/trading-bots.service.ts` 1486 → 156 + `trading-bots.{bots,bots-write,positions,trades,stats,telemetry,shared}.ts` (64–379);
    - `watchlist/watchlist.service.ts` 1176 → 130 + `watchlist.{entries,groups,discovery,chart,icon,shared}.ts` (8–551);
    - `auth/auth.service.ts` 1037 → 220 + `auth.{setup,login,sessions,recovery,shared}.ts` (100–427).
  - Web: `features/trade/token-trade-drawer.tsx` 2248 → 1192 + `token-trade-drawer/*` (13 модулей, 36–243); `features/testing/testing-page.tsx` 1277 → 592 + `testing-page/*` (6 модулей, 50–433); `features/import/import-page.tsx` 808 → 219 + `import-page/*` (10 модулей, 11–173); `apps/web/src/lib/api.ts` 1404 → `lib/api/` (`core.ts` 161 + 18 доменных модулей 6–233, крупнейший `finance.ts` 233 + `index.ts` + `boundaries.test.ts`).
  - Данные/контракты: `packages/db/src/schema/index.ts` 2311 → re-export 15 доменных файлов (82 таблицы, крупнейший `bots.ts` 504; DDL/миграции не менялись); `packages/contracts/src` 36 плоских файлов → 23 доменные подпапки (27 модулей/shared + 9 тестов) + `index.ts` barrel; compatibility-шимы удалены.
  - Фичи: 22 каталога (8 routed + 14 nested-used; целых legacy-unused/duplicate нет); удалены 3 orphan-модуля + 3 orphan-теста (−393 строки); маршруты и UI 1:1; кластер имён `trade`/`trades`/`trading` и обёртка `components/robots-tab.tsx` сохранены (рекомендации — отдельными задачами).
  - Границы (ESLint-плагин `nexter`, `eslint.config.mjs`): `FEATURE_CROSS_IMPORT_BASELINE` 51, `API_INTERNAL_CROSS_IMPORT_BASELINE` 11, `COMPONENT_FEATURE_COMPOSITION_ALLOWLIST` 1, `FILE_SIZE_BASELINE` 42 (файлы >600 строк; warning `max-lines` >600; рост сверх baseline/новый файл >600 — warning); self-test `scripts/lint/boundaries-selftest.mjs` 20 проверок входит в `pnpm lint`; после T-026 `pnpm lint` — 0 errors / 0 warnings.
- **Данные:** файлы/вложения в Postgres (рост БД/бэкапов); retention только у `bot_*`; `audit_log`, `external_api_calls`, `market_history` растут бессрочно.
- **Документация:** полностью переработана 2026-12-26 по методике `docs/DOCS_SYSTEM.md`: новые справочники `docs/reference/*`, runbook'и `docs/runbooks/*`, нормализованный реестр ADR 0001–0111; вся прежняя документация и оригиналы — в `docs/archive/` с баннерами HISTORICAL. Справочники/локальные гайды актуализированы после структурной переработки (T-020). Полный drift-аудит справочников — регулярная обязанность docs-curator.
- **Зависимости:** один DEX-агрегатор (KyberSwap); CoinGecko без API-ключа; игнорируемая CVE `GHSA-fc5q-39xc-vjpf` (picomatch, нет патча) — принятый риск, см. `docs/reference/SECURITY.md`.

## 6. Проверка актуальности

```bash
pnpm docs:check && pnpm team:check     # документация/команда (без сборки)
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Перед изменением этого файла: обнови дату, перенеси устаревшие факты в журнал, не превращай `CURRENT.md`
в хронологию. Если факт нельзя подтвердить кодом/командой — помечай «requires verification».
