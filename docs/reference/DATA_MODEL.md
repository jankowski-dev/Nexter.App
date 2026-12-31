---
type: reference
status: current
owner: backend-engineer
lastVerified: 2026-12-31
sources:
  - docs/archive/legacy/project/data-model.md
  - docs/archive/context-2026-12-26/architecture.md
verifyWith:
  - packages/db/src/schema/index.ts
  - packages/db/src/schema
  - packages/db/drizzle
---

# Модель данных Nexter

Все таблицы описаны Drizzle-схемой в 16 доменных файлах `packages/db/src/schema/<domain>.ts` (**88 таблиц**
в production и исходниках HEAD `c43381c`, 2026-12-31; включая 5 Health-таблиц, 5 колонок `habits`,
`file_folders` и 3 колонки `files`); `packages/db/src/schema/index.ts` — re-export
barrel (точка входа для Drizzle и приложения). Миграции — `packages/db/drizzle/` (**69 файлов**
в production и исходниках; последняя `0068_files_v2` — `file_folders` + `files.folder_id/favorite/deleted_at`, гранты
`nexter_app`, `NULLS NOT DISTINCT`; `0066_owner_ui_finance` — `trade_groups.hidden_at` и
`finance_accounts.include_in_capital`; `0067_health_section` — 5 health-таблиц + 5 колонок `habits`).
Деньги/количества — `numeric` (в API — строки), без JS float. Бизнес-таблицы owner-scoped по `user_id`;
владелец один (`users` singleton).

> Полная схема — источник истины; этот файл объясняет доменные группы и инварианты. При изменении схемы:
> ADR → миграция → обновить этот файл, `CURRENT.md` и журнал. Новую таблицу добавляй в доменный файл
> (не в `index.ts`); спящие таблицы `ai_*` и `bot_backtest_runs` перенесены без изменений в `bots.ts`.

### Раскладка схемы по доменным файлам

| Файл               | Таблицы                                                                                                                                                                                                                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.ts`          | `users`, `sessions`, `rate_limits`                                                                                                                                                                                                                                                                             |
| `accounting.ts`    | `chains`, `assets`, `accounts`, `watched_addresses`, `indexed_transfers`, `indexed_transactions`, `reconciliation_runs`, `reconciliation_items`, `trade_groups`, `imports`, `transactions`, `import_rows`, `postings`, `trade_details`, `lots`, `lot_consumptions`                                             |
| `market.ts`        | `prices`, `market_quotes`, `market_history`, `pending_orders`, `portfolio_snapshots`, `portfolio_equity_points`, `market_candles`                                                                                                                                                                              |
| `watchlist.ts`     | `watchlist_groups`, `watchlist`, `watchlist_group_items`, `token_settings`                                                                                                                                                                                                                                     |
| `swap.ts`          | `swap_orders`, `swap_order_evidence`, `swap_accounting_repairs`, `swap_order_close_groups`, `swap_events`, `token_approvals`                                                                                                                                                                                   |
| `finance.ts`       | `finance_imports`, `finance_accounts`, `finance_dashboard_accounts`, `finance_fx_rates`, `finance_categories`, `finance_transactions`, `finance_transfers`, `finance_import_rows`                                                                                                                              |
| `tasks.ts`         | `tasks`, `task_images`, `habits` (+5 колонок Health: `icon`, `color`, `schedule_mode`, `schedule_days`, `note`)                                                                                                                                                                                                |
| `health.ts`        | `health_profiles`, `health_measurements`, `health_habit_logs`, `health_meal_plan_entries`, `health_workout_days`                                                                                                                                                                                               |
| `notes.ts`         | `notes`, `note_images`, `note_audio`, `audio_notes`                                                                                                                                                                                                                                                            |
| `files.ts`         | `files`, `file_folders` (T-041, production T-042 `c43381c`)                                                                                                                                                                                                                                                    |
| `vault.ts`         | `vault_configs`, `vault_items`                                                                                                                                                                                                                                                                                 |
| `bots.ts`          | `ai_profiles`, `ai_profile_tokens`, `ai_service_configs`, `ai_pipeline_runs`, `ai_jobs`, `ai_artifacts`, `ai_candidates`, `ai_reports`, `ai_usage`, `trading_bots`, `bot_tokens`, `bot_positions`, `bot_trades`, `bot_equity_snapshots`, `bot_events`, `bot_signals`, `bot_backtest_runs`, `bot_quote_samples` |
| `sandbox.ts`       | `sandbox_tokens`, `sandbox_candles`, `strategy_presets`, `sandbox_replays`                                                                                                                                                                                                                                     |
| `settings.ts`      | `settings`, `ai_settings`                                                                                                                                                                                                                                                                                      |
| `audit.ts`         | `audit_log`, `external_api_calls`                                                                                                                                                                                                                                                                              |
| `notifications.ts` | `notifications`, `viber_notifications`                                                                                                                                                                                                                                                                         |

## 1. Пользователь, безопасность, настройки

| Таблица       | Назначение / ключевые поля                                                                    |
| ------------- | --------------------------------------------------------------------------------------------- |
| `users`       | Владелец: email, passwordHash (Argon2id), totpEnabled, зашифрованный TOTP-секрет, recovery    |
| `sessions`    | Сессии: tokenHash, csrfTokenHash, twoFactorVerified, csrf/step-up поля, expiresAt, revokedAt  |
| `audit_log`   | Append-only аудит: action, entityType/Id, before/after JSONB, ip, userAgent (trigger)         |
| `rate_limits` | DB-backed счётчики/блокировки auth-попыток                                                    |
| `settings`    | Единственная строка настроек владельца: валюта, timezone, poll-интервалы, Viber, лимиты и др. |

`users_singleton_unique` + advisory lock не допускают второго владельца. `audit_log` защищён триггером
от UPDATE/DELETE; TOTP-повтор блокируется `users.last_totp_step`.

## 2. Активы, сети, счета, сверка

- `chains` — BSC, Ethereum (и справочно TRON/Solana для manual-активов).
- `assets` — токен/монета в сети: `chainId`, `symbol`, `contractAddress`, `coingeckoId`, `logoUrl`,
  `isCashEquivalent` (USDT/USDC), `isVerified`. Один символ в разных сетях — разные `assets`.
- `accounts` — счета: тип `wallet` / `external` / `income` / `expense` / `equity`; системные счета для двойной записи.
- `watched_addresses`, `indexed_transfers`, `reconciliation_runs`, `reconciliation_items` — read-only сверка с сетью.

## 3. Ledger (append-only)

| Таблица                   | Назначение                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `transactions`            | Заголовок операции: type/subtype/source, tradeGroupId, occurredAt, feesUsd, notes, importId                                        |
| `postings`                | Проводки: transactionId, accountId, assetId, amount, usdValue                                                                      |
| `trade_groups`            | Торговая группа/позиция: assetId, status (`open`/`partial`/`closed`/`reserve`/`for_sale`), `hidden_at` (скрытие из Overview), даты |
| `trade_details`           | Детали сделки: tradeGroupId, transactionId, referencePriceUsd, executionCostUsd                                                    |
| `lots`                    | FIFO-лот: assetId, tradeGroupId, acquisitionTransactionId, amount, remainingAmount, costBasis/RemainingCostBasisUsd, acquiredAt    |
| `lot_consumptions`        | FIFO-списание: lotId, disposalTransactionId, amount, costBasisUsd, proceedsUsd, realizedPnlUsd                                     |
| `prices`                  | Ручные/импортированные цены fallback                                                                                               |
| `market_quotes`           | Последняя котировка по активу: priceUsd, изменения 24h/7d/30d/1y, marketCap, source, fetchedAt/changedAt                           |
| `pending_orders`          | Отложенные покупки: amountUsd, triggerPriceUsd, stopLoss/TakeProfit, status                                                        |
| `market_history`          | Кэш дневной истории и графиков: cacheKey, source, points JSONB, fetchedAt, failures                                                |
| `portfolio_snapshots`     | Дневные снимки капитала: cashUsd, positionsValueUsd, equityUsd                                                                     |
| `portfolio_equity_points` | Почасовые точки equity для графика                                                                                                 |

`trade_groups.hidden_at` (nullable, миграция `0066`, ADR 0113) — только презентационное скрытие позиции из
Overview (`PATCH /trade-groups/visibility`); закрытые/нулевые группы не затрагиваются, учёт/статистика не меняются.
`transactions` + `postings` — источник истины; `lots`/`lot_consumptions` — производные FIFO-структуры.
Стейблкоины — cash equivalents (лотов не создают). Удаление проводок запрещено; исправления — новые операции.

## 4. Импорт Notion

`imports` — заголовок импорта (sourceHash, status, summary, committedAt); `import_rows` — staging-строки
(source/order/transaction, status, data JSONB). `sourceHash` защищает от повторного commit; строки staging
удаляются при повторном preview/rollback.

## 5. База токенов (watchlist)

- `watchlist_groups` — группы токенов (default-группа переименована в `Избранное` миграцией 0055).
- `watchlist` — карточка токена (assetId, primary groupId, описание/контракты/иконка/archive).
- `watchlist_group_items` — membership many-to-many `(watchlistId, groupId)`; primary-группа зеркалируется сюда.
- `token_settings` — настройки buy/robot-групп владельца (nullable FK на группу, `on delete set null`).

Эффективная buy/robot-группа: настроенная группа → default `Избранное` → `null` (fail closed). API читают
членства из join-таблицы; legacy-проверки — `watchlist.group_id`; primary-строка обязана быть default-группой
для «Избранного».

## 6. Свопы

- `swap_orders` — ордер: chain, токены/суммы, статус, calldata, router, txHash, deadline, approval,
  `accounting_transaction_id`, `reconciliation_state`, `matched_by`.
- `swap_order_close_groups` — связь close-ордера с trade_groups и ожидаемым количеством.
- `swap_events` — события state machine (quote/built/ready/signing/submitted/confirmed/failed/…).
- `token_approvals` — approve-транзакции (токен, spender, сумма, статус, txHash).
- `swap_accounting_repairs` — очередь повторного учёта (attempts, next_attempt_at, last_error, blocker).

`swap_orders` — не ledger: бухгалтерские транзакции создаются только после подтверждения и учёта.

## 7. Личные финансы (BYN)

`finance_accounts` (cash/card/bank/credit, валюта, opening balance, credit limit, `include_in_capital` boolean
default true — миграция `0066`, ADR 0113), `finance_categories`, `finance_transactions` (kind, amount, currency,
account, category, FX rate, cancelledAt), `finance_transfers`, `finance_fx_rates` (курс BYN за USD/EUR/CNY,
source `nbrb`/`manual`), `finance_imports`/`finance_import_rows`, `finance_dashboard_accounts` (выбор счетов
дашборда). Модуль изолирован от крипто-ledger. Кредит — liability; отмена операции — soft cancel.
`include_in_capital=false` исключает счёт из «Чистого капитала»/активов, но не из журнала/статистики.

## 8. Задачи, заметки, привычки, файлы, vault

- `tasks` — title/description/status/priority/dueAt/completedAt/seriesId/recurrence/occurrenceIndex/archivedAt;
  `task_images` — вложения (data URL, 5 × 1.5 МБ).
- `notes` — title/body (безопасный Markdown), pinned, relatedAsset/TradeGroup, archivedAt; `note_images` — вложения.
- `habits` — name, startedOn, archivedAt; с `0067` (ADR 0114) — `icon` (default `walk`, CHECK 1–40),
  `color` (`mint|ice|lavender|rose|amber|cobalt`), `schedule_mode` (`daily|weekdays`), `schedule_days` (`text[]`),
  `note`; soft-archive (`archived_at`), hard delete приложению недоступен.
- `files` — хранилище раздела «Файлы» (`/files`; ранее Workspace): data URL, до 10 МБ, source_kind/source_id, owner-scoped. С миграцией `0068_files_v2` (T-041, production T-042 `c43381c`, ADR 0118): `folder_id` (FK `file_folders` `ON DELETE SET NULL`), `favorite` (default false), `deleted_at` (корзина только файлов); индексы `(user_id, folder_id, updated_at)` и `(user_id, deleted_at)`.
- `file_folders` (T-041, production T-042 `c43381c`): `id`, `user_id` (FK users CASCADE), `name` (CHECK 1–120), `parent_id` (self-FK `ON DELETE SET NULL`), `favorite`, `created_at/updated_at`; индексы `(user_id, parent_id)`, `UNIQUE (user_id, parent_id, lower(name)) NULLS NOT DISTINCT`; CHECK `parent_id <> id`. Вложенность ≤ 10 и запрет циклов проверяются в сервисе (single-owner). Удаление папки физическое: прямые файлы и прямые подпапки переходят в корень (`SET NULL`), поддеревья сохраняются; корзины для папок нет. Гранты `nexter_app`: SELECT/INSERT/UPDATE/DELETE на `file_folders` (в production подтверждены) и DELETE/INSERT/SELECT/UPDATE на `files`; новые колонки `files` покрыты существующими грантами. Квота `FILES_QUOTA_BYTES` (env, default 512 МиБ; `totalBytes` включает корзину) — логика API, не схема.
- `vault_configs` / `vault_items` — параметры KDF и шифртекст; сервер не может расшифровать.

### 8.1 Health («Здоровье», ADR 0114, миграция `0067`)

| Таблица                    | Назначение / ключевые поля                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `health_profiles`          | Профиль целей владельца (PK `user_id`): kcal 2300, protein 160, fat 75, carbs 240, sleep 7.5, weight_goal 82, start_weight, water 2000; CHECK-диапазоны |
| `health_measurements`      | Замеры по дате (`measured_on`, unique user+date): weight_kg (numeric 5,2), sleep_hours, waist/chest/hips/arm_cm, note; CHECK-диапазоны                  |
| `health_habit_logs`        | Отметки привычек по датам (`habit_id`, `log_date`, unique habit+date; FK habits/users cascade); DELETE разрешён, UPDATE нет                             |
| `health_meal_plan_entries` | Дни плана питания (`plan_date`, `slot` breakfast/lunch/dinner/snack, `recipe_id`, `status` planned/done/skipped, `day_salt`/`slot_salt`)                |
| `health_workout_days`      | Дни тренировок (`workout_date`, `preset_id`, `status` planned/done/skipped, `is_light`, `items_done` jsonb, `salt`)                                     |

- Статический каталог (50 рецептов, 14 пресетов тренировок, слоты, иконки/цвета) — в коде API (`health-content.ts`),
  не в таблицах; demo-сидов нет. Генерация питания/тренировок детерминирована по `(date, slot/salt)` и реальным датам.
- Гранты `nexter_app`: `health_profiles`/`health_meal_plan_entries`/`health_workout_days` — SELECT/INSERT/UPDATE
  (DELETE отозван); `health_habit_logs` — SELECT/INSERT/DELETE (без UPDATE); `health_measurements` — полный CRUD.
  Дублирующие индексы `health_measurements_user_date_idx`/`health_meal_plan_entries_user_date_idx` оставлены
  намеренно (кандидат на отдельную cleanup-миграцию).

## 9. Уведомления, боты, песочница, диагностика

- `notifications` — owner-scoped уведомления (type, title, body, href, payload, readAt).
- `trading_bots`, `bot_tokens`, `bot_positions`, `bot_trades`, `bot_equity_snapshots`, `bot_events`,
  `bot_quote_samples`, `bot_signals` — изолированный paper-ledger; average-cost P&L; не пишет в ledger.
- `bot_backtest_runs` — историческая таблица удалённого бэктеста: не читается и не пишется.
- `sandbox_tokens`, `sandbox_candles`, `sandbox_replays`, `strategy_presets` — фабрика песочницы (ADR 0089/0098).
  Старые live-таблицы песочницы удалены миграцией `0060`; их не воссоздавать.
- `external_api_calls` — диагностика внешних вызовов (provider, endpoint, status, latency, errorCode).
- `ai_settings` — настройки DeepSeek (ключ зашифрован, не возвращается); таблицы `ai_*` прежнего модуля
  `ИИ-торговля` остаются спящими и не используются.

## 10. Инварианты

1. Деньги — только `numeric`/decimal-строки; никаких float.
2. Ledger append-only; корректировки — новые транзакции с аудитом.
3. Все мутации owner-scoped и аудируются.
4. Схема меняется только через ADR и аддитивную миграцию; destructive — с бэкапом и явным одобрением владельца.
5. Роль приложения `nexter_app` не владеет таблицами и не имеет `CREATE`; DELETE ограничен (часть таблиц без DELETE,
   включая `health_profiles`, `health_meal_plan_entries`, `health_workout_days` и `habits`).
6. Retention: очистка по retention есть у `bot_*`; крупные `audit_log`, `market_history`, `external_api_calls`
   растут постоянно (учитывать при оценке объёма БД).
7. Health-объекты additive (0067): не удалять/не дропать без отдельного ADR, шифрованного бэкапа и одобрения владельца;
   `audit_log` хранит Health-метрики в `before`/`after` (owner-only).
8. Files V2 additive (0068, T-041, production T-042 `c43381c`): существующие `files` получают `folder_id = NULL`, `favorite = false`,
   `deleted_at = NULL`; миграция не переписывает данные, destructive drop не выполняется; `file_folders_unique_name`
   с `NULLS NOT DISTINCT` дописан в SQL вручную (не перегенерировать без сохранения условия); в `audit_log` не пишется
   `data_url`; старый код при откате не фильтрует `deleted_at` (файлы корзины видны как активные) — оговорка rollback.
