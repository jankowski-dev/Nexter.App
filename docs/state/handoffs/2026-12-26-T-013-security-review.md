# Security review — T-013 `notion-import.service.ts` → подмодули

- **Task:** T-013
- **Reviewer:** platform-security (on-call)
- **Executor:** backend-engineer (`ses_d4cbd2887ffeJO1o5gEjGjlzse`)
- **Date:** 2026-12-26
- **Scope:** `apps/api/src/modules/imports/notion-import.service.ts` (фасад, 115 строк) + новые `notion-import.{control,preview,commit,commit-ledger,rollback}.ts` + `notion-import.control.spec.ts`; механический перенос сервиса без изменения поведения. Чувствительная зона `imports` (гейты/идемпотентность/аудит/контрольные суммы).
- **Verdict:** **PASS**
- **Findings:** нет (Critical/High/Medium/Low — 0)

## Что проверено

### 1. Публичный API, DI и границы diff

- `notion-import.service.ts`: сохранены `@Injectable()`, `export class NotionImportService`, конструктор из **3** зависимостей (`@Inject(DB) db: Database`, `AccountingBootstrapService`, `AuditService`) и все публичные методы с прежними сигнатурами/возвращаемыми типами: `preview`, `commit`, `rollback`, `reconciliation`, `list`, `get` (плюс private `toContract`).
- `ImportMeta` остался экспортируемым из `notion-import.service.ts` (re-export типа из `control.ts`) — внешние импортёры не затронуты; `imports.controller.ts` и `imports.module.ts` используют `NotionImportService` без изменений.
- Соседние файлы модуля не изменены (`git diff --exit-code HEAD --` → `UNTOUCHED_OK`): `notion-import.parser.ts`, `notion-import.parser.spec.ts`, `imports.controller.ts`, `imports.module.ts`, `import-auth.hook.ts`, `import-body-parser.ts`, `import-body-parser.spec.ts`.
- Границы diff по модулю: только `M apps/api/src/modules/imports/notion-import.service.ts` (`16+/1679−`) и 6 новых untracked-файлов в `apps/api/src/modules/imports/` (5 подмодулей + `notion-import.control.spec.ts`). Другие изменения в рабочем дереве относятся к параллельным задачам/baseline и T-013 не затрагивались.
- Размеры файлов ≤ 600 строк: `control.ts` 361, `preview.ts` 166, `commit.ts` 469, `commit-ledger.ts` 480, `rollback.ts` 243, `control.spec.ts` 54, фасад 115 (`parser.ts` 757 не трогался — baseline T-019).
- Циклов импортов нет: `service → preview|commit|rollback|control`; `preview → control|parser`; `commit → commit-ledger|control|parser`; `commit-ledger → control|parser`; `rollback → control`; `control → parser` (только `import type`). Новых внешних зависимостей, `eval`/`Function`/`any`/`process.env`/`fetch`/логирования в новых файлах нет.

### 2. Механическая эквивалентность переноса (независимая проверка)

- Построчное сравнение `git show HEAD:apps/api/src/modules/imports/notion-import.service.ts` (1778 строк) с объединением новых файлов (скрипт вне репозитория): расхождения только ожидаемые — import-заголовки, `export`/сигнатуры функций (`private async` методы → standalone `function` с `deps`/`tx`), замена `this.*` на `deps.*`/импортированные функции и переносы строк форматирования (86 строк HEAD не совпали дословно / 98 строк новых не совпали дословно — все из перечисленных категорий; содержательных отличий нет).
- Сравнение всех строковых/шаблонных литералов: HEAD 222 vs NEW 258; 13 расхождений — только пути импортов (`@nestjs/common`, `drizzle-orm`, `@nexter/db`, `@nexter/contracts`, `*.shared`, `./notion-import.*`). Все прочие литералы — коды ошибок, тексты сообщений, SQL-фрагменты, audit actions, `sourceId`-форматы, notes/metadata — совпадают дословно.

### 3. Security-инварианты imports (подтверждены дословным совпадением и чтением)

- **Гейты/парсинг тела:** `import-auth.hook.ts` (сессия + `twoFactorVerified` + Origin/Referer + CSRF double-submit для `POST /api/v1/imports/notion/preview`), `import-body-parser.ts` (content-type `application/x-notion-import+json`, лимит 10 MiB) и контроллер (проверка media-type, `ParseUUIDPipe`, Zod `notionImportRequestSchema`) не изменялись.
- **Preview (`notion-import.preview.ts`):** неразрушающий; `parseNotionExport` + `payloadHash({source, orders, transactions})`; транзакция под `lockUser` (тот же advisory lock `pg_advisory_xact_lock(hashtext('accounting:<userId>'))`); `SELECT ... FOR UPDATE` существующего импорта по `userId + source=notion + sourceHash`; `committed` → `409 CONFLICT`; `detectExisting`; summary/counts/warnings/errors — прежняя форма; refresh существующего preview — delete `import_rows` + update статуса/`summary`/`committedAt=null`/`rolledBackAt=null` с тем же `id` и action `import.notion_preview_refreshed`; иначе insert `imports` + `import_rows` (`sourceHash: payloadHash(row.data)`); аудит `strict: true`.
- **Commit (`notion-import.commit.ts` + `commit-ledger.ts`):** транзакция под `lockUser`; owner-scoped `SELECT ... FOR UPDATE` импорта; статус только `preview`; обработка `summary.errors`/`rowErrors` (`IMPORT_CONFLICT` / `VALIDATION_ERROR`) без изменений; `ensureDefaults(..., true)`; BSC chain/accounts/USDT; сортировки `orderData`/`transactionData` и повторный `detectExisting` под блокировкой (`IMPORT_CONFLICT` при расхождении) — прежние; `markRow`/summary/`imports` update — прежние; проводки/лоты/`lot_consumptions`/`trade_details`/`markRow` metadata (`updateKind`, `groupId`, `previousGroupStatus`, `previousGroupClosedAt`) — дословно; `assertBalanced` (≤18/≤8 знаков, лимиты `1e18`/`1e16`, баланс по активам) — прежний; `assertNonNegativeWalletBalances` (`NEGATIVE_BALANCE`) — прежний; статус `committed` + аудит `import.notion_committed` с прежним `after` и `strict: true`.
- **Commit-ledger (`notion-import.commit-ledger.ts`):** внутренний helper commit-подмодуля (`insertCashTransaction`, `insertNewOrder`, `reconcileExistingOrder`, приватный `insertTradeTransaction`); семантика статусов/остатков/себестоимости, `lot_consumptions`, `realizedPnlUsd`, `previousGroup*` — дословно прежние; экспорт наружу за пределы `imports/commit` не используется.
- **Rollback (`notion-import.rollback.ts`):** только `committed` с `committedAt`; запрет при более позднем `committed`-импорте или non-import транзакции (`409 CONFLICT`); восстановление лотов по `lot_consumptions`, удаление `lot_consumptions`/`lots`/`trade_details`/`transactions`, пересчёт статусов групп (`closed`/`partial`/`open`) и восстановление `previousGroup*` из metadata, удаление `prices` по `importId`, перевод `import_rows` (`imported`/`updated` → `rolled_back`, `transactionId null`), статус импорта `rolled_back`, аудит `import.notion_rolled_back` (`strict: true`) — дословно прежние.
- **Идемпотентность/аудит/контрольные суммы:** все 3 аудит-вызова сохранены с `{ executor: tx, strict: true }` (HEAD: 3 / NEW: 3); `sourceHash`-дедупликация, owner-scoping (`userId` в запросах), precision/balance-проверки и формат `summary`/`control`/`valuation` не менялись; новые правила не вводились.
- **Тесты:** `notion-import.control.spec.ts` — характеризующий unit-spec только на существующие инварианты (`sourceId`-форматы, баланс по активам, лимиты точности/размера); существующие тесты (`notion-import.parser.spec.ts`, `import-body-parser.spec.ts`, `imports.e2e.spec.ts`) не изменялись.
- **Секреты/БД/production:** секретов, токенов, ключей, URL и env-чтения в новых файлах нет (grep — только безобидный литерал `'token'` как id актива в spec); схема БД/миграции/гранты и production-операции T-013 не затрагиваются.

## Фактические проверки

| Команда / проверка                                                                                                                                            | Результат                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node C:/.../Temp/opencode/t013/compare.mjs` (построчное сравнение с `git show HEAD:...notion-import.service.ts`)                                             | PASS — отличия только import/`export`/сигнатуры/`this.`→deps/форматирование; содержательных расхождений 0                                                                                         |
| `node C:/.../Temp/opencode/t013/strings.mjs` (сравнение строковых/шаблонных литералов)                                                                        | PASS — 222 vs 258, 13 отличий = только пути импортов; сообщения/SQL/audit/notes совпадают                                                                                                         |
| `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/imports`                                                                                   | PASS — `Test Files 3 passed (3)`, `Tests 15 passed (15)` (12.86s)                                                                                                                                 |
| `npx pnpm@10.20.0 --filter @nexter/api typecheck`                                                                                                             | PASS — `tsc -p tsconfig.json --noEmit && tsc -p tsconfig.test.json --noEmit`, exit 0                                                                                                              |
| `npx pnpm@10.20.0 exec eslint apps/api/src/modules/imports`                                                                                                   | PASS — 0 errors, 0 warnings                                                                                                                                                                       |
| `npx pnpm@10.20.0 exec prettier --check "apps/api/src/modules/imports/notion-import.{service,control,preview,commit,commit-ledger,rollback,control.spec}.ts"` | PASS — `All matched files use Prettier code style!`                                                                                                                                               |
| `npx pnpm@10.20.0 lint`                                                                                                                                       | PASS — `eslint .` 0 errors, 1 pre-existing warning `scripts/team/sync-agents.mjs:10:29 'unlink' unused` (вне T-013); `boundaries selftest: PASS (17 checks)`; baseline counts frozen (51/11/1/52) |
| `git diff --exit-code HEAD -- <parser/controller/module/hook/body-parser/spec>`                                                                               | PASS — `UNTOUCHED_OK` (пустой diff, exit 0)                                                                                                                                                       |
| `wc -l apps/api/src/modules/imports/notion-import*`                                                                                                           | PASS — все новые/изменённые файлы ≤ 480 строк (лимит 600)                                                                                                                                         |
| grep на секреты/ключи/паттерны в новых файлах                                                                                                                 | PASS — секретов/ключей/подозрительных литералов нет                                                                                                                                               |

## Остаточные замечания / риски (не блокируют)

- **DB-backed e2e не выполнялись в этом ревью:** `imports.e2e.spec.ts` и остальные DB-тесты штатно skipped без `NEXTER_TEST_DB=1`/`DATABASE_URL` (в прогоне исполнителя: `348 passed / 205 skipped`). Сценарии preview/commit/rollback/re-import на тестовой БД рекомендуется прогнать QA/Lead перед merge/релизом — environmental residual, не дефект T-013.
- **Полный монорепо-`test` не перезапускался ревьюером** (по указанию Lead; API-сюита уже прогнана исполнителем ~20 мин): затронутая зона покрыта targeted-тестами, typecheck, eslint/prettier и полным `lint` с boundaries selftest.
- **`docs:check`:** `docs/INDEX.generated.md` не перегенерирован после новых handoff (включая этот отчёт) — хвост Lead/docs-curator (`pnpm docs:index`), на код/безопасность не влияет.
- **Рабочее дерево не закоммичено** (по указанию Lead; в дереве параллельные T-011/T-014/T-007/T-008/T-010 и baseline-доки): diff T-013 изолирован в `notion-import.service.ts` + 6 новых файлах `notion-import.*`; при коммите/merge не захватить чужие untracked-файлы и не потерять новые файлы.
- Pre-existing warning `scripts/team/sync-agents.mjs:10:29 'unlink' unused` в `pnpm lint` к T-013 не относится (файл не менялся).

## Документы (по docs/DOCS_SYSTEM.md)

- Добавлен только этот отчёт: `docs/state/handoffs/2026-12-26-T-013-security-review.md`.
- По указанию Lead не редактировались: карточка T-013, `docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/INDEX.generated.md`, код. `team:check`/`docs:check` — за Lead/docs-curator (docs:check красный из-за устаревшего `INDEX.generated.md`).

## Следующий шаг

- Team Lead/QA: при наличии test-БД прогнать `imports.e2e.spec.ts` с `NEXTER_TEST_DB=1`; внести запись в журнал/BOARD и `pnpm docs:index`; вердикт `PASS` позволяет перевести T-013 в `done` после QA-подтверждения.

## Ссылки

- Task card: `docs/state/tasks/T-013-split-notion-import.md`
- Handoff исполнителя: `docs/state/handoffs/2026-12-26-T-013.md`
- Plan: `docs/work/plans/2026-12-26-file-structure-rework.md` (§4, §5 T-013, §8)
- Runbook: `docs/runbooks/notion-import.md`
