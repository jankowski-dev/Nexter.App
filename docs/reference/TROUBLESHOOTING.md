---
type: reference
status: current
owner: platform-security
lastVerified: 2026-12-31
sources:
  - docs/archive/legacy/project/troubleshooting.md
  - docs/archive/context-2026-12-26/known-issues.md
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

- **Signal Lab Auth V2 · Feather (T-042, production `c43381c`/`b2d57cbf`):** 6
  auth-маршрутов (`/login`, `/2fa`, `/setup`, `/setup-2fa`, `/recovery`, `/reset-password`) и Feather app-lock
  (unlock/setup PIN) рендерятся только при `data-design=signal-lab` (`.sl-auth*`); в Signal (default, `?nexter-design=signal`,
  invalid) — прежние `.fa-auth` и `.auth-page--lock` (`LegacyAppLock`). Production smoke подтвердил маркеры `sl-auth`/
  `sl-auth--lock`/`sl-auth-logo`/`Шаг 1 из 2`/`Вход в Nexter`/`С возвращением` в lazy Signal Lab бандле и Playwright 3/3
  (signal-lab/signal/invalid). Код ошибок `TOTP_ALREADY_ENABLED` API отдаёт
  как `409 CONFLICT` + `details.reason: TOTP_ALREADY_ENABLED` — адаптер `features/auth/auth-v2-data.ts` матчит
  `error.code` ИЛИ `details.reason` (`authV2ErrorMatches`) → редирект `/setup-2fa → /dashboard`; если редиректа нет —
  проверить `details.reason`/адаптер, не `error.code`. Оверлей app-lock не рендерится: проверить `AppLockHost` в
  `app/root-layout.tsx` (`design.module.AppLock` или `LegacyAppLock`) и `LockProvider` (`lib/app-lock-state.tsx`);
  `resetPinAndLogout` очищает `nexter-lock-pin-v1`/`nexter-app-locked-v1`. Локальная проверка — Playwright `auth-v2*`
  на одноразовой БД (`NEXTER_TEST_DB=1`); авторизованный production-логин/2FA/recovery/app-lock на production не
  выполняется без окна владельца (покрыто локальным e2e); production mutations не выполнялись.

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
| `APPROVAL_REQUIRED` на первом ERC-20 sell                      | Норма (ADR 0112): точный approve в кошельке, затем `ready`/подпись        |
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
- Файлы: до 10 МБ/файл; хранятся в Postgres (data URL), без шифрования. Files V2 (T-041; production T-042 `c43381c`, Signal Lab): `413 FILES_QUOTA_EXCEEDED` — квота `FILES_QUOTA_BYTES` (default 512 МиБ, включает корзину) исчерпана, освободить место можно только purge/очисткой корзины; `415 FILE_INLINE_FORBIDDEN` — тип не в allowlist MIME+расширение (html/svg/xml/js/css) — скачать файл; `409 FOLDER_NAME_TAKEN`/`FOLDER_CYCLE`/`FOLDER_DEPTH_EXCEEDED` — имя/цикл/глубина >10; `409 FILE_TRASHED` — файл в корзине нельзя переименовать/переместить; `409 FILE_NOT_TRASHED` — `?purge=true` только из корзины; миграция `0068_files_v2` применена в production (69 миграций/88 таблиц), гранты `nexter_app` на `file_folders`/`files` и `NULLS NOT DISTINCT` подтверждены; при откате на старый образ (T-040 `c391cc8d…`/`9a732ba`, `REMOVED`, или `git revert 8ad2230`) файлы корзины видны как активные, его `DELETE` жёсткий, destructive drop не делать.
- Vault: забыт мастер-пароль — восстановления нет (E2E-шифрование).

## 7. Финансы (BYN)

- Неверный net worth: проверить opening balances, кредит как liability, отменённые операции.
- Пустой период: даты inclusive и timezone владельца.
- Импорт финансов: preview counts/totals, rollback только последнего импорта.

## 7b. Здоровье (Health)

- Раздел скрыт / `404 HEALTH_DISABLED` на `/api/v1/health/*` — `HEALTH_ENABLED=false` (default); включить флаг и
  перезапустить/передеплоить API; `GET /api/v1/health/status` (auth) покажет `enabled:false` даже при выключенном флаге.
- `GET /health` в браузере/`curl -H 'Accept: text/html'` отдаёт `302 /health/nutrition` — это норма; probe должен
  запрашивать `/health` без HTML-accept (JSON) или использовать `/ready`.
- Нет таблиц/грантов Health — применить миграцию `0067_health_section` под owner-ролью и проверить гранты `nexter_app`
  (`health_*` + 5 колонок `habits`); см. `docs/runbooks/railway.md`.
- `409 HEALTH_WORKOUT_LOCKED` / `HEALTH_MEAL_LOCKED` — день уже `done`/`skipped` (reroll/preset запрещён);
  `409 HEALTH_WORKOUT_FUTURE_DATE`/`HEALTH_MEAL_FUTURE_DATE` — дата после owner-local `today`;
  `404 HEALTH_MEASUREMENT_NOT_FOUND` — PATCH несуществующего замера (используйте PUT-upsert);
  `HEALTH_RANGE_TOO_LONG` — диапазон тренировок >366 дней; `GET /health/status` отдаёт `today`/`timezone` владельца.
- Привычки не удаляются: `archived: true` (soft-archive); hard delete API отсутствует намеренно (ADR 0114).
- Дублирующие индексы `health_measurements_user_date_idx`/`health_meal_plan_entries_user_date_idx` — известный
  residual (не считать ошибкой миграции). Demo-данных нет: пустая статистика у нового владельца — норма.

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

## 11. UI, темы, тесты и CI

- «Старый дизайн» на скриншотах: допустимы только Signal (тема по умолчанию, светлая) и Signal Dark (ADR 0116);
  Studio, UI 2.0 и классические Light/Dark/Financial удалены. Stored-значения `nexter-theme` мигрируют через
  `theme.js`/`ui-preferences` до отрисовки; проверять `data-design="signal"`, `data-theme`, `data-page-scope` на `<html>`
  и отсутствие legacy-атрибутов.
- Health-роуты `/health/*` грузятся lazy-chunk'ом; если UI пуст — проверить `__NEXTER_HEALTH_ENABLED__` из `/ui-config.js`.
- DB-тесты пропускаются без `NEXTER_TEST_DB=1` + локальный/CI Postgres (имя БД содержит `test`); CI — авторитет.
- E2E: **38 спеков / 68 Playwright-тестов** в `apps/e2e/tests` (production T-042 `c43381c`; T-041 — 35/58):
  `settings-v3*.spec.ts` T-040; `files-v2.spec.ts`, `files-v2-actions.spec.ts`, `files-v2-fallback.spec.ts` T-041;
  `auth-v2.spec.ts`, `auth-v2-lock.spec.ts`, `auth-v2-fallback.spec.ts` T-042 production `c43381c`
  (первые два DB-backed; `settings-v3-fallback.spec.ts` — осознанное обновление ожидания Feather lock);
  Playwright раздаёт `apps/web/dist` — после правок web/CSS пересобери `@nexter/web`; CI использует `PLAYWRIGHT_CHANNEL=chrome`.
  `signal-settings-workspace.spec.ts` может флейкать в общем прогоне — запускать отдельно. Low-флейк
  `auth-v2-fallback.spec.ts` login-focus (`border-top-color` во время 180ms transition после `fill()`) стабилизирован
  `d8cdf7d` (ожидание `border-top-color`/`box-shadow` до замера computed styles); Signal Lab auth в Signal
  показывает `.fa-auth`/`.auth-page--lock`, а `.sl-auth` — только в Signal Lab.
- Pre-existing (upstream, проверить на merged): полный `swap.e2e.spec.ts` может падать на `links a swap to selected close groups`
  (порядок `closeGroupIds`); targeted-тесты проходят; не «чинить» ослаблением acceptance-тестов.
- Migration drift: `pnpm db:generate`, review SQL/journal; production и исходники HEAD `c43381c` (T-042; T-042 frontend-only, миграций не добавляет) — 69 миграций (последняя `0068_files_v2`), 88 таблиц; до T-041 (T-040) — 68 миграций (последняя `0067_health_section`), 87 таблиц.
- Windows CRLF-предупреждения Prettier не блокируют CI (коммиты LF).
