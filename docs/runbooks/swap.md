---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/runbooks/swap.md
verifyWith:
  - apps/api/src/modules/swap
  - .env.example
  - docs/reference/SECURITY.md
---

# Swap execution runbook

## Enable quotes and execution

1. Держать `SWAP_ENABLED=false` на время настройки.
2. `WALLETCONNECT_PROJECT_ID` (публичный Reown/WalletConnect id) для UI подключения кошелька; CSP должен включать
   relay/AppKit origins в `connect-src`.
3. Провайдер: KyberSwap gateway (`KYBERSWAP_API_KEY`, `KYBERSWAP_BASE_URL=https://api.kyberswap.com/swap`) или
   публичный fallback (ключ не отправляется на чужие base URL; используется `X-Client-Id`).
4. `BSC_RPC_URL` и/или `ETHEREUM_RPC_URL` — обязательны для build/simulation; для Ethereum предпочтителен
   приватный/MEV-protected RPC. Для логов/индексации — опциональные `BSC_LOGS_RPC_URL`/`ETHEREUM_LOGS_RPC_URL`.
5. `SWAP_WALLET_ALLOWLIST` — адреса кошелька (пусто = build запрещён).
6. `SWAP_SELECTOR_ALLOWLIST=0xe21fd0e9,0x59e50fed` (`swap`, `swapGeneric`); пусто = build запрещён.
7. Router/executor allowlists per-chain (`SWAP_BSC_ROUTER_ALLOWLIST`, `SWAP_ETHEREUM_ROUTER_ALLOWLIST`,
   `SWAP_BSC_EXECUTOR_ALLOWLIST`, `SWAP_ETHEREUM_EXECUTOR_ALLOWLIST`); пусто = chain-specific Kyber defaults.
   Legacy `SWAP_ROUTER_ALLOWLIST`/`SWAP_EXECUTOR_ALLOWLIST` — только BSC-совместимость.
8. `SWAP_STEP_UP_THRESHOLD_USD=500`, `SWAP_MAX_GAS_USD=5`, `SWAP_CONFIRMATIONS=15` (BSC),
   `SWAP_ETHEREUM_CONFIRMATIONS=12`, `SWAP_QUOTE_TTL_SECONDS=15`, `SWAP_TRACK_INTERVAL_SECONDS=15`.
9. `SWAP_EXECUTION_ENABLED` (BSC) и `SWAP_ETHEREUM_EXECUTION_ENABLED` (Ethereum) — включать только после приёмки;
   `SWAP_KILL_SWITCH` — аварийный стоп.
10. Проверка: `node scripts/swap-live-check.mjs bsc` и/или `node scripts/swap-live-check.mjs ethereum`
    (печатает только chain id/размер router bytecode/суммы quote; не печатает ключи/RPC URL).
11. Включить `SWAP_ENABLED=true`, задеплоить; `GET /swap/config` должен показывать корректный `providerMode`; сделать тестовый quote.

## Kill switch / outage / rate limit

- `SWAP_KILL_SWITCH=true` — остановить новое исполнение, tracker продолжает работать. `SWAP_EXECUTION_ENABLED=false` также
  скрывает подпись; `signing/cancel` работает и при kill switch.
- Kyber 429 → `503 SWAP_RATE_LIMITED` (cooldown 15с, `details.retryAfterSeconds`); 429/5xx ретраятся дважды.
  `SWAP_PROVIDER_UNAVAILABLE` — сеть/исчерпание провайдера; `SWAP_QUOTE_FAILED` — прочие ошибки.
- При деградации провайдера включить kill switch; проверить `external_api_calls` (статусы/латентность).

## Key rotation / allowlists

- `KYBERSWAP_API_KEY` — только Railway; отправляется как `X-Api-Key` только на `https://api.kyberswap.com/swap`.
- `BSC_RPC_URL`/`ETHEREUM_RPC_URL` могут содержать токен — ротировать в Railway, не логировать.
- Серверных ключей подписи нет — ротировать нечего.
- Токены — код-allowlist: новый BSC-токен проверить на BscScan (decimals/symbol), наличие маршрута KyberSwap и
  листинга DexScreener/CoinGecko, затем ADR/ревью/деплой. Не добавлять произвольные токены в production.
- Изменение env-allowlists требует redeploy и нового quote/build; app-роль не имеет DELETE на таблицы свопов.

## Execution gates (server-enforced)

- `POST /auth/step-up` открывает 5-минутное окно; build/approval/ready/signing выше порога требуют step-up.
- Approvals — по router/spender allowlist; native input не требует approve; достаточный allowance → 409.
- Build/ready перепроверяют calldata: recipient, tokens, amount, minOut, executor, approve target, receivers, fees,
  permit/partial-fill; simple mode (`flags & 0x20`) отклоняется fail-closed.
- Native gas preflight (`gasEstimate × eth_gasPrice`) fail-closed при недостатке BNB/ETH; первый approve может
  потребовать дополнительный газ.
- `POST /swap/orders/:id/submitted` принимает уже подписанный hash даже при kill switch/disabled execution;
  tracker проверяет транзакцию и создаёт accounting только после подтверждения. Approvals-submitted разрешён
  при выключенном execution (не двигает средства).
- Replacement/speed-up: при пропавшем hash tracker ищет same-nonce кандидатов в `SWAP_REPLACEMENT_LOOKBACK_BLOCKS`
  (default 240) или по sender+router+calldata+value; спорные/неоднозначные случаи → события
  `SWAP_REPLACEMENT_*`, статус остаётся активным. Никогда не помечать исполненный своп failed/dropped вручную.
- Reorg: до учёта — возврат в `PENDING`; после учёта — только ручная append-only компенсация через accounting
  по одобрению владельца (см. ниже).

## Ethereum

- `ETHEREUM_RPC_URL` обязателен для build/simulation/tracking; для исполнения нужны оба флага
  (`SWAP_EXECUTION_ENABLED=true` и `SWAP_ETHEREUM_EXECUTION_ENABLED=true`).
- Токены Ethereum: USDC (6 decimals), LINK, BASED, APR, native ETH; BSC — свой список (USDC/XNY/…/native BNB).
- `SWAP_ETHEREUM_CONFIRMATIONS=12`; WalletConnect/Tangem broadcast — MEV-защита зависит от кошелька/RPC.
- Перед включением — `node scripts/swap-live-check.mjs ethereum`.

## Rollback / incident

1. Включить kill switch/`SWAP_EXECUTION_ENABLED=false`; tracker оставить работать.
2. Не откатывать образ, пока есть активные/неучтённые ордера (`SUBMITTED`/`PENDING`/`CONFIRMED` без accounting);
   сначала drain/accounting. Старый образ (BSC-only) не умеет Ethereum-ордера.
3. Подписанный, но не отправленный hash можно привязать через `POST /swap/orders/:id/submitted` и при выключенном execution.
4. Никогда не удалять ордера/approvals/события/ledger-строки; исправления — append-only.
5. Глубокий reorg после подтверждения: kill switch, сохранить ордера/события/hash, перепроверить receipt/блок;
   ledger-строки не редактировать; владелец/оператор оформляет компенсирующую транзакцию через accounting и инцидент-запись.
6. После стабилизации — запись в `docs/journal/YYYY-MM.md`, при необходимости обновить `docs/state/CURRENT.md`.
