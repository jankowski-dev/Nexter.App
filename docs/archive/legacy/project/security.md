> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# Безопасность

## 1. Модель угроз

Приложение — single-owner, self-hosted. Основные риски:

- компрометация owner-аккаунта/сессии;
- кража приватных ключей/seed (в приложении их нет, но владелец может хранить их в vault);
- подмена calldata/адресов при свопе;
- ошибки импорта/ledger, портящие финансовые данные;
- утечка секретов через логи/репозиторий;
- XSS/CSRF/SSRF через пользовательские URL/Markdown/иконки;
- provider rate limits/DoS;
- known unfixable transitive advisory `GHSA-fc5q-39xc-vjpf` (`picomatch` ReDoS through repeated extglobs; no patched release). The app does not accept user-controlled glob patterns; CI ignores this exact CVE until an upstream fix exists.

## 2. Ключевые меры

| Область      | Меры                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth         | Argon2, TOTP (single-use 30s step), HttpOnly cookie, CSRF + Origin check, rate limit, 15m pending sessions, recovery codes                                   |
| Swap         | allowlist кошельков/роутеров/executor/selectors, calldata decode, exact approvals, simulation, minOut, deadline, price impact cap, step-up TOTP, kill switch |
| Private keys | никогда не попадают на сервер; подпись только в кошельке                                                                                                     |
| Money        | `numeric`/Decimal, без float, проверка decimals/positive                                                                                                     |
| Audit        | каждая мутация, strict audit для критичных, append-only trigger на `audit_log`                                                                               |
| Import       | preview/commit/rollback, sourceHash, owner-scoped staging, no secrets in logs                                                                                |
| Vault        | E2E AES-256-GCM, PBKDF2 600k, мастер-пароль не сохраняется                                                                                                   |
| AI/audio     | DeepSeek key шифруется в БД и никогда не возвращается; Viber bot token только server-to-server; аудио-лимит 1–20 МБ (default 8)                              |
| Notes        | Markdown subset без HTML, ссылки http/https, attachments allowlist + лимиты                                                                                  |
| Icons        | SSRF allowlist CoinGecko hosts, timeout, content-type/size check                                                                                             |
| Logs         | pino redaction, URLs без query, no bodies/secrets                                                                                                            |
| Headers      | Helmet, CSP, Permissions-Policy, no-store для API                                                                                                            |
| CORS         | same-origin SPA/API                                                                                                                                          |

## 3. Swap security gates

Перед подписью сервер обязан проверить:

- chain/token/amount allowlist;
- `walletAddress` в allowlist;
- router/executor/selectors в allowlist;
- calldata decode: tokenIn/out, recipient, amount, minOut, fee, deadline, permit/partial fill;
- баланс и allowance;
- price impact ≤ `SWAP_MAX_PRICE_IMPACT_BPS` (default 300 bps, max 500; runtime setting capped by this env value);
- gas ≤ `SWAP_MAX_GAS_USD`;
- quote TTL/deadline;
- step-up TOTP при сумме выше threshold;
- `SWAP_EXECUTION_ENABLED` для chain;
- kill switch.

Клиент не может обойти эти проверки: сервер заново проверяет build/ready/submit.

## 4. Vault

- Мастер-пароль не отправляется на сервер и не хранится.
- Data key случаен; обёрнут мастер-ключом.
- Сервер хранит только salt/iterations/wrapped key/IV/ciphertext.
- При потере мастер-пароля восстановления нет.
- Поиск по vault выполняется только в браузере после unlock.
- Не логировать plaintext/ciphertext/пароль; audit пишет только id/имя/размер.

## 5. Заметки и файлы

- Markdown безопасный: ссылки только http/https, HTML не рендерится.
- Вложения: allowlist MIME (images/PDF/TXT/DOC/DOCX/XLS/XLSX/RAR/ZIP), 1.5 MB, 5 шт.
- Data URL проверяется по MIME/размеру; не доверять имени файла.
- Файлы хранятся в Postgres (data URL); большие объёмы увеличат БД.

## 6. API/SSRF

- Icon proxy разрешает только `coin-images.coingecko.com`/`assets.coingecko.com`.
- Внешние URL карточек проверяются http/https; `javascript:`/`data:` отклоняются.
- Notion import body ограничен 10 MB и content-type.
- SQL только через Drizzle/параметры; raw SQL — с параметрами.

## 6.1. Trading bots (paper)

- Боты не имеют доступа к приватным ключам, WalletConnect, swap build/submit и реальному ledger.
- Paper execution пишет только в `bot_*` таблицы; `transactions`, `postings`, `lots`, `trade_groups` не меняются.
- Все CRUD-мутации owner-scoped и аудируются (`bot.*`). Running-боты нельзя редактировать; стратегию с running-ботами нельзя архивировать.
- Параметры стратегий валидируются Zod; пользовательские скрипты не исполняются.
- Токены бота должны быть активными записями Базы токенов; котировки старше 5 минут игнорируются.
- Runner защищён Postgres advisory lock от двойного тика; `BOT_RUNNER_ENABLED=false` — аварийный стоп.
- Реальный live-режим требует отдельного подписанта/session key/AA и security review; правило «no private keys on server» остаётся в силе.

## 6.2. Health (owner-scoped)

- Профиль, замеры, питание, тренировки, привычки и статистика `Здоровье` доступны только
  аутентифицированному владельцу; каждый запрос фильтруется по `userId`.
- Мутации Health (`health.*`) пишут строгий audit в той же транзакции. В payload `audit_log`
  попадают персональные метрики (вес, сон, обхваты, цели, заметки к замерам, состав приёма пищи и
  тренировок) в полях `before`/`after`; audit доступен только владельцу, но учитывайте это при
  экспорте/шаринге audit-log и в Sentry/логах (метрики тела в логи и ошибки не пишутся).
- Привычки Health — те же строки таблицы `habits`, что и на Dashboard; архивирование мягкое,
  физического удаления привычек через Health API нет.
- `HEALTH_ENABLED=false` скрывает data-маршруты (`404 HEALTH_DISABLED`), но статус-эндпоинт
  возвращает только `enabled`, `version`, локальную дату владельца `today` и `timezone`.

## 7. Секреты

- Не коммитить `.env`, токены, приватные ключи, seed, backup key.
- Не печатать значения в логи/скриншоты.
- При подозрении на утечку: rotate keys, revoke sessions, проверить audit/Sentry, restore при необходимости.
- `BACKUP_ENCRYPTION_KEY` хранится отдельно от дампов.

## 8. Ограничения

- WalletConnect/Tangem не даёт автоматической подписи; реальная автоторговля требует отдельного подписанта/AA и отдельного security review.
- Reconciliation read-only; не гарантирует полноту ledger.
- Native TRON/Solana manual-only.
- In-memory rate limit не распределён между репликами.
