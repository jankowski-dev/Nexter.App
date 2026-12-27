> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# API — справочник

Базовый путь: `/api/v1`. Все ответы — JSON (кроме CSV/иконок). Контракты описаны Zod-схемами в `packages/contracts`; Swagger доступен локально по `/api/docs` при `ENABLE_DOCS=true` и `NODE_ENV=development/test`.

## 1. Общие правила

- Аутентификация: cookie `nexter_session` (HttpOnly, Secure в production).
- Мутации (`POST`, `PATCH`, `DELETE`) требуют header `x-csrf-token` со значением cookie `nexter_csrf`.
- Owner-only: все данные фильтруются по `userId`.
- Ошибки:
  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "...", "details": {}, "requestId": "..." } }
  ```
- Дефолтный `Cache-Control: no-store` для `/api/v1/*`, кроме `/api/v1/watchlist/icon` (public 24h).
- Деньги — строки; не использовать JS `number` для финансовых расчётов.
- Idempotency: ручные транзакции и импорт поддерживают `Idempotency-Key`/sourceHash.

## 2. Health

Публичные проверки (вне префикса `/api/v1`):

| Метод | Путь      | Описание       |
| ----- | --------- | -------------- |
| GET   | `/health` | liveness       |
| GET   | `/ready`  | readiness + DB |

`GET /health` с `Accept: text/html` (прямой заход/refresh в браузере) отвечает `302 Location: /health/nutrition` — SPA-маршрут раздела «Здоровье»; запросы healthcheck/`curl` с `*/*` или `application/json`, как и раньше, получают `200 { status: "ok", ... }`. `GET /ready` не затронут.

### 2.1. Health data (`/api/v1/health/*`, раздел «Здоровье»)

Owner-only; все маршруты требуют аутентификацию. Флаг `HEALTH_ENABLED` (default `false`) публикуется в `/ui-config.js` как `window.__NEXTER_HEALTH_ENABLED__` (`Cache-Control: no-store`). `GET /status` доступен и при выключенном флаге; остальные маршруты под `HealthEnabledGuard` и при `HEALTH_ENABLED=false` отвечают `404 { error: { code: 'HEALTH_DISABLED' } }`. Мутации требуют `x-csrf-token` и пишут строгий аудит `health.*` в той же транзакции. Слоты: `breakfast | lunch | dinner | snack`. Полные типы — `packages/contracts/src/health-data.ts`, см. ADR 0114.

| Метод | Путь                                              | Тело / ответ                                                                                                                                                                                                                                                                                                                         | Описание                                                                                                                                                                                                                                       |
| ----- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET   | `/health/status`                                  | `{ enabled, version: 'health-v1', today, timezone }`                                                                                                                                                                                                                                                                                 | Статус флага, локальная дата владельца `today` (ISO) и его `timezone` из настроек; доступен при `false`, без данных Health.                                                                                                                    |
| GET   | `/health/catalog`                                 | `HealthCatalog`: `mealSlots`, `recipes` (50), `workoutPresets` (14), `weeklyPattern`, `habitIcons`, `habitColors`, `weekdayKeys`                                                                                                                                                                                                     | Статический каталог из кода API; без таблиц и пользовательских сидов.                                                                                                                                                                          |
| GET   | `/health/profile`                                 | `HealthProfile`: `kcal`, `proteinG`, `fatG`, `carbsG`, `sleepHours`, `weightGoalKg`, `startWeightKg\|null`, `waterMl`, `updatedAt`                                                                                                                                                                                                   | Дефолты 2300 ккал / 160 / 75 / 240 / 7.5 ч / 82 кг / `null` / 2000 мл; первый GET создаёт профиль и пишет `health.profile_created`.                                                                                                            |
| PATCH | `/health/profile`                                 | partial `HealthProfile` → `HealthProfile`                                                                                                                                                                                                                                                                                            | Пустое тело → `400`; аудит `health.profile_updated`.                                                                                                                                                                                           |
| GET   | `/health/habits?includeArchived=`                 | `{ data: HealthHabit[] }`; поля `id, name, icon, color, schedule ('daily'\|['mon'..'sun']), startDate, note, archivedAt, logs (ISO-даты), createdAt, updatedAt`                                                                                                                                                                      | Legacy-привычки отдаются с дефолтами `walk`/`mint`/`daily` и пустыми `logs`.                                                                                                                                                                   |
| POST  | `/health/habits`                                  | `{ name, startDate, icon?, color?, schedule?, note? }` → `201 HealthHabit`                                                                                                                                                                                                                                                           | Дубль активного имени → `409`; пустой `schedule` → `400 HEALTH_HABIT_SCHEDULE_EMPTY`.                                                                                                                                                          |
| PATCH | `/health/habits/:id`                              | partial + `{ archived?: boolean }` → `HealthHabit`                                                                                                                                                                                                                                                                                   | Soft-archive/restore через `archived_at`; `409` при дубле имени активной привычки; `404`.                                                                                                                                                      |
| PUT   | `/health/habits/:id/logs/:date`                   | `{ done: boolean }` → `HealthHabit`                                                                                                                                                                                                                                                                                                  | Идемпотентно; `400 HEALTH_HABIT_FUTURE_DATE` / `HEALTH_HABIT_NOT_SCHEDULED` / `HEALTH_HABIT_ARCHIVED`.                                                                                                                                         |
| GET   | `/health/measurements?from=&to=`                  | `{ data: HealthMeasurement[] }`; `weightKg`, nullable `sleepHours/waistCm/chestCm/hipsCm/armCm/note`                                                                                                                                                                                                                                 | Сортировка по дате; все записи периода.                                                                                                                                                                                                        |
| PUT   | `/health/measurements/:date`                      | `{ weightKg, sleepHours?, waistCm?, chestCm?, hipsCm?, armCm?, note? }` → `HealthMeasurement`                                                                                                                                                                                                                                        | Upsert; omitted = сохранить старое, `null` = очистить; будущая дата → `400 HEALTH_MEASUREMENT_FUTURE_DATE`.                                                                                                                                    |
| PATCH | `/health/measurements/:date`                      | тот же body + `date?` → `HealthMeasurement`                                                                                                                                                                                                                                                                                          | Перенос даты с атомарным merge в существующую целевую; PATCH на отсутствующую дату → `404 HEALTH_MEASUREMENT_NOT_FOUND`; аудит `health.measurement_moved`.                                                                                     |
| GET   | `/health/nutrition/days/:date`                    | `{ date, entries: [{ slot, recipeId, status }] }`                                                                                                                                                                                                                                                                                    | Детерминированно и без записи; `status`: `planned\|done\|skipped`.                                                                                                                                                                             |
| POST  | `/health/nutrition/days/:date/reroll`             | `HealthMealPlanDay`                                                                                                                                                                                                                                                                                                                  | Пересобрать все слоты (статусы `planned`), запись дня + аудит; если слот `done`/`skipped` → `409 HEALTH_MEAL_LOCKED` без записи.                                                                                                               |
| POST  | `/health/nutrition/days/:date/slots/:slot/reroll` | `HealthMealPlanDay`                                                                                                                                                                                                                                                                                                                  | Заменить один слот; `400 HEALTH_MEAL_SLOT_INVALID` / `HEALTH_MEAL_NO_ALTERNATIVE`; `done`/`skipped` → `409 HEALTH_MEAL_LOCKED`.                                                                                                                |
| PATCH | `/health/nutrition/days/:date/slots/:slot`        | `{ recipeId?, status? }` → `HealthMealPlanDay`                                                                                                                                                                                                                                                                                       | `recipeId` обязан соответствовать слоту (`HEALTH_RECIPE_NOT_FOUND`/`HEALTH_RECIPE_SLOT_MISMATCH`); сохраняет все 4 слота дня. `done`/`skipped` на будущую дату → `400 HEALTH_MEAL_FUTURE_DATE`; `planned` и планирование на будущее разрешены. |
| GET   | `/health/workouts/days?from=&to=`                 | `{ data: HealthWorkoutDay[] }`                                                                                                                                                                                                                                                                                                       | Разница дат ≤ 366 дней (до 367 дат включительно; `400 HEALTH_RANGE_TOO_LONG`); без записи.                                                                                                                                                     |
| GET   | `/health/workouts/days/:date`                     | `HealthWorkoutDay`: `{ date, presetId\|null, isRest, isLight, status, itemsDone }`                                                                                                                                                                                                                                                   | Резолвится из сохранённой строки или `weeklyPattern` (Вс — rest, `presetId: null, isRest: true`); без записи.                                                                                                                                  |
| POST  | `/health/workouts/days/:date/reroll`              | `HealthWorkoutDay`                                                                                                                                                                                                                                                                                                                   | Другое предложение/лёгкая тренировка; статус `planned`, чек-лист очищен; `done`/`skipped` → `409 HEALTH_WORKOUT_LOCKED`.                                                                                                                       |
| PUT   | `/health/workouts/days/:date/preset`              | `{ presetId, light? }` → `HealthWorkoutDay`                                                                                                                                                                                                                                                                                          | Неизвестный пресет → `400 HEALTH_WORKOUT_PRESET_NOT_FOUND`; `done`/`skipped` → `409 HEALTH_WORKOUT_LOCKED`.                                                                                                                                    |
| PATCH | `/health/workouts/days/:date/status`              | `{ status: 'planned'\|'done'\|'skipped' }` → `HealthWorkoutDay`                                                                                                                                                                                                                                                                      | `planned` на rest-дне — `200` no-op; `done` сохраняет `presetId` и заполняет все `itemsDone`; `done`/`skipped` на rest-дне → `400 HEALTH_WORKOUT_REST_DAY`; `done`/`skipped` на будущую дату → `400 HEALTH_WORKOUT_FUTURE_DATE`.               |
| PATCH | `/health/workouts/days/:date/items/:itemId`       | `{ done: boolean }` → `HealthWorkoutDay`                                                                                                                                                                                                                                                                                             | Неизвестное упражнение → `400 HEALTH_WORKOUT_ITEM_NOT_FOUND`; на будущую дату → `400 HEALTH_WORKOUT_FUTURE_DATE`; при `done`/`skipped` → `409 HEALTH_WORKOUT_LOCKED`.                                                                          |
| GET   | `/health/statistics?period=`                      | `HealthStatistics`: `{ period, range{start,end,dataStart,truncated}, weight{current,start,delta,goal,progress,toGoal,series}, sleep{avg,goal,series}, circumferences[], workouts{done,planned,pct,minutes,kcal}, habits{adherence,bestStreak,count}, nutrition{avgKcal,avgProtein,targetKcal,targetProtein,planDays,consumedDays} }` | `period=7d\|30d\|90d\|year\|all` (default `30d`); owner TZ; только реальные данные; `all` начинается с самой ранней реальной записи или с сегодня.                                                                                             |

Коды ошибок Health (в общем конверте `{ error: { code, message, details, requestId } }`): `404 HEALTH_DISABLED`, `HEALTH_MEASUREMENT_NOT_FOUND`; `409 HEALTH_WORKOUT_LOCKED`, `HEALTH_MEAL_LOCKED`, `CONFLICT`; `400 HEALTH_HABIT_SCHEDULE_EMPTY`, `HEALTH_HABIT_FUTURE_DATE`, `HEALTH_HABIT_NOT_SCHEDULED`, `HEALTH_HABIT_ARCHIVED`, `HEALTH_MEASUREMENT_FUTURE_DATE`, `HEALTH_MEAL_FUTURE_DATE`, `HEALTH_MEAL_SLOT_INVALID`, `HEALTH_MEAL_NO_ALTERNATIVE`, `HEALTH_RECIPE_NOT_FOUND`, `HEALTH_RECIPE_SLOT_MISMATCH`, `HEALTH_WORKOUT_FUTURE_DATE`, `HEALTH_WORKOUT_PRESET_NOT_FOUND`, `HEALTH_WORKOUT_NO_ALTERNATIVE`, `HEALTH_WORKOUT_REST_DAY`, `HEALTH_WORKOUT_ITEM_NOT_FOUND`, `HEALTH_RANGE_TOO_LONG`, `VALIDATION_ERROR`, `NOT_FOUND`.

## 3. Auth

| Метод  | Путь                    | Описание                                |
| ------ | ----------------------- | --------------------------------------- |
| POST   | `/auth/setup`           | первичная настройка owner (setup token) |
| POST   | `/auth/login`           | email + password                        |
| GET    | `/auth/status`          | инициализирован ли owner                |
| POST   | `/auth/2fa/verify`      | TOTP-проверка при входе                 |
| POST   | `/auth/2fa/setup`       | начать настройку TOTP                   |
| POST   | `/auth/2fa/enable`      | подтвердить TOTP                        |
| POST   | `/auth/logout`          | завершить сессию                        |
| GET    | `/auth/me`              | текущий owner/состояние 2FA             |
| GET    | `/auth/csrf`            | текущий CSRF-токен                      |
| POST   | `/auth/recovery/verify` | восстановление по коду                  |
| POST   | `/auth/password`        | смена пароля                            |
| POST   | `/auth/password/reset`  | сброс пароля                            |
| POST   | `/auth/recovery-codes`  | перегенерация recovery codes            |
| GET    | `/auth/sessions`        | активные сессии                         |
| DELETE | `/auth/sessions/:id`    | отозвать сессию                         |
| POST   | `/auth/step-up`         | step-up TOTP для свопов                 |

## 4. Accounting

| Метод | Путь                               | Описание                                                                      |
| ----- | ---------------------------------- | ----------------------------------------------------------------------------- |
| GET   | `/accounts`                        | счета                                                                         |
| GET   | `/accounts/:id`                    | счёт                                                                          |
| GET   | `/assets`                          | все активы                                                                    |
| GET   | `/assets/:id`                      | актив                                                                         |
| GET   | `/positions`                       | позиции + cash/equity/missingPrices                                           |
| GET   | `/positions/:assetId`              | позиция по активу                                                             |
| GET   | `/portfolio/assets/:assetId`       | полная карточка актива (position/quote/lots/trades/transactions/prices)       |
| GET   | `/dashboard/summary`               | сводка                                                                        |
| GET   | `/dashboard/equity-curve`          | equity curve                                                                  |
| GET   | `/dashboard/allocation`            | аллокация                                                                     |
| GET   | `/dashboard/pnl`                   | месячный P&L                                                                  |
| GET   | `/dashboard/active-positions`      | активные позиции                                                              |
| GET   | `/dashboard/recent-trades`         | последние сделки                                                              |
| GET   | `/dashboard/data-quality`          | quality issues                                                                |
| GET   | `/transactions`                    | журнал операций (cursor/page)                                                 |
| POST  | `/transactions`                    | ручная операция (buy/sell/swap/transfer/deposit/withdrawal/income/adjustment) |
| GET   | `/trade-groups`                    | сделки/группы (filters: status, assetId, pnl, view, period)                   |
| GET   | `/trade-groups/:id`                | детали группы (lots, consumptions, audit, legs)                               |
| PATCH | `/trade-groups/:id/notes`          | заметка группы                                                                |
| POST  | `/trade-groups/:id/sell`           | ручная продажа группы                                                         |
| POST  | `/trade-groups/:id/write-off-dust` | списать пыль (до $0.10) и закрыть группу                                      |
| GET   | `/prices/:assetId`                 | история ручных цен                                                            |
| POST  | `/prices/:assetId`                 | установить ручную цену fallback                                               |
| GET   | `/reports`                         | period report (`from`,`to`)                                                   |
| GET   | `/reports/statistics`              | crypto statistics cockpit (`preset=day\|week\|month\|ytd\|year\|all`)         |
| GET   | `/export/:dataset.:format`         | CSV export (transactions/trades/etc.)                                         |
| POST  | `/dashboard/snapshot`              | ручной snapshot                                                               |

`GET /dashboard/summary` includes `closedPnl24hUsd` — lifetime realized P&L of trade groups whose `closed_at` falls in the rolling last 24 hours — and `closedPnlTodayUsd` — the same realized P&L for groups closed since local midnight in `settings.timezone` (used by the manual `PL за сегодня` card). `GET /reports` asset rows include `grossProfitUsd`, `grossLossUsd`, `profitFactor`, `winningTrades` and `losingTrades`, calculated from the same trade-group outcomes as the report summary. `GET /trade-groups?view=profitable|losing` selects closed groups; `active` selects all non-closed groups and `closed` all closed groups.
`GET /dashboard/equity-series?range=hour|week|day|quarter|month` (default `day`) returns `range`, `granularity` (`hour|day|month`), `valuation`, `note` and points. `week` returns daily snapshots for 7 days, `quarter` for 90 days (granularity `day`); `day` remains 30 days and `month` remains 12 monthly samples.

`GET /reports/statistics?preset=day|week|month|ytd|year|all` (default `all`) returns the `Trading → Статистика` cockpit payload: `period`, `comparisonPeriod`, `summary` (report summary plus volume, average win/loss, expectancy, average holding days, active days, max drawdown, capital start/end and best/worst trade with `returnPct` to cost basis), `comparison` deltas against the previous equal period (`day` yesterday, `week` previous 7 days, `month` previous 30 days, `ytd` the same dates last year, `year` previous 365 days, `all` null), `series.equity`, `series.buckets` (4-hour blocks for `day`, days for `week`, ten 3-day blocks for `month`, months for `ytd`/`year`/`all`), `byAsset` with `sharePct`/`winRatePct`, and `operations`. Period boundaries use `settings.timezone`; calculations reuse `ReportsService.report` and existing snapshots/equity-curve/positions, so FIFO accounting and report formulas are unchanged. No schema migration is required.

## 5. Watchlist / База токенов

| Метод  | Путь                                | Описание                                                                                            |
| ------ | ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| GET    | `/watchlist`                        | список (cursor, groupId, includeArchived, search)                                                   |
| POST   | `/watchlist`                        | добавить существующий asset                                                                         |
| PATCH  | `/watchlist/:id`                    | изменить карточку (описание/контракты/группа/иконка/архив)                                          |
| DELETE | `/watchlist/:id`                    | архив                                                                                               |
| GET    | `/watchlist/groups`                 | группы                                                                                              |
| POST   | `/watchlist/groups`                 | создать группу                                                                                      |
| PATCH  | `/watchlist/groups/:id`             | изменить группу                                                                                     |
| DELETE | `/watchlist/groups/:id`             | удалить группу (снять членства; primary → «Избранное»/первая оставшаяся; осиротевшие → «Избранное») |
| GET    | `/watchlist/search?chain=&address=` | on-chain metadata + CoinGecko/DexScreener + alreadyInWatchlist                                      |
| POST   | `/watchlist/from-contract`          | создать/привязать asset и добавить в watchlist                                                      |
| GET    | `/watchlist/icon?url=`              | прокси иконки (CoinGecko hosts, 24h cache)                                                          |

`WatchlistEntry` отдаёт `groupId` (primary-группа) и `groupIds` — все membership-строки, упорядоченные по `sortOrder`/имени группы. `POST /watchlist`, `POST /watchlist/from-contract` и `PATCH /watchlist/:id` принимают `groupIds` (1–20 уникальных UUID) и legacy `groupId`; на create `groupIds` задаёт набор, `groupId` — единственную группу, без полей — default `Избранное`. На update `groupIds` заменяет набор, `groupId` добавляет группу без потери остальных, `groupId: null` сбрасывает в default. Primary: default-группа, если она входит в набор; иначе для `groupIds` — текущий primary, если он остался, а затем первая группа набора; для legacy `groupId` — запрошенная группа. Пустой/дублирующийся `groupIds` — `400`, чужая/несуществующая группа — `404`.

`WatchlistEntry` также отдаёт `change90dPct` (из кэша `market_history`) и `sparkline` — 12 равномерных недельных точек за 90 дней. `MarketHistoryRefreshService` проверяет watchlist раз в час и обновляет 90-дневную историю каждого токена не чаще раза в 6 часов, поэтому список не делает отдельный chart-запрос на каждый токен при каждом заходе.

`GET /watchlist/:id/chart?days=` accepts `1`, `7`, `30`, `90`, `180`, `365`. For `1`/`7` it first requests hourly GeckoTerminal/CoinGecko history with daily/manual fallback; the response includes `days`, `source`, `granularity` (`hour` or `day`) and `points`. The 30/90/180/365 ranges remain daily.

`GET /watchlist?groupId=` фильтрует по `watchlist_group_items`; для default-группы дополнительно сохраняется legacy-фолбэк на строки с `watchlist.group_id IS NULL`. `entryCount` в `GET /watchlist/groups` считает distinct неархивные токены по join-таблице. `DELETE /watchlist/groups/:id` удаляет членства, переназначает primary (default, если он ещё в наборе, иначе первая оставшаяся группа) и создаёт default-членство для осиротевшего токена. См. ADR 0097.

## 6. Swap

| Метод | Путь                              | Описание                                                  |
| ----- | --------------------------------- | --------------------------------------------------------- |
| GET   | `/swap/config`                    | enabled/kill switch/chains/tokens/wallet allowlist        |
| POST  | `/swap/preview`                   | non-persisting quote (5s cache, 500ms debounce on client) |
| POST  | `/swap/quote`                     | persist quote order (`closeGroupIds` для продажи)         |
| POST  | `/swap/build`                     | build + simulate calldata                                 |
| POST  | `/swap/approvals/build`           | build approve                                             |
| POST  | `/swap/approvals/submitted`       | attach approval tx hash                                   |
| GET   | `/swap/approvals`                 | approvals list                                            |
| POST  | `/swap/orders/:id/ready`          | READY после approval                                      |
| POST  | `/swap/orders/:id/signing`        | AWAITING_SIGNATURE                                        |
| POST  | `/swap/orders/:id/signing/cancel` | вернуть READY после отклонения                            |
| POST  | `/swap/orders/:id/submitted`      | attach swap tx hash                                       |
| POST  | `/swap/orders/:id/recover`        | найти hash в сети по build и привязать (internal)         |
| GET   | `/swap/orders`                    | список ордеров; `reconciliationState` фильтр              |
| GET   | `/swap/orders/:id`                | детали ордера                                             |
| POST  | `/swap/orders/:id/resolve`        | `confirm` / `reject` / `manual` для `ACTION_REQUIRED`     |
| POST  | `/swap/orders/:id/cancel`         | отменить unsigned order                                   |

`POST /swap/build`, `/swap/orders/:id/ready` and `/swap/approvals/build` return a buffered, actionable `gasLimit` (decimal string): the API takes the larger of the Kyber build gas and the RPC `eth_estimateGas`, adds 20% and clamps to `[150,000, 10,000,000]`. The web wallet must pass this value as the hex `gas` field of `eth_sendTransaction`; if it is absent, the wallet keeps its own estimator. See ADR 0092.

If the wallet did not return a hash, the normal flow does not ask the owner for one: the server-side intent reconciler watches the chain and matches token flow. The legacy `submitted`/`recover` endpoints remain for internal compatibility. `submitted` accepts `AWAITING_SIGNATURE`, built `EXPIRED`, and built `CANCELLED` orders. See ADR 0093/0101.

Preview, quote and build return `503 SWAP_RATE_LIMITED` with `details.retryAfterSeconds` after a Kyber 429; the API cools down for 15 seconds before trying the provider again. The modal does not poll preview on an idle interval and refreshes only after a settled amount or an explicit click. See ADR 0050.

`POST /swap/orders/:id/recover` is the legacy manual no-hash path: for a recent `AWAITING_SIGNATURE` or canceled built order it scans recent blocks for exactly one transaction with the same owner, router, calldata and value, then adopts that hash as `PENDING`. Zero matches return `SWAP_RECOVERY_NOT_FOUND`; multiple matches return `SWAP_RECOVERY_AMBIGUOUS`. It never accepts a balance change as proof and never creates a second transaction; tracking still verifies the receipt and accounting. See ADR 0095. The normal UI no longer uses it: the server-side intent reconciler is the primary recovery path.

Swap orders now expose `reconciliationState` (`PENDING`, `CHAIN_UNKNOWN`, `MATCHED`, `ACCOUNTING`, `DONE`, `NOT_FOUND`, `REPAIRING`, `ACTION_REQUIRED`, `MANUALLY_SETTLED`, `LEGACY`, `FAILED`), `reconciliationCheckedAt`, `reconciliationError` and `matchedBy`. The reconciler matches token flow (not calldata), confirms the order and calls accounting; `GET /swap/orders?reconciliationState=ACTION_REQUIRED` feeds the owner review panel. `ACTION_REQUIRED` supports `confirm` with a candidate `txHash`, `reject`, or `manual` with a journal transaction id; `MANUALLY_SETTLED` is excluded from auto-accounting. See ADR 0101.

## 7. Imports

| Метод | Путь                          | Описание                                                  |
| ----- | ----------------------------- | --------------------------------------------------------- |
| GET   | `/imports`                    | история импортов                                          |
| GET   | `/imports/:id`                | импорт + rows                                             |
| GET   | `/imports/:id/reconciliation` | сверка                                                    |
| POST  | `/imports/notion/preview`     | preview (content-type `application/x-notion-import+json`) |
| POST  | `/imports/:id/commit`         | commit                                                    |
| POST  | `/imports/:id/rollback`       | rollback (только последний)                               |

## 8. Finance (BYN)

| Метод | Путь                                | Описание                                                                                                                                                        |
| ----- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET   | `/finance/accounts`                 | счета                                                                                                                                                           |
| POST  | `/finance/accounts`                 | создать счёт                                                                                                                                                    |
| PATCH | `/finance/accounts/:id`             | изменить/архивировать                                                                                                                                           |
| GET   | `/finance/categories`               | категории                                                                                                                                                       |
| POST  | `/finance/categories`               | создать                                                                                                                                                         |
| PATCH | `/finance/categories/:id`           | изменить                                                                                                                                                        |
| GET   | `/finance/transactions`             | журнал (period, cancelled)                                                                                                                                      |
| POST  | `/finance/transactions`             | операция                                                                                                                                                        |
| PATCH | `/finance/transactions/:id/cancel`  | отменить                                                                                                                                                        |
| PATCH | `/finance/transactions/:id/restore` | вернуть                                                                                                                                                         |
| GET   | `/finance/transfers`                | переводы                                                                                                                                                        |
| POST  | `/finance/transfers`                | перевод                                                                                                                                                         |
| GET   | `/finance/summary`                  | сводка (`from/to` или `all=true`); погашение кредита входит в расходы; `todayExpenseBase` — расходы и погашения кредита за локальный сегодняшний день владельца |
| GET   | `/finance/statistics`               | статистика (`preset=day\|week\|month\|ytd\|year\|all`, `anchor=YYYY-MM-DD`): итоги, сравнение, бакеты, категории и метрики; погашение кредита в расходах        |
| GET   | `/finance/rates`                    | текущие курсы USD/EUR/CNY к BYN и флаг stale                                                                                                                    |
| POST  | `/finance/rates/refresh`            | обновить курсы из НБРБ; ручные курсы не перезаписываются                                                                                                        |
| PATCH | `/finance/rates/:currency`          | сохранить ручной курс USD/EUR/CNY                                                                                                                               |
| POST  | `/finance/rates/:currency/reset`    | вернуть курс валюты к НБРБ                                                                                                                                      |
| POST  | `/finance/import/preview`           | preview                                                                                                                                                         |
| POST  | `/finance/import/commit`            | commit                                                                                                                                                          |
| POST  | `/finance/import/rollback`          | rollback                                                                                                                                                        |

## 8.1 Market quotes

| Метод | Путь             | Описание                                                   |
| ----- | ---------------- | ---------------------------------------------------------- |
| GET   | `/market/ticker` | топ-10 CoinGecko по капитализации; серверный кэш 60 секунд |

`/market/ticker` read-only: пустой список при недоступности провайдера, без записи в БД.

## 9. Tasks / Notes / Habits

| Метод  | Путь                         | Описание                                              |
| ------ | ---------------------------- | ----------------------------------------------------- |
| GET    | `/tasks`                     | список; `images: []` + `attachmentCount`              |
| GET    | `/tasks/:id`                 | детали + полные attachments                           |
| POST   | `/tasks`                     | создать (recurrence API оставлен для совместимости)   |
| PATCH  | `/tasks/:id`                 | изменить (`applyToSeries` default true для series)    |
| POST   | `/tasks/:id/images`          | attachment (images/PDF/TXT/DOC/DOCX/XLS/XLSX/RAR/ZIP) |
| DELETE | `/tasks/:id/images/:imageId` | удалить attachment                                    |

Список задач больше не раздувается base64-вложениями: он отдаёт только
`attachmentCount`; полные `dataUrl` возвращает `GET /tasks/:id`. Лимит — 5 файлов
по 1,5 МБ, MIME-allowlist как у заметок. UI задач больше не создаёт теги/повторы;
старые строки и API-поля остаются дормантными.

### Files

| Метод  | Путь                 | Описание                                                          |
| ------ | -------------------- | ----------------------------------------------------------------- |
| GET    | `/files`             | список метаданных; `search`, `sort=updated\|created`, `direction` |
| POST   | `/files`             | сохранить base64 data URL; до 10 МБ; `sourceKind`/`sourceId`      |
| GET    | `/files/:id/content` | скачать бинарный файл; `Content-Disposition: attachment`          |
| DELETE | `/files/:id`         | удалить файл                                                      |

Файлы хранятся на сервере без клиентского шифрования по решению владельца.
`POST /files` имеет отдельный body limit 15 МБ; сервер повторно проверяет
декодированный размер. Сохранение из заметки/задачи/отчёта прогона передаёт
`sourceKind` (`note`, `task`, `sandbox_report`) и `sourceId`.
| GET | `/notes` | список (search/archive/offset/limit) |
| GET | `/notes/:id` | детали + attachments |
| POST | `/notes` | создать |
| POST | `/notes/improve` | улучшить текст заметки через ИИ |
| PATCH | `/notes/:id` | изменить/архивировать/pin |
| POST | `/notes/:id/images` | attachment (image/file) |
| DELETE | `/notes/:id/images/:imageId` | удалить attachment |
| GET | `/habits` | привычки |
| POST | `/habits` | создать |
| PATCH | `/habits/:id` | изменить/архивировать |

## 10. Vault

| Метод  | Путь                | Описание                    |
| ------ | ------------------- | --------------------------- |
| GET    | `/vault`            | config + items (ciphertext) |
| POST   | `/vault/initialize` | salt/iterations/wrapped key |
| POST   | `/vault/items`      | создать encrypted item      |
| PATCH  | `/vault/items/:id`  | изменить ciphertext         |
| DELETE | `/vault/items/:id`  | архив                       |

## 11. Audit / Settings / Reconciliation

| Метод | Путь                        | Описание                                                             |
| ----- | --------------------------- | -------------------------------------------------------------------- |
| GET   | `/audit-log`                | audit entries (action/entityType/period/cursor)                      |
| GET   | `/settings`                 | настройки, включая `audioMaxMb` и read-only `uiV2Enabled`            |
| PATCH | `/settings`                 | изменить; `audioMaxMb` 1–20                                          |
| GET   | `/settings/tokens`          | `{ buyGroupId, robotGroupId }` (nullable)                            |
| PATCH | `/settings/tokens`          | частичное; nullable = default `Избранное`; чужая группа → 404; аудит |
| GET   | `/settings/system-status`   | read-only статус котировок/ботов/свопов                              |
| GET   | `/settings/data-quality`    | read-only проверки качества данных                                   |
| GET   | `/reconciliation/runs`      | запуски сверки                                                       |
| GET   | `/reconciliation/runs/:id`  | детали                                                               |
| POST  | `/reconciliation/runs`      | запустить (если enabled)                                             |
| GET   | `/reconciliation/addresses` | watched addresses                                                    |

## 11.1. Notifications

| Метод | Путь                          | Описание                                |
| ----- | ----------------------------- | --------------------------------------- |
| GET   | `/notifications?limit=`       | последние уведомления + unreadCount     |
| GET   | `/notifications/unread-count` | число непрочитанных                     |
| POST  | `/notifications/read-all`     | пометить все прочитанными               |
| GET   | `/notifications/viber/status` | статус очереди Viber и последняя ошибка |
| GET   | `/notifications/viber?limit=` | последние доставки Viber                |
| POST  | `/notifications/viber/test`   | поставить тестовое сообщение в очередь  |

Все ответы owner-scoped. `uiV2Enabled` в `GET /settings` — read-only отражение env-флага `UI_V2_ENABLED` (kill switch UI 2.0; не сохраняется через `PATCH /settings`). Публичный `/ui-config.js` отдаёт `Cache-Control: no-store` и выставляет `window.__NEXTER_UI_V2_ENABLED__` до загрузки SPA. Уведомления создаются сервером; отдельного пользовательского создания нет. Viber-очередь (`viber_notifications`) заполняется при закрытии сделки/остановке робота и при изменении капитала на ±5% за 5 минут, если включены соответствующие тумблеры и главный переключатель Viber. Состояние окна хранится в `settings.capital_alert_state`.

## 11.2. Buy/robot token groups

`GET /settings/tokens` возвращает `{ buyGroupId, robotGroupId }` (оба nullable); `PATCH` принимает частичный набор nullable-полей (минимум одно). `null` означает default-группу `Избранное`; несуществующая/чужая группа — `404`; мутация пишет аудит `settings.token_groups_updated` (before/after) в той же транзакции. Эффективная группа — настроенная собственная группа, иначе default `Избранное`, иначе `null` (fail closed); удаление настроенной группы обнуляет FK и откатывается к default.

- **Покупка.** `POST /transactions` (buy) проверяет, что токен — активная (`archived_at IS NULL`) запись `watchlist_group_items` эффективной buy-группы. Отказ — `403 TRADE_ASSET_NOT_ALLOWED`, `details` содержат `groupId`/`groupName`; при отсутствии группы — fail closed.
- **Роботы.** Создание/обновление бота резолвит эффективную robot-группу и проверяет членство каждого токена по join-таблице. Токены существующего бота остаются валидными при обновлении. `duplicateOfBotId` (create-only, owner-scoped, источник не архивирован) сохраняет токены исходного бота даже вне текущей группы. Недостающие токены — `VALIDATION_ERROR` с `details` `{ missing, groupId, groupName }`.

## 12. Bot API (server-to-server)

| Метод | Путь                            | Описание                                       |
| ----- | ------------------------------- | ---------------------------------------------- |
| GET   | `/bot/tasks/upcoming?minutes=5` | открытые задачи в окне напоминания             |
| POST  | `/bot/audio-notes`              | транскрипт + аудио; создаёт заметку и вложение |
| GET   | `/bot/audio-notes/:id`          | статус обработки аудиозаметки                  |
| GET   | `/bot/notifications/pending`    | очередь Viber + частота/время дайджеста        |
| POST  | `/bot/notifications/:id/ack`    | подтвердить `sent`/`failed`                    |

Bearer `BOT_API_TOKEN`; origin/CSRF exempt (`@SkipOrigin`). The external `jankowski-dev/Nexter.Bot` service transcribes locally and calls these endpoints. The audio limit is `settings.audio_max_mb` (default 8, max 20). Viber secrets (`VIBER_TOKEN`, `VIBER_USER_ID`) stay in `Nexter.Bot`; the API only exposes the outbox. Failed acks remain pending until three attempts, then `failed`.

## 13. Trading bots (paper)

| Метод  | Путь                                     | Описание                                      |
| ------ | ---------------------------------------- | --------------------------------------------- |
| GET    | `/trading-bots/strategies`               | read-only registry стратегий                  |
| GET    | `/trading-bots/bots`                     | список ботов + статистика (`includeArchived`) |
| POST   | `/trading-bots/bots`                     | создать бота                                  |
| GET    | `/trading-bots/bots/:id`                 | бот + стратегия + токены + позиции            |
| PATCH  | `/trading-bots/bots/:id`                 | настройки (только не-running)                 |
| POST   | `/trading-bots/bots/:id/start`           | запуск                                        |
| POST   | `/trading-bots/bots/:id/stop`            | остановка                                     |
| POST   | `/trading-bots/bots/:id/close-positions` | принудительное закрытие всех позиций          |
| POST   | `/trading-bots/bots/:id/reset`           | сброс paper-состояния                         |
| DELETE | `/trading-bots/bots/:id`                 | archive + purge telemetry                     |
| GET    | `/trading-bots/bots/:id/trades?limit=`   | сделки                                        |
| GET    | `/trading-bots/bots/:id/events?limit=`   | события                                       |
| GET    | `/trading-bots/bots/:id/equity?limit=`   | equity curve                                  |
| GET    | `/trading-bots/bots/:id/signals`         | последние решения по токенам                  |
| GET    | `/trading-bots/bots/:id/trade-summaries` | P&L по токенам                                |
| GET    | `/trading-bots/bots/:id/telemetry`       | schema-v1 JSON телеметрии робота              |

Стратегии — read-only code registry; отдельных CRUD-эндпоинтов стратегий больше нет. Бюджет — от $100 и кратен $100; токены должны быть активными записями Баз токенов в эффективной группе роботов (`robotGroupId`, при `null` — default `Избранное`). Существующие токены редактируемого бота и токены источника при `duplicateOfBotId` сохраняются; иначе возвращается `400 VALIDATION_ERROR` с `{ missing, groupId, groupName }`. Running-боты не редактируются. Справочник стратегий доступен в `Настройки → Стратегии`; бэктест роботов удалён (ADR 0090). Подробности — в `trading-bots.md`.

`GET /trading-bots/bots/:id/telemetry` без `from`/`to` собирает весь период робота от `createdAt`; явный диапазон по-прежнему ограничен 180 днями. `GET /trading-bots/bots/:id/equity` без `days` возвращает последние `limit` снимков (в возрастающем порядке после выборки), а с `days` — часовую или дневную агрегацию; это гарантирует, что график капитала содержит актуальный последний снимок.

`GET /trading-bots/bots` — owner-scoped список ботов; `includeArchived=true` добавляет архивные. Каждый бот содержит lifetime-`stats` (бюджет, капитал, реализованный/нереализованный P&L, gross profit/loss, PF, win rate, закрытые покупки/продажи, открытые позиции, максимальная просадка) и `todayStats` (`plUsd`, `grossProfitUsd`, `grossLossUsd`) по закрытым sell-сделкам с начала текущего дня в `settings.timezone`. `tradesCount` — только закрытые sell-сделки, покупки — в `buysCount`. Отдельного aggregate-endpoint `/trading-bots/stats` больше нет; агрегаты для обзора считаются на клиенте из `todayStats`.

## 14. Sandbox (`/sandbox`)

Owner-only paper sandbox; feature flag `SANDBOX_ENABLED`. It never touches the real ledger, wallets or swaps.

| Метод | Путь                               | Назначение                                          |
| ----- | ---------------------------------- | --------------------------------------------------- |
| GET   | `/sandbox/status`                  | feature flag и версия                               |
| GET   | `/sandbox/tokens`                  | вселенная токенов песочницы                         |
| GET   | `/sandbox/tokens/candidates`       | токены `Избранного` с признаком `eligible`/`reason` |
| POST  | `/sandbox/tokens`                  | добавить только кандидата из `Избранного`           |
| PATCH | `/sandbox/tokens/:id`              | включить/отключить или обновить метаданные          |
| POST  | `/sandbox/tokens/:id/refresh`      | загрузить историю 1h                                |
| GET   | `/sandbox/coverage`                | покрытие и свежесть свечей                          |
| GET   | `/sandbox/presets`                 | пресеты стратегий                                   |
| POST  | `/sandbox/presets`                 | создать пресет                                      |
| PATCH | `/sandbox/presets/:id`             | изменить пресет                                     |
| POST  | `/sandbox/presets/:id/promote`     | продвинуть пресет после завершённого прогона        |
| POST  | `/sandbox/presets/:id/archive`     | архивировать пресет                                 |
| POST  | `/sandbox/replays/preflight`       | проверка покрытия исторического окна                |
| POST  | `/sandbox/replays`                 | создать исторический прогон (202, воркер)           |
| GET   | `/sandbox/replays`                 | история factory-прогонов                            |
| GET   | `/sandbox/replays/:id`             | детали прогона                                      |
| GET   | `/sandbox/replays/:id/report.json` | JSON-отчёт с `identity` (хеши, seed)                |
| GET   | `/sandbox/replays/:id/report.pdf`  | PDF-отчёт со всеми журналами и identity             |
| GET   | `/sandbox/replays/:id/chart`       | свечи окна оценки и маркеры действий                |
| GET   | `/sandbox/replays/:id/decisions`   | полный журнал решений (on-demand, постранично)      |
| POST  | `/sandbox/replays/:id/cancel`      | отменить прогон в очереди                           |
| PATCH | `/sandbox/replays/:id`             | название, favorite, verdict, notes                  |
| POST  | `/sandbox/replays/:id/archive`     | архив                                               |

Новые токены песочницы добавляются только из группы `Избранное` по паре chain+contract; отсутствующий/неподдерживаемый контракт блокируется на сервере (`SANDBOX_TOKEN_NOT_IN_FAVORITES`, `SANDBOX_TOKEN_NOT_ELIGIBLE`). Один прогон проверяет одну стратегию; `strategyKey` обязателен. Исторический прогон исполняется на сохранённом gzip-снимке свечей; `chart` и `decisions` не меняют отчёт и его хеши. Markdown для исторических прогонов удалён — остаются PDF и JSON. Live-маршруты `/overview` и `/runs` удалены (ADR 0098). См. ADR 0085, 0089, 0098 и `runbooks/sandbox.md`.
