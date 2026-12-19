import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { StatusNotice } from '@/components/ui/status-notice';
import { TokenIcon } from '@/components/token-icon';
import { createManualTransaction, fetchAccounts, fetchAssets } from '@/lib/api';
import { ClientValidationError, toRussianError } from '@/lib/error-messages';
import { formatPrice, formatUsd } from '@/lib/format';
import { idempotencyForPayload } from '@/lib/idempotency';
import { useWallet } from '@/lib/wallet-context';
import { localDateKey } from '@/lib/tasks';
import { filterBySearch } from '@/lib/search';
import { useAssetUsdPrice } from '../portfolio/use-asset-price';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Asset, ManualTransactionRequest } from '@nexter/contracts';

export const MANUAL_OPERATION_INVALIDATION_KEYS = [
  'positions',
  'trade-groups',
  'transactions',
  'operations',
  'journal',
  'dashboard',
] as const;

type Mode = 'exchange' | 'deposit' | 'withdrawal' | 'adjustment';

const modeLabels: Record<Mode, string> = {
  exchange: 'Обмен',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  adjustment: 'Корректировка',
};

function today(): string {
  return localDateKey(new Date());
}

function positive(value: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(value) && Number(value) > 0;
}

function usdFrom(amount: string, price: string | null, cash: boolean): string | null {
  if (!positive(amount)) return null;
  if (cash) return amount;
  if (!price || !positive(price)) return null;
  return new Decimal(amount).mul(price).toFixed(8);
}

function JournalAssetPicker({
  value,
  onChange,
  selected,
  assets,
  ariaLabel,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  selected: Asset | undefined;
  assets: readonly Asset[];
  ariaLabel: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const filtered = useMemo(
    () => filterBySearch(assets, query, (asset) => [asset.symbol, asset.name, asset.chainCode]),
    [assets, query],
  );

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  function choose(next: string): void {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div ref={rootRef} className="om-asset-field om-asset-field--custom">
      <button
        ref={triggerRef}
        type="button"
        className="om-asset-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {selected ? (
          <TokenIcon
            logoUrl={selected.logoUrl ?? null}
            symbol={selected.symbol}
            className="om-token om-token-sm text-[8px]"
          />
        ) : (
          <span className="om-token om-token-sm om-token-placeholder">
            <OmIcon name="dollar" className="om-icon-xs" />
          </span>
        )}
        <span className="om-asset-symbol">{selected?.symbol ?? 'Актив'}</span>
        <OmIcon name="chevron-down" className="om-asset-chevron" />
      </button>
      {open ? (
        <div className="om-asset-popover">
          <div className="om-asset-search">
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск токена"
              aria-label={`Поиск актива: ${ariaLabel}`}
            />
          </div>
          <div className="om-asset-list" role="listbox" id={listboxId} aria-label={ariaLabel}>
            {filtered.map((asset) => {
              const active = value === asset.id;
              return (
                <button
                  key={asset.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`om-asset-option${active ? ' is-selected' : ''}`}
                  onClick={() => choose(asset.id)}
                >
                  <TokenIcon
                    logoUrl={asset.logoUrl ?? null}
                    symbol={asset.symbol}
                    className="om-token om-token-sm text-[8px]"
                  />
                  <span className="om-asset-option-main">
                    <b>{asset.symbol}</b>
                    <small>
                      {asset.name} · {asset.chainCode}
                    </small>
                  </span>
                  {active ? <OmIcon name="check" className="om-asset-option-check" /> : null}
                </button>
              );
            })}
            {filtered.length === 0 ? <div className="om-asset-empty">Ничего не найдено</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ManualOperationDialog({
  open,
  initialMode = 'exchange',
  onClose,
  onSaved,
}: {
  open: boolean;
  initialMode?: Mode;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const queryClient = useQueryClient();
  const wallet = useWallet();
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const lastPayloadSignature = useRef<string | null>(null);
  const wasOpen = useRef(false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [accountId, setAccountId] = useState('');
  const [assetId, setAssetId] = useState('');
  const [assetInId, setAssetInId] = useState('');
  const [assetOutId, setAssetOutId] = useState('');
  const [amount, setAmount] = useState('');
  const [amountOut, setAmountOut] = useState('');
  const [usdValue, setUsdValue] = useState('');
  const [reason, setReason] = useState('');
  const [occurredAt, setOccurredAt] = useState(today);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets, enabled: open });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts, enabled: open });
  const priceIn = useAssetUsdPrice(assetInId || null);
  const priceOut = useAssetUsdPrice(assetOutId || null);
  const priceSingle = useAssetUsdPrice(assetId || null);

  const allAssets = assets.data?.assets ?? [];
  const walletAccounts =
    accounts.data?.accounts.filter((account) => account.type === 'wallet') ?? [];
  const selectedAccount = walletAccounts.find((account) => account.id === accountId);
  const chainCode = selectedAccount?.chainCode ?? wallet.chain;
  const chainAssets = allAssets.filter((asset) => asset.chainCode === chainCode);
  const chainAccounts = walletAccounts;
  const selectedAsset = allAssets.find((asset) => asset.id === assetId);
  const selectedIn = allAssets.find((asset) => asset.id === assetInId);
  const selectedOut = allAssets.find((asset) => asset.id === assetOutId);
  const effectiveAccountId =
    accountId && chainAccounts.some((account) => account.id === accountId)
      ? accountId
      : (chainAccounts.find((account) => account.chainCode === wallet.chain)?.id ??
        chainAccounts[0]?.id ??
        '');

  const autoUsdIn = useMemo(
    () => (selectedIn ? usdFrom(amount, priceIn, selectedIn.isCashEquivalent) : null),
    [selectedIn, amount, priceIn],
  );
  const autoUsdOut = useMemo(
    () => (selectedOut ? usdFrom(amountOut, priceOut, selectedOut.isCashEquivalent) : null),
    [selectedOut, amountOut, priceOut],
  );
  const autoUsd = useMemo(
    () => (selectedAsset ? usdFrom(amount, priceSingle, selectedAsset.isCashEquivalent) : null),
    [selectedAsset, amount, priceSingle],
  );

  function reset(): void {
    idempotencyKey.current = crypto.randomUUID();
    lastPayloadSignature.current = null;
    setMode(initialMode);
    setAccountId('');
    setAssetId('');
    setAssetInId('');
    setAssetOutId('');
    setAmount('');
    setAmountOut('');
    setUsdValue('');
    setReason('');
    setOccurredAt(today());
    setNotes('');
    setError(null);
  }

  useEffect(() => {
    if (open && !wasOpen.current) reset();
    wasOpen.current = open;
  }, [open]);

  function submitManual(
    request: ManualTransactionRequest,
    signaturePayload: Record<string, unknown>,
  ) {
    const signature = JSON.stringify(signaturePayload);
    const next = idempotencyForPayload(
      idempotencyKey.current,
      lastPayloadSignature.current,
      signature,
    );
    idempotencyKey.current = next.key;
    lastPayloadSignature.current = next.signature;
    return createManualTransaction(request, next.key, 'operations');
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!effectiveAccountId) throw new ClientValidationError('Выберите кошелёк.');
      const occurred = occurredAt
        ? { occurredAt: new Date(`${occurredAt}T12:00:00`).toISOString() }
        : {};
      const note = notes.trim() ? { notes: notes.trim() } : {};
      const signaturePayload = {
        mode,
        accountId: effectiveAccountId,
        assetId,
        assetInId,
        assetOutId,
        amount,
        amountOut,
        usdValue: usdValue.trim(),
        reason: reason.trim(),
        occurredAt,
        notes: notes.trim(),
      };

      if (mode === 'exchange') {
        if (!assetInId || !assetOutId || !positive(amount) || !positive(amountOut)) {
          throw new ClientValidationError('Заполните оба актива и количества.');
        }
        if (!autoUsdIn || !autoUsdOut) {
          throw new ClientValidationError(
            'Не удалось определить USD-стоимость. Проверьте цены активов.',
          );
        }
        return submitManual(
          {
            type: 'swap',
            accountId: effectiveAccountId,
            assetInId,
            amountIn: amount,
            assetOutId,
            amountOut,
            usdValueIn: autoUsdIn,
            usdValueOut: autoUsdOut,
            ...occurred,
            ...note,
          },
          signaturePayload,
        );
      }

      if (!assetId || !positive(amount)) {
        throw new ClientValidationError('Выберите актив и количество.');
      }
      if (mode === 'deposit') {
        if (!positive(usdValue)) throw new ClientValidationError('Укажите, сколько USD потрачено.');
        return submitManual(
          {
            type: 'deposit',
            accountId: effectiveAccountId,
            assetId,
            amount,
            usdValue,
            ...occurred,
            ...note,
          },
          signaturePayload,
        );
      }
      if (mode === 'withdrawal') {
        if (!positive(usdValue)) throw new ClientValidationError('Укажите, сколько USD получено.');
        return submitManual(
          {
            type: 'withdrawal',
            accountId: effectiveAccountId,
            assetId,
            amount,
            usdValue,
            ...occurred,
            ...note,
          },
          signaturePayload,
        );
      }
      if (!reason.trim()) throw new ClientValidationError('Укажите причину корректировки.');
      const value = usdValue || autoUsd;
      if (!value || !positive(value))
        throw new ClientValidationError('Укажите USD-стоимость корректировки.');
      return submitManual(
        {
          type: 'adjustment',
          accountId: effectiveAccountId,
          assetId,
          amount,
          usdValue: value,
          reason: reason.trim(),
          ...occurred,
          ...note,
        },
        signaturePayload,
      );
    },
    onSuccess: () => {
      for (const key of MANUAL_OPERATION_INVALIDATION_KEYS) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      reset();
      onSaved?.();
      onClose();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сохранить операцию')),
  });

  const singleUsd = usdValue || autoUsd || '';
  const modeIcon: Record<Mode, OmIconName> = {
    exchange: 'swap-h',
    deposit: 'deposit',
    withdrawal: 'withdraw',
    adjustment: 'scale',
  };
  const tone = mode === 'adjustment' ? 'adjust' : mode;

  function swapExchangeAssets(): void {
    setAssetInId(assetOutId);
    setAssetOutId(assetInId);
    setAmount(amountOut);
    setAmountOut(amount);
    setError(null);
  }

  function assetSelect(
    value: string,
    onChange: (value: string) => void,
    selected: Asset | undefined,
    ariaLabel: string,
  ) {
    return (
      <JournalAssetPicker
        value={value}
        onChange={onChange}
        selected={selected}
        assets={chainAssets}
        ariaLabel={ariaLabel}
        disabled={save.isPending}
      />
    );
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Новая операция"
      headerStart={
        <div className="om-header-info jop-header-info">
          <span className="om-asset-avatar om-journal-avatar">
            <OmIcon name={modeIcon[mode]} className="om-icon-lg" />
          </span>
          <div className="om-header-text">
            <h2 className="om-modal-title">Новая операция</h2>
            <div className="om-modal-sub">
              <b>{modeLabels[mode]}</b> · ручной учёт
            </div>
          </div>
        </div>
      }
      size="lg"
      panelClassName={`om-modal om-journal-modal om-modal--${tone}`}
      headerClassName="om-header"
      overlayClassName="om-overlay"
      bodyClassName="om-body jop-body"
      footerClassName="om-footer"
      footer={
        <div className="om-footer-inner">
          {error ? <StatusNotice tone="error">{error}</StatusNotice> : null}
          <div className="om-footer-actions">
            <button type="button" className="om-btn-ghost" onClick={onClose}>
              Отмена
            </button>
            <button
              type="button"
              className="om-btn-primary"
              onClick={() => {
                setError(null);
                save.mutate();
              }}
              disabled={save.isPending}
            >
              {save.isPending ? (
                <span className="om-btn-spinner" aria-hidden="true" />
              ) : (
                <OmIcon name={modeIcon[mode]} />
              )}
              {save.isPending ? 'Сохраняю…' : 'Сохранить'}
            </button>
          </div>
        </div>
      }
    >
      <div className="om-content jop-content">
        <div className="om-seg jop-tabs" role="group" aria-label="Тип операции">
          {(Object.keys(modeLabels) as Mode[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setMode(value);
                setError(null);
              }}
              className={mode === value ? 'active' : undefined}
              aria-pressed={mode === value}
            >
              <OmIcon name={modeIcon[value]} className="om-icon-sm" />
              <span>{modeLabels[value]}</span>
            </button>
          ))}
        </div>

        <label className="om-wallet-card jop-wallet">
          <span className="om-wallet-ico">
            <OmIcon name="wallet" />
          </span>
          <span className="om-wallet-info">
            <span>Кошелёк для проводки</span>
            <span className="om-wallet-select-wrap">
              <select
                className="om-wallet-select border-0"
                value={effectiveAccountId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  const nextAccount = walletAccounts.find((account) => account.id === nextId);
                  if (nextAccount?.chainCode !== chainCode) {
                    setAssetId('');
                    setAssetInId('');
                    setAssetOutId('');
                  }
                  setAccountId(nextId);
                }}
                disabled={save.isPending}
              >
                {chainAccounts.length === 0 ? <option value="">Нет кошелька</option> : null}
                {chainAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.chainCode ? ` · ${account.chainCode}` : ''}
                  </option>
                ))}
              </select>
            </span>
          </span>
          <OmIcon name="chevron-down" className="om-wallet-chevron" />
        </label>

        {mode === 'exchange' ? (
          <div className="om-stack om-stack--swap jop-exchange">
            <button
              type="button"
              className="om-swap-btn jop-swap-btn"
              onClick={swapExchangeAssets}
              title="Поменять активы местами"
              aria-label="Поменять активы местами"
              disabled={save.isPending}
            >
              <OmIcon name="swap-h" />
            </button>
            <div className="om-amount-card om-pay-card jop-amount-card">
              <div className="om-card-top">
                <span className="om-card-label">Отдаёте</span>
                {selectedIn ? <span className="jop-card-token">{selectedIn.symbol}</span> : null}
              </div>
              <div className="om-amount-row">
                <input
                  className="om-amount-input border-0"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0"
                  aria-label={`Количество ${selectedIn?.symbol ?? ''}`.trim()}
                  disabled={save.isPending}
                />
                {assetSelect(assetInId, setAssetInId, selectedIn, 'Отдаю')}
              </div>
              <div className="om-card-bottom">
                <span>
                  {autoUsdIn ? (
                    <>
                      ≈ <b>{formatUsd(autoUsdIn)}</b>
                    </>
                  ) : (
                    'USD-цена не найдена'
                  )}
                </span>
                {selectedIn && priceIn && positive(priceIn) ? (
                  <span className="om-rate-note">
                    1 {selectedIn.symbol} = ${formatPrice(priceIn)}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="om-amount-card om-pay-card om-receive-card jop-amount-card">
              <div className="om-card-top">
                <span className="om-card-label">Получаете</span>
                {selectedOut ? <span className="jop-card-token">{selectedOut.symbol}</span> : null}
              </div>
              <div className="om-amount-row">
                <input
                  className="om-amount-input border-0"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amountOut}
                  onChange={(event) => setAmountOut(event.target.value)}
                  placeholder="0"
                  aria-label={`Количество ${selectedOut?.symbol ?? ''}`.trim()}
                  disabled={save.isPending}
                />
                {assetSelect(assetOutId, setAssetOutId, selectedOut, 'Получаю')}
              </div>
              <div className="om-card-bottom">
                <span>
                  {autoUsdOut ? (
                    <>
                      ≈ <b>{formatUsd(autoUsdOut)}</b>
                    </>
                  ) : (
                    'USD-цена не найдена'
                  )}
                </span>
                {selectedOut && priceOut && positive(priceOut) ? (
                  <span className="om-rate-note">
                    1 {selectedOut.symbol} = ${formatPrice(priceOut)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div className="jop-single">
            <div className="om-amount-card om-pay-card jop-amount-card">
              <div className="om-card-top">
                <span className="om-card-label">
                  {mode === 'deposit'
                    ? 'Зачисляете на кошелёк'
                    : mode === 'withdrawal'
                      ? 'Списываете с кошелька'
                      : 'Количество для корректировки'}
                </span>
                {selectedAsset ? (
                  <span className="jop-card-token">{selectedAsset.symbol}</span>
                ) : null}
              </div>
              <div className="om-amount-row">
                <input
                  className="om-amount-input border-0"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0"
                  aria-label={`Количество ${selectedAsset?.symbol ?? ''}`.trim()}
                  disabled={save.isPending}
                />
                {assetSelect(assetId, setAssetId, selectedAsset, 'Актив')}
              </div>
              <div className="om-card-bottom">
                <span>
                  {autoUsd ? (
                    <>
                      ≈ <b>{formatUsd(autoUsd)}</b>
                    </>
                  ) : (
                    'USD-цена не найдена'
                  )}
                </span>
                {selectedAsset && priceSingle && positive(priceSingle) ? (
                  <span className="om-rate-note">
                    1 {selectedAsset.symbol} = ${formatPrice(priceSingle)}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="om-line-field jop-money-field">
              <span className="om-lf-label">
                <OmIcon name="dollar" className="om-icon-sm" />
                <span>
                  {mode === 'deposit'
                    ? 'Потрачено USD'
                    : mode === 'withdrawal'
                      ? 'Получено USD'
                      : 'USD-стоимость'}
                  <small>
                    {mode === 'deposit'
                      ? 'Цена покупки актива'
                      : mode === 'withdrawal'
                        ? 'Цена продажи актива'
                        : 'Оценка баланса'}
                  </small>
                </span>
              </span>
              <span className="om-lf-input">
                <span>$</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  className="border-0"
                  aria-label={
                    mode === 'deposit'
                      ? 'Сколько USD потрачено на токены'
                      : mode === 'withdrawal'
                        ? 'Сколько USD получено'
                        : 'USD-стоимость'
                  }
                  value={mode === 'adjustment' ? singleUsd : usdValue}
                  onChange={(event) => setUsdValue(event.target.value)}
                  placeholder={
                    mode === 'adjustment' && autoUsd ? `≈ ${formatUsd(autoUsd)}` : '0.00'
                  }
                  disabled={save.isPending}
                />
              </span>
            </div>

            {mode === 'adjustment' ? (
              <div className="om-line-field jop-reason-field">
                <span className="om-lf-label">
                  <OmIcon name="pencil" className="om-icon-sm" />
                  <span>
                    Причина
                    <small>Коротко опишите изменение</small>
                  </span>
                </span>
                <span className="om-lf-input">
                  <input
                    className="border-0"
                    aria-label="Причина"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Например, комиссия сети"
                    disabled={save.isPending}
                  />
                </span>
              </div>
            ) : null}
          </div>
        )}

        <div className="jop-meta-grid">
          <div className="jop-field">
            <span className="jop-field-label">Дата операции</span>
            <div className="om-soft-field om-date-pill">
              <OmIcon name="calendar" className="om-icon-sm" />
              <DatePicker label="Дата" value={occurredAt} onChange={setOccurredAt} />
            </div>
          </div>
          <div className="jop-field">
            <span className="jop-field-label">Комментарий</span>
            <div className="om-soft-field">
              <OmIcon name="note" className="om-icon-sm" />
              <input
                className="border-0"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Необязательно"
                aria-label="Заметка"
                disabled={save.isPending}
              />
            </div>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
