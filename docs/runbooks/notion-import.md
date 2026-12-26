---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/runbooks/notion-import.md
verifyWith:
  - apps/api/src/modules/imports
  - docs/adr/0007-notion-import.md
  - docs/adr/0032-notion-import-control-rule.md
---

# Notion import runbook

Импорт исторических данных из Notion: `/import`. Legacy-путь, не используется для нового ledger без одобрения владельца.
Preview неразрушающий; commit пишет ledger одной транзакцией; rollback — только последний импорт без более поздних операций.

## Preconditions

- Миграции применены; owner существует, TOTP включён, вход работает.
- Есть PostgreSQL backup (`pg_dump`/encrypted) и нет параллельных записей в ledger.
- Экспорт содержит `source.json`, `orders.json`, `transactions.json` (массивы JSON; `Statistics` не экспортировать).
- Тело запроса ≤ 10 MiB, content-type `application/x-notion-import+json`.

## Preview

1. Войти, открыть `/import`, выбрать три JSON-файла, нажать «Предпросмотр».
2. Проверить, что нет ошибок; для исходного экспорта 431 ордера ожидаются: 431 order (412 closed, 19 active),
   9 transactions, 36 source assets; control-таблица 429 ордеров «Сходится»; известные adjustments `465`, `466`,
   closed after snapshot `450`, `463`. Контрольные суммы (baseline 431): buy `55293.10`, sell `52846.0362995416`,
   realized `55.6362995416`, cash `15.7362995416`, active cost `2502.70` USD.
3. Если контроль не сходится — не коммитить; разобрать разницу.
4. Для экспортов с ID > 466 исторический 429-control не применяется — warning ожидаем; сверять preview totals.

## Commit

1. «Подтвердить импорт» → подтвердить диалог; дождаться «Импорт применён к учёту».
2. Проверить baseline (431): dashboard summary cash `15.73629954`, positions `1829.88804762`, equity `1845.62434716`,
   realized `55.63629954`, total P&L `-617.17565284` USD; нет missing prices.
3. `GET /api/v1/imports` — один committed import; создано 852 transactions (824 closed legs + 19 active buys + 9 cash),
   431 lots, 412 lot consumptions, 431 trade groups, 35 notion prices; новые 30 активов — unverified BSC без контракта.

## Rollback

Разрешён только если это последний committed import и нет более поздних non-import транзакций:

1. Открыть импорт в `/import` → «Откатить импорт».
2. API удаляет эффекты импорта (transactions/postings/lots/consumptions/groups/prices), восстанавливает лоты/статусы
   по metadata, ставит статус `rolled_back`, пишет аудит. История skipped/error сохраняется.
3. `409` = есть более поздняя активность: вручную не удалять; нужен compensating reversal или clean cutover.

## Re-import / incremental refresh

- После rollback повторный preview сбрасывает `rolled_back` в `preview`; commit пересоздаёт эффекты.
- Новые строки Notion: новый экспорт; preview пропускает существующие source id, а закрывшиеся активные ордера
  планирует как update (добавляет sell и списывает существующий лот).
- Incremental после 431-order baseline: не полагаться на старый control; сверить новые/updated/skipped счётчики,
  warning о частично потреблённом лоте (например, order 439) и неизменность ручных операций.

## Troubleshooting

- 413/415 — размер/тип тела; проверить лимит edge/прокси для `/imports/notion/preview`.
- `IMPORT_CONFLICT` — лот/остаток изменён после preview или ручная продажа пересеклась с импортом; выбрать один источник истины.
- `NEGATIVE_BALANCE` — итоговый баланс кошелька отрицательный; проверить депозиты/выводы/предыдущие импорты.
- Control mismatch — не коммитить до объяснения.
