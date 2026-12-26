---
type: reference
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/project/troubleshooting.md
verifyWith:
  - apps/api/src
  - apps/web/src
  - docs/runbooks
---

# Troubleshooting — диагностика типовых проблем

> Новый справочник по симптомам и диагностике. Процедуры восстановления — `docs/runbooks/`;
> прежняя версия — `docs/archive/legacy/project/troubleshooting.md`.

## 1. API не стартует / 502

1. Railway deployment logs; проверить `/health` и `/ready`.
2. Заданы `DATABASE_URL`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY`, `APP_URL`.
3. Миграции применены; у `nexter_app` есть гранты на новые таблицы/колонки.
4. Нет ошибки seed сетей (`Chain ... is not seeded`) — BSC/Ethereum обязательны.

## 2. Auth: 401/403/429, TOTP

| Симптом                   | Причина / действие                                                      |
| ------------------------- | ----------------------------------------------------------------------- |
| 401                       | Сессия истекла/отозвана — войти заново                                  |
| 403 CSRF/Origin           | Нет `x-csrf-token`/cookie `nexter_csrf` или неверный Origin (`APP_URL`) |
| 429                       | Rate limit (edge или DB); проверить `auth.rate_limited` в логах         |
| TOTP отклонён             | Проверить время устройства; повторно использованный код → `TOTP_REPLAY` |
| Потерян доступ к аккаунту | `docs/runbooks/auth-recovery.md` (только владелец, с бэкапом)           |

## 3. Свопы

| Код/симптом                                                    | Что проверить                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `SWAP_TOKEN_NOT_ALLOWED`                                       | Токен в allowlist                                                         |
| `SWAP_WALLET_NOT_ALLOWED`                                      | Адрес в `SWAP_WALLET_ALLOWLIST`                                           |
| `SWAP_EXECUTION_DISABLED` / `SWAP_ETHEREUM_EXECUTION_DISABLED` | Флаг исполнения цепи                                                      |
| `SWAP_RATE_LIMITED`                                            | Kyber 429; cooldown 15с, `external_api_calls`                             |
| `SWAP_PROVIDER_UNAVAILABLE`                                    | Kyber/RPC недоступен                                                      |
| `SWAP_BUILD_FAILED` / `SWAP_SIMULATION_FAILED`                 | Маршрут/ликвидность/газ; изменить сумму/пару                              |
| `SWAP_PRICE_IMPACT_TOO_HIGH`                                   | Слишком большой объём для пула                                            |
| `SWAP_STEP_UP_REQUIRED`                                        | Ввести TOTP step-up                                                       |
| `SWAP_CLOSE_AMOUNT_MISMATCH`                                   | Продажа больше остатка группы                                             |
| `SWAP_CLOSE_GROUP_BUSY`                                        | Активный close-ордер; дождаться/отменить                                  |
| `submit_failed`                                                | Hash уже подписан: повторить отправку, не подписывать заново              |
| Кошелёк молчит                                                 | Не подписывать повторно; ждать reconciler/проверить `reconciliationState` |
| `ACTION_REQUIRED`                                              | Review-панель/`POST /swap/orders/:id/resolve`; разобрать кейс             |

Подробно — `docs/runbooks/swap.md`, `docs/runbooks/swap-reconciler.md`, `docs/reference/SECURITY.md`.

## 4. Котировки и иконки

- Нет цены: токен без CoinGecko/DexScreener или ликвидность < $25k; fallback — ручная цена `prices`.
- Устаревшие цены: `market_quotes.fetched_at`; DEX обновляется ~60с, CoinGecko ~10 мин.
- Иконка не грузится: домен не из allowlist CoinGecko/404; fallback — инициалы.
- Котировки не обновляются: `MARKET_QUOTES_ENABLED`, логи `Market quote upsert failed`, 429 провайдера
  (в production нет API-ключа CoinGecko — возможны 429).

## 5. Импорт Notion

- 409 «already committed» — тот же `sourceHash` уже импортирован.
- `IMPORT_CONFLICT` — ledger изменился после preview/consumed lot; повторить preview.
- Control warning: для экспорта с ID > 466 исторический baseline не применяется; сверить preview totals.
- 413/415 — body/content-type (`application/x-notion-import+json`, ≤10 MB).
- Rollback 409 — есть более поздние операции; нужен compensating reversal / cutover (`docs/runbooks/clean-cutover.md`).

## 6. Задачи, заметки, файлы, vault

- Повторяющаяся задача: изменение контента/удаление — вся серия; выполнение/перенос — одно вхождение
  (`applyToSeries: false` для статуса).
- Вложения не добавляются: MIME/размер/лимит 5 шт.; список заметок/задач отдаёт только `attachmentCount`,
  полные вложения — detail-эндпоинт.
- Файлы: до 10 МБ/файл; хранятся в Postgres (data URL), без шифрования.
- Vault: забыт мастер-пароль — восстановления нет (E2E-шифрование).

## 7. Финансы (BYN)

- Неверный net worth: проверить opening balances, кредит как liability, отменённые операции.
- Пустой период: даты inclusive и timezone владельца.
- Импорт финансов: preview counts/totals, rollback только последнего импорта.

## 8. Бумажные роботы

- Бот запущен, но сделок нет: нет свежей котировки (>5 мин), недостаточно истории `bot_quote_samples`,
  cooldown, дневной лимит убытка, `maxPositions`, `BOT_RUNNER_ENABLED=false`.
- Токен не найден в базе: токен архивирован/удалён — вернуть или изменить список токенов бота.
- `Stop running bots before archiving...`, `Close all positions before archiving the bot` — выполнить действия.
- `No current quote for one or more positions` — дождаться обновления котировки.
- Изменить running-бота нельзя — остановить; бюджет после создания не меняется.
- `reset` удаляет paper-позиции/сделки/снимки раз и навсегда.
- Runner не тикает: `BOT_RUNNER_ENABLED`, логи `Bot runner tick failed`, advisory lock, API-реплика жива.
- Дубли сделок — проверить, что все реплики используют один Postgres и advisory lock.

## 9. Уведомления, Viber, аудио

- Счётчик уведомлений не исчезает — открыть `/notifications` (срабатывает `POST /notifications/read-all`).
- Уведомлений после остановки бота нет — миграции/гранты `notifications`.
- Аудио из Viber не создаёт заметку — проверить `BOT_API_TOKEN`, `settings.audio_max_mb` (1–20, default 8),
  логи DeepSeek/лимит body; аудио-заметки создаёт внешний `Nexter.Bot`.

## 10. Reconciliation и сервисные журналы

- `RECONCILIATION_ENABLED=false` — индексер выключен; для BSC `eth_getLogs` недоступен → сканирование блоков.
- `MISMATCH`/`MISSING_*` — ledger vs chain; автоматически не правится; разобрать по `docs/runbooks/reconciliation.md`.
- `ACTION_REQUIRED` в свопах — review-панель; не менять legacy-ордера без одобрения владельца.
- Диагностика: `/settings/audit`, `/settings/data-quality`, `/settings/system-status`, `swap_events`,
  `external_api_calls`, pino-логи Railway, Sentry.

## 11. Тесты и CI

- DB-тесты пропускаются без `NEXTER_TEST_DB=1` + локальный/CI Postgres (имя БД содержит `test`); CI — авторитет.
- E2E требует Chrome/Playwright; CI использует `PLAYWRIGHT_CHANNEL=chrome`.
- Migration drift: `pnpm db:generate`, review SQL/journal.
- Windows CRLF-предупреждения Prettier не блокируют CI (коммиты LF).
