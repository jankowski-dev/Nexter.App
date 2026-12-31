---
type: reference
status: current
owner: platform-security
lastVerified: 2026-12-31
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

| Переменная                                                                                      | Назначение                                                                                                        |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                  | Подключение API (роль `nexter_app`)                                                                               |
| `MIGRATION_DATABASE_URL`                                                                        | Миграции pre-deploy (owner/DDL роль)                                                                              |
| `SETUP_TOKEN`                                                                                   | Первичная настройка owner                                                                                         |
| `AUTH_ENCRYPTION_KEY`                                                                           | AES-256-GCM для TOTP/recovery-секретов; 32 байта base64/hex                                                       |
| `APP_URL`                                                                                       | Origin для cookie/CSRF/CORS                                                                                       |
| `SESSION_TTL_DAYS` / `SESSION_PENDING_TTL_MINUTES`                                              | Срок сессии / pending-до-2FA (15)                                                                                 |
| `ENABLE_DOCS`                                                                                   | Swagger (dev/test only)                                                                                           |
| `SWAP_ENABLED`, `SWAP_EXECUTION_ENABLED`, `SWAP_ETHEREUM_EXECUTION_ENABLED`, `SWAP_KILL_SWITCH` | Гейты свопов                                                                                                      |
| `SWAP_WALLET_ALLOWLIST`, `SWAP_*_ROUTER/EXECUTOR_ALLOWLIST`, `SWAP_SELECTOR_ALLOWLIST`          | Allowlist свопов                                                                                                  |
| `SWAP_STEP_UP_THRESHOLD_USD`                                                                    | Порог step-up TOTP ($500)                                                                                         |
| `BSC_RPC_URL`, `ETHEREUM_RPC_URL`, `BSC_LOGS_RPC_URL`, `ETHEREUM_LOGS_RPC_URL`                  | RPC/индексер                                                                                                      |
| `KYBERSWAP_API_KEY`, `WALLETCONNECT_PROJECT_ID`                                                 | Внешние провайдеры                                                                                                |
| `MARKET_QUOTES_ENABLED`, `MARKET_QUOTE_*`                                                       | Котировки (DexScreener/CoinGecko/GeckoTerminal)                                                                   |
| `RECONCILIATION_ENABLED`                                                                        | On-chain индексер/сверка                                                                                          |
| `SWAP_RECONCILER_ENABLED`, `SWAP_RECONCILER_DRY_RUN`, `SWAP_REPAIR_ENABLED`                     | Reconciler/repair (см. runbook)                                                                                   |
| `BOT_RUNNER_ENABLED`, `BOT_RUNNER_INTERVAL_SECONDS`, `BOT_SAMPLE_RETENTION_DAYS`                | Бумажные роботы                                                                                                   |
| `SANDBOX_ENABLED`                                                                               | Песочница (presets + replay)                                                                                      |
| `PORTFOLIO_SNAPSHOTS_ENABLED`                                                                   | Снапшоты/equity                                                                                                   |
| `VIBER_CAPITAL_ALERTS_ENABLED`, `VIBER_CAPITAL_ALERTS_DRY_RUN`                                  | Капитал-алерты                                                                                                    |
| `BOT_API_TOKEN`                                                                                 | Server-to-server токен для `/bot/*`                                                                               |
| `DEEPSEEK_BASE_URL`                                                                             | Опциональный base URL DeepSeek                                                                                    |
| `HEALTH_ENABLED`                                                                                | Раздел «Здоровье» `/api/v1/health/*` (default `false`)                                                            |
| `FILES_QUOTA_BYTES`                                                                             | Квота хранилища файлов, байты (int 1 МиБ–10 ГиБ; default 512 МиБ = 536870912; пустое → default; T-041 production) |
| `VERSION`                                                                                       | Версия в `/health` (default `0.1.0`)                                                                              |
| `BACKUP_ENCRYPTION_KEY`                                                                         | Только backup/restore-скрипты; не в API                                                                           |

Секреты — в Railway Variables и локальном `.env`, не в репозитории.

## 3. Миграции

- Генерация: `pnpm db:generate`; применение: `pnpm db:migrate` (локально) / `node packages/db/dist/migrate.js` (pre-deploy).
- Production и исходники HEAD `8ad2230` (2026-12-31): **69 миграций** (последняя `0068_files_v2`: `file_folders`,
  `files.folder_id/favorite/deleted_at`, `file_folders_unique_name ... NULLS NOT DISTINCT`, гранты `nexter_app`
  SELECT/INSERT/UPDATE/DELETE на `file_folders` и `files`), **88 таблиц** (подтверждено read-only SQL в production,
  `files_count=3`). Аддитивные `0066_owner_ui_finance` (`trade_groups.hidden_at`, `finance_accounts.include_in_capital`),
  `0067_health_section` (5 health-таблиц + 5 колонок `habits`) и `0068_files_v2` не переписывают данные и инертны для
  предыдущего образа; destructive-миграции — только ADR, бэкап, restore-проверка и явное одобрение владельца.
  `0068` применена под owner-ролью pre-deploy (`Migrations applied` `2026-12-31T00:49:42.021Z`; окно низкой нагрузки:
  `CREATE INDEX`/FK берут кратковременные блокировки). До неё production T-040 — 68 миграций/87 таблиц.
- Перед production-миграцией: encrypted backup → restore на временной БД → pre-deploy миграция →
  `/ready`, схема, гранты `nexter_app` (включая Health: `health_profiles`/`health_meal_plan_entries`/`health_workout_days`
  без DELETE, `health_habit_logs` без UPDATE, `habits` без DELETE) → запись в `docs/journal/YYYY-MM.md` и `docs/state/CURRENT.md`.
- Production-факты в `CURRENT.md` — последний зафиксированный деплой (2026-12-31, commit `8ad2230`, deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3`, T-041 Files V2 в Signal Lab + папки/корзина/квота/inline, image `sha256:594cd6a0…`, 69 миграций, 88 таблиц; preDeploy `Migrations applied` `2026-12-31T00:49:42.021Z`; ассеты `index-Cp_iI7zZ.js`/`index-CRUF1Z6Y.css`/lazy `index-DExjgb8B.js`/`index-AXuTf1p7.css` byte-equal; backup/restore-check/smoke PASS). Предыдущий T-040 (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`, образ `sha256:c3aa3157…` = `3ad5c286`) — rollback-цель T-041, помечен Railway `REMOVED`; T-039 `663b7f2f…`/`b164ed2` — `REMOVED`.
- Гранты приложению на новые таблицы/колонки добавляются явно (SELECT/INSERT/UPDATE; DELETE осознанно).
- Rollback: предыдущий Docker-образ; аддитивные таблицы/колонки могут оставаться спящими; для Health — `HEALTH_ENABLED=false`.
  Для T-041 (production `8ad2230`): откат — redeploy образа T-040 (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`,
  `sha256:c3aa3157…`, Railway `REMOVED`) или `git revert 8ad2230`; немедленный fallback UI — Signal / `?nexter-design=signal`;
  схема `0068` остаётся «спящей»; оговорка — старый список не фильтрует `deleted_at` (файлы корзины видны как активные),
  его `DELETE` жёсткий; destructive drop не выполнять.
- **T-042 Auth V2 · Feather (`in_review` в ветке `feat/T-042-auth-feather`, не production; 2026-12-31):** только
  фронтенд — миграций/изменений API/БД/контрактов/новых env нет (69 миграций / 88 таблиц без изменений; production
  остаётся на T-041). Изменения — Signal Lab auth-экраны (`designs/signal-lab/auth/*`, `screens` 6 `auth.*` +
  `AppLock`) и core-инфраструктура слота `DesignModule.AppLock` (ADR 0119: `designs/contract.ts`,
  `lib/app-lock-state.tsx`, `lib/app-lock.tsx` `LegacyAppLock`, `app/root-layout.tsx` `AppLockHost`), адаптер
  `features/auth/auth-v2-data.ts`, scoped CSS-секция `T-042 Auth V2 · Feather`. Signal не тронут → немедленный
  fallback UI — Signal / `?nexter-design=signal`. Rollback: `git revert` коммитов T-042 или redeploy текущего
  production-образа T-041 (`feb5231c-36f8-437f-a55c-d0e1b36647b3` @ `8ad2230`, `sha256:594cd6a0…`). Перед deploy —
  свежий encrypted backup (схема не меняется), после — smoke: `/login?nexter-design=signal-lab` (200, `data-design=signal-lab`,
  lazy signal-lab CSS/JS, маркеры `.sl-auth`/`sl-auth-logo`), `/login` и `/login?nexter-design=signal` (старый
  `.fa-auth`, без `.sl-auth`), invalid design → Signal, deep links `/2fa`, `/setup`, `/setup-2fa`, `/recovery`,
  `/reset-password` → 200 SPA HTML, неавторизованные `/api/v1/auth/me` → 401. QA PASS (круг 2 на `139cc88`); в ветке
  web unit 113/564, e2e 38/68, guard 981, baseline 90/14/1/69; **не проверялось:** production deploy/логин.

## 4. Бэкапы и восстановление

- Цели: RPO 1 час, RTO 4 часа; учения — ежеквартально и перед destructive-миграцией.
- Слои: Railway PITR (основной путь для последних часов/дней) + ежедневный шифрованный `pg_dump`
  (`packages/db/scripts/backup.mjs`, AES-256-GCM, формат `NEXTER1|IV|tag|ciphertext`) + месячные копии 12 месяцев.
- Off-site: Cloudflare R2 (write-only токен, lifecycle 30 daily / 12 monthly), ключ `BACKUP_ENCRYPTION_KEY` —
  вне репозитория. Потеря ключа делает дампы невосстановимыми.
- **Residual:** расписание cron/PITR в репозитории не подтверждено; RPO 1 час одним ручным дампом не обеспечивается.
  Настроить до продакшн-эксплуатации (см. `docs/runbooks/restore.md`).
- Проверка восстановления: `pg_restore --list`/restore в новую БД, сверка counts/sums/orphans, повторные миграции;
  CI выполняет restore-drill и smoke шифрованного бэкапа. С T-041 (production `8ad2230`) дамп включает `file_folders` и новые
  колонки `files`; при полной квоте `FILES_QUOTA_BYTES` (default 512 МиБ) рост дампа ~+680 МиБ (base64) — учитывать
  размер БД/дампа; квота включает корзину (место освобождается только purge/empty). Последний pre-deploy backup
  (2026-12-31): `Backups/prod/dumps/nexter-2026-12-31T00-41-05-774Z.dump.enc` — round-trip OK, `pg_restore --list`
  674 строки/TOC 663/TABLE DATA 99, реальный restore в disposable БД PASS (13.9 c; 87 таблиц/68 миграций, users=1,
  files=3, transactions=987, audit_log=14364, orphans=0) + dry-run миграции `0068` PASS (69/88, `NULLS NOT DISTINCT`,
  files=3); plaintext/temp/БД удалены.

## 5. Мониторинг и диагностика

- `/health` (liveness; JSON для probe, `Accept: text/html` → 302 `/health/nutrition`), `/ready` (DB readiness).
- `/ui-config.js` и `/theme.js` — `no-store`; `/ui-config.js` содержит только `__NEXTER_HEALTH_ENABLED__`, `theme.js` выставляет Signal/Signal Dark до отрисовки.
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
| `HEALTH_ENABLED=false`                                       | Скрыть «Здоровье»; data-API `/api/v1/health/*` → 404; `/health/status` доступен |

## 7. Мониторинг-чеклист и эксплуатационные ограничения

- Ежедневно: `/ready`, 5xx, аномалии auth, наличие свежего бэкапа, отсутствие negative balances/unverified spike,
  подтверждённые свопы без accounting.
- Еженедельно: аудит-аномалии, свежесть котировок, доля 429, `pnpm audit --prod --audit-level=high`.
- Ограничения: PITR/ежедневный cron — residual; in-memory edge rate limit не распределён;
  reconciliation не правит ledger автоматически; TRON/Solana manual-only; фоновые задачи живут внутри API
  (при остановленном API тиков нет); retention есть только у `bot_*`; файлы хранятся в Postgres;
  Health-таблицы (5) и колонки `habits` (5) additive; дублирующие Health-индексы оставлены до отдельной migration cleanup;
  T-041 (production `8ad2230`): квота включает корзину, лимит списка 200 без пагинации, массовые действия >60 упираются в
  rate limit 60/мин, `content` доступен владельцу и для файла корзины по прямому URL, MIME-гейт без magic bytes;
  авторизованный prod-smoke UI Files V2 и inline-заголовки под авторизацией не выполнялись (QA локально 5/5 Playwright,
  API e2e 15 + migration 19); rollback-оговорка — старый код показывает корзину как активные, его `DELETE` жёсткий.
  T-042 (`in_review`, не production): production пока T-041 (69/88); frontend-only, миграций нет; QA-остаток —
  Low-флейк `auth-v2-fallback.spec.ts` login-focus (border transition, отдельный тест-коммит); production-логин/2FA/lock
  на production не выполняются без отдельного окна владельца (покрыто локальным e2e на одноразовой БД).
