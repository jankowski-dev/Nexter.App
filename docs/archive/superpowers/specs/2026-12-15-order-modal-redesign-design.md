> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Order and journal-operation modal redesign — design

- Status: accepted and deployed, 2026-12-15 (`61fe043` / `8abc0ac0-4a27-4f3e-9989-e2ac87caa90f`).
- Owner request: replace the old drawer UI for opening/closing orders and the Journal exchange/deposit/withdraw dialog with a modern exchange-style interface — convenient, nothing superfluous and not empty, concise intuitive icons instead of descriptive copy, polished inputs and sliders, plus a dedicated message/status area inside the modal.
- Local interactive mockup: `design-preview/order-modals/index.html` (untracked) was reviewed and approved before implementation.

## Scope

- Open order (`TokenTradeDrawer`, buy): market onchain, manual accounting, delayed (limit-like) buy, TP/SL automation, source stablecoin selector, amount/percentage slider, quote details and slippage.
- Close order (`TokenTradeDrawer`, sell): single order and multi-close, position summary, percentage slider, editable token/USD fields, P&L, protection display, manual mode.
- Journal `Новая операция` (`ManualOperationDialog`): exchange, deposit, withdrawal, adjustment; wallet and asset pickers, USD value, reason, date and note.
- App-lock/auth and other drawers unchanged. No API, contract, accounting or schema changes.

## Layout

- Keep the existing shared `Drawer` sizing/placement (`size="lg"`, right side, `max-w-3xl` / 768px width, full available height) so the new UI integrates into the app's existing modal dimensions instead of introducing the 540px centered mockup window.
- Optional `Drawer` props added: `panelClassName`, `headerClassName`, `overlayClassName`; close button gets `drawer-close-button` class for scoped styling.
- Scoped `.om-modal` CSS owns the whole visual language (independent of dark/Studio/Financial global bridges):
  - palette tones via CSS variables: buy/exchange/adjust violet, sell/withdraw rose, deposit sky;
  - header: token avatar with network badge, title/subtitle, action chip (`Покупка`/`Продажа`), icon-only onchain/manual toggle (`aria-label` preserved), X close button (`Закрыть`);
  - body: centered full-width content stack (`.om-content`) with 22px side padding; footer pinned below;
  - surfaces: 18px rounded amount cards, tone-tinted receive card, 15px details/summary strips, compact TP/SL mini-fields, position card, protection pill, journal tabs/wallet/line fields.
- Icons come from `apps/web/src/components/ui/om-icons.tsx` (`OmIcon`).

## Open order

- Header: token/network + `Создание ордера` heading + `Покупка` chip + mode toggle + close.
- Toggle pills: `Автоматика` and (onchain only) `Отложенная`; still real `role="switch"` controls with the existing accessible names `Включить Автоматика` / `Включить Отложенная`.
- Pay card: balance + `Макс`, `BorderlessAmountField` (large mono input) with the existing `TradeCurrencySelect` rendered as a token pill (dropdown listbox `Счёт USD`); balance-percentage slider with 25/50/75/100 marks when wallet balance is available.
- `TradeDataPanel` (`data-testid="trade-data-panel"`): tinted receive card with editable token input (`trade-token-input`) + static token pill, market-difference badge (`Разница к рынку`), icon details strip (minimum, gas, impact, slippage select) and four-cell preliminary summary (`Предварительная сделка`: rate, tokens, investments, TP/SL). Quote note shows refresh state / KyberSwap auto refresh.
- Automation panel: two mini-fields (TP/SL) with icons, quick percentage chips, target hints and validation errors; kept inside `trade-automation-block`.
- Delayed buy: `TradeShiftControls` panel shows current discount value, range slider 0–90%, preset marks (0/5/10/20/50%) and −/+ 1pp stepper; delayed summary rows (`Отложенная сделка`: rate, shift, tokens, investments, protection) update live; token input gets the existing highlight classes (`text-sky-700` on input, `bg-sky-50/70` on its wrapper).
- Manual mode: header toggle switches to pencil/link icon state; `ManualOrderForm` renders a compact 3-field row (wallet select, date picker, note) with `Кошелёк`/`Дата`/`Заметка` labels preserved; validation errors route to the footer status slot via `onErrorChange`.

## Close order

- Header: `Закрытие ордера` / `Закрытие N ордеров` + `Продажа` chip + mode toggle + close.
- Single close position card: remaining amount, unrealized P&L + percent chip, invested/current value/average entry computed from the trade group and market price. Hidden for multi-close to keep it compact.
- Sell pay card: available remaining, editable token input (`trade-token-input`), position-percentage slider with 25/50/75/100 marks; validation message for exceeding remaining.
- Sell receive card: editable USD output (`trade-usd-input`), `TradeCurrencySelect` pill for the receive currency (`Валюта получения`), P&L on sale in the summary, protection tags pill when the trade group has TP/SL.
- All legacy summary rows remain inside `trade-data-panel` (`Текущая сделка`, `PL по продаже`, `Инвестиции`, `Токены`, `Курс`, `Тейки и стоп`, realized/remaining) so existing flows and assertions keep working.

## Journal operation modal

- Header with tone-gradient icon tile (`swap-h` / `deposit` / `withdraw` / `scale`), `Новая операция` heading and mode subtitle.
- Icon tabs `Обмен / Пополнение / Вывод` plus icon-only `Корректировка` button (`aria-label="Корректировка"`).
- Wallet row with native `<select>` (keeps DOM order `select` 0 = wallet) and chevron.
- Exchange: stacked editable amount cards with asset pills (native select overlay kept for tests/DOM order), USD approximations and market rate; floating swap-direction button swaps assets and amounts.
- Deposit/withdraw/adjustment: single asset card + USD line field with exact accessible labels (`Сколько USD потрачено на токены`, `Сколько USD получено`, `USD-стоимость`) and compact visible captions; adjustment adds `Причина` field.
- Date/note row (`DatePicker` + note input); footer primary button keeps accessibility name `Сохранить`.

## Status / message area

- New shared component `StatusNotice` (`apps/web/src/components/ui/status-notice.tsx`):
  - tones `info`, `loading`, `success`, `warning`, `error`;
  - icon (spinner for loading, check for success, alert for warning/error, info otherwise);
  - optional action node (retry/link buttons);
  - `role="alert"` for errors, `role="status"` and `aria-live="polite"` otherwise;
  - `data-testid="modal-status-notice"`.
- Placement: inside the pinned modal footer above the action buttons (`.om-footer-inner`), so messages stay visible while the body scrolls and do not affect the drawer body no-scroll checks.
- Trade drawer messages:
  - priority order: explicit `error`, manual form error, buy protection error, `not_found` warning, `action_required` warning, success confirmation, loading phase texts (quoting/building/approval/signing/waiting network/submitting/confirming/accounting) with recovery `Проверить` / explorer `Кошелёк` action links for signing/waiting network, preview quote error with `Обновить`, onchain unavailable warning, and `Подключите кошелёк, чтобы отправить ордер` info when disconnected.
  - data panel shows subtle quote refresh state (`Обновляем котировку…` / auto-refresh note).
- Journal dialog messages: validation/saving errors are rendered in the footer status slot; errors still clear on mode switch/open reset.

## Testing and compatibility

- Preserved all existing `data-testid`s (`trade-header`, `trade-header-network-badge`, `trade-source-select`, `trade-usd-input`, `trade-token-input`, `trade-data-panel`, `trade-automation-block`, `trade-take-profit-input`, `trade-stop-loss-input`, `trade-shift-controls`, `trade-mode-toggle`), accessible labels/switch names, headings and button names used by E2E and unit tests.
- Open-order modal now exposes the Drawer X close button (`aria-label="Закрыть"`); `apps/e2e/tests/swap.spec.ts` was intentionally updated from asserting its absence to asserting visibility.
- Unit tests for `trade-drawer-ui`, `stablecoin-select`, `manual-order-form` remain green (424 web tests).
- Playwright: `swap.spec.ts`, `manual-flows.spec.ts`, `phase5.spec.ts`, `mobile.spec.ts`, `studio-design.spec.ts` green; manual verification with screenshots of buy (default/filled/delayed+automation/manual), sell, exchange, deposit, withdrawal, adjustment and error status.
- Rollback: previous deployment image `300cd43c-79c8-4bb7-a53b-d44feeaaf4eb` (`9a68813`); no migration.

## Follow-up polish (deployed 2026-12-16, `1a5fdc7`)

- Toggle pills: Tailwind v4's `.translate-x-*` uses the CSS `translate` property, so the 34px switch knob received both the utility translation and the scoped transform. Scoped CSS now resets `--tw-translate-x/--tw-translate-y` on the knob and uses a 36×20px switch with a 14px knob at 2px/18px offsets inside the pill.
- Token menu icons: added `.om-token` base dimensions (24px, `object-fit: cover`) and `.om-token-md` (26px) so `<img>` token logos in the currency dropdown never render at intrinsic size.
- Amount display: `compactAmountInput` formats unfocused token amount inputs price-aware — whole tokens at ≤ $0.10, up to 4 decimals otherwise; sell USD input up to 2 decimals. On focus the exact value is editable and state/submit values remain unrounded. Manual-mode balance label uses the selected `sourceSymbol`.
- Verified with screenshots (POP delayed order and open currency dropdown) and Playwright `swap.spec.ts` + `manual-flows.spec.ts`.
