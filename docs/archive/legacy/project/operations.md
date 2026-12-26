> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# Операции и эксплуатация

## 1. Окружения и деплой

- Production: Railway project `generous-radiance`, API + Postgres. API URL: `https://nexter.up.railway.app`. Viber-бот — отдельный проект `Viber-Bot's` (сервис `Nexter.Bot`).
- API собирается из `Dockerfile`; pre-deploy запускает `node packages/db/dist/migrate.js` с `MIGRATION_DATABASE_URL`.
- API раздаёт SPA из `apps/api/public`; Railway watch patterns API: `apps/api/**`, `apps/web/**`, `packages/**`.
- Production API использует роль `nexter_app` (SELECT/INSERT/UPDATE, ограниченный DELETE). Миграции выполняются owner-ролью через `MIGRATION_DATABASE_URL`.
- `ENABLE_DOCS=true` включает `/api/docs` только в development/test.

## 2. Переменные окружения

Основные (см. `apps/api/src/shared/config/env.ts`):

| Переменная                                          | Назначение                                       |
| --------------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL`                                      | подключение API к БД                             |
| `MIGRATION_DATABASE_URL`                            | pre-deploy миграции (owner/DDL)                  |
| `SETUP_TOKEN`                                       | первичная настройка owner                        |
| `AUTH_ENCRYPTION_KEY`                               | шифрование TOTP/recovery/сессий                  |
| `APP_URL`                                           | origin для cookie/CSRF/CORS                      |
| `SESSION_TTL_DAYS`                                  | срок полной сессии                               |
| `SESSION_PENDING_TTL_MINUTES`                       | срок pending-сессии до 2FA (15)                  |
| `ENABLE_DOCS`                                       | Swagger                                          |
| `SWAP_ENABLED`                                      | включить swap-модуль                             |
| `SWAP_EXECUTION_ENABLED`                            | разрешить execution (BSC)                        |
| `SWAP_ETHEREUM_EXECUTION_ENABLED`                   | разрешить execution Ethereum                     |
| `SWAP_KILL_SWITCH`                                  | аварийный стоп                                   |
| `SWAP_STEP_UP_THRESHOLD_USD`                        | порог step-up TOTP                               |
| `SWAP_WALLET_ALLOWLIST`                             | разрешённые wallet addresses                     |
| `SWAP_ROUTER_ALLOWLIST` / `SWAP_EXECUTOR_ALLOWLIST` | allowlist контрактов                             |
| `MARKET_QUOTES_ENABLED`                             | фоновые котировки                                |
| `MARKET_QUOTE_INTERVAL_SECONDS`                     | DEX refresh (60)                                 |
| `MARKET_QUOTE_COINGECKO_INTERVAL_SECONDS`           | CoinGecko refresh (600)                          |
| `COINGECKO_API_KEY`                                 | demo/pro key; strongly recommended (public 429s) |
| `GECKOTERMINAL_BASE_URL`                            | fallback daily candles (GeckoTerminal)           |
| `GECKOTERMINAL_TIMEOUT_MS`                          | GeckoTerminal timeout (default 5000)             |
| `BSC_RPC_URL` / `ETHEREUM_RPC_URL`                  | RPC                                              |
| `WALLETCONNECT_PROJECT_ID`                          | WalletConnect                                    |
| `RECONCILIATION_ENABLED`                            | on-chain indexer                                 |
| `PORTFOLIO_SNAPSHOTS_ENABLED`                       | daily snapshots + hourly equity points           |
| `PORTFOLIO_SNAPSHOT_INTERVAL_SECONDS`               | hourly bucket capture interval                   |
| `VIBER_CAPITAL_ALERTS_ENABLED`                      | ±5% capital alert worker (default true)          |
| `VIBER_CAPITAL_ALERTS_DRY_RUN`                      | log alerts without enqueue (default false)       |
| `VIBER_CAPITAL_ALERTS_INTERVAL_SECONDS`             | sampling window (default 300)                    |
| `BOT_API_TOKEN`                                     | bearer-токен для `/api/v1/bot/*`                 |
| `NOTIFICATION_POLL_SECONDS` (Nexter.Bot)            | Viber outbox poll, default 15                    |
| `VIBER_TOKEN` / `VIBER_USER_ID` (Nexter.Bot)        | Viber credentials, never in the API              |
| `BOT_RUNNER_ENABLED`                                | paper-runner ботов (default true)                |
| `BOT_RUNNER_INTERVAL_SECONDS`                       | интервал тика (default 60)                       |
| `BOT_SAMPLE_RETENTION_DAYS`                         | retention samples (default 30)                   |
| `SANDBOX_ENABLED`                                   | strategy factory UI + replay worker              |
| `DEEPSEEK_BASE_URL`                                 | optional DeepSeek base URL                       |
| `BACKUP_ENCRYPTION_KEY`                             | только для backup/restore, не в API              |

Секреты хранятся в Railway Variables и локальном `.env`, не в репозитории.

## 3. Миграции

```bash
npx pnpm@10.20.0 db:generate   # после изменения schema
npx pnpm@10.20.0 db:migrate    # локально
```

- Миграции аддитивные; destructive изменения требуют ADR, бэкапа и явного approval.
- Перед production-миграцией:
  1. сделать encrypted backup;
  2. проверить restore на временной БД;
  3. применить миграцию pre-deploy;
  4. проверить `/ready`, схему, гранты `nexter_app`;
  5. записать миграцию/бандл и итог деплоя в `docs/journal/YYYY-MM.md` и обновить `docs/state/CURRENT.md` (не в `AGENTS.md`).
- Production restore-проверка: `pg_restore` в `nexter_restore_check_*`, сравнить counts/sums, затем `dropdb`.
- `0054` (UX batch) добавляет `viber_notifications`, `portfolio_equity_points` и шесть Viber-полей в `settings`; применена в production 2026-11-25 (55 миграций). Гранты: SELECT/INSERT/UPDATE, без DELETE. Порядок: encrypted backup/restore → API → `Nexter.Bot` (он использует новые `/bot/notifications/*`). Hourly equity начинает собираться с момента миграции/деплоя, старые часы не синтезируются. Откат — предыдущий образ/бот; таблицы остаются инертными.

## 4. Бэкапы

```bash
DATABASE_URL=... BACKUP_ENCRYPTION_KEY=... BACKUP_OUTPUT_DIR=./backups \
  node packages/db/scripts/backup.mjs
```

- Формат: `NEXTER1 | IV | tag | ciphertext` (AES-256-GCM).
- Ключ вне репозитория (owner-controlled secure location; Railway secret в production).
- RPO 1 час, RTO 4 часа. Одноразовый дамп не заменяет расписание/PITR.
- Restore: stop writes → decrypt → `pg_restore` → verify counts/sums → switch traffic.
- Не хранить plaintext-дампы дольше проверки.

## 5. Мониторинг

- `/health` — процесс жив.
- `/ready` — БД доступна.
- Railway logs: pino JSON; искать `status=5xx`, `auth.rate_limited`, `SWAP_*`, `IMPORT_*`, `Market quote upsert failed`.
- Sentry: 5xx/неожиданные ошибки (секреты редактируются).
- `external_api_calls`: 429/5xx KyberSwap/CoinGecko.
- `swap_events`: state machine обменов.
- `audit_log`: бизнес-мутации.
- `/settings/data-quality`: negative balances, unverified assets, missing gas.
- `/settings/system-status`: quote freshness, bot ticks/errors, swap/indexer state, provider error rates.
- `users.last_totp_step` and `audit_log` trigger: TOTP replay protection and append-only audit history.
- `settings.audio_max_mb` (default 8, max 20) is the effective Viber audio limit; `Nexter.Bot` reports `maxAudioMb` in its status and must be at least as high as the API setting.

## 6. Feature flags и аварийные переключатели

- `SWAP_KILL_SWITCH=true` — остановить execution.
- `SWAP_EXECUTION_ENABLED=false` — запретить BSC execution.
- `SWAP_ETHEREUM_EXECUTION_ENABLED=false` — запретить Ethereum.
- `MARKET_QUOTES_ENABLED=false` — остановить refresher (котировки останутся последними).
- `RECONCILIATION_ENABLED=false` — остановить indexer.
- `PORTFOLIO_SNAPSHOTS_ENABLED=false` — остановить snapshots.
- `BOT_RUNNER_ENABLED=false` — остановить paper-ботов без остановки API. Позиции и история сохраняются; боты остаются `running`, но не тикают. Для полного стопа лучше остановить каждого бота в UI.
- `BOT_RUNNER_INTERVAL_SECONDS` — увеличить при нагрузке; стратегии увидят более редкие тики.
- `BOT_SAMPLE_RETENTION_DAYS` — уменьшить при росте `bot_quote_samples`.

## 7. Rollback

- Frontend-only: redeploy previous image; миграции обычно аддитивные, могут остаться.
- API: redeploy previous image; проверить `/ready` и ключевые страницы.
- БД: предпочтителен forward fix; restore только для destructive-миграции/инцидента.
- При rollback свопа: сначала drain active/unaccounted orders, затем менять image; иначе старый image не сможет корректно трекать Ethereum orders.

## 8. Регулярные проверки

- ежедневно: `/ready`, 5xx, auth anomalies, backup exists/plausible, no negative balances/unverified spike, confirmed swaps with null accounting.
- еженедельно: audit anomalies, quote freshness, provider 429 rate.
- ежеквартально: restore drill; review secrets/roles.

## 9. Известные эксплуатационные ограничения

- PITR/ежедневный cron бэкап — residual; настроить до go-live.
- In-memory rate limit/quote guard не масштабируется на несколько API-реплик; при масштабировании нужен Redis/Postgres advisory lock.
- Reconciliation не исправляет ledger автоматически.
- Native TRON/Solana — manual-only, не входят в swap/indexer.
- Paper-боты и фоновые pollers работают внутри API; при остановленном API тиков нет. Один тик защищён advisory lock, но при нескольких репликах все они должны иметь доступ к одной БД.
- `bot_quote_samples`, `bot_events` и `bot_equity_snapshots` очищаются по retention на каждом тике; при остановленном runner очистка не выполняется.
- Боты не влияют на реальный ledger; их P&L нельзя использовать для налогов или отчётов.
