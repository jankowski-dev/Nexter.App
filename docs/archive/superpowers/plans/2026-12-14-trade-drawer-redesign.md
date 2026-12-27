> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trade Drawer Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the open/close order drawer around a shared token header, borderless large amount input with stablecoin/token toggle, one receive-summary card, three full-width switch blocks (delayed buy, take profit, stop loss), a manual/on-chain header toggle, and status labels on one wide action button.

**Architecture:** Keep the existing `TokenTradeDrawer` state machine and swap/pending/manual execution logic. Add small pure helpers (`trade-amount.ts`, `trade-action.ts`) and presentational components (`trade-drawer-ui.tsx`) for the new layout, then replace the old header/tabs/amount grid/status cards inside `TokenTradeDrawer`. No API, contracts or database changes.

**Tech Stack:** React 19, TypeScript strict, Tailwind CSS, TanStack Query, decimal.js, Vitest (`renderToStaticMarkup` for presentational tests), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-trade-drawer-redesign-design.md`

## Global Constraints

- UI copy is Russian; code identifiers/comments are English.
- Money and token amounts are decimal strings (`Decimal`/`numeric`), never JS floats for arithmetic.
- No private keys, signing, new swap gates or weakened execution safety in the server; existing TOTP step-up, kill switch, allowlist, confirmation and recovery flows stay intact.
- No new tables, migrations, endpoints or contract changes.
- Existing API/accounting behavior and manual ledger semantics stay unchanged.
- Default channel is always `onchain`; manual mode remains available through the header icon.
- Do not use `any` in the frontend API layer.
- `format:check`, `lint`, `typecheck`, `test` and `build` must pass.
- Production deploy only after explicit owner approval.

## Review Focus

- Missing/zero market price while buy input is in token mode: the action button must stay disabled with a compact hint and never send `amountIn: ""` or `NaN`.
- Toggling buy input currency with a price available converts the displayed value; with no price it clears the field rather than keeping a misleading number.
- Switching to manual mode while delayed purchase is on must turn delayed off (disabled top row cannot leak into manual save), and switching back restores on-chain state.
- Sell/multi-close: protection blocks are hidden for multi-close and never send buy-only protection fields in a sell quote; dust write-off stays reachable for single close.
- Wallet wait / signing cancel: `Отмена` stays enabled, triggers the existing cancel-wait confirmation, and does not reset `submit_failed` retry or a broadcast-confirmation close.

---

### Task 1: Trade amount conversion helpers

**Files:**

- Create: `apps/web/src/features/trade/trade-amount.ts`
- Test: `apps/web/src/features/trade/trade-amount.test.ts`

**Interfaces:**

- Consumes: `decimal.js`, `normalizeDecimalInput` from `@/lib/format`.
- Produces:
  - `export type TradeInputUnit = 'stable' | 'token';`
  - `export function buyAmountIn(unit: TradeInputUnit, input: string, price: string | null | undefined, stableDecimals = 6): string | null` — returns the stablecoin `amountIn` string for a swap quote; stable unit passes valid input through normalized; token unit computes `tokenQty × price` rounded down to `stableDecimals` and returns `null` when invalid, price missing, or result is zero/negative.
  - `export function convertTradeInput(value: string, from: TradeInputUnit, to: TradeInputUnit, price: string | null | undefined, stableDecimals = 6): string` — converts a display input between units using `Decimal` (stable→token uses 8 decimal places, token→stable uses `stableDecimals`), returning `''` when price is missing/invalid or the value is empty/invalid.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { buyAmountIn, convertTradeInput } from './trade-amount';

describe('buyAmountIn', () => {
  it('passes stable input through trimmed', () => {
    expect(buyAmountIn('stable', ' 12.50 ', '2')).toBe('12.50');
    expect(buyAmountIn('stable', '0', '2')).toBeNull();
    expect(buyAmountIn('stable', 'abc', '2')).toBeNull();
  });

  it('converts token quantity to stable amount using price', () => {
    expect(buyAmountIn('token', '2.5', '4', 6)).toBe('10');
    expect(buyAmountIn('token', '0.333333333', '3', 2)).toBe('0.99');
    expect(buyAmountIn('token', '0.000001', '0.0000001', 6)).toBeNull();
  });

  it('requires a positive price for token input', () => {
    expect(buyAmountIn('token', '2', null)).toBeNull();
    expect(buyAmountIn('token', '2', '0')).toBeNull();
  });
});

describe('convertTradeInput', () => {
  it('converts stable to token and back', () => {
    expect(convertTradeInput('100', 'stable', 'token', '2')).toBe('50');
    expect(convertTradeInput('2.5', 'token', 'stable', '4')).toBe('10');
    expect(convertTradeInput('50', 'stable', 'token', '2')).toBe('25');
  });

  it('returns empty when price is missing or value is invalid', () => {
    expect(convertTradeInput('10', 'stable', 'token', null)).toBe('');
    expect(convertTradeInput('', 'stable', 'token', '2')).toBe('');
    expect(convertTradeInput('abc', 'stable', 'token', '2')).toBe('');
    expect(convertTradeInput('10', 'stable', 'stable', '2')).toBe('10');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-amount.test.ts`
Expected: FAIL because `./trade-amount` does not exist.

- [ ] **Step 3: Implement `trade-amount.ts`**

Use trimmed input matching existing positive-decimal input (`/^\d+(?:\.\d+)?$/`) and `Decimal` with `ROUND_DOWN`; normalize outputs with `normalizeDecimalInput`. Import `Decimal` from `decimal.js`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-amount.test.ts`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/trade-amount.ts apps/web/src/features/trade/trade-amount.test.ts
git commit -m "feat: add trade amount conversion helpers"
```

---

### Task 2: Swap button status helper

**Files:**

- Create: `apps/web/src/features/trade/trade-action.ts`
- Test: `apps/web/src/features/trade/trade-action.test.ts`

**Interfaces:**

- Consumes: `SwapExecutionPhase` from `./swap-order-state`.
- Produces:
  - `export interface SwapPhaseAction { label: string; loading: boolean; disabled: boolean; kind: 'submit' | 'retry' | 'close' | 'wait'; }`
  - `export function swapPhaseAction(phase: SwapExecutionPhase, idleLabel: string): SwapPhaseAction`
  - Labels: idle → `idleLabel`; `quoting` → `Котировка…`; `building` → `Сборка…`; `approval` → `Подтверждение…`; `signing` → `Подпись…`; `waiting_network` → `Ожидание сети…`; `submitting` → `Отправка…`; `confirming` → `Подтверждение…`; `accounting` → `Учёт…`; `submit_failed` → `Повторить отправку`; `success` → `Готово`; `not_found` → `Не найдено`; `action_required` → `Проверка…`; `error`/other fallback → `Ошибка`.
  - Active phases (`quoting`, `building`, `approval`, `signing`, `waiting_network`, `submitting`, `confirming`, `accounting`, `action_required`) return `loading: true, disabled: true, kind: 'wait'`; `idle` returns `kind: 'submit'`, `submit_failed` returns `kind: 'retry'` clickable, `success` returns `kind: 'close'` clickable, `not_found` returns `kind: 'wait'`, disabled true, loading false.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { swapPhaseAction } from './trade-action';

describe('swapPhaseAction', () => {
  it('maps active execution phases to short loading labels', () => {
    const active = [
      ['quoting', 'Котировка…'],
      ['building', 'Сборка…'],
      ['approval', 'Подтверждение…'],
      ['signing', 'Подпись…'],
      ['waiting_network', 'Ожидание сети…'],
      ['submitting', 'Отправка…'],
      ['confirming', 'Подтверждение…'],
      ['accounting', 'Учёт…'],
    ] as const;
    for (const [phase, label] of active) {
      const state = swapPhaseAction(phase, 'Купить BASED');
      expect(state).toMatchObject({ label, loading: true, disabled: true, kind: 'wait' });
      expect(state.label.split(' ').length).toBeLessThanOrEqual(3);
    }
  });

  it('keeps idle, retry, success and recovery states actionable or disabled appropriately', () => {
    expect(swapPhaseAction('idle', 'Купить BASED')).toEqual({
      label: 'Купить BASED',
      loading: false,
      disabled: false,
      kind: 'submit',
    });
    expect(swapPhaseAction('submit_failed', 'Купить BASED')).toMatchObject({
      label: 'Повторить отправку',
      loading: false,
      disabled: false,
      kind: 'retry',
    });
    expect(swapPhaseAction('success', 'Купить BASED')).toMatchObject({
      label: 'Готово',
      loading: false,
      disabled: false,
      kind: 'close',
    });
    expect(swapPhaseAction('not_found', 'Купить BASED')).toMatchObject({
      label: 'Не найдено',
      loading: false,
      disabled: true,
      kind: 'wait',
    });
    expect(swapPhaseAction('action_required', 'Купить BASED')).toMatchObject({
      label: 'Проверка…',
      loading: true,
      disabled: true,
      kind: 'wait',
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-action.test.ts`
Expected: FAIL because `./trade-action` does not exist.

- [ ] **Step 3: Implement `trade-action.ts`**

Implement the mapping as a `switch` over `SwapExecutionPhase` returning a new object each call.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-action.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/trade-action.ts apps/web/src/features/trade/trade-action.test.ts
git commit -m "feat: add short swap button status mapping"
```

---

### Task 3: Compact stablecoin selector trigger

**Files:**

- Modify: `apps/web/src/features/trade/stablecoin-select.tsx`
- Test: `apps/web/src/features/trade/stablecoin-select.test.tsx` (new)

**Interfaces:**

- Keeps existing props: `options: SwapToken[]`, `value: string`, `onChange: (symbol: string) => void`, `balances: Map<string, string | null>`, `disabled?: boolean`.
- Trigger becomes a compact borderless/subtle pill button showing the stablecoin icon (20px), symbol, wallet balance and a tiny chevron; no network icon. Dropdown stays `role=listbox` with options containing icon, symbol/name and balance. Add `aria-label="Счёт стейблкоина"` when collapsed? Keep existing trigger accessible name including symbol and balance; add `data-testid="stablecoin-select-trigger"` to the trigger and keep option `role="option"` names containing `USDC` + balance.

- [ ] **Step 1: Write the failing test**

Use `renderToStaticMarkup` to assert the trigger renders the selected stablecoin symbol/balance and does not render a network name:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SwapToken } from '@nexter/contracts';
import { StablecoinSelect } from './stablecoin-select';

const usdc = {
  symbol: 'USDC',
  name: 'USD Coin',
  address: '0x1',
  decimals: 6,
  native: false,
} as SwapToken;
const usdt = {
  symbol: 'USDT',
  name: 'Tether',
  address: '0x2',
  decimals: 18,
  native: false,
} as SwapToken;

it('renders a compact trigger with the stablecoin symbol and wallet balance', () => {
  const html = renderToStaticMarkup(
    <StablecoinSelect
      options={[usdc, usdt]}
      value="USDC"
      onChange={() => undefined}
      balances={new Map([['USDC', '123.456789']])}
    />,
  );
  expect(html).toContain('USDC');
  expect(html).toContain('123,4568');
  expect(html).not.toContain('BSC');
  expect(html).toContain('data-testid="stablecoin-select-trigger"');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/stablecoin-select.test.tsx`
Expected: FAIL because trigger has no `data-testid` (and compact markup differs).

- [ ] **Step 3: Implement the compact trigger**

Keep the existing dropdown behavior/listbox/keyboard handlers; replace the tall bordered trigger with a compact flat pill (`h-9 rounded-full bg-zinc-100/70 px-2.5 ...`) using `TokenIcon` `h-5 w-5`, symbol, balance, chevron; add `data-testid="stablecoin-select-trigger"`. Use `balanceLabel` formatting as before.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/stablecoin-select.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/stablecoin-select.tsx apps/web/src/features/trade/stablecoin-select.test.tsx
git commit -m "feat: compact stablecoin selector trigger"
```

---

### Task 4: Trade drawer UI primitives

**Files:**

- Create: `apps/web/src/features/trade/trade-drawer-ui.tsx`
- Test: `apps/web/src/features/trade/trade-drawer-ui.test.tsx`

**Interfaces:**

- Consumes: `Switch` from `@/components/ui/switch`, `TokenIcon`, `BnbIcon`/`EthIcon`, `PencilIcon` and a small inline chain/link icon for on-chain, `formatPct`, `formatUsd`, `formatPrice`, `InfoHint`? (no hints needed), `cn`.
- Produces:
  - `TradeDrawerHeaderInfo({ token, chainCode, chainName, actionLabel })`: left-aligned header group: `TokenIcon` 9×9 with overlapping circular network badge (Bnb/Eth when `chainCode` is set), bold `token.symbol` + muted truncated `token.name`, network label (`chainName || token.chainCode.toUpperCase()`), vertical divider, `<h2>{actionLabel}</h2>`. Add `data-testid="trade-header"`.
  - `TradeModeToggle({ channel, onToggle, disabled })`: 36px icon button, `data-testid="trade-mode-toggle"`; shows `PencilIcon` + aria-label/title `Переключить на ручной режим` when `channel === 'onchain'`; shows inline link/chain icon + `Переключить на ончейн режим` when manual; `disabled` respected.
  - `BorderlessAmountField({ icon, onIconClick, iconLabel, iconDisabled, value, onValueChange, placeholder = '999', disabled, ariaLabel, right, testId = 'trade-amount-input', autoFocus })`: large borderless input (`border-0 bg-transparent p-0 text-4xl font-mono font-semibold tracking-tight text-zinc-900 outline-none placeholder:text-zinc-300`) with leading icon slot (`<button type=button aria-label={iconLabel} ...>` if `onIconClick`, else a `<span>`); `right` slot next to input inside a flex row; keeps input editable and accessible via aria-label. Uses `inputMode="decimal"`, `autoComplete="off"`, `spellCheck={false}`.
  - `TradeReceiveCard({ receiveLabel, receiveValue, difference, minimum, gasUsd, priceImpactBps, slippageBps, slippageOptions, onSlippageChange, slippageDisabled, extra, previewError, previewFetching, onRetryPreview })`: single rounded-2xl card (`data-testid="trade-receive-card"`) containing top row (receiveLabel + difference percent with `title="Разница к рынку"`), large `font-mono text-3xl` receiveValue, and an inset grid of `Минимум`, `Газ`, `Price impact`, `Проскальзывание` (native `<select>` with `aria-label="Проскальзывание"`), plus optional `extra` (sell PL/trade info) and compact preview error row with `Обновить` button when `previewError` is set.
  - `TradeCollapsibleBlock({ id, title, summary, checked, onCheckedChange, disabled, children, testId })`: full-width rounded-xl border block (`data-testid={testId ?? 'trade-block-' + id}`) with heading row (title, summary, `<Switch label={title} checked={checked} onChange={onCheckedChange} disabled={disabled} />`) and expanded children only when `checked` (wrapper `id={id}`); when disabled opacity is reduced.
  - `TradeProtectionBlock({ tone, title, checked, onCheckedChange, value, onValueChange, onBlur, hint, error, chips, disabled, testId })`: renders `TradeCollapsibleBlock` with `summary` (`checked && value` → `+N%` / `−N%`, else `Выключено`), expanded content: `BorderlessAmountField` with `placeholder={tone === 'sky' ? '10' : '5'}`, `ariaLabel={title}`, `right={<span>%</span>}` styled `text-3xl`, quick chips (`+5%`, `+10%`, `+20%`, `+50%` for sky; `−5%` etc for rose), hint line and error line. `tone` only changes accent classes (sky/emerald for profit, rose for loss).
  - Export the inline chain/link icon? Keep internal.

- [ ] **Step 1: Write failing presentational tests**

Using `renderToStaticMarkup`:

```tsx
it('renders the shared header with token, network badge, divider and action', () => {
  const html = renderToStaticMarkup(
    <TradeDrawerHeaderInfo
      token={entry.asset}
      chainCode="bsc"
      chainName="BNB Smart Chain"
      actionLabel="Создание ордера"
    />,
  );
  expect(html).toContain('data-testid="trade-header"');
  expect(html).toContain(entry.asset.symbol);
  expect(html).toContain('BNB Smart Chain');
  expect(html).toContain('Создание ордера');
  expect(html).toContain('<svg');
});

it('shows the target mode icon label and disables when requested', () => {
  const onchain = renderToStaticMarkup(
    <TradeModeToggle channel="onchain" onToggle={() => undefined} />,
  );
  expect(onchain).toContain('aria-label="Переключить на ручной режим"');
  const manual = renderToStaticMarkup(
    <TradeModeToggle channel="manual" onToggle={() => undefined} disabled />,
  );
  expect(manual).toContain('aria-label="Переключить на ончейн режим"');
  expect(manual).toContain('disabled');
});

it('renders a borderless big amount input with placeholder 999', () => {
  const html = renderToStaticMarkup(
    <BorderlessAmountField
      icon={<span>icon</span>}
      onIconClick={() => undefined}
      iconLabel="Вводить в BASED"
      value=""
      onValueChange={() => undefined}
      ariaLabel="Сумма покупки"
    />,
  );
  expect(html).toContain('placeholder="999"');
  expect(html).toContain('aria-label="Сумма покупки"');
  expect(html).toContain('aria-label="Вводить в BASED"');
  expect(html).toContain('text-4xl');
  expect(html).not.toContain('rounded-xl border');
});

it('renders collapsible protection blocks with switch and hidden content', () => {
  const off = renderToStaticMarkup(
    <TradeProtectionBlock
      tone="sky"
      title="Тейк-профит"
      checked={false}
      onCheckedChange={() => undefined}
      value=""
      onValueChange={() => undefined}
      chips={[5, 10, 20, 50]}
    />,
  );
  expect(off).toContain('role="switch"');
  expect(off).toContain('aria-checked="false"');
  expect(off).toContain('Выключено');
  expect(off).not.toContain('aria-label="Тейк-профит"');
  const on = renderToStaticMarkup(
    <TradeProtectionBlock
      tone="sky"
      title="Тейк-профит"
      checked
      onCheckedChange={() => undefined}
      value="10"
      onValueChange={() => undefined}
      chips={[5, 10, 20, 50]}
      hint="Цель 2,20$ · +10,00 $"
    />,
  );
  expect(on).toContain('aria-checked="true"');
  expect(on).toContain('aria-label="Тейк-профит"');
  expect(on).toContain('+10%');
  expect(on).toContain('+5%');
  expect(on).toContain('Цель 2,20$');
});

it('renders one receive card containing minimum, gas, impact and slippage', () => {
  const html = renderToStaticMarkup(
    <TradeReceiveCard
      receiveLabel="Получите BASED"
      receiveValue="2"
      difference={-1.2}
      minimum="1,98"
      gasUsd="0.12"
      priceImpactBps={25}
      slippageBps={50}
      slippageOptions={[10, 50, 100]}
      onSlippageChange={() => undefined}
      slippageDisabled={false}
    />,
  );
  expect(html).toContain('data-testid="trade-receive-card"');
  expect(html).toContain('Получите BASED');
  expect(html).toContain('Минимум');
  expect(html).toContain('Газ');
  expect(html).toContain('Price impact');
  expect(html).toContain('Проскальзывание');
  expect(html).toContain('Разница к рынку');
});
```

- [ ] **Step 2: Run tests and verify failure**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-drawer-ui.test.tsx`
Expected: FAIL because `trade-drawer-ui.tsx` does not exist.

- [ ] **Step 3: Implement `trade-drawer-ui.tsx`**

Implement the components with the exact props/labels above. Use existing `Switch`, `TokenIcon`, `BnbIcon`, `EthIcon`, `PencilIcon`, `formatPct`, `formatUsd`, `cn`. Keep all styling in Tailwind classes; use `placeholder:text-zinc-300` for `999`, `text-4xl` for the main input, `text-3xl` for protection inputs. Ensure `TradeCollapsibleBlock` content wrapper renders only when checked and has `id={id}`. Do not use `any`.

- [ ] **Step 4: Run tests and verify pass**

Run: `npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-drawer-ui.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/trade-drawer-ui.tsx apps/web/src/features/trade/trade-drawer-ui.test.tsx
git commit -m "feat: add trade drawer UI primitives"
```

---

### Task 5: Header, channel toggle, footer status button

**Files:**

- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`

**Interfaces:**

- Consumes: Task 2 `swapPhaseAction`, Task 4 `TradeDrawerHeaderInfo`, `TradeModeToggle`, component `Drawer` props `hideCloseButton`, `headerStart`, `headerActions`.
- Produces internal behavior:
  - `channel` initializes to `'onchain'`; remove auto-fallback effect to manual; multi-close keeps on-chain (mode toggle disabled); toggling to manual sets `delayed` false; default no tabs.
  - Drawer header: `hideCloseButton`, `headerStart={<TradeDrawerHeaderInfo token={token} chainCode={chainCode} chainName={chain?.name ?? null} actionLabel={headerAction} />}`, `headerActions={<TradeModeToggle ... />}`; no description; `title` still passed for dialog aria-label (e.g. `${headerAction} · ${token.symbol}`). `headerAction`: buy → `Создание ордера`; sell multi → `Закрытие ${trades.length} ордеров`; sell single → `Закрытие ордера`.
  - Mode toggle disabled when `executing || pendingSubmit || stepUpOpen || manualPending || isMultiClose`; switching to manual clears delayed; delayed hidden in manual mode.
  - Wide footer primary button: `swapPhaseAction(phase, idleBuyOrSellLabel)` for on-chain; loading spinner `<span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />` in button; labels via helper; disabled according to helper + `canSubmit` (except retry/close/connect);
    - wallet disconnected while on-chain idle → button label `Подключить кошелёк`, loading when `wallet.connecting || wallet.restoring`, click calls `void wallet.connect()`; disabled when neither project nor connecting? allow existing checks;
    - on-chain not configured (`config.data` loaded and `!onchainConfigured`) or token not allowlisted → `Недоступно` disabled with `title={onchainReason}`;
    - `success` → `Готово` clickable `onClose`;
    - `submit_failed` → helper retry button calls `retrySubmit`;
    - delayed buy → `Создать отложенную покупку` with spinner `Создаю…` when pending;
    - manual mode → Cancel + wide `Сохранить покупку`/`Сохранить продажу` submit button with loading (`Сохраняю…`); keep `#manual-order-form`.
  - `Отмена` remains enabled during execution; clicking during `signing`/`waiting_network` (and `approval`) triggers `cancelWalletWait` confirmation; during `quoting`/`building`/`submitting`/`confirming`/`accounting` closes the drawer or aborts local flow safely (increment `runIdRef` so late async results do not update state; cancel unsent order where possible); during `confirming` does not cancel/broadcast changes.
  - Remove all old `InlineStatus` status cards (`waiting_network`, `signing`, `approval`, `not_found`, `action_required`, `success`, wallet missing, config/allowlist, preview error); render compact red `error` line above footer actions (role=alert), keeping 12 s auto-dismiss; keep compact secondary recovery link `Проверить` / explorer `Кошелёк` only while `waiting_network`/`signing` as appropriate; preview errors move into receive card in Task 6.
  - Remove `TradeChannelTabs`; keep `closeDisabled={closeBlocked}` for backdrop/Escape.

- [ ] **Step 1: Add failing component/helper assertions**

Extend `trade-action.test.ts` if needed only; primary verification is existing tests compile/typecheck after integration and updated Playwright in Task 7. Before editing, run `npx pnpm@10.20.0 --filter @nexter/web typecheck` to confirm baseline. No new unit test required beyond Task 2 mapping; verify labels manually via existing E2E updates.

- [ ] **Step 2: Implement header/channel/footer refactor in `token-trade-drawer.tsx`**

Edit the Drawer JSX props and footer; remove `TradeChannelTabs` component and its usage; remove channel auto-fallback effect; add channel toggle handler and `runIdRef` cancellation guard; replace action label logic (`isBuy`, `isMultiClose`). Keep manual form block rendered only in manual mode (not `hidden` with tab). Ensure delayed block slot placeholder left for Task 6.

- [ ] **Step 3: Run typecheck + formatting**

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck` and `npx pnpm@10.20.0 exec prettier --write apps/web/src/features/trade/token-trade-drawer.tsx`
Expected: typecheck passes (unused old components may remain until Task 7; remove only if unused after Task 4/5 wiring).

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/features/trade/token-trade-drawer.tsx
git commit -m "feat: add token header and status button to trade drawer"
```

---

### Task 6: Borderless amount input, currency toggle, receive card

**Files:**

- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`

**Interfaces:**

- Consumes: Task 1 `TradeInputUnit`, `buyAmountIn`, `convertTradeInput`; Task 3 `StablecoinSelect`; Task 4 `BorderlessAmountField`, `TradeReceiveCard`; existing `TokenIcon`, `formatPrice`, `formatPct`, `formatUsd`, `formatTokenAmountForPrice`, `pnlTone`.
- Produces:
  - Buy state: `inputUnit: TradeInputUnit` default `'stable'`, `inputValue` (existing `amount` state) displays in current unit; toggle handler converts with `convertTradeInput(amount, inputUnit, nextUnit, effectiveMarketPrice)` and switches; stable mode `quoteAmount = amount`; token mode `quoteAmount = buyAmountIn('token', amount, effectiveMarketPrice) ?? ''`. Sell always token unit (`inputUnit` ignored; token icon static).
  - `previewAmount` debounced from `quoteAmount`; preview query uses `quoteAmount` in key and `previewSwap({ amountIn: previewAmount })`; `execute` uses `quoteAmount` and validates it is positive; `canSubmit` requires `quoteAmount` positive for buy token mode and price available; sell rounding/percent chips remain operating on `amount` token quantity.
  - Top area markup: no labels; `<BorderlessAmountField>` with leading `TokenIcon` button (`ariaLabel` `Вводить в {assetSymbol}` when stable input in buy, `Вводить в {quoteDisplay}` when token input; disabled when executing/multi-close/delayed) and right `<StablecoinSelect ... disabled=...>`; `ariaLabel` `Сумма покупки` in buy (`Количество {assetSymbol}` in sell); `testId="trade-amount-input"`; placeholder `999`; sell percent chips and over-remaining error preserved compact below; wrapper `data-testid="trade-amount-row"` gets `opacity-60` and inputs disabled when `delayed`.
  - Receive card replaces green/mint card + metrics grid: computed props to `TradeReceiveCard` (receiveLabel buy `Получите {assetSymbol}`, sell `Получите {quoteDisplay}`; receiveValue formatted as before or `'—'`; difference; minimum formatted; gas; price impact; slippage options from config; preview error `toRussianError` + refetch action; `extra` for sell containing compact PL, cost basis, trade meta and multi-close count instead of standalone `TradeSummary`/`MultiTradeSummary` cards). Keep dust write-off compact banner/action near amount/result block; hide receive card while delayed.
  - Hide preview query when delayed; move old `preview.isError` InlineStatus into card `previewError`.

- [ ] **Step 1: Add unit coverage for toggle math using Task 1** (already covered) and update component-level rendering smoke test if needed; run baseline `npx pnpm@10.20.0 --filter @nexter/web typecheck`.

- [ ] **Step 2: Implement the amount state wiring and markup**

Replace the old `<div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">...</div>` block; rename references carefully (`amount` still raw input; add `quoteAmount`, `enteredAmount` based on `quoteAmount` for buy preview/sell; check `buyAmountUsd`, `buyTargetHint`, `canSubmit`, `execute`, preview query deps and enabled conditions). Use `effectiveMarketPrice` for token↔stable conversion; if price missing in token mode show compact hint inside amount row (`Укажите цену токена` or similar) and disable submit.

- [ ] **Step 3: Implement receive card integration**

Compute formatted props and JSX `extra` for sell (PL/cost basis/trade details/multi summary compact). Remove old receive grid, old metrics grid, old standalone `TradeSummary`/`MultiTradeSummary` usage; adjust dust write-off placement to remain visible/actionable. Keep `Разница к рынку` title and `Получите ...` label for E2E.

- [ ] **Step 4: Run typecheck + unit tests**

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck && npx pnpm@10.20.0 --filter @nexter/web test -- src/features/trade/trade-amount.test.ts src/features/trade/trade-drawer-ui.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/token-trade-drawer.tsx
git commit -m "feat: add borderless trade amount input and receive card"
```

---

### Task 7: Collapsible delayed purchase, take profit and stop loss blocks

**Files:**

- Modify: `apps/web/src/features/trade/token-trade-drawer.tsx`

**Interfaces:**

- Consumes: Task 4 `TradeCollapsibleBlock`, `TradeProtectionBlock`, `BorderlessAmountField`; Task 1 `convertTradeInput`; existing `createPendingOrder`, `parseProtectionPct`, `updateTradeGroupProtection`.
- Produces:
  - Buy protection state: `takeProfitEnabled`, `stopLossEnabled` booleans plus existing percent strings; effective values are `null` when toggle disabled; `protectionError` only from enabled fields; `quote`/pending/manual receive active pcts only when enabled.
  - Buy render (on-chain, after receive card): three full-width `TradeCollapsibleBlock`s:
    1. `Отложенная покупка`: `checked={delayed}`, toggling disables/dims top amount row and hides receive card; expanded content has borderless primary amount using `BorderlessAmountField` with currency toggle icon between selected stable and `assetSymbol`, synced `delayedAmountUsd`/`delayedQuantity` via existing `changeDelayedAmount`/`changeDelayedQuantity` + `convertTradeInput` on toggle; trigger-price borderless input (`aria-label="Цена срабатывания"`, placeholder `0.00`); summary `Текущий курс`, `К рынку`, `Получите ~qty {symbol}`; validation; hidden in manual mode.
    2. `Тейк-профит` and 3. `Стоп-лосс`: controlled `TradeProtectionBlock`s with enabled/value/chips/hints; toggling off clears value? (send null; clear state on off); hints computed from existing `buyTargetHint`; errors inside block.
  - Sell render: reuse `ProtectionEditor` for single trade, rewritten to render two `TradeProtectionBlock`s stacked full width with existing auto-save debounce/on-blur/unmount and state init from `trade.group`; hidden for multi-close and closed; no delayed block.
  - Manual mode: render existing `ManualOrderForm` in body; for buy show TP/SL `TradeProtectionBlock`s below form (feeding `stopLoss.value`/`takeProfit.value` into manual transaction); hidden delayed; for sell keep `ProtectionEditor` below manual form when single.
  - Footer delayed branch uses wide primary `Создать отложенную покупку` + spinner; `createPendingMutation` uses active protection values.
  - Delete old `ProtectionInputCard`, old buy protection+delayed card markup, old `TradeChannelTabs`; adjust `ProtectionEditor` styles/components.

- [ ] **Step 1: Verify current state tests pass before refactor**

Run: `npx pnpm@10.20.0 --filter @nexter/web typecheck`
Expected: PASS.

- [ ] **Step 2: Implement protected state and buy blocks**

Change `stopLoss`/`takeProfit` parsing to respect enabled flags; update preview query/execute/createPending payloads; render three blocks; wire delayed primary input and trigger price; ensure toggling delayed disables top row and hides receive card; clear `error` on edits; keep validation messages.

- [ ] **Step 3: Update `ProtectionEditor` to use `TradeProtectionBlock`**

Keep auto-save logic (debounce 700ms, saveNow, onBlur, unmount flush, invalidate queries) and replace old grid of `ProtectionInputCard`s with stacked full-width `TradeProtectionBlock`s (`tone="sky"` TP, `tone="rose"` SL) with `checked={Boolean(value)}`? For group editor toggles should map empty/null to off and turning on sets field empty ready to type; turning off clears value and saves null. Ensure labels `Тейк-профит`/`Стоп-лосс` on inputs when expanded. Remove old `ProtectionInputCard` function.

- [ ] **Step 4: Render blocks in sell/manual modes and clean unused code**

Render `ProtectionEditor` in sell mode below amount/receive area for single trade; render manual form under header and TP/SL blocks under it for buy; delete old markup/cards/TradeSummary/MultiTradeSummary if unused (or keep only if referenced by extra). Run `npx pnpm@10.20.0 --filter @nexter/web typecheck` and lint.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/trade/token-trade-drawer.tsx
git commit -m "feat: add collapsible protection and delayed buy blocks"
```

---

### Task 8: Update and extend E2E coverage, verify layout

**Files:**

- Modify: `apps/e2e/tests/swap.spec.ts`
- Modify: `apps/e2e/tests/phase5.spec.ts`
- Modify: `apps/e2e/tests/manual-flows.spec.ts`

**Interfaces:**

- Consumes: new header heading name (`Создание ордера` / `Закрытие ордера` / `Закрытие 2 ордеров`), mode toggle button aria-labels (`Переключить на ручной режим` / `Переключить на ончейн режим`), amount input (`data-testid="trade-amount-input"`, `aria-label="Сумма покупки"` / `"Количество {SYMBOL}"`), switches by role (`getByRole('switch', { name: 'Тейк-профит' })` etc), no close `Закрыть` button in trade drawer (close via `Escape`, `Отмена`, `Готово`), manual form under `#manual-order-form`, header action label without `· BASED`.
- [ ] **Step 1: Update `swap.spec.ts`**

Replace old heading/close/tab assertions:

- expect `buyDrawer.getByRole('heading', { name: 'Создание ордера' })`; expect `buyDrawer.getByTestId('trade-header')` contains `BASED`, `BNB Smart Chain`; expect `buyDrawer.getByLabel('Закрыть')` count 0; expect mode toggle `Переключить на ручной режим`.
- check drawer body fits at 1440×900 (`scrollHeight <= clientHeight + 1`).
- fill `buyDrawer.getByTestId('trade-amount-input')` with `'1'` (or `getByLabel('Сумма покупки')`); expect `Получите BASED`, `Разница к рынку`, `Минимум`, `Газ`, `Price impact`, `Проскальзывание`.
- toggle currency: click `getByRole('button', { name: 'Вводить в BASED' })`; expect placeholder/value/icon state changes (`aria-label` becomes `Вводить в USDC`); click again returns.
- stablecoin selector: click `getByTestId('stablecoin-select-trigger')`; expect `listbox` visible and option USDC/USDT; choose option.
- simulate on-chain button disabled when wallet not connected? Existing expects `Купить BASED` disabled; new behavior button label `Подключить кошелёк` if not connected — inspect test setup wallet mock before deciding assertion: keep check that primary action is disabled when no wallet or `canSubmit` false; update to actual new label (`Подключить кошелёк` if wallet not connected) after reading test setup.
- toggle delayed switch: `getByRole('switch', { name: 'Отложенная покупка' })` click; expect top amount disabled and expanded delayed fields visible; toggle off.
- toggle take-profit/stop-loss switches; expect inputs appear and accept values.
- manual mode: click `Переключить на ручной режим`; expect manual form visible, fill `Количество BASED` `'2'`; click `Переключить на ончейн режим`; expect top amount retains `'1'`; switch back and expect manual value retained; close drawer with `Escape` (no X).
- Update any subsequent closing of trade dialog.

- [ ] **Step 2: Update `phase5.spec.ts`**

Replace old heading names with `Создание ордера` / `Закрытие ордера` / `Закрытие 2 ордеров`; close trade drawers via `Escape` instead of `Закрыть` button; replace `Тейк-профит`/`Стоп-лосс` value assertions with switches off by default and fields hidden; verify expanded fields when switch on. For `getByLabel('Сколько BASED продать')` use `getByTestId('trade-amount-input')` disabled for multi-close; update `Выбранные ордера · 2` check to receive card/summary text present (`Закрытие 2 ордеров` and sell info). Keep body-fit assertion for multi-close.

- [ ] **Step 3: Update `manual-flows.spec.ts`**

Heading `Закрытие ордера`; remove/replace `Текущая сделка` assertion with new receive card info (`Текущая сделка` if kept inside extra or `Получите`/PL); use mode toggle `Переключить на ручной режим` instead of tabs; close drawer with Escape/`Отмена` instead of `Закрыть`; keep manual form fill/save assertions.

- [ ] **Step 4: Run targeted Playwright + static checks + build**

Run:

```bash
npx pnpm@10.20.0 exec prettier --write apps/e2e/tests/swap.spec.ts apps/e2e/tests/phase5.spec.ts apps/e2e/tests/manual-flows.spec.ts
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web build
NEXTER_TEST_DB=1 DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/nexter_test" SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= npx pnpm@10.20.0 --filter @nexter/e2e run test:e2e tests/swap.spec.ts tests/phase5.spec.ts tests/manual-flows.spec.ts
```

Expected: web unit tests pass (including new helper/UI tests), typecheck/build succeed, targeted Playwright 3/3 pass (or report exact failures and fix before commit). Visually check the drawer at 1440×900 (screenshot) for header, bright logo? (not logo), collapsed blocks fit, status button width.

- [ ] **Step 5: Run repo-wide checks and commit**

Run: `npx pnpm@10.20.0 format:check`, `npx pnpm@10.20.0 lint`, `npx pnpm@10.20.0 --filter @nexter/web typecheck`, `npx pnpm@10.20.0 --filter @nexter/web build`
Then commit:

```bash
git add apps/e2e/tests/swap.spec.ts apps/e2e/tests/phase5.spec.ts apps/e2e/tests/manual-flows.spec.ts
git commit -m "test: update trade drawer e2e coverage"
```

## Execution notes

- Do not push or deploy until the owner explicitly approves production deployment.
- After deploy, update `AGENTS.md` and `docs/decisions.md` in a separate docs commit (see prior deploy pattern).
- If any existing acceptance test outside the three listed files fails because it assumed the old trade drawer markup, update it only for the intentional UI change and note it in the final summary.
