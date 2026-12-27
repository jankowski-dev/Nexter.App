---
type: reference
status: current
owner: backend-engineer
lastVerified: 2026-12-27
sources:
  - docs/archive/legacy/project/trading-bots.md
verifyWith:
  - apps/api/src/modules/trading-bots
  - packages/strategies/src
  - packages/contracts/src/trading-bots/trading-bots.ts
---

# Бумажные торговые роботы

> Только виртуальные деньги. Реальный ledger, кошельки и свопы не затрагиваются.
> Бэктест роботов удалён (ADR 0090); исторические проверки — в `Песочнице → Прогон`.
> Прежняя версия — `docs/archive/legacy/project/trading-bots.md`.

## 1. Возможности

- Создание/запуск/остановка/архивирование бумажных роботов; бюджет от $100 и кратен $100 (неизменяем после создания).
- Изолированный paper-ledger: `cashUsd`, позиции (average-cost), сделки, equity-снимки, события, сигналы.
- Встроенные стратегии из `packages/strategies` (14 шт.) с Zod-параметрами; read-only справочник `Настройки → Стратегии`.
- Ручное закрытие всех позиций и сброс paper-состояния (`reset` возвращает бюджет и очищает бумажную историю).
- In-app уведомления о старте/остановке/закрытии позиций/ошибках.

## 2. Границы

- Нет реальных ордеров, ключей, seed-фраз, подписей и вызовов свопов.
- Токены выбираются из эффективной robot-группы (настройка `token_settings.robot_group_id` → default `Избранное`);
  существующие токены бота остаются валидными при смене группы; при дублировании токены исходного бота сохраняются.
- Running-робот не редактируется; сначала остановить. Архив запрещён при открытых позициях.
- `bot_*` таблицы изолированы от `transactions`/`postings`/`lots`/`trade_groups`.
- `bot_backtest_runs`, `backtestDefault*` и старый бэктест-движок — исторические, не используются.

## 3. Компоненты

| Компонент                                                                   | Ответственность                                                        |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `TradingBotsController`                                                     | CRUD, start/stop, позиции, журналы, сигналы, телеметрия                |
| `TradingBotsService`                                                        | Фасад (144 строки): бюджет, позиции, сделки, статистика, аудит         |
| `trading-bots.{bots,bots-write,positions,trades,stats,telemetry,shared}.ts` | Доменные подмодули фасада (разбиение T-016 сохранено после merge)      |
| `BotRunnerService`                                                          | Тик раз в 60с под advisory lock, котировки, paper-execution, retention |
| `BotTelemetryService`                                                       | Read-only JSON schema-v1 для внешнего анализа                          |
| `TradingNotificationsService`                                               | In-app уведомления о событиях робота                                   |
| `SettingsService`                                                           | Runtime-настройки роботов (тик, лимиты, дефолты)                       |

Фоновый runner живёт внутри API-процесса; отдельного worker нет.

## 4. Модель данных

- `trading_bots` — стратегия (`strategy_key`), `strategy_params`, бюджет/кэш, статус, лимиты, peakEquity/maxDrawdown,
  иконка/описание; исторические `origin`/`ai_*` поля остаются для старых записей.
- `bot_tokens` — выбранные токены `(botId, assetId)` unique.
- `bot_positions` / `bot_trades` — average-cost позиции и закрытые сделки (fill price, fee, slippage, realizedPnl).
- `bot_equity_snapshots` — точки equity (при сделках и раз в 5 минут).
- `bot_events` — журнал событий; `bot_quote_samples` — минутные котировки для индикаторов (retention 30д по умолчанию).
- `bot_signals` — последний сигнал/причина и `strategy_state` по токену бота.

## 5. Стратегии (`packages/strategies`)

Реестр `defineStrategy` + Zod-параметры; отдельной таблицы экземпляров нет.
Список: `momentum_breakout`, `mean_reversion`, `grid_range`, `trend_pullback`, `dca_dip`, `trailing_stop`,
`crash_protected_grid`, `failed_breakout`, `static_limit`, `donchian_breakout`, `bollinger_reversion`,
`squeeze_breakout`, `daily_average`, `adaptive_regime`.
Полный список и параметры — `GET /trading-bots/strategies`; новая стратегия — `pnpm strategy:new` + тесты + ADR/ревью.
`static_limit` требует ровно один токен и абсолютные `buyPriceUsd`/`stopPriceUsd`/`takeProfitPriceUsd`;
`adaptive_regime` использует дневные SMA/ATR и состояния DORMANT/UPTREND/PULLBACK/COOLDOWN.

## 6. Paper execution

- Цена — только из `market_quotes`; котировка старше `botQuoteMaxAgeSeconds` (default 300с) пропускается.
- Покупка/продажа — с комиссией и slippage из настроек; позиции усредняются по средней цене; продажа считает realized P&L.
- Стоп-лосс/тейк-профит — по параметрам стратегии; stateful-стратегии хранят состояние в `bot_signals.strategy_state`.
- Тик под `pg_try_advisory_lock('nexter:bot-runner')`; сделки и события — в одной транзакции; ошибки тика
  пишутся в `bot_events`/уведомления. Дневной лимит убытка, cooldown, `maxPositions` соблюдаются сервером.
- `reset` удаляет paper-позиции/сделки/снимки, возвращает cash к бюджету и переводит робота в `stopped`.

## 7. API и UI

| Метод            | Путь                                                                                     | Назначение                              |
| ---------------- | ---------------------------------------------------------------------------------------- | --------------------------------------- |
| GET              | `/api/v1/trading-bots/strategies`                                                        | Реестр стратегий                        |
| GET/POST         | `/api/v1/trading-bots/bots`                                                              | Список / создать черновик               |
| GET/PATCH/DELETE | `/api/v1/trading-bots/bots/:id`                                                          | Детали / настроить (не running) / архив |
| POST             | `/api/v1/trading-bots/bots/:id/{start,stop,close-positions,reset}`                       | Управление                              |
| GET              | `/api/v1/trading-bots/bots/:id/{trades,events,equity,signals,trade-summaries,telemetry}` | Журналы/аналитика                       |
| GET              | `/api/v1/trading-bots/stats?period=today\|7d\|month`                                     | Агрегированная статистика               |

- UI: `Trading → Роботы` (`features/testing/*`); под UI 2.0 (Signal всегда; Studio — при включённом UI 2.0) —
  страница с shared `TradingSectionLayout` и диспетчерскими drawer'ами (Variant A: `Обзор / Ордера / Журнал`);
  legacy Studio-ветка сохраняется. Статистика — переключатель `Сегодня / 7 дней / Месяц` и карточки
  PL/Прибыль/Убыток/PF/Бюджет/PL %; только закрытые sell-сделки, архивные исключены; периоды — по timezone владельца.
- Аудит: `bot.created`, `bot.updated`, `bot.started`, `bot.stopped`, `bot.positions_closed`, `bot.reset`, `bot.deleted`.

## 8. Ограничения и безопасность

- Нет реальных ордеров/ключей/seed; все мутации owner-only, CSRF и аудит.
- `nexter_app` не имеет DELETE на `trading_bots`: архив — update + purge дочерних строк под bot-runner lock.
- Реальная автоторговля требует отдельного подписанта/session-key/AA и security review — вне текущей модели.
- Проверка: `pnpm --filter @nexter/api test -- trading-bots`, `pnpm --filter @nexter/web test -- testing`,
  DB e2e `apps/api/test/trading-bots.e2e.spec.ts` в CI (`NEXTER_TEST_DB=1`).
