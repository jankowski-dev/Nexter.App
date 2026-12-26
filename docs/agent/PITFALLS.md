# PITFALLS — проверенные грабли Nexter

Собрано из практики разработки и предыдущего `docs/archive/agent-guide-2026-11.md` (раздел Common pitfalls).
Перед изменениями в соответствующих зонах быстро перечитай этот список.

## Деньги и учёт

- Деньги — только decimal-строки / Postgres `numeric` / `decimal.js`. Никогда не считай P&L, комиссии и балансы через JS `number`/float в API или UI; для отображения используй `format*`-хелперы.
- `transactions` + `postings` — источник истины. Покупка создаёт лоты; продажа списывает FIFO и создаёт `lot_consumptions` с realized P&L. Не дублируй расчёты в UI — бери поля API.
- Ручные adjustment только добавляют лот по текущей стоимости; отрицательных adjustment в UI нет. Уменьшение не-кэш позиции — продажа/вывод или отдельный согласованный дизайн.
- Стейблкоины (USDT/USDC) — cash equivalents, лоты не создают.
- `trade_groups` статусы: `open` / `partial` / `closed` / `reserve` / `for_sale`. Закрытие группы идёт через `closeGroupIds` + ожидаемое количество; сервер перепроверяет остаток.
- Каждая мутация — с аудитом в той же транзакции; критичные пути — `strict: true`. Ledger append-only; исправления — новыми операциями (аварийные удаления — только с одобрения владельца, бэкапом и аудитом).

## Drizzle / БД / миграции

- Nullable-колонки: `eq(table.col, maybeNull)` может давать ошибки типов — сужай явно.
- Drizzle-схема разбита по доменам: `packages/db/src/schema/<domain>.ts` + re-export `schema/index.ts` (добавляй таблицы в доменный файл, не в `index.ts`); при добавлении таблиц/колонок не забывай про гранты роли `nexter_app` (SELECT/INSERT/UPDATE; DELETE только осознанно) и additive-миграции.
- Миграции запускаются pre-deploy под owner-ролью (`MIGRATION_DATABASE_URL`); API работает под `nexter_app`. Не давай приложению лишних прав.
- После изменения `packages/contracts` собери пакет (`pnpm build:packages` / `pnpm --filter @nexter/contracts build`) перед typecheck API/web, иначе типы могут не обновиться.
- `settings` — широкая таблица с историческими/спящими колонками (`backtestDefault*`, часть `automation_*`). Не используй их без ADR; dormant-таблицы `ai_*`, `bot_backtest_runs` не трогай без отдельного решения.
- Retention есть только у `bot_*`; `audit_log`/`market_history`/`external_api_calls` растут — не добавляй туда лишние объёмы.

## Свопы / кошелёк

- Кошелёк (WalletConnect/Tangem) может не отклонять промис при отказе или «зависнуть» — всегда есть путь отмены ожидания/восстановления; не полагайся только на reject.
- Кошелёк может отправить `eth_sendTransaction` и не вернуть hash. После 90 секунд UI переходит в режим восстановления, не отменяя ордер; поздний reject игнорируется. `SUBMITTED` принимает построенный `CANCELLED` ордер.
- `submit_failed`: повторная отправка использует тот же hash; никогда не подписывай дважды.
- `SWAP_CLOSE_GROUP_BUSY`: не обходи; жди/отменяй/заменяй только через сервис.
- `swap_events` — диагностический источник; технические id ордеров не выноси в основной UI.
- Allowlist'ы и проверки calldata/selector/recipient/minOut — fail-closed. Не ослабляй security-гейты; любые изменения — через ADR и ревью `platform-security`.
- Preview Kyber не полли слишком агрессивно (дебаунс 500ms, серверный кэш, интервалы из настроек).
- `market_quotes` fallback: не затирай периоды CoinGecko null'ами на DEX-тиках.

## Даты, фронт, общие

- Date-only и timestamp не смешивай: due-даты задач — локальный полдень; курсоры — миллисекунды.
- Stale closures: `phase` в async execute/catch может устареть — читай состояние через refs после await.
- Никакого `any` в API-слое веба; ответы валидируются Zod-схемами из `@nexter/contracts`. UI-копия русская, идентификаторы/комментарии английские.
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; новые UI-решения сверяй с существующими примитивами и темами.
- XSS/SSRF: Markdown — безопасное подмножество без HTML; ссылки только http/https; прокси иконок — только allowlist CoinGecko; не фетчь произвольные URL.
- Задачи: повторяющиеся серии — контент/сдвиг/удаление применяются к серии (`applyToSeries`), статус/выполнение — к конкретному вхождению. Не создавай новую задачу до выбора повторения.
- Vault: E2E-шифрование в браузере (PBKDF2 600k → AES-256-GCM); сервер хранит только ciphertext/соль/обёрнутый ключ. Не логируй и не пытайся расшифровать на сервере.
- Аудио-лимит: `settings.audio_max_mb` (1–20, default 8); base64 раздувает на 4/3; не возвращай фиксированный лимит 2 МБ.
- Файлы: хранятся в Postgres (data URL, до 10 МБ/файл), без шифрования (выбор владельца) — помни про рост БД.
- Long report journals: 20 строк + `Ещё`.

## Тесты, git, окружение

- DB-backed e2e в `apps/api/test` запускаются только при `NEXTER_TEST_DB=1` и локальном/CI Postgres; без флага пропускаются (исторически ~205 skipped). Глобальный setup защищает от запуска по «боевой» БД (host localhost + имя содержит test).
- E2E Playwright: Chrome channel в CI; не меняй acceptance-тесты, чтобы скрыть регрессию — обновляй только при осознанном изменении продукта.
- Windows: CRLF-предупреждения Prettier допустимы; коммиты — LF.
- После правок запускай `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; для документации/команды — `pnpm docs:check`, `pnpm team:check`.
- Production-действия — только с явного одобрения владельца, с шифрованным бэкапом и зафиксированным rollback-планом. Секреты не печатать в логи/отчёты/скриншоты.
