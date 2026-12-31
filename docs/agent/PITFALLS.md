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
- Drizzle-схема разбита по доменам: 16 файлов `packages/db/src/schema/<domain>.ts` (включая `health.ts`) + re-export `schema/index.ts` (**69 миграций**, последняя `0068_files_v2`; **88 таблиц** — production T-042 `c43381c` и исходники). Добавляй таблицы в доменный файл, не в `index.ts`; при добавлении таблиц/колонок не забывай про гранты роли `nexter_app` (SELECT/INSERT/UPDATE; DELETE только осознанно) и additive-миграции.
- Health-таблицы/колонки additive (`0067`): привычки только soft-archive (`archived_at`), DELETE у `nexter_app` отозван; не дропать Health-объекты без отдельного ADR/бэкапа; дублирующие Health-индексы оставлены намеренно.
- Files V2 (`0068`, T-041 production; сейчас T-042 `c43381c`): `file_folders_unique_name` с `NULLS NOT DISTINCT` дописан в SQL вручную (drizzle 0.45.4 не выражает его для expression-index) — не перегенерировать/не пересоздавать индекс без сохранения условия (покрыто DB-тестом); гранты `nexter_app` на `file_folders` включают DELETE (папка удаляется физически) и подтверждены в production вместе с `files` (DELETE/INSERT/SELECT/UPDATE); миграция additive — destructive drop не делать; старый код не фильтрует `deleted_at` (оговорка rollback).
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
- Kyber build идёт с `enableGasEstimation: false` (ADR 0112): не включай обратно — первый ERC-20 sell должен возвращать `APPROVAL_REQUIRED` (точный approve), а gas/симуляцию считает API; нулевой provider `gasUsd` игнорируется в пользу quote.

## Даты, фронт, общие

- Date-only и timestamp не смешивай: due-даты задач — локальный полдень; курсоры — миллисекунды.
- Stale closures: `phase` в async execute/catch может устареть — читай состояние через refs после await.
- Никакого `any` в API-слое веба; ответы валидируются Zod-схемами из `@nexter/contracts`. UI-копия русская, идентификаторы/комментарии английские.
- Drawers/dialogs — общие компоненты с ref-counted scroll lock; новые UI-решения сверяй с существующими примитивами и темами.
- **Signal-темы (ADR 0116):** только Signal (default, светлая) и Signal Dark; Studio, UI 2.0 и классические Light/Dark/Financial удалены (`data-design="signal"`, `data-theme="light|dark"`, `data-page-scope`). Legacy-значения `nexter-theme` мигрируют в `theme.js`; не возвращай удалённые темы/ветки/CSS. Дизайн — только общие примитивы `components/ui/*` и семантические `--nx-*` токены, без самодельных контролов (история — `docs/archive/context-2026-12-26/ui-kit-rules.md`). Guard: `scripts/lint/signal-only-guard.mjs`.
- **Signal Lab Auth V2 · Feather (T-042, production `c43381c`/`b2d57cbf` с 2026-12-31, ADR 0119 `accepted`/implemented):** только Signal Lab — `designs/signal-lab/index.tsx` `screens` для 6 `auth.*` + `AppLock` (ADR 0119); Signal (`designs/signal/**`, `signal*.css`, `theme.js`, старые `features/auth/*-page.tsx`) не трогать. API отдаёт `TOTP_ALREADY_ENABLED` как `409 CONFLICT` + `details.reason` — сравнивать через `authV2ErrorMatches`/`authV2ErrorReason` (`error.code` ИЛИ `details.reason`), не только `error.code`. App-lock: `LockProvider` (`lib/app-lock-state.tsx`) больше **не рендерит оверлей** — его рендерит `AppLockHost` в `app/root-layout.tsx` (`design.module.AppLock` или `LegacyAppLock` из `lib/app-lock.tsx`); legacy DOM Signal — дословно, `auth.spec.ts`/`logo.spec.ts`/`auth-scene.spec.ts` без правок ожиданий; `resetPinAndLogout` очищает lock-флаг. Feather всегда белый (включая `signal-dark`), `!important` — только scoped под `html[data-design='signal-lab'] .sl-auth*`; фокус success — `useFocusTrap`/focus на success-блоке/заголовке (не `BODY`). Единственное осознанное обновление ожидания — `settings-v3-fallback.spec.ts` (Feather lock). Low-флейк `auth-v2-fallback.spec.ts` login-focus стабилизирован `d8cdf7d`; авторизованный production auth-flow (вход/2FA/recovery/app-lock) без кредов не проверялся (покрыт локальным QA/e2e). Детали — `docs/state/handoffs/2026-12-31-T-042.md`.
- **Health:** не путай `GET /health` (liveness/readiness, вне `/api/v1`; HTML → 302 `/health/nutrition`) с `/api/v1/health/*` (данные, флаг `HEALTH_ENABLED`, 404 `HEALTH_DISABLED`); `/api/v1/health/status` доступен всегда (auth) и отдаёт owner-local `today`/`timezone`. Даты после owner-local `today` нельзя помечать `done`/`skipped`; привычки не удаляются, только архив; demo-данных нет (каталог рецептов/тренировок — в коде API).
- **Структура после merge:** token-trade-drawer.tsx и testing-page.tsx временно upstream-монолиты (3907/1114 строк); наш split отложен — перед правкой проверь фактический файл и не жди `token-trade-drawer/*`; `import-page` разбит; `lib/api/*` сохранён; `strategy-params` — в `lib/strategy-params.ts`.
- XSS/SSRF: Markdown — безопасное подмножество без HTML; ссылки только http/https; прокси иконок — только allowlist CoinGecko; не фетчь произвольные URL.
- Задачи: повторяющиеся серии — контент/сдвиг/удаление применяются к серии (`applyToSeries`), статус/выполнение — к конкретному вхождению. Не создавай новую задачу до выбора повторения.
- Vault: E2E-шифрование в браузере (PBKDF2 600k → AES-256-GCM); сервер хранит только ciphertext/соль/обёрнутый ключ. Не логируй и не пытайся расшифровать на сервере.
- Аудио-лимит: `settings.audio_max_mb` (1–20, default 8); base64 раздувает на 4/3; не возвращай фиксированный лимит 2 МБ.
- Файлы: хранятся в Postgres (data URL, до 10 МБ/файл), без шифрования (выбор владельца) — помни про рост БД. Files V2 (ADR 0118, T-041 production; сейчас T-042 `c43381c`): квота `FILES_QUOTA_BYTES` (default 512 МиБ) **включает корзину**, проверка+вставка в транзакции под `pg_advisory_xact_lock(hashtext('files_quota:'||user_id))`; удаление папки переносит прямые файлы/подпапки в корень (корзины папок нет), `movedFiles` считает и файлы корзины; `DELETE /files/:id` — soft, `?purge=true` только из корзины (`409 FILE_NOT_TRASHED`); inline только по allowlist MIME+расширение (канонический Content-Type, `nosniff`, `private, no-store`, CSP sandbox, CORP same-origin; html/svg/xml/js/css → 415) — без magic bytes; `content` доступен владельцу и для файла корзины по прямому URL; все мутации strict-аудит в tx без `data_url`; в API e2e/truncate добавляй `file_folders`; `FILES_QUOTA_BYTES` пустое → default 512 МиБ; массовые действия >60 объектов упираются в rate limit 60/мин; лимит списка 200. Авторизованный prod-smoke UI Files V2 и inline-заголовки под авторизацией не выполнялись (QA локально 5/5 Playwright, API e2e 15 + migration 19).
- Long report journals: 20 строк + `Ещё`.

## Тесты, git, окружение

- DB-backed e2e в `apps/api/test` запускаются только при `NEXTER_TEST_DB=1` и локальном/CI Postgres; без флага пропускаются. Глобальный setup защищает от запуска по «боевой» БД (host localhost + имя содержит test).
- E2E Playwright: **38 спеков / 68 тестов** в `apps/e2e/tests` (production T-042 `c43381c`; T-041 — 35/58: `settings-v3.spec.ts`/`settings-v3-fallback.spec.ts` T-040; `files-v2.spec.ts`, `files-v2-actions.spec.ts`, `files-v2-fallback.spec.ts` T-041; `auth-v2.spec.ts` (1), `auth-v2-lock.spec.ts` (3) — DB-backed, `auth-v2-fallback.spec.ts` (6) — без БД — T-042 production); Playwright раздаёт собранный `apps/web/dist` — пересобирай `@nexter/web` после правок web/CSS; CI использует `PLAYWRIGHT_CHANNEL=chrome`. Не меняй acceptance-тесты, чтобы скрыть регрессию — обновляй только при осознанном изменении продукта. `signal-settings-workspace.spec.ts` может флейкать в общем прогоне (запускать отдельно); полный `swap.e2e.spec.ts` имеет pre-existing ordering-падение (`links a swap to selected close groups`) — не ослаблять тесты; Low-флейк `auth-v2-fallback.spec.ts` login-focus (180ms transition `border-top-color` после `fill()`) стабилизирован `d8cdf7d` (ожидание `border-top-color`/`box-shadow` до замера computed styles).
- Windows: CRLF-предупреждения Prettier допустимы; коммиты — LF.
- После merge 2026-12-27 `pnpm lint` может показывать `max-lines` warning'и по возвращённым upstream-монолитам (`token-trade-drawer.tsx`, `testing-page.tsx`); baseline `90/14/1/69` (production T-042 `c43381c` и T-041 `8ad2230` его не меняли; signal-only guard 981 в T-042 production, 955 в T-041; router 719 в T-040) и self-test 20 проверок не ослаблять и не поднимать молча. Полный root `typecheck`/`build`/`test` на T-041 не перезапускался — requires verification; на T-042 QA: typecheck web/e2e + root, build web/api, web unit 113/564, Playwright 16/16 + регрессия; полный root `build`/`test` не запускался — requires verification.
- После правок запускай `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; для документации/команды — `pnpm docs:check`, `pnpm team:check`.
- Production-действия — только с явного одобрения владельца, с шифрованным бэкапом и зафиксированным rollback-планом. Секреты не печатать в логи/отчёты/скриншоты.
- `docs/archive/context-2026-12-26/` — upstream-история (HISTORICAL); не цитируй её production-факты как текущие без сверки с Railway/`CURRENT.md`.
