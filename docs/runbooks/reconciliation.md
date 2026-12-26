---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/runbooks/reconciliation.md
verifyWith:
  - apps/api/src/modules/reconciliation
  - docs/adr/0013-phase-10-reconciliation.md
---

# On-chain reconciliation runbook

Watch-only сверка сравнивает балансы ledger по кошелькам с ончейн-балансами. Ничего не подписывает, ключей не хранит,
ledger автоматически не меняет.

## Configuration

```text
RECONCILIATION_ENABLED=false
RECONCILIATION_INDEX_INTERVAL_SECONDS=60
RECONCILIATION_LOOKBACK_BLOCKS=100
RECONCILIATION_MAX_BLOCKS_PER_TICK=50
RECONCILIATION_STALE_RUN_SECONDS=3600
```

`BSC_RPC_URL`/`ETHEREUM_RPC_URL` используются для балансов/логов/receipts (chain id валидируется `EvmRpcService`).
Runtime-ремонт активов эмитит `accounting.asset_repaired` в аудит.

## Enable and addresses

1. Убедиться, что миграции применены (аддитивные).
2. `RECONCILIATION_ENABLED=true` → redeploy API.
3. `GET /api/v1/reconciliation/addresses` — проверить текущие watch-адреса.
4. Добавить/обновить адрес (owner-сессия, CSRF; полный 40-hex, placeholder `0x…` → 400):
   `POST /api/v1/reconciliation/addresses {"chain":"bsc","address":"0x<40hex>","label":"Tangem BSC"}`,
   повторить для Ethereum. Перед интерпретацией run всегда проверять список адресов.
   (Run может автоматически добавить адреса из swap-ордеров — аудируется, но может скрыть ошибку явного добавления.)

## Run and read results

```http
POST /api/v1/reconciliation/run
{"chain":"bsc"}
```

```http
GET /api/v1/reconciliation/runs?chain=bsc
GET /api/v1/reconciliation/runs/:id
GET /api/v1/reconciliation/indexer
```

## Interpretation

- `MATCH` — ledger и on-chain совпадают.
- `MISMATCH` — оба non-zero, но различаются; `delta = ledger − on-chain`. Разобрать переводы, газ, пропущенные записи.
- `MISSING_ONCHAIN` — в ledger положительный баланс, на watched-адресах нет.
- `MISSING_LEDGER` — на адресах есть актив, которого нет в ledger.
- `UNSUPPORTED` — non-native актив без contract address; привязать верифицированный контракт или зафиксировать исключение владельца.

Расхождение **не** исправляется автоматически: не редактировать/не удалять ledger-строки; найти причину и создать
новую append-only корректировку либо исправить индексер/реестр активов и перезапустить run.

## Triage после live-run

1. Проверить, что адреса в run — реальные активные кошельки (нулевой баланс ≠ активный кошелёк).
2. Проверить custody/сеть; Notion-импорт мог привязать активы к неверному кошельку — учитывать.
3. Для каждого non-zero item сравнить историю ledger с ончейн-переводами и receipt.
4. Не выдумывать cost basis/USD газ; dust/airdrop — только по одобренной владельцем политике/исключению.
5. Корректировки — только новые транзакции с evidence; при отсутствии custody добавить watch-адрес и перезапустить.
6. Записать run ID/исключения; при изменении состояния — в `docs/journal/YYYY-MM.md`.

## Related

- Clean cutover (legacy data): `docs/runbooks/clean-cutover.md` (ADR 0014).
- Rollback: `RECONCILIATION_ENABLED=false` + redeploy (watch-адреса/трансферы/runs сохраняются).
- Газ/импортированные активы: разобрать по `docs/reference/DATA_MODEL.md` и `docs/archive/legacy/runbooks/reconciliation.md` (источник).
