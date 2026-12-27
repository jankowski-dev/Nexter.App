---
type: reference
status: current
owner: backend-engineer
lastVerified: 2026-12-27
sources:
  - docs/archive/legacy/project/api.md
verifyWith:
  - apps/api/src/modules/*/*.controller.ts
  - apps/api/src/main.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src
  - /api/docs (ENABLE_DOCS=true, development/test)
---

# API — правила и карта

Базовый путь: `/api/v1`. Ответы — JSON (кроме CSV/иконок). Контракты запросов/ответов — Zod-схемы в
`@nexter/contracts` (исходники — доменные подпапки `packages/contracts/src/<domain>/`, публичный вход —
`packages/contracts/src/index.ts`); полный перечень эндпоинтов — декораторы контроллеров в
`apps/api/src/modules/**` и Swagger `/api/docs` (включается `ENABLE_DOCS=true` только в development/test).
Прежний подробный список — `docs/archive/legacy/project/api.md` (исторический, может отставать).

## 1. Общие правила

- Аутентификация: HttpOnly cookie `nexter_session` (+ `nexter_csrf`); мутации (`POST`, `PATCH`, `DELETE`,
  `PUT`) требуют `x-csrf-token`; проверка Origin.
- Owner-only: все данные фильтруются по `userId`; публичной регистрации нет.
- Формат ошибки: `{ "error": { "code", "message", "details"?, "requestId" } }`.
- `Cache-Control: no-store` для `/api/v1/*`, исключение — публичная иконка `/api/v1/watchlist/icon` (24ч).
- Деньги — строки; для финансовых расчётов не использовать JS `number`.
- Идемпотентность: ручные транзакции и импорт поддерживают `Idempotency-Key`/`sourceHash`.
- Health вне `/api/v1`: `GET /health` — liveness JSON (`status: ok`, `uptime`, `version`, `timestamp`);
  для браузерного HTML (`Accept: text/html`) — `302 → /health/nutrition`; `GET /ready` — readiness + DB.
- `/ui-config.js` (флаги `__NEXTER_UI_V2_ENABLED__`, `__NEXTER_HEALTH_ENABLED__`) и `/theme.js` — `no-store`,
  вне `/api/v1`.

## 2. Карта модулей и маршрутов

Модули — контроллеры + сервисы (24 каталога в `apps/api/src/modules`); крупные сервисы разбиты на фасад
`*.service.ts` и доменные подмодули (`swap-service/`, `swap-tracking/`, `notion-import.*`, `ledger.*` + `ledger.dust`,
`finance.*` + `finance-statistics`, `trading-bots.*`, `watchlist.*`, `auth.*`, `health-data/*`) без изменения
HTTP-маршрутов (структура — `ARCHITECTURE.md` §2.1).

| Модуль           | Префикс/основные маршруты                                                                                                                                                                                                                                                                                                                                                                                                                              | Назначение                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `health`         | `/health`, `/ready` (вне `/api/v1`)                                                                                                                                                                                                                                                                                                                                                                                                                    | Liveness (JSON/302 HTML) и readiness + БД                                                                                                                                               |
| `health-data`    | `/api/v1/health/status`, `/health/{catalog,profile,habits,habits/:id/logs/:date,measurements,measurements/:date,nutrition/days/:date,nutrition/days/:date/reroll,nutrition/days/:date/slots/:slot,workouts/days,workouts/days/:date,workouts/days/:date/reroll,workouts/days/:date/preset,workouts/days/:date/status,workouts/days/:date/items/:itemId,statistics}`                                                                                    | «Здоровье» (ADR 0114): профиль, привычки, замеры, питание, тренировки, статистика; data-роуты под `HealthEnabledGuard` (404 `HEALTH_DISABLED`); `/health/status` доступен всегда (auth) |
| `auth`           | `/auth/setup`, `/login`, `/status`, `/me`, `/logout`, `/csrf`, `/2fa/{verify,setup,enable}`, `/step-up`, `/recovery/*`, `/password`, `/password/reset`, `/recovery-codes`, `/sessions`, `/sessions/:id`                                                                                                                                                                                                                                                | Аутентификация, TOTP, сессии, recovery                                                                                                                                                  |
| `accounting`     | `/accounts`, `/assets`, `/positions`, `/dashboard/{summary,equity-curve,equity-series,allocation,pnl,active-positions,recent-trades,data-quality,snapshot}`, `/transactions`, `/trade-groups`, `/trade-groups/visibility`, `/trade-groups/:id/{notes,protection,sells,write-off-dust}`, `/prices/:assetId`, `/reports`, `/reports/statistics`, `/export/:dataset.:format`, `/portfolio/{assets,token-summaries,assets/:assetId,assets/:assetId/chart}` | Ledger, портфель, дашборд, отчёты/статистика, экспорт                                                                                                                                   |
| `watchlist`      | `/watchlist`, `/watchlist/{groups,search,from-contract,icon}`, `/watchlist/:id/chart`                                                                                                                                                                                                                                                                                                                                                                  | База токенов, группы, поиск по контракту, графики, иконки                                                                                                                               |
| `market`         | `/market/ticker` (`market-ticker.controller.ts`)                                                                                                                                                                                                                                                                                                                                                                                                       | Тикер-сводка рынка                                                                                                                                                                      |
| `swap`           | `/swap/config`, `/balances`, `/preview`, `/quote`, `/build`, `/approvals*`, `/orders`, `/orders/:id/{ready,signing,submitted,recover,resolve,cancel,signing/cancel}`                                                                                                                                                                                                                                                                                   | Котировки/сборка/исполнение свопов, ордера                                                                                                                                              |
| `reconciliation` | `/reconciliation/*`                                                                                                                                                                                                                                                                                                                                                                                                                                    | Watch-адреса, запуск и результаты сверки (read-only)                                                                                                                                    |
| `pending-orders` | `/pending-orders/*`                                                                                                                                                                                                                                                                                                                                                                                                                                    | Отложенные покупки/защитные правила                                                                                                                                                     |
| `imports`        | `/imports`, `/imports/:id/{commit,rollback,reconciliation}`, `/imports/notion/preview`                                                                                                                                                                                                                                                                                                                                                                 | Импорт Notion (preview/commit/rollback)                                                                                                                                                 |
| `finance`        | `/finance/accounts`, `/categories`, `/transactions`, `/transfers`, `/rates`, `/dashboard-accounts`, `/journal`, `/statistics`, `/summary`, `/credits/drawdown`, `/imports`, `/import/preview`, `/import/:id/{commit,rollback}`                                                                                                                                                                                                                         | Личные финансы BYN                                                                                                                                                                      |
| `tasks`          | `/tasks`, `/tasks/:id`, `/bot/tasks/upcoming`                                                                                                                                                                                                                                                                                                                                                                                                          | Задачи, повторения, вложения, bot-feed                                                                                                                                                  |
| `notes`          | `/notes`, `/notes/:id`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Заметки и вложения                                                                                                                                                                      |
| `habits`         | `/habits`, `/habits/:id`                                                                                                                                                                                                                                                                                                                                                                                                                               | Привычки (legacy Dashboard; те же `habits`, что Health)                                                                                                                                 |
| `vault`          | `/vault/*`                                                                                                                                                                                                                                                                                                                                                                                                                                             | Шифртекст сейфа                                                                                                                                                                         |
| `files`          | `/files`, `/files/:id`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Файлы Workspace (Postgres)                                                                                                                                                              |
| `trading-bots`   | `/trading-bots/strategies`, `/trading-bots/bots*`, `/trading-bots/stats`                                                                                                                                                                                                                                                                                                                                                                               | Бумажные роботы: CRUD, старт/стоп, позиции, журналы, сигналы, телеметрия                                                                                                                |
| `sandbox`        | `/sandbox/tokens`, `/sandbox/replays*`, `/sandbox/presets*`, `/sandbox/coverage`, `/sandbox/status`                                                                                                                                                                                                                                                                                                                                                    | Стратегии-пресеты и исторические прогоны                                                                                                                                                |
| `notifications`  | `/notifications*`, `/settings/notifications`, `/bot/notifications*`, `/notifications/viber/*`                                                                                                                                                                                                                                                                                                                                                          | Уведомления приложения и Viber                                                                                                                                                          |
| `audio-notes`    | `/bot/audio-notes` (server-to-server токен)                                                                                                                                                                                                                                                                                                                                                                                                            | Аудиозаметки из Viber-бота                                                                                                                                                              |
| `ai`             | `/settings/ai`, `/settings/ai/test`, `/settings/ai/key`                                                                                                                                                                                                                                                                                                                                                                                                | DeepSeek: настройки, проверка ключа                                                                                                                                                     |
| `settings`       | `/settings/*` (включая `/settings/tokens`)                                                                                                                                                                                                                                                                                                                                                                                                             | Настройки владельца, токены, стратегии, роботы, Viber                                                                                                                                   |
| `system`         | `/settings/system-status`, `/settings/data-quality`                                                                                                                                                                                                                                                                                                                                                                                                    | Диагностика/служебные чтения                                                                                                                                                            |
| `audit`          | `/audit-log*`                                                                                                                                                                                                                                                                                                                                                                                                                                          | Просмотр аудита                                                                                                                                                                         |

## 3. Ключевые правила по доменам

### Accounting

- `GET /dashboard/summary` отдаёт `closedPnl24hUsd` — реализованный P&L групп, закрытых за скользящие 24 часа
  (не mark-to-market открытых позиций). Роботы имеют аналогичный период `24h`.
- `GET /reports` по активам содержит `grossProfitUsd`, `grossLossUsd`, `profitFactor`, `winningTrades`,
  `losingTrades`; считается по тем же trade-group outcomes, что и сводка.
- `GET /trade-groups?view=profitable|losing` — только закрытые группы; `active` — все незакрытые; `closed` — все закрытые.
- New manual trade создаётся с пустыми TP/SL; `POST /trade-groups/:id/sells` проверяет остаток; `POST /trade-groups/:id/write-off-dust`
  — dust write-off ≤ $0.10 (политика — `dust-policy.ts`/`ledger.dust.ts`; авто-списание после продажи).
- `PATCH /trade-groups/visibility { assetId, hidden }` (strict audit, ADR 0113) скрывает/возвращает открытые группы актива
  в Overview (`hidden_at`); `GET /portfolio/token-summaries` отдаёт `data` (активные) и `hidden` (скрытые open-сводки).
- `GET /reports/statistics?preset=...` и `GET /reports` — статистика/отчёты по trade-group outcomes; `GET /dashboard/equity-series`
  (`week`/`quarter` и др.) — серии equity.

### Watchlist

- `WatchlistEntry` отдаёт primary `groupId`, все `groupIds`, `change90dPct`, `sparkline`.
- `POST/PATCH` принимают `groupIds` (1–20 уникальных UUID) и legacy `groupId`; пустой/дублирующийся набор → 400,
  чужая/несуществующая группа → 404. `DELETE /watchlist/groups/:id` перераспределяет членства.
- `GET /watchlist/:id/chart?days=1|7|30|90|180|365`: для 1/7 сначала почасовая история GeckoTerminal/CoinGecko
  с fallback на дневную/ручную; ответ содержит `days`, `source`, `granularity`, `points`.

### Swap

- `POST /swap/build`, `/swap/orders/:id/ready`, `/swap/approvals/build` возвращают буферизованный `gasLimit`
  (строка): максимум из gas Kyber и `eth_estimateGas`, +20%, clamp `[150000, 10000000]` (ADR 0092).
- `KyberSwapClient.buildRoute` использует `enableGasEstimation: false` (ADR 0112): первый ERC-20 sell возвращает
  `APPROVAL_REQUIRED` (точный approve), затем `ready` перепроверяет allowance, симулирует и оценивает gas через RPC API;
  нулевой/невалидный провайдерский `gasUsd` игнорируется в пользу quote. Все security-гейты сохраняются.
- При 429 от Kyber: `503 SWAP_RATE_LIMITED` c `details.retryAfterSeconds`; cooldown 15с; превью не поллится вхолостую.
- `POST /swap/orders/:id/submitted` принимает `AWAITING_SIGNATURE`, built `EXPIRED` и built `CANCELLED` ордера;
  повторная подпись запрещена. Legacy `recover` — только внутренняя совместимость (ADR 0093/0095).
- Ордера отдают `reconciliationState` (`PENDING`, `CHAIN_UNKNOWN`, `MATCHED`, `ACCOUNTING`, `DONE`, `NOT_FOUND`,
  `REPAIRING`, `ACTION_REQUIRED`, `MANUALLY_SETTLED`, `LEGACY`, `FAILED`), `reconciliationCheckedAt/Error`, `matchedBy`.
  `GET /swap/orders?reconciliationState=ACTION_REQUIRED` питает review-панель; resolve: `confirm`/`reject`/`manual`.
- Все проверки allowlist/calldata/симуляции/slippage/price-impact/gas/TTL/step-up TOTP/kill switch обязательны
  и повторяются на сервере (см. `SECURITY.md`, ADR 0092–0101, 0111–0112).

### Finance

- `GET /finance/summary` отдаёт `assetsBase`/`liabilitiesBase`/`netWorthBase` только по счетам с `includeInCapital=true`;
  `PATCH /finance/accounts/:id { includeInCapital }` меняет флаг (audit, ADR 0113); остальные операции/статистика — по всем счетам.
- `GET /finance/statistics?preset=day|week|month|ytd|year|all` — агрегаты вкладки `Статистика`; `GET /finance/journal` — журнал;
  `GET/PATCH /finance/dashboard-accounts` — выбор счетов дашборда; `POST /finance/credits/drawdown` — выборка кредита.

### Health (ADR 0114)

- `GET /api/v1/health/status` (auth) — `{ enabled, version: 'health-v1', today, timezone }`; доступен при любом флаге.
- Остальные `/api/v1/health/*` — owner-only, под `HealthEnabledGuard`: при `HEALTH_ENABLED=false` → `404 HEALTH_DISABLED`.
- Профиль/привычки/замеры/питание/тренировки: мутации транзакционные со strict-аудитом (`health.*`); привычки только
  soft-archive (`archived: true|false`), hard delete отсутствует; `PUT /measurements/:date` — upsert (явный `null` очищает
  опциональное поле), `PATCH /measurements/:date` — перенос/слияние; даты после owner-local `today` запрещены для
  `done`/`skipped` (`HEALTH_WORKOUT_FUTURE_DATE`, `HEALTH_MEAL_FUTURE_DATE`); `done`/`skipped` дни блокируют reroll/пресет
  (`HEALTH_WORKOUT_LOCKED`/`HEALTH_MEAL_LOCKED`); диапазон запросов тренировок ≤366 дней (`HEALTH_RANGE_TOO_LONG`).
- `GET /health/statistics?period=7d|30d|90d|year|all` — вес/сон/обхваты/тренировки/привычки/питание по реальным записям;
  `range.dataStart`/`range.truncated` — честное покрытие; demo-данных и content-таблиц нет.

### Trading bots и Sandbox

- Боты: `GET /trading-bots/strategies`, CRUD/старт/стоп/позиции/reset, `…/trades`, `…/events`, `…/equity`,
  `…/signals`, `…/trade-summaries`, `…/telemetry`; `GET /trading-bots/stats?period=today|7d|month` — PL по закрытым sell.
- Sandbox: `POST /sandbox/replays/preflight` (проверка покрытия), `POST /sandbox/replays` (`strategyKey` обязателен,
  параметры замораживаются), `GET /sandbox/replays/:id/{chart,decisions}` — read-only; `PATCH` меняет только
  имя/favorite/verdict/notes; архив — soft; отмена — только queued.

### Bot/Viber integration

- `/api/v1/bot/*` защищены `BOT_API_TOKEN` (server-to-server): upcoming tasks, audio notes, notifications outbox.
- DeepSeek-ключ хранится зашифрованным в `ai_settings` и никогда не возвращается клиенту.

## 4. Проверка изменений API

1. Контракт — `packages/contracts` (Zod) + сборка `pnpm build:packages` перед typecheck.
2. Тесты — `*.spec.ts` рядом с контроллером/сервисом; e2e — `apps/api/test/*.e2e.spec.ts` с `NEXTER_TEST_DB=1`.
3. При изменении поведения обнови `docs/reference/API.md` и `docs/state/CURRENT.md`; при изменении контрактов/схемы — ADR.
