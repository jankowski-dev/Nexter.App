---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/runbooks/swap-reconciler.md
verifyWith:
  - apps/api/src/modules/swap/swap-reconciler.service.ts
  - apps/api/src/modules/reconciliation/onchain-indexer.service.ts
  - docs/adr/0101-swap-intent-reconciler.md
---

# Swap intent reconciler runbook

## Purpose

Reconciler делает исполненный своп независимым от ответа WalletConnect: следит за кошельками владельца,
сопоставляет token flow с открытыми swap-ордерами, подтверждает ордер и вызывает обычный accounting.

## Flags

- `SWAP_RECONCILER_ENABLED` — 5-секундный цикл reconciler.
- `SWAP_RECONCILER_DRY_RUN` — только логирует матчи; для первого деплоя.
- `SWAP_REPAIR_ENABLED` — очередь повторного учёта.
- `BSC_LOGS_RPC_URL` / `ETHEREUM_LOGS_RPC_URL` — опциональные выделенные log-endpoint'ы.
- Также требуется `RECONCILIATION_ENABLED=true` для индексера. BSC execution RPC не поддерживает `eth_getLogs` —
  индексер автоматически сканирует блоки и пишет `last_index_error` при проблемах провайдера.

## Enable

1. Применить миграцию `0063` (или текущую схему) с pre-deploy encrypted backup.
2. `SWAP_RECONCILER_ENABLED=true`, `SWAP_RECONCILER_DRY_RUN=true`, `SWAP_REPAIR_ENABLED=false`.
3. Ждать, пока `/settings/system-status` покажет свежее покрытие индексора и рост `indexed_transfers`
   (для block-scan BSC первый catch-up может занять минуты).
4. Сутки смотреть dry-run логи (`[dry-run] swap … matched …`).
5. `SWAP_RECONCILER_DRY_RUN=false`, рестарт; оставить `SWAP_REPAIR_ENABLED=false`, пока первые авто-подтверждения корректны.
6. Включить `SWAP_REPAIR_ENABLED=true`.

## Health checks

`GET /api/v1/settings/system-status`: `indexer[]` (last indexed block/updated/transfers),
`swapReconciler.indexerLagBlocks`, `dueRepairs`, `unwatchedActiveWallets`, `oldestUnresolvedSwapAgeSeconds`.

```sql
select reconciliation_state, count(*) from swap_orders
where accounting_transaction_id is null group by 1 order by 2 desc;

select order_id, status, attempts, next_attempt_at, last_error, blocked_by_order_id
from swap_accounting_repairs order by next_attempt_at limit 20;

select chain, address, last_indexed_block, last_indexed_at, last_index_error
from watched_addresses where enabled order by chain, address;
```

## Backfill / repair queue

- `OnchainIndexerService.backfill(chain, address, fromBlock, toBlock)` — ограниченный one-off ремонт.
  Новый кошелёк сканируется с `built_block_number` самого старого открытого ордера; исторические ордера `LEGACY` не трогаются.
- Очередь repair: transient RPC-ошибки ретраятся с backoff; `NEGATIVE_BALANCE` ищет неучтённый входящий перевод
  (стейблкоины USDC/USDT авто-депозитятся 1:1; non-cash → `ACTION_REQUIRED` для решения владельца).
- Если мешает другой ордер — сохраняется `blocked_by_order_id`, повтор после его учёта.
- После 12 попыток — `ACTION_REQUIRED`; дальше review-панель или API resolve.

## Review API

- `GET /api/v1/swap/orders?reconciliationState=ACTION_REQUIRED`
- `POST /api/v1/swap/orders/:id/resolve`: `{"action":"confirm","txHash":"0x…"}` | `{"action":"reject"}` |
  `{"action":"manual","transactionId":"<uuid>"}`. `MANUALLY_SETTLED` исключается из авто-учёта.

## States

`PENDING`/`CHAIN_UNKNOWN` → ждём покрытие/снятие pending nonce; `MATCHED`/`ACCOUNTING` → ждём подтверждения/проводки;
`NOT_FOUND` → покрытие есть, pending nonce нет, средства не двигались; `REPAIRING` → retry;
`ACTION_REQUIRED` → нужен владелец; `DONE` → учтено; `LEGACY` → намеренно не трогаем.

## Rollback / запреты

- Откат: `SWAP_RECONCILER_ENABLED=false`, `SWAP_REPAIR_ENABLED=false`, рестарт; старый hash-tracker продолжает работать.
  Миграция `0063` аддитивная, откат схемы не требуется. Подозрение на ошибочный авто-учёт — восстановление из
  pre-deploy бэкапа или компенсирующая транзакция; исходные проводки не менять.
- НЕ включать `LEGACY`-ордера (включая `fa105e26…`) без явного одобрения владельца.
- НЕ добавлять роутер в allowlist ради матча; НЕ снижать confirmations/отключать TOTP/allowlist/kill switch ради reconciler.
- НЕ использовать `eth_getLogs` против текущего BSC execution endpoint — только fallback/выделенный logs-провайдер.
