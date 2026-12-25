import { useMutation } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useState } from 'react';
import type { FinanceAccountWithBalance, FinanceCurrency, FinanceFxRate } from '@nexter/contracts';
import { createFinanceCreditDrawdown, updateFinanceAccount } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  SignalError,
  SignalField,
  SignalIcon,
  SignalModalFooter,
  SignalModalHead,
  SignalOverlay,
  currencySymbol,
  financeNumber,
  financeNumberNorm,
  financeRate4,
  localIsoDate,
  parseDecimal,
  useSignalModal,
} from './signal-finance-shared';

const CREDIT_CURRENCIES: readonly FinanceCurrency[] = ['BYN', 'USD', 'EUR', 'CNY'];

export function SignalFinanceCreditModal({
  accounts,
  fxRates = [],
  onClose,
  onSaved,
}: {
  accounts: FinanceAccountWithBalance[];
  fxRates?: readonly FinanceFxRate[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const creditAccounts = accounts.filter(
    (account) => account.kind === 'credit' && !account.archivedAt,
  );
  const destinationAccounts = accounts.filter(
    (account) => account.kind !== 'credit' && !account.archivedAt,
  );
  const [mode, setMode] = useState<'existing' | 'new'>(
    creditAccounts.length > 0 ? 'existing' : 'new',
  );
  const [existingAccountId, setExistingAccountId] = useState(creditAccounts[0]?.id ?? '');
  const [newName, setNewName] = useState('');
  const [newCurrency, setNewCurrency] = useState<FinanceCurrency>('BYN');
  const [newRateRaw, setNewRateRaw] = useState('1');
  const [newLimitRaw, setNewLimitRaw] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [occurredOn, setOccurredOn] = useState(localIsoDate());
  const [description, setDescription] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState(
    destinationAccounts[0]?.id ?? '',
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  useSignalModal(onClose);

  const selectedCredit = creditAccounts.find((account) => account.id === existingAccountId);
  const destination = destinationAccounts.find((account) => account.id === destinationAccountId);
  const creditCurrency: FinanceCurrency =
    mode === 'existing' ? (selectedCredit?.currency ?? 'BYN') : newCurrency;
  const newRateRow = fxRates.find((rate) => rate.currency === newCurrency);
  const selectedCreditRate = selectedCredit ? new Decimal(selectedCredit.fxRate) : new Decimal(1);
  const newRateDec = parseDecimal(newRateRaw);
  const defaultNewRate = newRateRow?.rate ? new Decimal(newRateRow.rate) : null;
  const effectiveCreditRate =
    mode === 'existing'
      ? selectedCreditRate.gt(0)
        ? selectedCreditRate
        : new Decimal(1)
      : creditCurrency === 'BYN'
        ? new Decimal(1)
        : newRateDec && newRateDec.gt(0)
          ? newRateDec
          : (defaultNewRate ?? new Decimal(1));
  const amountDec = parseDecimal(amountRaw);
  const destinationRate = destination ? new Decimal(destination.fxRate || '1') : new Decimal(1);
  const amountByn = (amountDec ?? new Decimal(0)).mul(effectiveCreditRate);
  const depositAmount =
    destination && destinationRate.gt(0) ? amountByn.div(destinationRate) : new Decimal(0);
  const currenciesDiffer = Boolean(destination) && destination?.currency !== creditCurrency;

  const touchedFlag = (key: string) => Boolean(touched[key]);
  const mark = (key: string) =>
    setTouched((current) => (current[key] ? current : { ...current, [key]: true }));

  const errors: Record<string, string | null> = {};
  if (mode === 'existing' && !selectedCredit) {
    errors.credit = 'Выберите существующий кредитный счёт';
  }
  if (mode === 'new') {
    if (!newName.trim()) errors.newName = 'Введите название кредита';
    else if (
      accounts.some((account) => account.name.toLowerCase() === newName.trim().toLowerCase())
    ) {
      errors.newName = 'Счёт с таким названием уже есть';
    }
    if (newCurrency !== 'BYN' && (!newRateDec || newRateDec.lte(0))) {
      errors.newRate = 'Курс должен быть больше 0';
    }
  }
  if (!amountDec || amountDec.lte(0)) {
    errors.amount = !amountRaw.trim() ? 'Укажите сумму кредита' : 'Сумма должна быть больше 0';
  }
  if (destinationAccountId && !destination) {
    errors.deposit = 'Выберите счёт зачисления';
  }
  if (!occurredOn) errors.date = 'Укажите дату';

  let existingAvailable: Decimal | null = null;
  if (mode === 'existing' && selectedCredit && selectedCredit.creditLimit != null) {
    const limit = new Decimal(selectedCredit.creditLimit);
    const debt = Decimal.max(new Decimal(0), new Decimal(selectedCredit.balance).neg());
    existingAvailable = Decimal.max(new Decimal(0), limit.minus(debt));
    if (
      amountDec &&
      amountDec.gt(0) &&
      !errors.amount &&
      amountDec.gt(existingAvailable.plus('0.005'))
    ) {
      errors.amount = `Превышает доступный кредитный лимит: доступно ${financeNumber(existingAvailable.toFixed(2), 2)} ${creditCurrency}`;
    }
  }

  let newLimitDec: Decimal | null = null;
  if (mode === 'new') {
    if (!newLimitRaw.trim()) {
      newLimitDec = amountDec && amountDec.gt(0) ? amountDec : null;
    } else {
      const parsed = parseDecimal(newLimitRaw);
      if (!parsed || parsed.lte(0)) {
        errors.newLimit = 'Лимит должен быть больше 0';
      } else {
        newLimitDec = parsed;
        if (amountDec && amountDec.gt(0) && parsed.lt(amountDec)) {
          errors.newLimit = 'Лимит не может быть меньше суммы кредита';
        }
      }
    }
  }

  if (
    destination &&
    currenciesDiffer &&
    amountDec &&
    amountDec.gt(0) &&
    depositAmount.toDecimalPlaces(2).lte(0)
  ) {
    errors.amount = 'Сумма слишком мала для зачисления';
  }

  const hasErrors = Object.values(errors).some(Boolean);

  function chooseMode(next: 'existing' | 'new'): void {
    setMode(next);
    setTouched({});
  }

  function chooseCurrency(next: FinanceCurrency): void {
    setNewCurrency(next);
    if (next === 'BYN') {
      setNewRateRaw('1');
    } else {
      const row = fxRates.find((rate) => rate.currency === next);
      setNewRateRaw(row?.rate ? row.rate.replace(/0+$/, '').replace(/\.$/, '') : '');
    }
    mark('newRate');
  }

  const beforeDebt = selectedCredit ? new Decimal(selectedCredit.balance) : new Decimal(0);
  const afterDebt = beforeDebt.minus(amountDec && amountDec.gt(0) ? amountDec : 0);
  const limitForPreview =
    mode === 'new'
      ? newLimitDec
      : selectedCredit?.creditLimit != null
        ? new Decimal(selectedCredit.creditLimit)
        : null;
  const afterLimit = limitForPreview != null ? limitForPreview.minus(afterDebt.abs()) : null;
  const depBeforeBase = destination ? new Decimal(destination.balanceBase) : new Decimal(0);
  const depAfterBase = depBeforeBase.plus(amountDec && amountDec.gt(0) ? amountByn : 0);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!amountDec) throw new Error('missing amount');
      const response = await createFinanceCreditDrawdown({
        ...(mode === 'existing'
          ? { creditAccountId: existingAccountId }
          : {
              name: newName.trim(),
              currency: newCurrency,
              fxRate: newCurrency === 'BYN' ? '1' : effectiveCreditRate.toFixed(8),
            }),
        amount: amountDec.toFixed(2),
        occurredOn,
        destinationAccountId: destination ? destination.id : null,
        ...(destination && currenciesDiffer
          ? { destinationAmount: depositAmount.toDecimalPlaces(2).toFixed(2) }
          : {}),
        description: description.trim() || null,
      });
      if (mode === 'new' && newLimitDec && newLimitDec.gt(0)) {
        await updateFinanceAccount(response.account.id, {
          creditLimit: newLimitDec.toFixed(2),
        });
      }
      return response;
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (error) => {
      setApiError(toRussianError(error, 'Не удалось оформить получение кредита'));
    },
  });

  function submit(): void {
    setTouched({
      credit: true,
      newName: true,
      newRate: true,
      newLimit: true,
      amount: true,
      deposit: true,
      date: true,
    });
    if (hasErrors) return;
    setApiError(null);
    saveMutation.mutate();
  }

  const amountMark = creditCurrency === 'BYN' ? undefined : currencySymbol(creditCurrency);
  const newRateDisplay = defaultNewRate ? financeRate4(defaultNewRate.toFixed(8)) : '—';
  const previewDepositAccount = destination ? destination.name : 'Не зачислять';

  return (
    <SignalOverlay onClose={onClose}>
      <div
        className="modal size-820 fin-modal fin-credit-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Получить кредит"
        tabIndex={-1}
        data-modal-type="credit"
      >
        <SignalModalHead
          title="Получить кредит"
          identity={
            <span className="m-head-glyph lavender">
              <SignalIcon name="credit-card" size={18} />
            </span>
          }
          onClose={onClose}
        />
        <div className="modal-body pad">
          <div className="m-body-grid">
            <div className="m-form-col">
              <section className="m-section fin-credit-section fin-credit-mode-section">
                <div className="m-seg lg fin-credit-mode" role="tablist" aria-label="Режим кредита">
                  <button
                    type="button"
                    className={mode === 'existing' ? 'active' : ''}
                    role="tab"
                    aria-selected={mode === 'existing'}
                    onClick={() => chooseMode('existing')}
                  >
                    Существующий кредит
                  </button>
                  <button
                    type="button"
                    className={mode === 'new' ? 'active' : ''}
                    role="tab"
                    aria-selected={mode === 'new'}
                    onClick={() => chooseMode('new')}
                  >
                    Новый кредит
                  </button>
                </div>
              </section>

              {mode === 'existing' ? (
                <section className="m-section fin-credit-section">
                  {creditAccounts.length > 0 ? (
                    <label className="m-field">
                      <select
                        className="m-select"
                        aria-label="Кредитный счёт"
                        value={existingAccountId}
                        onChange={(event) => {
                          setExistingAccountId(event.target.value);
                          mark('credit');
                        }}
                      >
                        {creditAccounts.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name} · долг{' '}
                            {financeNumber(new Decimal(account.balance).abs().toFixed(2), 2)}{' '}
                            {account.currency}
                            {account.creditLimit != null
                              ? ` · лимит ${financeNumber(account.creditLimit, 0)} ${account.currency}`
                              : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <div className="m-hint">Кредитных счетов нет — выберите «Новый кредит».</div>
                  )}
                  {touchedFlag('credit') && errors.credit ? (
                    <div className="m-error">{errors.credit}</div>
                  ) : null}
                </section>
              ) : (
                <section className="m-section fin-credit-section">
                  <div className="m-form-grid-2">
                    <SignalField
                      label="Название кредита"
                      value={newName}
                      onChange={(value) => {
                        setNewName(value);
                        mark('newName');
                      }}
                      onBlur={() => mark('newName')}
                      placeholder="Например, Автокредит"
                      error={touchedFlag('newName') ? errors.newName : null}
                      ariaLabel="Название кредита"
                    />
                    <div className="m-field">
                      <span className="m-field-label">Валюта</span>
                      <div className="m-seg lg">
                        {CREDIT_CURRENCIES.map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            className={newCurrency === cur ? 'active' : ''}
                            aria-pressed={newCurrency === cur}
                            onClick={() => chooseCurrency(cur)}
                          >
                            {cur}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="m-form-grid-2" style={{ marginTop: 10 }}>
                    <SignalField
                      label="Кредитный лимит"
                      value={newLimitRaw}
                      onChange={(value) => {
                        setNewLimitRaw(value);
                        mark('newLimit');
                      }}
                      onBlur={() => mark('newLimit')}
                      placeholder="Равен сумме"
                      suffix={newCurrency}
                      inputMode="decimal"
                      error={touchedFlag('newLimit') ? errors.newLimit : null}
                      ariaLabel="Кредитный лимит"
                    />
                    {newCurrency !== 'BYN' ? (
                      <SignalField
                        label={`Курс к BYN (НБРБ ${newRateDisplay})`}
                        value={newRateRaw}
                        onChange={(value) => {
                          setNewRateRaw(value);
                          mark('newRate');
                        }}
                        onBlur={() => mark('newRate')}
                        suffix="BYN"
                        inputMode="decimal"
                        error={touchedFlag('newRate') ? errors.newRate : null}
                        ariaLabel="Курс к BYN"
                      />
                    ) : null}
                  </div>
                </section>
              )}

              <section className="m-section fin-credit-section">
                <div
                  className={
                    touchedFlag('amount') && errors.amount
                      ? 'm-amount-card has-error'
                      : 'm-amount-card'
                  }
                >
                  <div className="m-amount-label">
                    Сумма кредита <span className="muted">· {creditCurrency}</span>
                  </div>
                  <div className="m-amount-line">
                    {amountMark ? <span className="m-currency">{amountMark}</span> : null}
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={amountRaw}
                      placeholder="0"
                      aria-label="Сумма кредита"
                      autoFocus
                      onChange={(event) => {
                        setAmountRaw(event.target.value);
                        mark('amount');
                      }}
                      onBlur={() => mark('amount')}
                    />
                    <span className="m-amount-tag">{creditCurrency}</span>
                  </div>
                  {touchedFlag('amount') && errors.amount ? (
                    <div className="m-error">{errors.amount}</div>
                  ) : null}
                </div>
                <div className="m-form-grid-2" style={{ marginTop: 10 }}>
                  <label className="m-field">
                    <span className="m-field-label">Дата получения</span>
                    <input
                      className={
                        touchedFlag('date') && errors.date ? 'm-input has-error' : 'm-input'
                      }
                      type="date"
                      value={occurredOn}
                      aria-label="Дата получения"
                      onChange={(event) => {
                        setOccurredOn(event.target.value);
                        mark('date');
                      }}
                      onBlur={() => mark('date')}
                    />
                    {touchedFlag('date') && errors.date ? (
                      <span className="m-error">{errors.date}</span>
                    ) : null}
                  </label>
                  <SignalField
                    label="Описание"
                    value={description}
                    onChange={setDescription}
                    placeholder="Необязательно"
                    ariaLabel="Описание"
                  />
                </div>
              </section>

              <section className="m-section fin-credit-section">
                {destinationAccounts.length > 0 ? (
                  <label className="m-field">
                    <span className="m-field-label">Счёт зачисления</span>
                    <select
                      className="m-select"
                      aria-label="Счёт зачисления"
                      value={destinationAccountId}
                      onChange={(event) => {
                        setDestinationAccountId(event.target.value);
                        mark('deposit');
                      }}
                    >
                      <option value="">Не зачислять — только увеличить долг</option>
                      {destinationAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} · {financeNumber(account.balanceBase, 2)} BYN
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="m-hint">Нет доступных счетов для зачисления</div>
                )}
                {touchedFlag('deposit') && errors.deposit ? (
                  <div className="m-error">{errors.deposit}</div>
                ) : null}
              </section>
              <SignalError error={apiError} />
            </div>

            <aside className="ticket-summary">
              <div className="summary-title">После получения</div>
              <div className="summary-block">
                <div className="m-block-title">Долг по кредиту</div>
                <div className="m-kv">
                  <span>
                    {mode === 'existing'
                      ? (selectedCredit?.name ?? 'Кредитный счёт')
                      : newName.trim() || 'Новый кредит'}
                  </span>
                  <b>
                    {financeNumberNorm(beforeDebt.toFixed(2), 2)} {creditCurrency}
                  </b>
                </div>
                <div className="m-balance-flow">
                  <span>
                    {financeNumberNorm(beforeDebt.toFixed(2), 2)} {creditCurrency}
                  </span>
                  <span className="flow-arrow">→</span>
                  <span className="flow-after neg">
                    {financeNumberNorm(afterDebt.toFixed(2), 2)} {creditCurrency}
                  </span>
                </div>
                {limitForPreview && limitForPreview.gt(0) ? (
                  <div className="m-kv" style={{ marginTop: 6 }}>
                    <span>Доступный лимит</span>
                    <b>
                      {financeNumber(
                        Decimal.max(new Decimal(0), afterLimit ?? new Decimal(0)).toFixed(2),
                        0,
                      )}{' '}
                      {creditCurrency}
                    </b>
                  </div>
                ) : null}
              </div>
              <div className="summary-block">
                <div className="m-block-title">Зачисление на счёт</div>
                <div className="m-kv">
                  <span>{previewDepositAccount}</span>
                  <b>{financeNumber(depBeforeBase.toFixed(2), 2)} BYN</b>
                </div>
                <div className="m-balance-flow">
                  <span>{financeNumber(depBeforeBase.toFixed(2), 2)} BYN</span>
                  <span className="flow-arrow">→</span>
                  <span className="flow-after pos">
                    {financeNumber(depAfterBase.toFixed(2), 2)} BYN
                  </span>
                </div>
                {destination ? (
                  <div className="m-kv" style={{ marginTop: 6 }}>
                    <span>Зачисление</span>
                    <b>
                      {financeNumber(
                        (depositAmount.isFinite() ? depositAmount : new Decimal(0)).toFixed(2),
                        2,
                      )}{' '}
                      {destination.currency}
                    </b>
                  </div>
                ) : null}
              </div>
              <div className="summary-block">
                <div className="m-block-title">Влияние</div>
                <div className="m-kv">
                  <span>Чистый капитал</span>
                  <b>не меняется</b>
                </div>
                <div className="m-kv">
                  <span>Доходы месяца</span>
                  <b>не меняются</b>
                </div>
                <div className="m-kv">
                  <span>Долг / лимит</span>
                  <b>
                    {limitForPreview && limitForPreview.gt(0)
                      ? `${financeNumber(afterDebt.abs().toFixed(2), 2)} / ${financeNumber(limitForPreview.toFixed(2), 0)} ${creditCurrency}`
                      : `${financeNumber(afterDebt.abs().toFixed(2), 2)} ${creditCurrency}`}
                  </b>
                </div>
              </div>
            </aside>
          </div>
        </div>
        <SignalModalFooter
          note="Зачисление на счёт не изменит капитал"
          onClose={onClose}
          onSubmit={submit}
          submitLabel="Получить кредит"
          saving={saveMutation.isPending}
          disabled={hasErrors}
        />
      </div>
    </SignalOverlay>
  );
}
