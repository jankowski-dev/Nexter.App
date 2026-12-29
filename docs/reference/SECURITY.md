---
type: reference
status: current
owner: platform-security
lastVerified: 2026-12-29
sources:
  - docs/archive/legacy/project/security.md
  - docs/archive/context-2026-12-26/known-issues.md
verifyWith:
  - apps/api/src/shared/security
  - apps/api/src/modules/{auth,swap,vault,files,health-data}
  - docs/adr
---

# Безопасность Nexter

> Модель угроз и меры для single-owner приложения. Правила обязательны для всех агентов (`AGENTS.md`).
> Прежняя версия — `docs/archive/legacy/project/security.md`. Изменения security-модели — через ADR и ревью `platform-security`.

## 1. Модель угроз

Основные риски: компрометация owner-аккаунта/сессии; кража ключей/seed (в приложении их нет, но владелец может
хранить их в vault); подмена calldata/адресов при свопе; порча ledger импортом/ошибками; утечка секретов через
логи/репозиторий; XSS/CSRF/SSRF; DoS/лимиты провайдеров; известная transitive CVE `GHSA-fc5q-39xc-vjpf`
(`picomatch` ReDoS, патча нет) — принятый риск, т.к. пользовательские glob-паттерны не принимаются.

## 2. Ключевые меры

| Область      | Меры                                                                                                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth         | Argon2id; TOTP (одноразовый шаг 30с, replay-защита); HttpOnly cookie; CSRF + Origin check; rate limit (edge + DB); 15-мин pending-сессии; recovery-коды; нет публичной регистрации                 |
| Swap         | Allowlist кошельков/роутеров/executor/селекторов; декодирование calldata; точные approve; симуляция; minOut/deadline; price-impact/gas лимиты; step-up TOTP; kill switch; per-chain флаги          |
| Private keys | Никогда не попадают на сервер; подпись только в кошельке владельца (WalletConnect/Tangem)                                                                                                          |
| Money        | `numeric`/Decimal-строки; без JS float; проверка decimals/positive                                                                                                                                 |
| Audit        | Каждая мутация; критичные пути `strict: true`; append-only trigger на `audit_log`                                                                                                                  |
| Import       | Preview/commit/rollback; `sourceHash`; owner-scoped staging; без секретов в логах                                                                                                                  |
| Vault        | Клиентское E2E AES-256-GCM, PBKDF2 600k; мастер-пароль не покидает браузер и не восстанавливается                                                                                                  |
| AI/audio     | DeepSeek-ключ шифруется в БД и не возвращается; `BOT_API_TOKEN` только server-to-server; аудио-лимит 1–20 МБ (default 8)                                                                           |
| Health       | Owner-only (`userId` в каждом запросе), strict audit `health.*`, `HealthEnabledGuard` (404 `HEALTH_DISABLED`) при `HEALTH_ENABLED=false`; привычки soft-archive (DELETE отозван); без мед. советов |
| Notes/files  | Безопасный Markdown subset без HTML; ссылки http/https; allowlist MIME и лимиты (вложения 5×1.5 МБ, файлы 10 МБ); файлы в Postgres без шифрования — осознанный выбор владельца                     |
| Icons        | SSRF allowlist CoinGecko hosts, timeout, проверка content-type/размера, кэш 24ч                                                                                                                    |
| Logs         | pino redaction; URL без query; без тел/секретов; Sentry scrubbing в `@nexter/contracts`                                                                                                            |
| Headers      | Helmet, CSP, Permissions-Policy, no-store для API                                                                                                                                                  |
| CORS         | Same-origin SPA/API                                                                                                                                                                                |

## 3. Swap security gates

Перед подписью сервер обязан проверить и повторить проверки на build/ready/submit:

- allowlist: chain/tokens, `SWAP_WALLET_ALLOWLIST`, router/executor/selectors (per-chain);
- calldata: tokenIn/out, recipient, amount, minOut, fee, deadline, permit/partial-fill, executor, source receivers;
- баланс и allowance; точный approve;
- price impact ≤ `SWAP_MAX_PRICE_IMPACT_BPS`, gas ≤ `SWAP_MAX_GAS_USD`, `gasLimit` с буфером;
- TTL котировки/deadline; step-up TOTP выше `SWAP_STEP_UP_THRESHOLD_USD` (по умолчанию $500);
- execution flag для цепи (`SWAP_EXECUTION_ENABLED`, `SWAP_ETHEREUM_EXECUTION_ENABLED`) и kill switch (`SWAP_KILL_SWITCH`).

Клиент не может обойти проверки. `SWAP_CLOSE_GROUP_BUSY` не обходится; закрытие групп сверяет остаток.
Повторная отправка после `submit_failed` использует тот же hash; двойная подпись запрещена.
ADR 0112: build Kyber идёт с `enableGasEstimation: false`; проверки баланса/allowance, симуляция и gas-limit —
на стороне API (без ослабления гейтов); первый ERC-20 sell возвращает `APPROVAL_REQUIRED`.

## 4. Vault

- Мастер-пароль не отправляется на сервер и не хранится; data key случаен и обёрнут мастер-ключом.
- Сервер хранит salt/iterations/wrapped key/IV/ciphertext; поиск — только в браузере после unlock.
- При потере мастер-пароля восстановления нет. В логи/аудит — только id/имя/размер, не plaintext/ciphertext.

## 5. Заметки, файлы, задачи, Health

- Markdown рендерится безопасно: HTML не рендерится; ссылки только http/https; `javascript:`/`data:` отклоняются.
- Вложения проверяются по MIME/размеру (data URL), имя файла не является доверенным.
- Файлы раздела «Файлы» (`/files`; ранее Workspace) хранятся в Postgres data URL (10 МБ/файл) — учитывать рост БД; шифрование не применяется.
- Personal preferences (скрытие позиций Overview `trade_groups.hidden_at`, `finance_accounts.include_in_capital`) —
  presentation-only, не меняют ledger/статистику; мутации аудируются (ADR 0113).
- Health (ADR 0114): данные owner-scoped, strict audit (`health.*`); `audit_log` хранит Health-метрики в `before`/`after`
  (доступен только владельцу). `GET /api/v1/health/status` требует auth и остаётся доступен при выключенном флаге
  (не раскрывает метрики); остальные data-роуты — 404 `HEALTH_DISABLED`. Привычки не удаляются (soft-archive),
  DELETE отозван у `nexter_app`; дублирующие Health-индексы — принятый residual (отдельная cleanup-миграция).

## 6. API / SSRF / инъекции

- Прокси иконок разрешает только `coin-images.coingecko.com`/`assets.coingecko.com`.
- Внешние URL карточек — только http/https.
- Notion import: body ≤ 10 MB, content-type `application/x-notion-import+json`.
- SQL — только Drizzle/параметры; raw SQL — с параметрами.
- Rate limits: edge in-memory (auth 10/мин, mutations 60/мин, reads 300/мин) + DB-backed auth throttle;
  при нескольких репликах edge-лимит не распределён (см. `OPERATIONS.md`).

## 7. Бумажные боты и песочница

- Нет доступа к приватным ключам, WalletConnect, swap build/submit и реальному ledger.
- Paper execution пишет только в `bot_*`; `transactions`/`postings`/`lots`/`trade_groups` не меняются.
- CRUD owner-scoped и аудируется; running-боты не редактируются; архив при позициях запрещён.
- Стратегии — Zod-валидируемый код-реестр; пользовательские скрипты не исполняются.
- Sandbox изолирован (`@nexter/sandbox-core` без импортов `apps/*`/AI/trading-bots); live-режим удалён (ADR 0098).

## 8. Секреты и доступ

- Только env/зашифрованные настройки; не коммитить `.env`, токены, ключи, seed.
- Production-доступ — только с явного одобрения владельца, после шифрованного бэкапа и с rollback-планом.
- `AUTH_ENCRYPTION_KEY` (32 байта base64/hex), `SETUP_TOKEN`, `BACKUP_ENCRYPTION_KEY`, R2-токены —
  хранятся в Railway/менеджере паролей; ротация — по `docs/runbooks/security-incident.md`.
- Никакой сторонней аналитики/трекеров.

## 9. Ограничения

- WalletConnect/Tangem не даёт автоматической подписи; live-автоторговля невозможна без отдельного
  подписанта/session-key/AA и security review.
- Reconciliation/indexer read-only и не гарантирует полноту ledger; исправления — только новые операции.
- Native TRON/Solana — manual-only; автоматических свопов нет.
- In-memory edge rate limit не распределён между репликами.
- Health — персональные метрики (не медицинская рекомендация/не финансовая логика); guard-проверки в нескольких
  Health-путях читают состояние до транзакции — гонка возможна только для single-owner (низкий риск, ADR 0114).
- Signal-темы (Signal / Signal Dark) не меняют security-модель; `/ui-config.js` (только Health-флаг) и `/theme.js` — публичные `no-store`-скрипты.
