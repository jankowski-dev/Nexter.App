# Security review — T-011 `swap.service.ts` → подмодули

- **Task:** T-011
- **Reviewer:** platform-security (on-call)
- **Executor:** backend-engineer (`ses_d4cd3b8c6ffeTN590NRV8Lxrox`)
- **Date:** 2026-12-26
- **Scope:** `apps/api/src/modules/swap/swap.service.ts` (фасад, 174 строки) + `apps/api/src/modules/swap/swap-service/*` (17 файлов, 43–550 строк); механический рефакторинг swap-сервиса.
- **Verdict:** **PASS**
- **Findings:** нет (Critical/High/Medium/Low — 0)

## Что проверено

### 1. Публичный API, DI и границы diff

- `swap.service.ts`: сохранены `@Injectable()`, `export class SwapService`, конструктор из **11** параметров с `@Inject(DB) db: Database` и прежними типами (KyberSwapClient, EvmRpcService, AuditService, AccountsService, AssetsService, PricingService, TradeIntentService, SettingsService, WatchedAddressesService, SwapTrackingService).
- Все **13** публичных методов и их сигнатуры/возвращаемые типы совпадают с `HEAD` 1:1: `config`, `balances`, `preview`, `quote`, `build`, `ready`, `signing`, `cancelSigning`, `submit`, `cancel`, `list`, `resolve`, `get`.
- `swap.module.ts` и `swap.controller.ts` не изменялись (mtime 2026-12-05, в `git status` по модулю только `M swap.service.ts` + `?? swap-service/`).
- Соседние чувствительные файлы не затронуты: `approval.service.ts` (Dec 03), `swap-tracking.service.ts` (Dec 06, зона T-012), `swap-reconciler.service.ts`, `swap-accounting-repair.service.ts` (Dec 05); также без изменений `swap-allowlists.ts`, `kyber-calldata.ts`, `swap-step-up.ts`, `token-registry.ts`, `gas-limit.ts`, `swap-provider-cooldown.ts`, `kyber-swap.client.ts`, `evm-rpc.service.ts`.
- DI-проводка подмодулей в фасаде проверена по аргументам: порядок и состав зависимостей каждого конструктора соответствуют объявлениям; общие stateful-объекты — один экземпляр на сервис:
  - `providerGuard` (`SwapProviderGuard`) — один экземпляр, передан в preview/quote/build (как прежний `providerCooldown`),
  - `routeCache` (`SwapRouteCache`) — один экземпляр, передан в preview/quote (как прежние `routeCache`/`routeInFlight`),
  - `orderAccess`, `closeGroups`, `marketImpact`, `buildFailures`, `logger` (`Logger('SwapService')`) — по одному экземпляру.
- Циклов импортов нет: подмодули не импортируют фасад и не зависят от `swap.service.ts`; импорты только существующие (`@nestjs/common`, `drizzle-orm`, `@nexter/contracts`, `@nexter/db`, `*.shared`, внутренние файлы модуля swap, публичные сервисы accounting/reconciliation/settings/auth-типы). Новых внешних зависимостей, `fetch`/`process.env`/`eval`/`Function`/`any`/`console`/`TODO` в новых файлах нет.

### 2. Механическая эквивалентность переноса (независимая проверка)

Собственным скриптом (TypeScript AST, вне репозитория) тела всех перенесённых методов и helper-функций сравнены с `git show HEAD:apps/api/src/modules/swap/swap.service.ts` после нормализации только переименований делегатов (`assertEnabled` → `assertSwapEnabled`, `limits` → `swapLimits`, `this.requireOrder` → `this.orderAccess.requireOrder` и т.п.):

- **45/45** единиц (38 методов + 7 helper-функций) — MATCH, `FAILURES: 0`: `market-impact`, `fundedWalletForSwap`, `overview`, `route-cache`, `preview`, `quote`, `build`, `ready`, `signing`, `cancelSigning`, `submit`, `cancel`, `list`, `get`, `resolve`, `close-groups` (3 метода), `order-access` (5), `build-failures`, `provider-guard` (4), `validate` (2), `access` (3), `checks`, `shared` (7 helper + `swapLimits`).
- Дополнительно сравнены все строковые/шаблонные литералы по каждому методу: **45/45** без расхождений (коды ошибок, тексты сообщений, SQL/статусы/аудит-поля — дословно прежние).

### 3. Security-инварианты swap (подтверждены дословным совпадением и построчным чтением)

- **Fail-closed gates (`access.ts`):** `!SWAP_ENABLED || SWAP_KILL_SWITCH` → `SWAP_DISABLED`; `executionEnabledForChain(chain)` → `SWAP_EXECUTION_DISABLED`; `SWAP_WALLET_ALLOWLIST` (`parseAddressList`, нормализация адреса, `required`-семантика для build/ready/signing, пустой allowlist = отказ при `required`).
- **Step-up TOTP:** `assertStepUp(auth, order)` вызывается в `build` (после проверки статуса/close-group), `ready` и `signing` в прежнем порядке; в `submit`/`cancel`/`cancelSigning`/`resolve` — как раньше (recovery-путь `submit` доступен без kill switch-гейта, комментарий сохранён).
- **Calldata/allowlist:** `build` и `ready` дословно сохраняют проверки selector, hex/длины calldata (`MAX_CALLDATA_LENGTH=200_000`), router/executor allowlist, `validateKyberSwapBuild` (tokens, amountIn, minOut, transactionValue, recipient, deadline, permit/partial-fill/executor/receivers/fees), `decodeKyberSwapCalldata`, fail-closed `fail()` и запись ошибок; `signing` использует `assertSwapCalldataAllowlisted` (calldata → selector → decode → executor → token registry); `resolve` — `routerAllowlist` и `matchTokenFlow`.
- **Симуляция/газ:** `rpc.simulate` и fail-closed при `!success`; `bufferedGasLimit`/`largestGasEstimate`; `assertSwapGasBalance` (BigInt gasPrice*gasLimit + native amountIn, отказ при `SWAP_INSUFFICIENT_GAS_BALANCE`), порядок проверок и сообщения не изменены.
- **minOut / price impact / deadline / quote TTL:** `swapLimits` (runtime min с env), `toBaseUnits` (лимит `< 10^18`, decimals), расчёт `minOut`, `fractionToPriceImpactBps`/`usdToPriceImpactBps`/`quoteImpactBps`, `marketPriceImpactBps` (fallback на рыночную оценку), проверки `SWAP_PRICE_IMPACT_TOO_HIGH`, `SWAP_GAS_TOO_HIGH`, `SWAP_GAS_MISSING`, `SWAP_DEADLINE_PASSED`, `SWAP_STATE_INVALID` при истечении quote — без изменений.
- **Approval-логика:** `approval.service.ts` не тронут; ветки `APPROVAL_REQUIRED` в `build.ts`/`ready.ts` сохранены раздельно и дословно (build выставляет статус/пропускает симуляцию, ready проверяет allowance → `SWAP_APPROVAL_REQUIRED`, затем симуляцию/balance/gas).
- **Статусы и переходы:** условные `UPDATE ... WHERE status=... AND deadline/quoteExpiresAt...` в build/ready/signing/submit/cancel/close-groups сохранены; `SUBMITTED` принимает `EXPIRED`/`CANCELLED` с построенным calldata как раньше; `resolve` (reject/manual/confirm) сохраняет advisory lock `accounting:<userId>`, `accountingTransactionId IS NULL`, `ACTION_REQUIRED`-гейт, аудит `strict: true`.
- **Close groups:** `SWAP_CLOSE_GROUP_BUSY` не обходится, `validateCloseGroups`/`assertCloseGroupsUnchanged`/`cancelUnsignedCloseOrders` и условия активных ордеров/остатков — дословно.
- **Кэш/in-flight/cooldown:** TTL 10s/лимит 100 записей, деление in-flight promise, `takeCachedRoute` (удаление ключа), `previewCache` — как в `HEAD`; общий экземпляр на сервис сохранён (см. §1).
- **Аудит/логи:** все `audit.log(..., { strict: true })` в quote/build/ready/signing/cancelSigning/submit/cancel/expire/build-failed/close-groups/resolve сохранены; `logger` контекст `SwapService`, логи не содержат секретов/ключей (только id ордера, bounded error code, адреса calldata/recipient — прежнее поведение).
- **Секреты/миграции/production:** новых секретов, ключей, URL, env-чтения, SQL-схемы/миграций, DDL, production-операций нет; `packages/**`, `apps/web/**` T-011 не затрагивает (в рабочем дереве есть несвязанные изменения baseline/параллельных задач — вне зоны T-011).

## Фактические проверки

| Команда / проверка                                                                                                                | Результат                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `node C:/.../Temp/opencode/t011-review/compare.js` (AST-сравнение тел методов/функций с `git show HEAD:...swap.service.ts`)       | PASS — 45/45 MATCH, `FAILURES: 0`                                                                                  |
| `node C:/.../Temp/opencode/t011-review/strings.js` (сравнение строковых/шаблонных литералов)                                      | PASS — 45/45, mismatches 0                                                                                         |
| `cd apps/api && ./node_modules/.bin/vitest run src/modules/swap --reporter=dot`                                                   | PASS — `Test Files 9 passed (9)`, `Tests 53 passed (53)` (50.78s)                                                  |
| `npx pnpm@10.20.0 --filter @nexter/api typecheck`                                                                                 | PASS — `tsc -p tsconfig.json --noEmit && tsc -p tsconfig.test.json --noEmit`, 0 ошибок                             |
| `./node_modules/.bin/eslint apps/api/src/modules/swap/swap.service.ts apps/api/src/modules/swap/swap-service/*.ts`                | PASS — 0 ошибок/предупреждений                                                                                     |
| `./node_modules/.bin/prettier --check <те же файлы>`                                                                              | PASS — `All matched files use Prettier code style!`                                                                |
| `git diff --numstat -- apps/api/src/modules/swap/` / `git status --porcelain --untracked-files=all -- apps/api/src/modules/swap/` | `swap.service.ts` 109+/2867− (174 строки), 17 untracked файлов `swap-service/`; других изменений в модуле swap нет |
| Проверка сигнатур фасада скриптом (AST)                                                                                           | 13/13 public methods MATCH; constructor 11/11 параметров MATCH (включая `@Inject(DB)`)                             |
| Grep на запрещённые/подозрительные паттерны в `swap-service/**`                                                                   | `NO_SUSPICIOUS_PATTERNS`                                                                                           |

## Остаточные замечания / риски (не блокируют)

- **Рабочее дерево не закоммичено** (по указанию Lead; baseline T-001/T-002 и параллельные T-008/T-013/T-014 в том же дереве): diff T-011 изолирован в `swap.service.ts` + `swap-service/**`; при коммите/merge важно не захватить чужие untracked-файлы и не потерять новые файлы `swap-service/`.
- **DB-backed e2e** (`swap.e2e.spec.ts`, `swap-reconciler.e2e.spec.ts`, 205 skipped без `NEXTER_TEST_DB=1`) в ревью не перезапускались; исполнитель прогонял полный API-набор (66 passed/26 skipped). До merge/релиза рекомендуется штатный прогон с тестовой БД (CI/DoD) — это обычный environmental residual, не изменение кода T-011.
- **`docs:check`**: `docs/INDEX.generated.md` не перегенерирован после новых handoff (включая этот отчёт) — хвост Lead/docs-curator (`pnpm docs:index`), на код/безопасность не влияет.
- **T-023** (baseline `max-lines` после T-007/T-011) остаётся в `backlog`; новых предупреждений `max-lines` нет (все файлы ≤ 550 строк, eslint pass).
