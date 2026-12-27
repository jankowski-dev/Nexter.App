> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# Модель данных

Все таблицы создаются Drizzle-схемой `packages/db/src/schema/index.ts`; миграции лежат в `packages/db/drizzle/`. Деньги/количества — `numeric` (строки в API).

## 1. Пользователи и безопасность

| Таблица       | Назначение                                         | Ключевые поля/связи                                                                           |
| ------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `users`       | Владелец                                           | id, email, passwordHash, totpSecret, lastTotpStep, recovery, timezone, baseCurrency           |
| `sessions`    | Сессии                                             | userId, tokenHash, expiresAt, createdAt, lastUsedAt; pending 2FA TTL 15m                      |
| `audit_log`   | Аудит мутаций (append-only trigger)                | userId, action, entityType, entityId, before/after JSONB, ip, userAgent                       |
| `rate_limits` | In-memory rate limit (таблица для персистентности) | key, points, windowStartedAt, blockedUntil                                                    |
| `settings`    | Настройки владельца                                | userId, baseCurrency, displayCurrency, taxMethod, includeGasInCostBasis, timezone, audioMaxMb |

`users` — один владелец. Все бизнес-таблицы содержат `user_id` и owner-scoped запросы.

## 2. Активы, сети, счета

| Таблица                     | Назначение                                        | Связи                                                                                                          |
| --------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `chains`                    | BSC, Ethereum (и TRON/Solana для manual holdings) | code unique                                                                                                    |
| `assets`                    | Токены/монеты                                     | chainId → chains, symbol unique per chain, contractAddress, coingeckoId, logoUrl, isCashEquivalent, isVerified |
| `accounts`                  | Счета                                             | userId, type (`wallet`/`external`/`income`/`expense`/`equity`), chainId nullable                               |
| `watched_addresses`         | Адреса для reconciliation                         | userId, chain, address                                                                                         |
| `indexed_transfers`         | On-chain transfers                                | watched address, tx, amount, block                                                                             |
| `reconciliation_runs/items` | Результаты сверки                                 | run, item, status                                                                                              |

Актив всегда привязан к сети. Один и тот же символ на BSC и Ethereum — два разных `assets` (например, USDC). `accounts` с типом `wallet` используются для позиций; системные счета (`external`, `income`, `expense`, `equity`) — для двойной записи.

## 3. Ledger

| Таблица               | Назначение                   | Связи                                                                                                                             |
| --------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `transactions`        | Заголовок операции           | userId, type, subtype, source, importId, tradeGroupId, occurredAt, feesUsd, notes                                                 |
| `postings`            | Проводки по счетам/активам   | transactionId, accountId, assetId, amount, usdValue                                                                               |
| `trade_groups`        | Торговая группа/позиция      | userId, assetId, status, openedAt, closedAt                                                                                       |
| `trade_details`       | Детали сделки                | tradeGroupId, transactionId, referencePriceUsd, executionCostUsd                                                                  |
| `lots`                | FIFO-лоты                    | userId, assetId, tradeGroupId, acquisitionTransactionId, amount, remainingAmount, costBasisUsd, remainingCostBasisUsd, acquiredAt |
| `lot_consumptions`    | FIFO-списания                | lotId, disposalTransactionId, amount, costBasisUsd, proceedsUsd, realizedPnlUsd                                                   |
| `prices`              | Ручные/импортированные цены  | assetId, priceUsd, observedAt, source                                                                                             |
| `market_quotes`       | Последняя рыночная котировка | assetId PK, priceUsd, change24hPct, change7d/30d/1yPct, marketCapUsd, source, liquidityUsd, fetchedAt, changedAt                  |
| `pending_orders`      | Отложенные покупки           | assetId, amountUsd, triggerPriceUsd, stopLossPct, takeProfitPct, status, lastNotifiedAt                                           |
| `market_history`      | Кэш дневной истории графиков | cacheKey PK (`chain:contract:coingeckoId`), source, points jsonb (до 365 дней, 18 знаков), fetchedAt, nextAttemptAt, failures     |
| `portfolio_snapshots` | Дневной снимок капитала      | userId, snapshotDate, cashUsd, positionsValueUsd, equityUsd                                                                       |

`transactions` + `postings` — append-only. `lots`/`lot_consumptions` — производные FIFO-структуры. Удаление старых транзакций запрещено; исправления — новые операции.

## 4. Импорт Notion

| Таблица       | Назначение                                                    |
| ------------- | ------------------------------------------------------------- |
| `imports`     | Заголовок импорта (sourceHash, status, summary, committedAt)  |
| `import_rows` | Staging-строки (source/order/transaction), status, data JSONB |

`imports.sourceHash` защищает от повторного commit того же экспорта; `import_rows` удаляются при повторном preview/rollback.

## 5. Watchlist / База токенов

| Таблица                 | Назначение                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `watchlist_groups`      | Группы (Основная, пользовательские)                                                                                                                            |
| `watchlist`             | Карточка токена: assetId, groupId (primary), thesis, tags, twitter/website, investors, priority, bscContractAddress, ethereumContractAddress, logoUrl override |
| `watchlist_group_items` | Many-to-many membership: userId, watchlistId, groupId, createdAt; unique `(watchlistId, groupId)`, indexes `(userId, groupId)` и `watchlistId`                 |
| `token_settings`        | userId PK, buyGroupId, robotGroupId (nullable FK `on delete set null`), createdAt/updatedAt; настройка buy/robot групп                                         |

`watchlist` — метаданные поверх `assets`. `bscContractAddress`/`ethereumContractAddress` — справочные адреса (ADR 0033), не меняют identity актива.

`watchlist.group_id` остаётся **primary**-группой; все API-записи членств зеркалируют primary строкой в `watchlist_group_items`, но DB-триггера нет — чтения и legacy-union фолбэкаются на `[watchlist.group_id]` для незаполненных legacy/прямых строк. При выборе «Избранного» primary обязан быть default-группой. Списки/фильтры и счётчики групп читают join-таблицу; legacy sandbox/swap-проверки продолжают читать `watchlist.group_id`. `token_settings` создана миграцией `0057`. Эффективная buy/robot-группа — настроенная собственная группа (`buy_group_id`/`robot_group_id`), иначе default-группа `Избранное`, иначе `null` (политика fail closed); удаление настроенной группы обнуляет FK (`on delete set null`) и откатывается к default. `GET`/`PATCH /settings/tokens` читают/пишут эту строку, а buy-политика (`POST /transactions`) и robot-политика (создание/обновление бота) проверяют членство токена по `watchlist_group_items`.

## 6. Swap

| Таблица                   | Назначение                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `swap_orders`             | Ордер: chain, tokens, amounts, status, calldata, router, txHash, deadline, quote expiry, approval linkage, accountingTransactionId |
| `swap_order_close_groups` | Связь close-ордера с trade_groups + expected_amount                                                                                |
| `swap_events`             | События state machine (quote_created, built, ready, signing, signing_cancelled, submitted, confirmed, failed, ...)                 |
| `token_approvals`         | Approve-транзакции: token/spender/amount/status/txHash                                                                             |

`swap_orders` — не ledger; accounting создаётся только после `CONFIRMED` + подтверждения receipt.

## 7. Финансы (BYN)

| Таблица                                   | Назначение                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| `finance_accounts`                        | Счета (cash/card/bank/credit), валюта, opening balance, credit limit      |
| `finance_fx_rates`                        | Текущие курсы BYN за 1 USD/EUR/CNY: source (`nbrb`/`manual`), rate date   |
| `finance_categories`                      | Категории income/expense + цвет                                           |
| `finance_transactions`                    | Операции: kind, amount, currency, account, category, FX rate, cancelledAt |
| `finance_transfers`                       | Переводы между счетами (card_topup, credit, ...)                          |
| `finance_imports` / `finance_import_rows` | Preview/commit/rollback импорта                                           |

Модуль изолирован от крипто-ledger. Кредит — liability; net worth = assets − debt. Перевод с asset-счёта на credit-счёт считается погашением кредита и входит в расходы cash-flow, но не меняет net worth; получение кредита доходом не считается.

## 8. Задачи, заметки, привычки

| Таблица       | Назначение                                                                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tasks`       | title, description, status, priority, tags, dueAt, completedAt, relatedAssetId, seriesId, recurrence, recurrenceEndsAt, occurrenceIndex, archivedAt |
| `task_images` | attachments tasks (data URL, 5 × 1.5 MB)                                                                                                            |
| `notes`       | title, body Markdown, tags, pinned, relatedAssetId/TradeGroupId, archivedAt                                                                         |
| `note_images` | attachments notes (images/files, data URL, 5 × 1.5 MB)                                                                                              |
| `files`       | generic workspace files (data URL, 10 MB, source kind/id, owner-scoped)                                                                             |
| `habits`      | name, startedOn, archivedAt, icon, color, scheduleMode, scheduleDays, note                                                                          |

`tasks.seriesId` объединяет повторяющиеся occurrences; `occurrenceIndex` — номер. С 2026-11-27 UI задач не создаёт новые серии/теги; существующие строки и колонки остаются. `note_images`/`task_images` хранят MIME и data URL; лимит проверяется сервисом. Список задач отдаёт `attachmentCount` без base64, полные вложения — `GET /tasks/:id`. `files` — общее хранилище Workspace: до 10 МБ на файл, полный data URL в `data_url`, `source_kind`/`source_id` для происхождения, owner-scoped.

### 8.1. Здоровье (Health, миграция `0067`)

Раздел «Здоровье» хранит только реальные данные владельца (демо-фикстуры не засеиваются). Справочник 50 рецептов, 14 пресетов тренировок, `weeklyPattern`, иконок/цветов/дней привычек — статический код API (`apps/api/src/modules/health-data/health-content.ts`), отдельных таблиц контента нет. Все таблицы owner-scoped через `user_id → users.id ON DELETE CASCADE`.

- `habits` — аддитивные колонки: `icon text NOT NULL DEFAULT 'walk'` (длина 1–40), `color text NOT NULL DEFAULT 'mint'` (`mint`, `ice`, `lavender`, `rose`, `amber`, `cobalt`), `schedule_mode text NOT NULL DEFAULT 'daily'` (`daily`, `weekdays`), `schedule_days text[] NOT NULL DEFAULT '{}'` (для `weekdays` непустой подмассив `mon..sun`), `note text NULL`. Существующие привычки Dashboard получают дефолты и пустые логи. Удаление привычки не поддерживается: только soft-archive (`archived_at`), `DELETE` для `nexter_app` остаётся отозванным.

| Таблица                    | Назначение / ключевые поля и инварианты                                                                                                                                                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `health_profiles`          | Одна строка на владельца (`user_id` PK/FK). Цели: `kcal` 2300, `protein_g` 160, `fat_g` 75, `carbs_g` 240, `sleep_hours numeric(3,1)` 7.5, `weight_goal_kg numeric(5,2)` 82, `start_weight_kg numeric(5,2) NULL`, `water_ml` 2000; CHECK диапазонов, `updated_at`.                  |
| `health_measurements`      | Замеры тела: `measured_on date`, `weight_kg numeric(5,2)` (20–400), `sleep_hours numeric(4,2) NULL` (0–24), `waist_cm/chest_cm/hips_cm/arm_cm numeric(5,2) NULL` (>0–300), `note text NULL`; unique `(user_id, measured_on)`; upsert/merge по дате и перенос даты.                  |
| `health_habit_logs`        | Отметки привычек: `habit_id` → `habits.id ON DELETE CASCADE`, `user_id`, `log_date date`; unique `(habit_id, log_date)`; индекс `(user_id, log_date)`. Отметка = insert, снятие = delete; только дата в расписании и не позже сегодняшней в TZ владельца.                           |
| `health_meal_plan_entries` | План питания: `plan_date date`, `slot` (`breakfast`, `lunch`, `dinner`, `snack`), `recipe_id text` (валидируется по слоту каталога сервисом), `status` (`planned`, `done`, `skipped`), `day_salt`/`slot_salt` ≥ 0 (детерминированный reroll); unique `(user_id, plan_date, slot)`.  |
| `health_workout_days`      | Тренировочные дни: `workout_date date`, `preset_id text` (ID из статического каталога), `status` (`planned`, `done`, `skipped`), `is_light boolean`, `items_done jsonb` (объект `itemId → true`), `salt` ≥ 0; unique `(user_id, workout_date)`. При `done` сохраняется `preset_id`. |

Дополнительные инварианты Health: `health_profiles` обновляется только владельцем и читается с ленивым созданием дефолта (аудит `health.profile_created`); все мутации идут в транзакции со строгим аудитом `health.*`. Гранты `nexter_app`: `health_profiles`, `health_meal_plan_entries`, `health_workout_days` — `SELECT/INSERT/UPDATE` без `DELETE`; `health_habit_logs` — `SELECT/INSERT/DELETE` без `UPDATE`; `health_measurements` — `SELECT/INSERT/UPDATE/DELETE` (upsert/перенос). Миграция `0067_health_section` строго аддитивна (только `CREATE TABLE`, `ADD COLUMN`, индексы, CHECK/FK и условные GRANT/REVOKE), старые данные не переписывает. См. ADR 0114.

## 9. Vault

| Таблица         | Назначение                                              |
| --------------- | ------------------------------------------------------- |
| `vault_configs` | userId unique, salt, iterations, wrappedDataKey, iv     |
| `vault_items`   | userId, ciphertext, iv, createdAt/updatedAt, archivedAt |

Сервер не хранит мастер-пароль и не может расшифровать данные. Поиск выполняется в браузере после unlock.

## 10. Диагностика

| Таблица              | Назначение                                                  |
| -------------------- | ----------------------------------------------------------- |
| `external_api_calls` | provider, endpoint, status, latencyMs, errorCode, createdAt |

Используется для диагностики лимитов KyberSwap/CoinGecko; не содержит секретов.

## 10.1. Уведомления

| Таблица         | Назначение                                                                      |
| --------------- | ------------------------------------------------------------------------------- |
| `notifications` | owner-scoped события: type, title, body, href, payload jsonb, readAt, createdAt |

Уведомления создаются системой (остановка бота, закрытие позиций, будущие длительные операции). Страница `/notifications` при открытии помечает их прочитанными; навигация показывает счётчик непрочитанных.

## 11. Бумажные торговые боты

| Таблица                | Назначение                                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trading_bots`         | Бот: strategyKey/strategyParams, status, budget/cash, maxPositions, positionSizePct, fee/slippage bps, daily loss, cooldown, peakEquity/maxDrawdown, timestamps |
| `bot_tokens`           | Разрешённые токены бота; `(botId, assetId)` unique                                                                                                              |
| `bot_positions`        | Открытая paper-позиция: amount, avgCostUsd, costBasisUsd; average-cost учёт                                                                                     |
| `bot_trades`           | Paper-сделки: side, amount, fill price, usdValue, fee, slippage, realizedPnl, reason, signal                                                                    |
| `bot_equity_snapshots` | Снимки equity при сделках и раз в 5 минут                                                                                                                       |
| `bot_events`           | Журнал created/started/stopped/buy/sell/error/reset/archived                                                                                                    |
| `bot_quote_samples`    | Минутные цены токенов активных ботов для индикаторов и истории                                                                                                  |
| `bot_signals`          | Последний сигнал/причина и `strategy_state` по каждому токену бота; `(botId, assetId)` unique                                                                   |

Таблицы изолированы от реального ledger: paper-сделки не пишут в `transactions`, `postings`, `lots` или `trade_groups`. `budgetUsd` неизменяем после создания; `reset` возвращает `cashUsd` к бюджету и удаляет paper-позиции/сделки/снимки. Стратегии встроены в код; отдельной таблицы экземпляров нет. Полное описание — в `trading-bots.md`.

`bot_backtest_runs` — историческая таблица старых бэктестов; после ADR 0090 код её не читает и не пишет.

## 12. Песочница

| Таблица            | Назначение                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `sandbox_tokens`   | Вселенная токенов песочницы; новые строки только из `Избранного` (chain+contract), существующие не удаляются                |
| `sandbox_candles`  | Сохранённые 1h-свечи для исторических прогонов                                                                              |
| `sandbox_replays`  | Исторический прогон: frozen strategy/params/settings/paper/seed, report JSONB, hashes, gzip candle snapshot, status/archive |
| `strategy_presets` | Пресеты стратегий: key/version/params, status, source run, promotion timestamp                                              |

Песочница не связана с `ai_*`, `market_candles`, `trading_bots` или реальным ledger. Старые live-таблицы удалены миграцией `0060` по ADR 0098. Новые токены валидируются по группе `Избранное`; миграция `0055` переименовывает default-группу, не меняя существующие строки. Подробности — `docs/runbooks/sandbox.md`.
