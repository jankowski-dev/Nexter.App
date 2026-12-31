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
- Production и исходники HEAD `c43381c` (2026-12-31; T-042 frontend-only, миграций не добавляет): **69 миграций** (последняя `0068_files_v2`: `file_folders`,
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
- Production-факты в `CURRENT.md` — последний зафиксированный деплой (2026-12-31, commit `c43381c`, deployment `b2d57cbf-035e-4734-97a6-c74e0217236c`, T-042 Auth V2 · Feather в Signal Lab + Feather app-lock (ADR 0119), image `sha256:f40795fe…`, 69 миграций, 88 таблиц без изменений; preDeploy `Migrations applied` без новых миграций, app start `04:23:11Z`; ассеты `index-DSnyO0ay.js`/`index-CRUF1Z6Y.css`/lazy `index-BOm69giY.js`/`index-CI5HK2Z9.css` byte-equal; backup/restore-check/smoke PASS). Предыдущий T-041 (`feb5231c-36f8-437f-a55c-d0e1b36647b3`/`8ad2230` и `9548afe3-7f97-49ab-abc9-a59d6617991c`/`c192475`, образы `sha256:594cd6a0…`/`sha256:3bdf3f5f…`) — rollback-цель T-042, оба Railway `REMOVED`; T-040 (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`, образ `sha256:c3aa3157…` = `3ad5c286`) — `REMOVED`; T-039 `663b7f2f…`/`b164ed2` — `REMOVED`.
- Гранты приложению на новые таблицы/колонки добавляются явно (SELECT/INSERT/UPDATE; DELETE осознанно).
- Rollback: предыдущий Docker-образ; аддитивные таблицы/колонки могут оставаться спящими; для Health — `HEALTH_ENABLED=false`.
  Для T-042 (production `c43381c`/`b2d57cbf`): откат — redeploy образа T-041 (`9548afe3-7f97-49ab-abc9-a59d6617991c`/`c192475`,
  `sha256:3bdf3f5f6b32d5667a335939f1a883bfc8bc6ea0d20aa027abe9afc37802e293` или `feb5231c-36f8-437f-a55c-d0e1b36647b3`/`8ad2230`,
  `sha256:594cd6a0798955c1f48cc9e34441bf1fbfa6e721ef261fb0b9a031e7e51f619f`; оба Railway `REMOVED`) или `git revert` коммитов T-042;
  миграций нет, схема 69/88 не меняется; немедленный fallback UI — Signal / `?nexter-design=signal` (Signal не тронут).
  Для T-041 (если откатывать с T-042 на T-040, `8ad2230`): откат — redeploy образа T-040 (`c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e`/`9a732ba`,
  `sha256:c3aa3157…`, Railway `REMOVED`) или `git revert 8ad2230`; немедленный fallback UI — Signal / `?nexter-design=signal`;
  схема `0068` остаётся «спящей»; оговорка — старый список не фильтрует `deleted_at` (файлы корзины видны как активные),
  его `DELETE` жёсткий; destructive drop не выполнять.
- **T-042 Auth V2 · Feather (production `c43381c`/`b2d57cbf`, 2026-12-31, `done`):** только
  фронтенд — миграций/изменений API/БД/контрактов/новых env нет (69 миграций / 88 таблиц без изменений). Изменения —
  Signal Lab auth-экраны (`designs/signal-lab/auth/*`, `screens` 6 `auth.*` + `AppLock`) и core-инфраструктура слота
  `DesignModule.AppLock` (ADR 0119: `designs/contract.ts`, `lib/app-lock-state.tsx`, `lib/app-lock.tsx` `LegacyAppLock`,
  `app/root-layout.tsx` `AppLockHost`), адаптер `features/auth/auth-v2-data.ts`, scoped CSS-секция
  `T-042 Auth V2 · Feather`. Signal не тронут → немедленный fallback UI — Signal / `?nexter-design=signal`. Production:
  deployment `b2d57cbf-035e-4734-97a6-c74e0217236c` (`SUCCESS`, created `2026-12-31T04:21:16.243Z`, commit `c43381c`,
  imageDigest `sha256:f40795fe…`; `Migrations applied` без новых миграций; app start `2026-12-31T04:23:11Z`; `/ready`
  succeeded). Pre-deploy backup `nexter-2026-12-31T04-15-08-956Z.dump.enc` (restore-check PASS: 88 таблиц/69 миграций,
  users=1, files=3, transactions=987, audit_log=14374, file_folders=0, orphans=0, идемпотентный migrate → 69).
  Smoke: `/health` 200, `/ready` 200, `/health` html → 302 `/health/nutrition`; маркеры `sl-auth`/`sl-auth--lock`/
  `sl-auth-logo`/`Шаг 1 из 2`/`Вход в Nexter`/`С возвращением` в lazy Signal Lab бандле; Playwright 3/3 signal-lab/signal/
  invalid; deep links `/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`, `/files`, `/settings/*`
  → 200 SPA; неавторизованные API → 401 `AUTH_REQUIRED`; ассеты byte-equal. QA PASS (круг 2 на `139cc88`; Low-флейк
  стабилизирован `d8cdf7d`); web unit 113/564, e2e 38/68, guard 981, baseline 90/14/1/69. **Не проверялось:**
  авторизованный production auth-flow (вход/2FA/recovery/app-lock) без кредов — покрыт локальным QA/e2e; production
  mutations не выполнялись.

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
  (2026-12-31, перед T-042): `Backups/prod/dumps/nexter-2026-12-31T04-15-08-956Z.dump.enc` — encrypted 38 918 327 Б
  SHA-256 `9e1dfd447c7fe9e9e8394c55e7b4a6119fecd9f6ced0b76fae9d555e14c91bee`; plaintext 38 918 292 Б SHA-256
  `f3e88cbbaf7a6e8955686bc652006928f734a0ac15ed2f2d0f67e1d69b9615f2`; decrypt round-trip OK; `pg_restore --list`
  684 строки/TOC 669/TABLE DATA 100/SCHEMA 2; реальный restore в disposable БД PASS (11.7 c; 88 таблиц/69 миграций,
  users=1, files=3, transactions=987, audit_log=14374, file_folders=0, orphans=0; объекты `0068` на месте) +
  идемпотентный migrate на restored copy → 69; plaintext/temp/БД удалены; orphan-туннель убит, порт 55439 свободен.
  Предыдущий backup (перед T-041): `nexter-2026-12-31T00-41-05-774Z.dump.enc` (674 строки/TOC 663/TABLE DATA 99,
  restore PASS 87/68, dry-run `0068` PASS 69/88).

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
  T-042 (production `c43381c`/`b2d57cbf`): 69/88 без изменений; frontend-only, миграций нет; Low-флейк
  `auth-v2-fallback.spec.ts` login-focus стабилизирован `d8cdf7d`; авторизованный production auth-flow
  (вход/2FA/recovery/app-lock) и production mutations не выполнялись без кредов (покрыто локальным QA/e2e на
  одноразовой БД); recovery-ссылки — реальные (`/reset-password`, `/recovery`).
