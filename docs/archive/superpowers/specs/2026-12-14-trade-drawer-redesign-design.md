> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trade drawer redesign — design

- Status: accepted, 2026-12-14.
- Owner request: rework the open/close order modal (`TokenTradeDrawer`) around a
  compact token header, a borderless large amount input, one receive-summary
  card, three full-width collapsible toggle blocks, and a single wide action
  button that carries all exchange statuses.

## Intent

The current drawer grew organically: title/description in the modal header,
mode tabs (`Ончейн` / `Вручную`), a labelled three-column amount row with a
network icon, separate receive and metrics cards, a protection card with
checkbox plus delayed inputs, a channel-aware manual form, and a stack of
inline status cards above/around the footer button. The owner wants a cleaner,
trading-first layout that fits one screen at 1440×900 and keeps only the
controls that matter at the moment.

## Goals

- New header shared by creation and closing modals: token logo with active
  network badge, token name/symbol, network, divider, `Создание ордера` /
  `Закрытие ордера` (or `Закрытие N ордеров`).
- Header right side holds a single icon button instead of the close button:
  it switches on-chain ↔ manual mode and shows the target mode icon
  (manual icon while on-chain is active, on-chain icon while manual is
  active). Default channel is always `onchain`; no auto-fallback to manual.
- Borderless large amount input under the header (`999` light-gray
  placeholder, large numeric font, note-editor-like field).
  - Buy default is stablecoin amount; clicking the leading token icon toggles
    between spending stablecoin and entering the desired purchased-token
    quantity (no dropdown), and clicking again returns to the stablecoin.
  - Sell/close stays token-quantity input; the leading token icon is static.
  - Right-side stablecoin selector is a compact button with the stablecoin
    icon and wallet balance; clicking opens the list of available stablecoins
    (USDC/USDT on the active chain) and changes the spent/received stablecoin.
  - No network icon in the input row (it lives in the header logo badge).
- One receive-summary card containing the receive amount, market difference,
  gas, minimum received, price impact and slippage selector. Sell mode also
  shows sale PL/cost basis and trade context inside the card; the separate
  `Текущая сделка` card is no longer rendered as a standalone block.
- Three full-width collapsible blocks, each with a switch toggle:
  1. `Отложенная покупка` — buy only; enabling disables/dims the top amount
     row and expands a same-style borderless primary amount field plus
     trigger-price field, current rate/difference and expected quantity.
  2. `Тейк-профит` — percent input with quick chips, computed target price and
     potential result.
  3. `Стоп-лосс` — same as take-profit with loss direction.
- All exchange progress states move to the wide footer action button with a
  spinner and a 1–3 word label; the button is disabled while work is in
  progress, while `Отмена` stays enabled. The stacked inline status cards are
  removed; only compact error/help text remains when needed.

## Non-goals

- No API, contract, schema or migration changes.
- No delayed/limit sell orders; pending orders stay buy-only.
- No price-based take-profit/stop-loss execution; stored values stay
  percentages with a computed target price displayed in the UI.
- No new stablecoin accounts or Finance-account integration; available
  stablecoins remain the on-chain USDC/USDT balances from `swap-balances`.
- No redesign of the manual order form fields.

## Anti-goals

- Keeping the old `Ончейн` / `Вручную` tabs or the close `✕` button.
- Losing existing safety flows: TOTP step-up, wallet recovery/cancel wait,
  `submit_failed` retry, dust write-off, allowance/allowlist warnings.
- Turning the three blocks into always-expanded forms that push the primary
  button off-screen.

## Current state

- `TokenTradeDrawer` is a single ~2250-line component with all state, queries,
  execution flow, previews, delayed purchase creation, manual form host and
  protection editor.
- Header is rendered by `Drawer` with a title/icon/description and the default
  close `✕`; `TradeChannelTabs` switches `channel`.
- Amount row has labels, bordered `Input`, `StablecoinSelect` and a network
  icon tile. Receive and metric cards are separate.
- Buy protection + delayed fields sit in one bordered card above the tabs.
- Inline status cards render wallet/allowlist/preview errors and all execution
  phases (`signing`, `approval`, `waiting_network`, etc.).
- `TokenTradeDrawer` is opened from `trading-overview.tsx` (buy and sell/multi
  close) and `watchlist-page.tsx` (buy). Sell only opens for active groups;
  multi-close has no per-trade protection or delayed buy.

## Approaches considered

1. **Rebuild the render layer in place inside `TokenTradeDrawer` (chosen).**
   Keep the existing state machine, quote/build/execute flow, pending-order
   creation, manual form, step-up and recovery logic. Replace the drawer
   header/body/footer markup with focused presentational components and small
   pure helpers for amount conversion and button status mapping. This keeps
   all entry points and execution safety intact.
2. Split into separate `BuyOrderDrawer` and `CloseOrderDrawer` components.
   Cleaner files, but duplicates hooks, query keys and multi-close handling,
   and splits the shared header/input/result/status logic. Too risky for this
   UI-focused change.
3. Restyle the existing markup with CSS only. Faster, but cannot deliver the
   custom header, borderless currency-toggle input, unified receive card or
   single status button without fighting the existing structure.

## Design details

### Header

- `Drawer` gets `hideCloseButton`, `headerStart` and `headerActions`.
- Left group: `TokenIcon` (36–40px) with a small circular network badge
  overlapped bottom-right (`BnbIcon` for BSC, `EthIcon` for Ethereum), token
  symbol bold + token name muted/truncated, network label (`chain?.name` or
  chain code uppercase), vertical divider, action label
  (`Создание ордера` / `Закрытие ордера` / `Закрытие N ордеров`).
- Right group: one 36px icon button. While `channel === 'onchain'` it shows
  the manual-mode icon and aria-label `Переключить на ручной режим`; while
  `channel === 'manual'` it shows the on-chain icon and
  `Переключить на ончейн режим`. Disabled during execution, pending submit,
  step-up overlay, manual save, and in multi-close (manual close of several
  groups is unsupported). No close `✕`; backdrop/Escape and footer buttons
  close the drawer.
- Switching to manual turns off delayed purchase; switching to on-chain
  restores the on-chain body. Default channel is always `onchain`, including
  when on-chain is currently unavailable (the toggle remains available; the
  action button explains unavailability via label/title).

### Amount input and currency toggle

- Shared borderless input style: transparent background, no border/ring,
  large monospaced semibold value (`text-[40px]`, matching the 40px token icon),
  light-gray placeholder `999`, cursor visible.
- Leading button shows the active input currency token icon (40px). In buy
  mode it is a real button that toggles `inputUnit: 'stable' | 'token'`:
  icon switches between selected stablecoin and purchased token. When price is
  available the current value is converted to the other unit; otherwise the
  field clears. In sell mode the icon is static.
- Buy stable mode sends the entered amount directly as `amountIn`. Buy token
  mode computes stable `amountIn = tokenQuantity × price` with `Decimal`
  rounding to the stablecoin decimals using the current effective market price
  (falling back to quote-derived price when available); the quote result still
  drives the displayed receive amount and minimum. If no price is available
  the action button is disabled and the input shows a compact hint.
- Right selector: restyled `StablecoinSelect` compact trigger with token icon,
  symbol and wallet balance (no network icon); dropdown keeps USDC/USDT options
  with balances and `role=listbox`/`option`. In buy it selects spent
  stablecoin; in sell it selects the received stablecoin.
- Sell mode preserves the `10/25/50/100%` remaining chips under the input and
  the over-remaining validation message.
- Top row is disabled/dimmed while delayed purchase is enabled, while
  `executing`, and for multi-close.

### Receive-summary card

- Single rounded card with a subtle tinted surface: eyebrow `Получите
{symbol}` (or `Получите {stable}` on sell), large output amount, market
  difference percent (`Разница к рынку`), then an inset grid/rows for
  `Минимум`, `Газ`, `Price impact`, `Проскальзывание` (select inside), and
  for sell `PL по продаже` / `Инвестиции` plus compact trade meta
  (opened/holding when single). Everything is inside the one card.
- When delayed purchase is on, the on-chain receive card is hidden because
  the quote is not used; the delayed block shows its own rate/expected
  receive summary.

### Collapsible switch blocks

All three use the same full-width bordered row with `Switch`, title, optional
summary on the right, and expanded content underneath when enabled.

- **Отложенная покупка** (buy only): switch maps to existing `delayed`.
  Turning it on disables/dims the top amount row and hides the on-chain
  receive card. Expanded content uses the same borderless primary amount
  input with the stable↔token currency toggle (synced `delayedAmountUsd` ↔
  `delayedQuantity`), a borderless trigger-price row, and a small summary with
  current market price, percent difference and expected quantity. Footer
  primary button becomes `Создать отложенную покупку` and creates the existing
  pending order with active TP/SL percentages.
- **Тейк-профит / Стоп-лосс**: switch enables the block and expands a
  borderless large percent input with `%`, quick chips (+5/+10/+20/+50 and
  −5/−10/−20/−50), and computed target price + potential P/L using the same
  reference logic as today. Toggling off clears/ignores the value and hides
  the field; header shows `Выключено` (or active `+N%` / `−N%`). Validation
  messages appear inside the block.
  - Buy (on-chain, manual, or pending): active percentages feed the existing
    `stopLossPct` / `takeProfitPct` quote/pending/manual payloads.
  - Sell (single close): toggles initialize from and auto-save to the trade
    group protection through the existing debounced
    `updateTradeGroupProtection` logic (same as `ProtectionEditor`).
  - Multi-close: protection blocks are hidden because groups may differ.
- Collapsed blocks keep the drawer body within one screen at 1440×900.

### Footer and statuses

- Primary button is full width (Cancel as compact secondary beside/above it),
  with an inline spinner while an exchange phase is active. Short labels:
  - idle buy / sell: `Купить {SYMBOL}` / `Продать {SYMBOL}`;
  - quoting: `Котировка…`; building: `Сборка…`; approval:
    `Подтверждение…`; signing: `Подпись…`; waiting network:
    `Ожидание сети…`; submitting: `Отправка…`; confirming:
    `Подтверждение…`; accounting: `Учёт…`;
  - `submit_failed`: `Повторить отправку` (clickable retry, same hash);
  - success: `Готово` (closes drawer);
  - wallet disconnected: `Подключить кошелёк` (click connects);
  - on-chain disabled / token not allowlisted: `Недоступно` disabled with
    reason in `title`; the header mode toggle switches to manual;
  - delayed submit: spinner `Создаю…` / `Создать отложенную покупку`.
- The whole inline status stack is removed. `error` (and manual form error)
  appears as a compact one-line red message above the footer with the existing
  12 s auto-dismiss where applicable. Preview failure appears as a compact
  inline warning inside the receive card with a small `Обновить` action.
  Wallet-wait cancellation stays available: `Отмена` remains enabled during
  execution (during wallet wait it triggers the existing cancel-wait
  confirmation; during confirmation it closes without touching the broadcast
  transaction). Recovery `Проверить`/explorer links become compact secondary
  links only in the affected phases, not a status card stack.
- Manual mode keeps the existing `ManualOrderForm` (wallet, quote asset,
  amount, date, note) under the new header. Its footer Save button is wide;
  TP/SL blocks remain below it for buy (values passed into the manual
  transaction) and protection blocks remain for single sell if visible.
  `Отложенная покупка` is hidden in manual mode.

## Testing

- Unit: pure buy-input conversion helper (stable→token→stable, rounding,
  missing price), action-button status/label mapping helper, existing
  `parseProtectionPct`, `swap-order-state` and `swap-execution` suites.
- Playwright: update `swap.spec.ts`, `phase5.spec.ts`, `manual-flows.spec.ts`
  for the new header, mode toggle icon, close-without-X behavior, borderless
  input labels/accessibility and drawer height at 1440×900. Cover: header
  content and network badge, default on-chain + manual toggle icon state, buy
  stable↔token input toggle, stablecoin selector, receive card parameters,
  delayed purchase toggle disabling top input and expanding fields, TP/SL
  switch blocks, and manual mode retaining its form values across toggles.
- `format:check`, `lint`, `typecheck`, `build` green; web + targeted API tests
  unchanged.

## Open implementation calls

- Exact icon glyphs for manual/on-chain mode: pencil/keyboard for manual,
  link/bolt for on-chain, with accessible labels; no new icon dependency.
- Network badge uses the token's swap chain (`chainCode`), matching the swap
  request and header network text.
- Sell-mode result card replaces the old standalone `Текущая сделка` card;
  dust write-off stays as a compact action/banner near the receive card.
- Delayed purchase primary amount uses the same borderless input style and
  currency toggle as the top row; trigger price is a separate borderless row.
