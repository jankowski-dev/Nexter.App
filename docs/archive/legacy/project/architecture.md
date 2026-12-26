> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# Архитектура Nexter

## 1. Контекст системы

```mermaid
flowchart LR
  Owner[Владелец] -->|HTTPS| SPA[React SPA]
  SPA -->|/api/v1 + cookie + CSRF| API[NestJS API]
  API --> DB[(PostgreSQL)]
  API -->|котировки| DEX[DexScreener]
  API -->|fallback/native| CG[CoinGecko]
  API -->|quote/build| KYBER[KyberSwap Aggregator]
  API -->|balance/receipt/logs| RPC[BSC/Ethereum RPC]
  SPA -->|WalletConnect| Wallet[Tangem / внешний кошелёк]
  Wallet -->|подписанная tx| Chain[BSC / Ethereum]
  API -->|read-only indexer| Chain
  API -->|serve SPA| SPA
```

- **SPA** не хранит приватные ключи и не работает с БД напрямую.
- **API** — единственная точка записи в БД. Он же раздаёт статику SPA из `apps/web/dist`.
- Фоновые задачи (котировки, индексер, swap tracker, снапшоты, paper-боты, капитал-алерты, песочница, аудио/DeepSeek) выполняются внутри API по интервалам под advisory locks. Отдельного worker-процесса и pg-boss больше нет.
- **WalletConnect/Tangem** — единственный путь подписи. Сервер не может подписать транзакцию за владельца.
- **RPC/индексер** используется для проверки балансов, квитанций и reconciliation; он не является источником цен.
- **Viber-бот** — отдельный Python-сервис в репозитории `jankowski-dev/Nexter.Bot` (Railway-проект `Viber-Bot's`). Он принимает webhook, скачивает/распознаёт аудио локально и вызывает `GET /api/v1/bot/tasks/upcoming` и `POST /api/v1/bot/audio-notes`; API создаёт заметку/вложение и вызывает DeepSeek. API-ключи и БД в боте не хранятся.

## 2. Слои API

```mermaid
flowchart TB
  Fastify[Fastify + NestJS bootstrap]
  Guards[Auth guard / CSRF / rate limit / import hook]
  Controllers[Controllers]
  Services[Domain services]
  Repos[Drizzle ORM]
  PG[(PostgreSQL)]
  Fastify --> Guards --> Controllers --> Services --> Repos --> PG
  Services --> External[DexScreener / CoinGecko / Kyber / RPC]
  Services --> Audit[AuditService]
```

- **Controllers** только валидируют вход через Zod (`ZodValidationPipe`) и вызывают сервисы.
- **Services** содержат бизнес-логику, транзакции и аудит.
- **Drizzle** используется напрямую; отдельного repository-слоя нет.
- **AuditService** пишет в `audit_log`; для критичных мутаций используется `strict: true` (ошибка аудита откатывает мутацию). В production на `audit_log` стоит trigger, запрещающий UPDATE/DELETE даже owner-роли.
- **Auth guard** проверяет `HttpOnly` cookie-сессию; мутации требуют `x-csrf-token`.
- **Rate limit** — in-memory, по IP; в тестах лимиты выше.

## 3. Аутентификация и сессия

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant DB as PostgreSQL
  B->>A: POST /auth/login (email, password)
  A->>DB: verify Argon2 hash + TOTP
  A->>DB: create session (hashed token)
  A-->>B: Set-Cookie nexter_session (HttpOnly) + nexter_csrf
  B->>A: GET /api/v1/...
  A->>DB: session lookup / expiry / rotation
  A-->>B: data
  B->>A: POST/PATCH (x-csrf-token)
  A->>DB: mutation + audit
```

- TOTP обязателен после настройки; step-up TOTP используется для свопов выше `SWAP_STEP_UP_THRESHOLD_USD`. Каждый код одноразовый на 30-секундный период: `users.last_totp_step` потребляется атомарно, повтор возвращает `TOTP_REPLAY`.
- Сессии хранятся хэшами; cookie `Secure`/`SameSite` настраиваются окружением.
- Восстановление пароля — через recovery-код; сброс инвалидирует сессии. Pending-сессии до 2FA живут 15 минут.
- Публичной регистрации нет; первичная настройка — по `SETUP_TOKEN`.

## 4. Учётный контур (ledger)

```mermaid
flowchart LR
  Manual[Ручная операция] --> Tx[transactions]
  Import[Notion import] --> Tx
  Swap[Подтверждённый swap] --> Tx
  Tx --> Post[postings]
  Tx --> TD[trade_details]
  Tx --> Lots[lots]
  Lots --> Cons[lot_consumptions]
  Post --> Bal[wallet balances]
  Lots --> Pos[positions]
  Market[market_quotes] --> Pos
  Pos --> Dash[dashboard/portfolio]
```

- Каждая операция создаёт `transactions` + `postings` (двойная запись по счетам).
- Покупка создаёт `lots`; продажа списывает FIFO и создаёт `lot_consumptions` с realized P&L.
- `trade_groups` объединяют лоты/сделки одного актива; `trade_details` хранит reference/execution цены.
- `accounts` бывают `wallet`, `external`, `income`, `expense`, `equity`.
- Кэш-эквиваленты (USDT/USDC) не создают лоты; они учитываются как cash.
- Ручные корректировки (`adjustment`) создают лот по текущей стоимости; отрицательных adjustment в UI нет. Для уменьшения используется withdrawal/продажа.
- Ledger append-only: ошибки исправляются новыми операциями. Технические удаления ошибочных строк допустимы только как аварийная операция с audit-записью и бэкапом.

### 4.1. FIFO

- Лоты сортируются по `acquiredAt, createdAt`.
- Продажа/списание списывает самые старые лоты.
- `remainingAmount`, `remainingCostBasisUsd` обновляются.
- Если лот закрыт не полностью — группа становится `partial`.
- Частичное закрытие сделки передаёт `closeGroupIds` и ожидаемое количество; сервер проверяет остаток.
- Газ/комиссии: капитализируются в cost basis при покупке (если `includeGasInCostBasis`), иначе учитываются как fee.

## 5. Рыночные данные и оценка

```mermaid
sequenceDiagram
  participant R as MarketQuoteRefreshService
  participant D as DexScreener
  participant C as CoinGecko
  participant DB as market_quotes
  participant P as PricingService
  participant UI as Portfolio/Dashboard/Trades
  R->>DB: существующие котировки
  R->>D: contract tokens (60s)
  R->>C: native/low-liquidity + периоды (10min)
  R->>DB: upsert price/24h/7d/30d/1y/cap
  P->>DB: latestForAssets
  P-->>UI: price + changes + fetchedAt
```

- **Приоритет:** DexScreener для контрактных токенов с ликвидностью ≥ `MARKET_QUOTE_MIN_LIQUIDITY_USD` (по умолчанию $25k); CoinGecko — fallback/native.
- `market_quotes.fetched_at` — время последней проверки; `changed_at` — время изменения цены.
- `PricingService.latestForAssets` сначала читает `market_quotes`, затем fallback на manual `prices`.
- 7d/30d/1y и market cap приходят из CoinGecko; у токенов без CoinGecko поля `null`.
- `MarketHistoryRefreshService` раз в час проверяет watchlist и обновляет 90-дневную историю каждого токена не чаще раза в 6 часов; `GET /watchlist` отдаёт `change90dPct` и 12-точечный `sparkline` из `market_history`, поэтому карточки не грузят отдельный график на каждый токен.
- Иконки проксируются через `/api/v1/watchlist/icon` (allowlist CoinGecko hosts), кэш 24ч на сервере + 24ч в браузере; ошибки icon-route — `no-store`.
- 3-месячный период намеренно не показывается: CoinGecko не отдаёт ровно 90 дней.

## 6. Свопы (BSC/Ethereum)

```mermaid
stateDiagram-v2
  [*] --> QUOTED: POST /swap/quote
  QUOTED --> BUILT: build + simulate
  BUILT --> APPROVAL_REQUIRED: нужен approve
  BUILT --> READY: approve не нужен
  APPROVAL_REQUIRED --> READY: approve подтверждён
  READY --> AWAITING_SIGNATURE: signing
  AWAITING_SIGNATURE --> READY: signing/cancel
  AWAITING_SIGNATURE --> SUBMITTED: submitted txHash
  AWAITING_SIGNATURE --> CONFIRMED: reconciler нашёл token flow
  SUBMITTED --> PENDING: tracker видит tx
  PENDING --> CONFIRMED: нужные confirmations
  CONFIRMED --> ACCOUNTED: accountingTransactionId
  CONFIRMED --> ACTION_REQUIRED: reorg / ошибка учёта
  QUOTED/BUILT/READY/APPROVAL_REQUIRED --> CANCELLED: cancel / expiry / supersede
  SUBMITTED/PENDING --> FAILED/DROPPED/REPLACED: tracker
  AWAITING_SIGNATURE/FAILED/REPLACED --> ACTION_REQUIRED: ambiguous / unknown router
```

- Quote/build делает KyberSwap; сервер проверяет `amountIn`, router, calldata, selectors, recipient, minOut, executor, fees, deadline.
- `swap_order_close_groups` хранит выбранные группы и ожидаемое количество; сервер проверяет остаток и блокирует параллельные закрытия.
- Подпись — только WalletConnect/Tangem. Сервер не видит ключей.
- После `SUBMITTED` tracker опрашивает RPC, ждёт confirmations, проверяет receipt и создаёт accounting transactions.
- Параллельно `OnchainIndexerService` индексирует переводы/транзакции по watch-адресам, а `SwapReconcilerService` сопоставляет token flow с открытыми интентами. Матчер не требует точного calldata: успешная транзакция от кошелька с нужным `tokenIn` и `tokenOut >= minOut` является доказательством. Native output распознаётся по событию роутера `Swapped`. См. ADR 0101.
- Если hash подписан, но submit не удался — `submit_failed`; повторная отправка использует тот же hash (без второй подписи).
- Если кошелёк не ответил, UI показывает «Проверяем сеть автоматически» и не просит hash. Reconciler находит транзакцию по token flow; при отсутствии покрытия или pending nonce ордер остаётся `CHAIN_UNKNOWN`, а `NOT_FOUND` выставляется только после полного покрытия окна и отсутствия pending-транзакции. Поздний ответ кошелька всё равно учитывается; повторная подпись не нужна. См. ADR 0093/0101.
- Ошибки учёта обрабатывает `SwapAccountingRepairService`: transient RPC повторяется с backoff, missing cash-equivalent inflow может быть проведён как audited deposit, non-cash/ambiguous случаи уходят в `ACTION_REQUIRED`. Ручной hash в нормальном UI отсутствует; review-панель работает по статусу.
- BSC execution RPC не поддерживает `eth_getLogs`; индексер автоматически переключается на сканирование блоков и пишет `last_index_error` при проблемах провайдера.

## 7. Импорт Notion

- Legacy import: загрузка `source.json`, `orders.json`, `transactions.json` (raw Notion rows).
- `preview` парсит и проверяет, `detectExisting` сравнивает существующие лоты/группы, `commit` пишет ledger, `rollback` возможен только для последнего импорта без более поздних операций.
- Исторический 429-order control применяется только к исходному экспорту с numeric ID ≤ 466; более поздние экспорты используют preview totals и per-row detection (ADR 0032).
- `import_rows` хранит staging-строки; audit получает только сводку.
- Notion MCP — внешний инструмент для выгрузки; в репозитории нет токена Notion.

## 8. Финансы (BYN)

```mermaid
flowchart LR
  Rates[finance_fx_rates] --> Acc[finance_accounts]
  Acc --> Tx[finance_transactions]
  Cat[finance_categories] --> Tx
  Acc --> Tr[finance_transfers]
  Tx --> Summary[finance/summary]
  Tr --> Summary
  NBRB[NBRB] --> Rates
```

- Отдельный модуль, не влияет на крипто-ledger.
- Базовая валюта BYN; USD/EUR/CNY счета хранят native balance и курс.
- `finance_fx_rates` хранит текущий курс BYN за 1 USD/EUR/CNY из НБРБ или ручной override. Курс обновляется в `Настройки → Финансы и курсы`; он используется для новых счетов и USD-эквивалента, но не пересчитывает исторические `fx_rate`/`base_amount`.
- `credit` — liability; net worth = assets − debt.
- Погашение кредита — перевод с asset-счёта на credit-счёт: уменьшает и актив, и долг, поэтому не меняет net worth, но входит в `expenseBase`/`netBase` как cash-flow расход. Получение кредита доходом не считается.
- Операции отменяются (soft cancel), не удаляются; отменённые исключены из статистики.
- Импорт — preview/commit/rollback, staging в `finance_import_rows`.

## 9. Задачи, заметки, привычки

- `tasks`: soft archive, recurrence series (`series_id`, `recurrence`, `occurrence_index`), tags, images.
- Recurring update/delete применяется ко всей серии (content/delete); completion — per occurrence.
- `notes`: Markdown subset, soft archive, pin, images/attachments (data URL, 5 × 1.5 MB), notebook journal UI.
- `habits`: name + start date + archive; streak вычисляется в UI/API.
- Все мутации аудируются; тела заметок и ciphertext vault не логируются.

## 10. Vault

- Браузер: PBKDF2-SHA-256 (600k) → master key; случайный AES-256-GCM data key; элементы шифруются data key.
- Сервер хранит salt, iterations, wrapped key, ciphertext, IV; не может расшифровать.
- Мастер-пароль не сохраняется; потеря = потеря vault.
- Vault блокируется при reload; есть manual lock.
- UI: поиск по расшифрованным названию/логину/URL, пароль show/copy, архив/редактирование.

## 11. Reconciliation

- Read-only индексер on-chain transfers; `watched_addresses`, `indexed_transfers`, `reconciliation_runs/items`.
- Сверяет балансы/ledger с chain; не исправляет ledger автоматически.
- `RECONCILIATION_ENABLED` по умолчанию false.
- Data acceptance отложен до clean cutover (ADR 0014).

## 12. Аудит и наблюдаемость

- `audit_log`: action, entity, before/after, ip, userAgent, timestamp.
- Settings → Audit (`/settings/audit`) — просмотр и фильтр.
- `external_api_calls`: провайдер, endpoint, status, latency, errorCode.
- Pino JSON logs: request id, method, url без query, status, responseTime; секреты редактируются.
- Sentry — только safe error context.
- `/health` — liveness; `/ready` — DB readiness.

## 12.1. Уведомления

- `notifications` хранит owner-scoped события: `type`, `title`, `body`, `href`, `payload`, `readAt`.
- API: `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all`.
- UI `/notifications` помечает всё прочитанным при открытии, а глобальная навигация показывает badge непрочитанных.
- Первые события: остановка бота и принудительное закрытие позиций. Сервис `NotificationsService.create` готов для будущих длительных операций и фоновых задач.

## 13. Бумажные торговые боты (см. `trading-bots.md`)

```mermaid
flowchart LR
  Bot[Bot] --> Strategy[Strategy registry]
  Strategy --> Signal[Signal]
  Signal --> Risk[Risk/position sizing]
  Risk --> Paper[Paper execution venue]
  Paper --> BotLedger[bot_trades/bot_positions]
  BotLedger --> Stats[Bot stats/equity]
  Quotes[market_quotes] --> Strategy
  Future[Future live venue] -.-> Swap[SwapService]
```

- `BotRunnerService` просыпается каждые 60 секунд, берёт advisory lock `nexter:bot-runner` на отдельном соединении и обрабатывает всех `running` ботов.
- Стратегии — код-реестр; параметры валидируются Zod. Paper execution считает комиссию/проскальзывание и пишет только в `bot_*` таблицы.
- `bot_quote_samples` даёт минутную историю для индикаторов; retention 30 дней.
- UI `Крипта → Роботы` показывает карточки, статистику, позиции, сделки, события и телеметрию.
- Бэктест роботов удалён; для исторической проверки стратегий используется `Песочница → Прогон`.
- Ключевое ограничение: реальная автоторговля не может использовать WalletConnect/Tangem без ручного подтверждения. Для live нужен отдельный подписант/session key/AA и отдельный security review; сервер не должен хранить приватные ключи.

## 14. Независимая песочница (см. `runbooks/sandbox.md`)

```mermaid
flowchart LR
  Owner[Owner] --> SandboxUI[Песочница: Стратегии / Прогон]
  SandboxUI --> SandboxAPI[/api/v1/sandbox/]
  SandboxAPI --> Presets[strategy_presets]
  SandboxAPI --> ReplayWorker[@nexter/sandbox-replay-worker]
  ReplayWorker --> Core[@nexter/sandbox-core]
  Core --> Replay[sandbox_replays]
  Replay --> Snapshot[gzip candle snapshot]
  Replay --> Report[RunReport + hash]
  Report --> PDF[PDF/JSON]
  Report --> Chart[chart/decisions on demand]
  Candles[sandbox_candles] --> Core
  Tokens[sandbox_tokens] --> Core
```

- `@nexter/sandbox-core` — отдельный пакет без импортов из `apps/*`, старого AI и trading-bots. Он исполняет только provider-стратегию; regime/ranker/allocator удалены вместе со старым live-путём (ADR 0098).
- Исторические прогоны идут под advisory lock `nexter:sandbox-replay-worker`, в worker thread, с сохранённым gzip-снимком свечей.
- Один прогон проверяет ровно одну стратегию; параметры замораживаются в `sandbox_replays`, пресет хранится отдельно.
- Исторический прогон детерминирован: отчёт, хеши и seed сохраняются; `chart`/`decisions` только читают снимок и не меняют отчёт.
- Страница прогона: график действий → PDF/JSON → метрики → стратегии/токены → журналы (20 строк + `Ещё`). Хеши и технические заметки доступны в PDF/JSON.
- Новые токены добавляются только из `Избранного` по chain+contract (ADR 0089).
- Real money, wallets, keys и signing в песочнице отсутствуют.
