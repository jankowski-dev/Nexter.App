> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Unified Trade Drawer and Auto Dust Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify the buy/sell/manual order drawer around one controls row (`USD source`, `Автоматика`, `Отложенная`), one data panel and two synced editable amount fields; add discount-shift delayed buy with blue token styling; remove manual dust UI and auto-write off dust after sales.

**Architecture:** Keep `TokenTradeDrawer`'s existing swap quote/build/execute, pending-order and manual-ledger flows. Extract pure Decimal field-sync and delayed-shift helpers (`trade-fields.ts`), rebuild the render layer around shared presentational components (`trade-drawer-ui.tsx`, generalized selector), adapt `ManualOrderForm` to accept controlled amounts, and add a best-effort automatic dust cleanup in `LedgerService` after sale/swap accounting with notifications suppressed for writeoffs.

**Tech Stack:** React 19, TypeScript strict, Tailwind, TanStack Query, decimal.js, Vitest, NestJS/Drizzle API e2e, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-15-unified-trade-drawer-design.md`

## Global Constraints

- UI copy is Russian; identifiers/comments English.
- Money/token math is decimal strings (`Decimal`/Postgres `numeric`), never JS floats.
- No schema migrations, no new API contracts, no weakening of swap execution gates (TOTP, kill switch, allowlist, recovery).
- Ledger stays append-only; auto dust cleanup is a separate audited adjustment transaction with source `system` and no notification.
- Manual mode keeps its manual ledger behavior; on-chain execution stays exact-in (buy: USD amountIn; sell: token amountIn).
- Do not use `any` in the frontend API layer.
- `format:check`, `lint`, `typecheck`, `test`, `build` green; no production deploy without explicit owner approval.

## Review Focus

- Editing either amount field updates the other without feedback loops; missing/zero price clears or disables safely and never sends empty/NaN amounts.
- Delayed mode: fields stay editable; shift clamps 0–90%; changing shift/chips/±1 recalculates tokens from USD (or USD from tokens when tokens edited last); pending order payload uses derived `amountUsd` and `triggerPriceUsd`, never a stale hidden value.
- Automation: empty/0 TP or SL is inactive; sell quotes never send protection fields; single-sell data panel shows existing TP/SL plus trade info; multi-close disables fields/protection appropriately.
- Manual mode uses controlled two-field values for validation/payload, keeps wallet/date/note working, and does not show delayed purchase.
- Auto dust cleanup: applies only to affected open/partial groups after successful sell/swap, respects $0.10 + 0.1% thresholds, never sends notifications, does not roll back sale on cleanup failure, and is idempotent.

---

### Task 1: Trade field sync and delayed shift helpers

**Files:**

- Create: `apps/web/src/features/trade/trade-fields.ts`
- Create: `apps/web/src/features/trade/trade-fields.test.ts`
- Rewrite: `apps/web/src/features/trade/trade-delayed.ts` + `trade-delayed.test.ts` (or remove old draft helpers once unused)

**Interfaces:**

- `export const DELAYED_SHIFT_MIN = 0; export const DELAYED_SHIFT_MAX = 90; export const DELAYED_SHIFT_DEFAULT = 5;`
- `export function clampDelayedShift(value: number): number` — finite integer clamped 0..90.
- `export function delayedTriggerPrice(currentPrice: string | null | undefined, shiftPct: number): string | null` — `currentPrice × (1 − shift/100)` using `Decimal`, 12-decimal normalized string; null if price missing/non-positive.
- `export function syncBuyFromUsd(amountUsd: string, price: string | null | undefined, stableDecimals = 6): { amountUsd: string; tokenAmount: string }` — valid USD passes trimmed, token estimate `amountUsd / price` 8-decimal normalized; missing price → tokenAmount `''`.
- `export function syncBuyFromToken(tokenAmount: string, price: string | null | undefined, stableDecimals = 6): { amountUsd: string; tokenAmount: string }` — token passes trimmed, USD `tokens × price` rounded down to stableDecimals normalized; missing price → amountUsd `''`.
- `export function syncSellFromToken(tokenAmount: string, price: string | null | undefined): { tokenAmount: string; usdAmount: string }` — USD `tokens × price` normalized 6 decimals; missing price → usdAmount `''`.
- `export function syncSellFromUsd(usdAmount: string, price: string | null | undefined): { tokenAmount: string; usdAmount: string }` — tokens `usd / price` normalized 8 decimals; missing price → tokenAmount `''`.
- All invalid/zero primary input returns empty dependent value (`''`).

- [ ] **Step 1: Write failing tests** covering:
  - buy 100 USD @ 2 → 50 tokens; 2.5 tokens @ 4 → 10 USD; missing/zero price → empty dependent.
  - sell 50 tokens @ 2 → 100 USD; 100 USD @ 2 → 50 tokens; divide-by-zero missing price.
  - delayed shift: price 100 shift 5 → 95, shift 10 → 90, shift 0 → 100, shift 95 clamp 90, shift -5 clamp 0, malformed price null.
- [ ] **Step 2: Run tests and observe failure**: `cd apps/web && ./node_modules/.bin/vitest run src/features/trade/trade-fields.test.ts` (missing module).
- [ ] **Step 3: Implement `trade-fields.ts`** using `Decimal`, existing `isPositivePrice`, `normalizeDecimalInput`; update `trade-delayed.ts`/tests to expose only shift helpers if kept.
- [ ] **Step 4: Run tests pass**; remove obsolete `editDelayed*`/`validateDelayedOrder` references if unused.
- [ ] **Step 5: Commit** `feat: add trade field sync and delayed shift helpers`.

---

### Task 2: Automatic dust cleanup after sales (API)

**Files:**

- Modify: `apps/api/src/modules/accounting/ledger.service.ts`
- Modify: `apps/api/test/accounting.e2e.spec.ts`
- Maybe extract: `apps/api/src/modules/accounting/dust-policy.ts` + unit test

**Interfaces:**

- Reuse/extract `DUST_WRITE_OFF_MAX_USD = 0.10` and `DUST_WRITE_OFF_MAX_RATIO = 0.001`; helper `isDustPosition({ total, remaining, remainingCost })` (Decimal) requires `remaining > 0`, `total > 0`, `remainingCost <= 0.10`, `remaining / total <= 0.001`.
- In `LedgerService` after a successful `createManual` for `input.type === 'sell' || input.type === 'swap'` (and `replayed === false`): find trade groups whose lots were consumed by `transaction.id` (`lotConsumptions` joined `lots`, distinct groupId), and for each group still `open`/`partial`, if dust:
  - resolve wallet account from first lot's acquisition posting (same query as `TradeGroupsService.writeOffDust`),
  - create a system writeoff adjustment via `this.createManual(userId, { type: 'writeoff', accountId, assetId: group.assetId, tradeGroupId: group.id, reason: 'Автоматическое списание пыли: ...' }, meta, `auto-dust:${group.id}`, { source: 'system', sourceId: `dust:${group.id}` })`,
  - catch/log failures without affecting the sale.
- `closedGroupIds` for notifications must exclude `writeoff` (`sell`/`swap` only), so manual and automatic writeoffs emit no closed-trade notification.
- Do not run auto cleanup recursively for `writeoff`.

- [ ] **Step 1: Write failing e2e tests** in `accounting.e2e.spec.ts`:
  - manual sell leaving dust (`remainingCost <= 0.10`, ratio <= 0.001) → response succeeds, immediately group is `closed`, remaining 0, an `adjustment` transaction with source `system` and notes containing `Списание пыли`, and no closed-trade notification row created for dust (count before/after or query matching group/title).
  - above-threshold partial sell → group stays `partial`, no adjustment transaction created.
  - swap close leaving dust (use existing swap accounting test setup helper/pattern) → auto writeoff/closed group/no notification.
- [ ] **Step 2: Run targeted API e2e to see failures** (requires `NEXTER_TEST_DB=1` etc; use existing accounting e2e command pattern).
- [ ] **Step 3: Implement dust policy + auto cleanup in `LedgerService`**, suppress writeoff notifications.
- [ ] **Step 4: Run targeted API e2e passes** and existing dust route tests.
- [ ] **Step 5: Commit** `feat: write off dust automatically after sales`.

---

### Task 3: Unified UI primitives

**Files:**

- Modify: `apps/web/src/features/trade/stablecoin-select.tsx` (+ test)
- Modify: `apps/web/src/features/trade/trade-drawer-ui.tsx` (+ test)
- Modify: `apps/web/src/features/trade/trade-drawer-ui.test.tsx`

**Interfaces:**

- Generalize selector to accept options with `{ symbol, name, logoUrl?: string|null, balance?: string|null }` (keep `StablecoinSelect` export or rename with thin compatibility wrapper) and render compact trigger `data-testid="trade-source-select"`; selected label/icon/balance; listbox options.
- `TradeAutomationBlock({ takeProfitPct, stopLossPct, onTakeProfitChange, onStopLossChange, takeProfitHint, stopLossHint, takeProfitError, stopLossError, disabled })`: single rounded block (no switch, no collapse) with two side-by-side protection fields using existing field styling/chips (`+5/+10/+20/+50`, `−5/−10/−20/−50`), inputs `aria-label="Тейк-профит"` / `"Стоп-лосс"`, testIds `trade-take-profit-input` / `trade-stop-loss-input`; visible only when parent renders it.
- `TradeShiftControls({ shiftPct, onChange, disabled })`: chips `5% 10% 20% 50%`, current label `−{N}%`, buttons `aria-label="Уменьшить сдвиг на 1%"`/`"Увеличить сдвиг на 1%"`; clamped via `clampDelayedShift`.
- `TradeDataPanel({ outputLabel, outputValue, difference, metrics?: { minimum, gasUsd, priceImpactBps, slippageBps, slippageOptions, onSlippageChange, slippageDisabled } | null, subblockTitle, subblockRows: Array<{label,value,tone?}>, subblockExtra?, previewError?, previewFetching?, onRetryPreview?, delayed? })`: single card `data-testid="trade-data-panel"`; renders output header/difference, metrics grid when provided (if `metrics` null, no exchange-only grid), subblock title + label/value grid (optional extra), preview error row; `delayed` applies slow blue tint to output? (token field handles blue; panel can remain neutral or blue-accent).
- `TradeAmountField` style remains `BorderlessAmountField`; add `highlight?: boolean` prop applying soft blue background (`bg-sky-50/70`) and blue text (`text-sky-700`) for delayed token field; allow `inputClassName`.

- [ ] **Step 1: Write failing tests** for selector options/balance, automation block fields/chips/labels, shift controls buttons/chips and clamp behavior, data panel metrics vs delayed variant and subblock rows.
- [ ] **Step 2: Run tests fail** (`vitest run ...`).
- [ ] **Step 3: Implement components**, keep old APIs/tests compiling until Task 5 removes old usage; remove old `TradeReceiveCard`/`TradeCollapsibleBlock`/`TradeProtectionBlock` only after migration.
- [ ] **Step 4: Run tests pass**.
- [ ] **Step 5: Commit** `feat: add unified trade controls and data panel UI`.

---

### Task 4: Manual form adapter

**Files:**

- Modify: `apps/web/src/features/trade/manual-order-form.tsx`
- Test: `apps/web/src/features/trade/manual-order-form.test.tsx` (new, presentational/helper tests)

**Interfaces:**

- Refactor `ManualOrderForm` props:
  - Controlled input values from parent: `tokenAmount: string`, `quoteAmount: string`, `quoteAssetId: string`, `quoteAssetSymbol?: string`;
  - keeps internal wallet selector, date picker, note, mutation/idempotency/validation/onPendingChange/onSaved/onClose; removes internal amount/quoteAmount/quoteAsset selects and summary card.
  - props `side`, `token`, `trade`, `marketPriceUsd`, `stopLossPct`, `takeProfitPct`, `onQuoteAmountChange` can be removed if parent handles; validation uses `tokenAmount`/`quoteAmount`; payload builds exactly as before.
- Export a small validation helper (e.g. `buildManualTransactionRequest`) or test presentational form render with props; ensure blank/invalid values validation.

- [ ] **Step 1: Write failing tests** for manual request building/validation with controlled amounts (buy/sell), wallet select/date/note still rendered.
- [ ] **Step 2: Run tests fail**.
- [ ] **Step 3: Implement refactor**; keep `id="manual-order-form"` and existing labels (`Количество {symbol}`, `Сумма получения`, `Сумма оплаты` only if still present? New design has no fields inside form; keep wallet/date/note labels and form id; tests updated task 7).
- [ ] **Step 4: Run tests pass**.
- [ ] **Step 5: Commit** `refactor: adapt manual order form to unified fields`.

---

### Task 5: Unified on-chain buy/sell drawer layout

**Files:**

- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`

**Interfaces/behavior:**

- State: replace single `amount`/`inputUnit` with `{ buyInput: { amountUsd, tokenAmount, lastEdited: 'usd'|'token' }, sellInput: { tokenAmount, usdAmount, lastEdited: 'token'|'usd' } }` or separate states driven by `syncBuyFromUsd/Token` and `syncSellFromToken/Usd`.
- Controls row under header: generalized selector for spent/received stablecoin; `Автоматика` switch; `Отложенная` switch. Sell shows selector only; buy shows all three. Selected USD source from `quoteSymbol`; manual cash asset selector in Task 7.
- Automation state: `automationEnabled`, `takeProfitPct`, `stopLossPct`; toggle off hides `TradeAutomationBlock`; parse active pcts with empty/0 inactive (`parseProtectionPct` handles 0). Pass active pcts to buy preview/build and pending; sell quote never includes stop/take. Sell data panel shows existing group TP/SL.
- Layout order: header → controls row → automation block (if enabled) → `TradeDataPanel` → two amount fields → optional sell chips/errors → footer. Remove delayed/TP/SL old collapsible blocks, old stable selector from amount row, old `TradeSummary`/receive card usage; keep header/mode toggle/footer status button/step-up/recovery/cancel logic.
- Two fields: buy left USD (stable token icon, fixed), right token (asset icon, fixed); sell left token (prefilled full remaining exact normalized on open/single sell; disabled multi-close), right USD; both editable except executing/multi-close; sell percent chips under token field; sell fields sync; buy quote uses USD `amountIn`; editing token computes USD via market price; preview/execute use derived `quoteAmount`.
- Data panel:
  - buy normal: metrics (min/gas/price impact/slippage) + `Предварительная сделка` rows: Курс покупки (market/quote price), Токены (estimated from quote/out), Инвестиции (USD), Тейки/Стоп if active.
  - sell: metrics + `Текущая сделка` rows: PL по продаже, Инвестиции, Токены, Курс, realized/unrealized + existing group TP/SL rows (shown if set); quote request omits protection.
  - remove dust banner/button and `writeOffTradeGroupDust` usage/import.
- Keep `canWriteOffDust`/dust helpers only if used elsewhere; remove unused imports.

- [ ] **Step 1: Record baseline typecheck; implement state/helpers migration and UI layout** in `token-trade-drawer.tsx`.
- [ ] **Step 2: Run typecheck/lint/vitest**; fix compile/unused errors; `format` changed files.
- [ ] **Step 3: Commit** `feat: unify buy and sell trade drawer layout`.

---

### Task 6: Delayed purchase shift mode

**Files:**

- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`

**Interfaces/behavior:**

- Delayed state: `delayed` switch, `delayedShiftPct` default 5 (clamped 0..90); trigger price = `delayedTriggerPrice(effectiveMarketPrice, shiftPct)`; no manual trigger input anymore.
- When delayed on: top fields stay enabled; token field gets blue highlight (`highlight` prop), token output computed at trigger price; editing USD/token syncs via `syncBuyFromUsd/FromToken` with trigger price (track `delayedLastEdited`); editing shift/chips/±1 recalculates token amount from USD (or USD from token if token was last edited). Show `TradeShiftControls` directly under token field.
- Data panel in delayed mode: no exchange metrics; `Отложенная сделка` rows: Курс покупки = trigger price, Сдвиг = `−N%`, Токены = derived tokenAmount, Инвестиции = derived amountUsd; include active Тейки/Стоп if automation enabled.
- Footer delayed action enabled only when amountUsd/token positive and trigger price positive (and automation valid); `createPendingMutation` sends derived `amountUsd`, `triggerPriceUsd`, active `stopLossPct`/`takeProfitPct`; on success closes; error shown compactly.
- Switching manual hides delayed (existing reset) and switching back onchain restores fields.

- [ ] **Step 1: Implement delayed state/wiring + controls/data rows**; remove old three-field delayed UI.
- [ ] **Step 2: Run typecheck/vitest/build**; fix.
- [ ] **Step 3: Commit** `feat: add delayed purchase shift mode`.

---

### Task 7: Manual mode on unified layout

**Files:**

- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`
- Modify: `apps/web/src/features/trade/manual-order-form.tsx` if needed

**Interfaces/behavior:**

- On manual channel: show same controls row (`USD source` = ledger cash asset from `fetchAssets` cashAssets on chain, `Автоматика` for buy; no `Отложенная`), automation block, data panel, two synced fields using effective market price; below fields show `ManualOrderForm` wallet/date/note controls; footer save button unchanged.
- Data panel manual buy: no exchange metrics or dashes; `Предварительная сделка` rows Курс покупки (market price), Токены, Инвестиции, Тейки/Стоп if active. Manual sell: `Текущая сделка` rows (PL estimate, Инвестиции, Токены, Курс, TP/SL) using trade info; fields swapped and token prefilled remaining when trade loaded; percent chips work.
- Quote asset selector options from cash assets (`symbol`, `name`, `logoUrl`), selected `quoteAssetId` default USDT/USDC/first; wallet/date/note stay in ManualOrderForm; manual payload uses controlled `tokenAmount`/`quoteAmount` plus active automation pcts for buy; manual sell no protection mutation.
- Remove old hidden onchain/manual tab-like wrappers if no longer needed; ensure switching modes preserves/clears fields sensibly (buy/sell inputs preserved; delayed resets off entering manual).

- [ ] **Step 1: Implement manual integration/data panel**; ensure assets/accounts queries only needed.
- [ ] **Step 2: Run typecheck/vitest**.
- [ ] **Step 3: Commit** `feat: apply unified trade layout to manual mode`.

---

### Task 8: Playwright updates, visual check and full verification

**Files:**

- Modify: `apps/e2e/tests/swap.spec.ts`, `phase5.spec.ts`, `manual-flows.spec.ts`

- [ ] **Step 1: Update selectors/flows** for new controls row (`trade-source-select`, switches `Включить Автоматика` / `Включить Отложенная`), automation block inputs `trade-take-profit-input`/`trade-stop-loss-input`, two fields (`trade-usd-input`/`trade-token-input` or aria-labels), data panel (`trade-data-panel`, `Предварительная сделка`/`Отложенная сделка`/`Текущая сделка`), removed dust button/banner, manual mode new fields (`Количество BASED`/`Сумма...` labels preserved), drawer fit at 1440×900, sell field swap/prefill/chips, delayed blue class/background check + shift chips/±/data rows, automation showing/hiding and empty/0 inactive, manual same layout and delayed hidden, sell ignores TP/SL/quote request.
- [ ] **Step 2: Build web & run targeted Playwright** swap/phase5/manual-flows; fix actual UI issues.
- [ ] **Step 3: Visual check screenshot** at 1440×900 buy/delayed/sell/manual.
- [ ] **Step 4: Full checks** `format:check`, `lint`, `typecheck`, `web test`, `build`, targeted API e2e + Playwright 3/3.
- [ ] **Step 5: Commit E2E/tests**.

## Execution notes

- Do not push/deploy until explicit owner approval.
- Update `AGENTS.md`, `docs/decisions.md`, spec/plan in a separate docs commit after deploy.
- If any existing test outside listed files breaks due to intentional UI change, update only that intentional selector/expectation and note it.
