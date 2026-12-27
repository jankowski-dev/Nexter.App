> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Unified trade drawer, automation/delayed controls and auto dust cleanup — design

- Status: accepted, 2026-12-15.
- Owner request: unify buy and sell order drawers around one control row, one data
  panel and two synced editable amount fields; merge take-profit/stop-loss into
  an `Автоматика` toggle block; rework delayed purchase around a discount shift
  with blue token styling; adapt the same design to manual mode; remove the
  manual dust button and automatically clean up dust after sales.

## Intent

The current drawer has a control row, a single borderless amount input, a
receive card, then three collapsible blocks (`Отложенная покупка`,
`Тейк-профит`, `Стоп-лосс`). Buy/sell/manual still feel like different forms,
the owner cannot type the desired token quantity directly, and dust remains a
manual post-sale action. The new drawer should read as one trading panel:

```text
[header: token + network + action + mode toggle]
[USD source ▾] [Автоматика ◯] [Отложенная ◯]      ← buy on-chain
[automation block: Тейк-профит %, Стоп-лосс %]   ← appears when Автоматика is on
[data panel: preview / delayed / current trade]
[ USD field ][ token field ]  (buy)
[ token field ][ USD field ]  (sell)
[manual-only: wallet, date, note]                 ← manual mode
[footer: Отмена | main action button]
```

## Goals

- One shared layout and state model for buy/sell, on-chain and manual.
- Controls row: `USD source` button, `Автоматика (стоп и тейки)` switch,
  `Отложенная (купить когда курс будет)` switch. Switch state is always
  editable; no top fields are blocked by delayed mode.
- `Автоматика`: one non-collapsible block that appears when the switch is on,
  combining take-profit and stop-loss inputs using the existing field design
  (percent + chips + computed target hint). Empty/0 means inactive.
- Two borderless 40px editable fields with fixed, non-clickable currency icons:
  - Buy: left USD spent, right token quantity received.
  - Sell: left token quantity sold (prefilled with full remaining, percent
    chips), right USD received. Fields swapped compared with buy.
- Data panel above the fields shows live preview metrics (receive amount,
  market difference, minimum, gas, price impact, slippage) and a subblock:
  - buy normal: `Предварительная сделка` — Курс покупки, Токены, Инвестиции,
    Тейки и стоп (if set);
  - buy delayed: `Отложенная сделка` — Курс покупки, Сдвиг, Токены,
    Инвестиции, Тейки и стоп (if set);
  - sell: current trade data (`Текущая сделка`) plus Тейки и стоп if the trade
    has protection; existing TP/SL are ignored when closing early;
  - manual buy/sell: same preview/trade subblocks based on market price.
- Delayed buy: token field gets soft blue background and blue digits; shift
  controls beneath it (`5% 10% 20% 50%` chips + current shift percent with
  `−`/`+` buttons stepping 1 percentage point). Shift is discount-only
  0–90% below current price, default 5%.
  - `triggerPriceUsd = currentPrice × (1 − shift/100)`
  - `tokenQuantity = amountUsd / triggerPriceUsd`
  - editing tokens in delayed mode recalculates `amountUsd = tokens × triggerPriceUsd`
  - pending order stores `amountUsd`, `triggerPriceUsd` and active TP/SL %.
- Manual mode adopts the same layout/philosophy: USD source selector for the
  ledger cash asset, automation block for manual buy, two synced fields, data
  panel; wallet/date/note remain compact manual-only controls. Manual sell
  shows current trade info + TP/SL if present. `Отложенная` is hidden in
  manual mode because a pending order is not a manual ledger transaction.
- After any successful sell (on-chain swap close or manual sell) the system
  automatically writes off any remaining dust using the existing threshold
  ($0.10 and ≤ 0.1% of original lot), creates an audited system adjustment,
  closes the group, sends no notification, and the UI dust banner/button is
  removed.

## Non-goals

- No delayed sell/limit sell; pending orders remain buy-only.
- No price-based TP/SL execution changes; stored values remain percentages.
- No schema/migration or contract/API shape changes for the drawer; pending
  orders and swap quotes keep their current payloads.
- No change to bots, sandbox, or swap execution safety gates.

## Anti-goals

- Blocking or disabling fields when delayed is active.
- Losing existing execution safety: TOTP step-up, wallet recovery, cancel
  wait, submit_failed retry, dust audit trail.
- Sending closed-trade/dust notifications for automatic cleanup.
- Letting TP/SL on an existing trade alter the sell quote when closing early.
- Inconsistent values between fields and data panel.

## Current state

- `TokenTradeDrawer` renders header, mode toggle, one amount field (with
  leading currency toggle and trailing stablecoin selector), receive card,
  then delayed/TP/SL collapsible blocks.
- Buy quote/build is exact-in USD; sell is exact-in token amount.
- `createPendingOrder` takes `amountUsd`, `triggerPriceUsd`, `stopLossPct`,
  `takeProfitPct`.
- Manual mode embeds the old `ManualOrderForm` separate layout.
- Dust cleanup is a manual drawer action (`writeOffTradeGroupDust`) with an
  API route and threshold checks in `TradeGroupsService` and `LedgerService`.
- `shouldNotifyClosedGroups` currently also sends a closed-trade notification
  for writeoff transactions.

## Approaches considered

1. **Unified form model inside the existing drawer (chosen).** Extract pure
   helpers for two-field sync (`trade-fields.ts`), delayed shift
   (`trade-delayed.ts`), automation parsing and data-panel view models; keep
   the existing quote/build/execute/pending/manual/protection flows. Add a
   small auto-dust hook in the ledger after sale/swap accounting. Minimal
   duplication and one behavior for buy/sell/manual.
2. Split into separate Buy/Sell/Manual drawer components. Cleaner files but
   duplicates field sync, data panel, controls, and risks divergent behavior;
   rejected.
3. Keep one amount field and mirror the second as read-only/preview only.
   Cannot deliver the owner's "type desired token quantity / USD amount"
   workflow; rejected.

For dust cleanup: one ledger transaction per sale plus a separate automatic
adjustment transaction (append-only correction) is chosen over mutating the
sale transaction or doing client-side cleanup. Mutating the sale would blur
P&L and audit; client cleanup is unreliable and disappears when the drawer
closes.

## Design details

### Controls row and Automation block

- Row directly under the header:
  - `USD source` compact button (current stablecoin selector trigger style).
    Buy: spent stablecoin with wallet balance; sell: received stablecoin;
    manual: ledger cash asset. Opens listbox.
  - `Автоматика` switch with helper text `стоп и тейки`.
  - `Отложенная` switch with helper text `купить когда курс будет` (buy
    on-chain only; hidden in sell and manual).
- When `Автоматика` is on, one full-width block appears right below the
  controls row (not collapsible): two side-by-side fields matching current
  TP/SL field design (percent input, chips `+5/+10/+20/+50` / `−5/−10/−20/−50`,
  computed target hint). Values empty or `0` mean disabled and are omitted
  from quote/pending/manual payloads. Turning the switch off hides the block
  and ignores values. Sell hides the switch/block; existing trade protection
  is shown in `Текущая сделка` and ignored for the sell quote.

### Data panel

Placed above the two amount fields, single card:

- Normal on-chain buy: top output (`Получите {token}`, large value, market
  difference title), inset metrics grid (`Минимум`, `Газ`, `Price impact`,
  `Проскальзывание` select), and inset `Предварительная сделка` subblock with
  `Курс покупки`, `Токены`, `Инвестиции`, `Тейки`/`Стоп` when set.
- Delayed buy: `Отложенная сделка` subblock replaces preview/trade subblock
  and exchange-only metrics are replaced by delayed values:
  `Курс покупки` (trigger price), `Сдвиг` (`−N%`), `Токены`
  (`amountUsd / triggerPrice`), `Инвестиции` (`amountUsd`), plus active
  `Тейки`/`Стоп`; token field/output uses blue system styling. No slippage /
  gas / minimum quote are shown while delayed because no swap is executed now.
- Sell: `Получите {stable}` preview + metrics + `Текущая сделка` subblock
  (existing compact PL/cost/tokens/rate/realized/unrealized info) extended
  with `Тейки`/`Стоп` if the trade group has them; ignored by the sell quote.
- Manual: same layout; preview values come from market price (no quote, so
  exchange-only metrics show `—` or are omitted), `Предварительная сделка`
  for buy / `Текущая сделка` for sell; manual wallet (chain wallets), date and
  note compact controls remain under the two fields. Manual sell keeps the
  current single-group target; multi-close remains on-chain only.

### Two synced fields

- Fixed icons, no click toggle/dropdown on fields:
  - Buy: `[stable icon] USD amount` left, `[token icon] token amount` right.
  - Sell: `[token icon] token amount` left, `[stable icon] USD amount` right.
- Both editable, placeholder `999`, 40px font. Last-edited field drives the
  other via `Decimal` using effective market price (`effectiveMarketPrice`)
  for normal mode and trigger price for delayed mode. Buy sends USD `amountIn`
  (exact-in); sell sends token `amountIn` (exact-in); the other field is the
  calculated estimate and the quote updates the data panel.
- Editing token field in buy normal: `amountUsd = tokenQuantity × price` rounded
  to stable decimals; editing USD field sets token estimate. In delayed:
  price = trigger price; token edit sets `amountUsd = tokens × trigger`.
- Sell percent chips (`10/25/50/100%`, under token field) fill token amount
  from remaining; multi-close keeps token field disabled at full remaining.
- Buy delayed shift controls under token field: chips `5% 10% 20% 50%` set
  shift; right side shows current `−N%` and `−`/`+` buttons stepping 1 pp;
  clamp 0–90; default 5%. Onchain token field gets soft blue background and
  blue text while delayed is active.
- Disabled only during execution/step-up/manual save; delayed never disables
  USD/token fields (only changes calculation and color).

### Manual mode

- Header mode toggle unchanged; manual body uses the same controls row (USD
  source = ledger cash asset; Автоматика switch for buy), Automation block,
  data panel, and two synced fields with the same design and validation.
- Manual-only controls below fields: wallet account selector (chain wallets),
  date, note. Save button remains wide footer action.
- Manual transaction payload uses the two field values (buy: token amount +
  quote USD; sell: token amount + proceeds USD) with active automation
  percentages for buy; delayed switch hidden.

### Automatic dust write-off

- Centralize dust policy (`maxUsd = 0.10`, `maxRatio = 0.001` of original lot)
  used by existing manual writeoff route and new automatic cleanup.
- After a successful sell/swap accounting transaction, for each affected trade
  group still `open`/`partial`, evaluate the remaining position. If it is dust
  (value/remaining cost within policy and remaining/original ratio ≤ 0.001),
  create an audited system write-off adjustment transaction (`source: system`,
  idempotency key `auto-dust:{groupId}`, reason `Автоматическое списание пыли: ...`)
  using the existing writeoff ledger logic (zero proceeds, realizes residual
  cost as loss, closes group).
- Automatic cleanup runs best-effort after the sale/swap transaction commits;
  failures are logged and do not roll back the sale. No notification is sent
  for writeoff/auto-dust transactions (`shouldNotifyClosedGroups` excludes
  writeoff).
- Remove the dust banner/button and `writeOffTradeGroupDust` client usage from
  the drawer; the existing backend route may remain for compatibility/tests.

## Testing

- Unit: two-field sync helpers (normal/delayed buy & sell, Decimal rounding,
  missing price), delayed shift helper (chips, ±1 pp, clamp, trigger/token/USD
  math), automation active-value parsing, data-panel view helpers.
- API e2e: manual sell leaving dust -> automatic audited writeoff transaction
  and closed group, no notification; swap close leaving dust -> same; above
  threshold remains open; existing dust route tests continue.
- Playwright: update `swap.spec.ts`, `phase5.spec.ts`, `manual-flows.spec.ts`
  for controls row, automation non-collapsible block, data panel above fields,
  two editable fields (buy/sell), delayed blue state + shift chips/± and
  delayed data subblock, manual mode new layout, absence of dust button and
  1440×900 fit.
- `format:check`, `lint`, `typecheck`, web/API tests, build green.

## Calls to confirm

- Sell modal has no `Автоматика` edit toggle; existing TP/SL are shown in
  `Текущая сделка` and ignored when selling early.
- `Отложенная` is hidden in manual mode (pending orders are not manual ledger
  entries).
- Delayed shift is discount-only 0–90%, default 5%; chips set magnitude,
  `−`/`+` decrease/increase magnitude by 1 pp.
- Editing the calculated field uses current effective market price (or trigger
  price in delayed mode) and the backend remains exact-in.
- Automatic dust cleanup applies after manual sells and on-chain swap closes,
  with existing $0.10 / 0.1% threshold, separate audited system transaction,
  no notification.
