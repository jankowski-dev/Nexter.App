---
type: reference
status: current
owner: platform-security
lastVerified: 2026-12-27
sources:
  - docs/archive/legacy/project/operations.md
  - docs/archive/context-2026-12-26/runbook.md
verifyWith:
  - .env.example
  - railway.json
  - .github/workflows/ci.yml
  - packages/db/scripts
  - apps/api/src/main.ts
  - apps/api/src/shared/config/env.ts
---

# Операции и эксплуатация

> Справочник по окружениям, переменным, миграциям, бэкапам, мониторингу, флагам и откату.
> Пошаговые процедуры — `docs/runbooks/`. Прежняя версия — `docs/archive/legacy/project/operations.md`.
> Известные residual-риски собраны в `docs/state/CURRENT.md` §5.

## 1. Топология и деплой

- **Production:** Railway, один сервис `@nexter/api` (Dockerfile) + PostgreSQL 17.
  API раздаёт собранный SPA из `apps/web/dist`; отдельного worker-процесса нет.
- API URL: `https://nexter.up.railway.app`; Railway healthcheck — `/ready`.
- Watch patterns: `apps/api/**`, `apps/web/**`, `packages/**`, `Dockerfile`, lock/workspace-файлы, `railway.json`.
- Pre-deploy: `node packages/db/dist/migrate.js` под owner-ролью (`MIGRATION_DATABASE_URL`);
  приложение работает под ролью `nexter_app` (`DATABASE_URL`): SELECT/INSERT/UPDATE + ограниченный DELETE,
  без владения таблицами и без `CREATE` на schema `public`.
- Viber-бот — отдельный сервис в репозитории `Nexter.Bot` (Railway-проект); он вызывает `/api/v1/bot/*` по `BOT_API_TOKEN`.
- `ENABLE_DOCS=true` включает `/api/docs` только в development/test.

## 2. Переменные окружения (основные)

См. полный список в `.env.example`. Критичные:

| Переменная                                                                                      | Назначение                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `DATABASE_URL`                                                                                  | Подключение API (роль `nexter_app`)                         |
| `MIGRATION_DATABASE_URL`                                                                        | Миграции pre-deploy (owner/DDL роль)                        |
| `SETUP_TOKEN`                                                                                   | Первичная настройка owner                                   |
| `AUTH_ENCRYPTION_KEY`                                                                           | AES-256-GCM для TOTP/recovery-секретов; 32 байта base64/hex |
| `APP_URL`                                                                                       | Origin для cookie/CSRF/CORS                                 |
| `SESSION_TTL_DAYS` / `SESSION_PENDING_TTL_MINUTES`                                              | Срок сессии / pending-до-2FA (15)                           |
| `ENABLE_DOCS`                                                                                   | Swagger (dev/test only)                                     |
| `SWAP_ENABLED`, `SWAP_EXECUTION_ENABLED`, `SWAP_ETHEREUM_EXECUTION_ENABLED`, `SWAP_KILL_SWITCH` | Гейты свопов                                                |
| `SWAP_WALLET_ALLOWLIST`, `SWAP_*_ROUTER/EXECUTOR_ALLOWLIST`, `SWAP_SELECTOR_ALLOWLIST`          | Allowlist свопов                                            |
| `SWAP_STEP_UP_THRESHOLD_USD`                                                                    | Порог step-up TOTP ($500)                                   |
| `BSC_RPC_URL`, `ETHEREUM_RPC_URL`, `BSC_LOGS_RPC_URL`, `ETHEREUM_LOGS_RPC_URL`                  | RPC/индексер                                                |
| `KYBERSWAP_API_KEY`, `WALLETCONNECT_PROJECT_ID`                                                 | Внешние провайдеры                                          |
| `MARKET_QUOTES_ENABLED`, `MARKET_QUOTE_*`                                                       | Котировки (DexScreener/CoinGecko/GeckoTerminal)             |
| `RECONCILIATION_ENABLED`                                                                        | On-chain индексер/сверка                                    |
| `SWAP_RECONCILER_ENABLED`, `SWAP_RECONCILER_DRY_RUN`, `SWAP_REPAIR_ENABLED`                     | Reconciler/repair (см. runbook)                             |
| `BOT_RUNNER_ENABLED`, `BOT_RUNNER_INTERVAL_SECONDS`, `BOT_SAMPLE_RETENTION_DAYS`                | Бумажные роботы                                             |
| `SANDBOX_ENABLED`                                                                               | Песочница (presets + replay)                                |
| `PORTFOLIO_SNAPSHOTS_ENABLED`                                                                   | Снапшоты/equity                                             |
| `VIBER_CAPITAL_ALERTS_ENABLED`, `VIBER_CAPITAL_ALERTS_DRY_RUN`                                  | Капитал-алерты                                              |
| `BOT_API_TOKEN`                                                                                 | Server-to-server токен для `/bot/*`                         |
| `DEEPSEEK_BASE_URL`                                                                             | Опциональный base URL DeepSeek                              |
| `UI_V2_ENABLED`                                                                                 | UI 2.0 для Studio (default `true`; kill switch)             |
| `HEALTH_ENABLED`                                                                                | Раздел «Здоровье» `/api/v1/health/*` (default `false`)      |
| `VERSION`                                                                                       | Версия в `/health` (default `0.1.0`)                        |
| `BACKUP_ENCRYPTION_KEY`                                                                         | Только backup/restore-скрипты; не в API                     |

Секреты — в Railway Variables и локальном `.env`, не в репозитории.

## 3. Миграции

- Генерация: `pnpm db:generate`; применение: `pnpm db:migrate` (локально) / `node packages/db/dist/migrate.js` (pre-deploy).
- Merged-состояние 2026-12-27: **68 миграций** (последняя `0067_health_section`), **87 таблиц**. Аддитивные
  `0066_owner_ui_finance` (`trade_groups.hidden_at`, `finance_accounts.include_in_capital`) и `0067_health_section`
  (5 health-таблиц + 5 колонок `habits`) не переписывают данные и инертны для предыдущего образа; destructive-миграции —
  только ADR, бэкап, restore-проверка и явное одобрение владельца.
- Перед production-миграцией: encrypted backup → restore на временной БД → pre-deploy миграция →
  `/ready`, схема, гранты `nexter_app` (включая Health: `health_profiles`/`health_meal_plan_entries`/`health_workout_days`
  без DELETE, `health_habit_logs` без UPDATE, `habits` без DELETE) → запись в `docs/journal/YYYY-MM.md` и `docs/state/CURRENT.md`.
- Production-факты в `CURRENT.md` — последний зафиксированный деплой (2026-12-12, 66 миграций); merged-состояние
  ожидает деплоя; upstream-архив `context-2026-12-26` упоминает прод-деплой 2026-12-26 с 68 миграциями — сверить с Railway.
- Гранты приложению на новые таблицы/колонки добавляются явно (SELECT/INSERT/UPDATE; DELETE осознанно).
- Rollback: предыдущий Docker-образ; аддитивные таблицы/колонки могут оставаться спящими; для Health — `HEALTH_ENABLED=false`.

## 4. Бэкапы и восстановление

- Цели: RPO 1 час, RTO 4 часа; учения — ежеквартально и перед destructive-миграцией.
- Слои: Railway PITR (основной путь для последних часов/дней) + ежедневный шифрованный `pg_dump`
  (`packages/db/scripts/backup.mjs`, AES-256-GCM, формат `NEXTER1|IV|tag|ciphertext`) + месячные копии 12 месяцев.
- Off-site: Cloudflare R2 (write-only токен, lifecycle 30 daily / 12 monthly), ключ `BACKUP_ENCRYPTION_KEY` —
  вне репозитория. Потеря ключа делает дампы невосстановимыми.
- **Residual:** расписание cron/PITR в репозитории не подтверждено; RPO 1 час одним ручным дампом не обеспечивается.
  Настроить до продакшн-эксплуатации (см. `docs/runbooks/restore.md`).
- Проверка восстановления: `pg_restore --list`/restore в новую БД, сверка counts/sums/orphans, повторные миграции;
  CI выполняет restore-drill и smoke шифрованного бэкапа.

## 5. Мониторинг и диагностика

- `/health` (liveness; JSON для probe, `Accept: text/html` → 302 `/health/nutrition`), `/ready` (DB readiness).
- `/ui-config.js` и `/theme.js` — `no-store`, проверять флаги `UI_V2_ENABLED`/`HEALTH_ENABLED` (pre-paint).
- Логи — pino JSON (без query и секретов); искать `status=5xx`, `auth.rate_limited`, `SWAP_*`, `IMPORT_*`, `HEALTH_*`.
- Sentry — 5xx/неожиданные ошибки API (секреты редактируются; веб Sentry не отправляет).
- Внутренние экраны: `/settings/audit`, `/settings/data-quality`, `/settings/system-status`.
- `external_api_calls` — 429/5xx KyberSwap/CoinGecko; `swap_events` — state machine свопов.
- Известный gap: нет метрик/трейсинга/алертов на 5xx, свежесть котировок/бэкапа и зависшие свопы;
  наблюдаемость ограничена логами/Sentry и ручными проверками.

## 6. Feature flags и аварийные переключатели

| Переменная                                                   | Эффект                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `SWAP_KILL_SWITCH=true`                                      | Немедленно остановить исполнение свопов                                         |
| `SWAP_EXECUTION_ENABLED=false`                               | Запретить BSC execution                                                         |
| `SWAP_ETHEREUM_EXECUTION_ENABLED=false`                      | Запретить Ethereum execution                                                    |
| `MARKET_QUOTES_ENABLED=false`                                | Остановить refresher котировок (цены останутся последними)                      |
| `RECONCILIATION_ENABLED=false`                               | Остановить индексер/сверку                                                      |
| `SWAP_RECONCILER_ENABLED=false`, `SWAP_REPAIR_ENABLED=false` | Отключить reconciler/repair                                                     |
| `PORTFOLIO_SNAPSHOTS_ENABLED=false`                          | Остановить снапшоты                                                             |
| `BOT_RUNNER_ENABLED=false`                                   | Остановить тики бумажных роботов (данные сохраняются)                           |
| `SANDBOX_ENABLED=false`                                      | Скрыть/остановить песочницу                                                     |
| `UI_V2_ENABLED=false`                                        | Kill switch UI 2.0 для Studio (Signal всегда UI 2.0)                            |
| `HEALTH_ENABLED=false`                                       | Скрыть «Здоровье»; data-API `/api/v1/health/*` → 404; `/health/status` доступен |

## 7. Мониторинг-чеклист и эксплуатационные ограничения

- Ежедневно: `/ready`, 5xx, аномалии auth, наличие свежего бэкапа, отсутствие negative balances/unverified spike,
  подтверждённые свопы без accounting.
- Еженедельно: аудит-аномалии, свежесть котировок, доля 429, `pnpm audit --prod --audit-level=high`.
- Ограничения: PITR/ежедневный cron — residual; in-memory edge rate limit не распределён;
  reconciliation не правит ledger автоматически; TRON/Solana manual-only; фоновые задачи живут внутри API
  (при остановленном API тиков нет); retention есть только у `bot_*`; файлы хранятся в Postgres;
  Health-таблицы (5) и колонки `habits` (5) additive; дублирующие Health-индексы оставлены до отдельной migration cleanup.
