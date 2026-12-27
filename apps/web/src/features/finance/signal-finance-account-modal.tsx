import { useMutation } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useState } from 'react';
import type {
  FinanceAccount,
  FinanceAccountKind,
  FinanceCurrency,
  FinanceFxRate,
} from '@nexter/contracts';
import { createFinanceAccount, updateFinanceAccount } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  SIGNAL_ACCOUNT_KINDS,
  SignalError,
  SignalField,
  SignalIcon,
  SignalModalFooter,
  SignalModalHead,
  SignalOverlay,
  backendAccountKind,
  currencySymbol,
  financeNumberNorm,
  financeRate4,
  localIsoDate,
  parseDecimal,
  shortDateLabel,
  signalAccountKindFromAccount,
  signalAccountKindMeta,
  trimDecimalInput,
  useSignalModal,
  type SignalAccountKind,
} from './signal-finance-shared';

const CURRENCIES: readonly FinanceCurrency[] = ['BYN', 'USD', 'EUR', 'CNY'];

export function SignalFinanceAccountModal({
  account,
  accounts = [],
  fxRates = [],
  onClose,
  onSaved,
}: {
  account?: FinanceAccount;
  accounts?: FinanceAccount[];
  fxRates?: readonly FinanceFxRate[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(account);
  const [name, setName] = useState(account?.name ?? '');
  const [kindUi, setKindUi] = useState<SignalAccountKind>(
    account ? signalAccountKindFromAccount(account) : 'card',
  );
  const [currency, setCurrency] = useState<FinanceCurrency>(account?.currency ?? 'BYN');
  const [balanceRaw, setBalanceRaw] = useState(
    account ? trimDecimalInput(account.openingBalance, 2) : '0',
  );
  const [openingDate, setOpeningDate] = useState(account?.openingDate ?? localIsoDate());
  const [rateRaw, setRateRaw] = useState(
    account ? (account.currency === 'BYN' ? '1' : trimDecimalInput(account.fxRate, 8)) : '1',
  );
  const [creditLimitRaw, setCreditLimitRaw] = useState(
    account?.creditLimit != null ? trimDecimalInput(account.creditLimit, 2) : '',
  );
  const [include, setInclude] = useState(account?.includeInCapital ?? true);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  useSignalModal(onClose);

  const kindMeta = signalAccountKindMeta(kindUi);
  const rateRow = fxRates.find((rate) => rate.currency === currency);
  const defaultRateValue = rateRow?.rate ?? null;
  const balanceDec = parseDecimal(balanceRaw);
  const creditLimitDec = creditLimitRaw.trim() ? parseDecimal(creditLimitRaw) : null;
  const rateDec =
    currency === 'BYN'
      ? new Decimal(1)
      : (parseDecimal(rateRaw) ?? (defaultRateValue ? new Decimal(defaultRateValue) : null));
  const effectiveRate =
    rateDec && rateDec.gt(0)
      ? rateDec
      : defaultRateValue
        ? new Decimal(defaultRateValue)
        : new Decimal(1);
  const balanceByn = balanceDec ? balanceDec.mul(effectiveRate) : new Decimal(0);

  const errors: Record<string, string | null> = {};
  const trimmedName = name.trim();
  if (!trimmedName) {
    errors.name = 'Введите название счёта';
  } else if (
    accounts.some(
      (item) => item.id !== account?.id && item.name.toLowerCase() === trimmedName.toLowerCase(),
    )
  ) {
    errors.name = 'Счёт с таким названием уже есть';
  }
  if (!balanceDec) errors.balance = 'Укажите остаток (можно 0)';
  else if (kindUi !== 'credit' && balanceDec.lt(0)) {
    errors.balance = 'Отрицательный остаток возможен только для кредитного счёта';
  }
  if (currency !== 'BYN' && (!rateDec || rateDec.lte(0))) {
    errors.rate = 'Курс должен быть больше 0';
  }
  if (kindUi === 'credit') {
    if (creditLimitRaw.trim() !== '' && !creditLimitDec) {
      errors.creditLimit = 'Лимит должен быть числом';
    } else if (creditLimitDec && creditLimitDec.lt(0)) {
      errors.creditLimit = 'Лимит не может быть отрицательным';
    } else if (
      creditLimitDec &&
      balanceDec &&
      balanceDec.lt(0) &&
      balanceDec.abs().gt(creditLimitDec.plus('0.005'))
    ) {
      errors.creditLimit = 'Лимит не может быть меньше текущего долга';
    }
  }
  if (!openingDate) errors.startDate = 'Укажите дату начала учёта';
  const hasErrors = Object.values(errors).some(Boolean);

  function markTouched(field: string): void {
    setTouched((current) => (current[field] ? current : { ...current, [field]: true }));
  }

  function chooseCurrency(next: FinanceCurrency): void {
    setCurrency(next);
    if (next === 'BYN') {
      setRateRaw('1');
      if (kindUi === 'fx') setKindUi('bank');
    } else {
      const nextRate = fxRates.find((rate) => rate.currency === next);
      setRateRaw(nextRate?.rate ? trimDecimalInput(nextRate.rate, 6) : '');
    }
    markTouched('rate');
  }

  function chooseKind(next: SignalAccountKind): void {
    setKindUi(next);
    if (next === 'fx' && currency === 'BYN') {
      setCurrency('USD');
      const nextRate = fxRates.find((rate) => rate.currency === 'USD');
      setRateRaw(nextRate?.rate ? trimDecimalInput(nextRate.rate, 6) : '');
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!balanceDec) throw new Error('missing balance');
      const rateString =
        currency === 'BYN' ? '1' : trimDecimalInput(effectiveRate.toFixed(8), 8) || '1';
      const common = {
        name: trimmedName,
        kind: backendAccountKind(kindUi) as FinanceAccountKind,
        currency,
        openingBalance: balanceDec.toFixed(2),
        openingDate,
        fxRate: rateString,
        creditLimit:
          kindUi === 'credit' ? (creditLimitDec ? creditLimitDec.toFixed(2) : null) : null,
      };
      if (account) {
        return updateFinanceAccount(account.id, {
          ...common,
          includeInCapital: include,
        });
      }
      const created = await createFinanceAccount(common);
      if (!include) {
        return updateFinanceAccount(created.id, { includeInCapital: false });
      }
      return created;
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (error) => {
      setApiError(toRussianError(error, 'Не удалось сохранить счёт'));
    },
  });

  function submit(): void {
    setTouched({
      name: true,
      balance: true,
      rate: true,
      creditLimit: true,
      startDate: true,
    });
    if (hasErrors) return;
    setApiError(null);
    saveMutation.mutate();
  }

  const title = isEdit ? 'Изменить счёт' : 'Новый счёт';
  const balanceTone = balanceByn.lt(0) ? 'danger' : balanceByn.eq(0) ? 'zinc' : 'success';
  const curMark = currency === 'BYN' ? undefined : currencySymbol(currency);
  const datePreview = openingDate ? shortDateLabel(openingDate) || openingDate : '—';

  return (
    <SignalOverlay onClose={onClose}>
      <div
        className="modal size-800 fin-modal fin-account-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-modal-type="account"
      >
        <SignalModalHead
          title={title}
          identity={
            <span className="m-head-glyph ice">
              <SignalIcon name="wallet2" size={18} />
            </span>
          }
          onClose={onClose}
        />
        <div className="modal-body pad">
          <div className="m-body-grid">
            <div className="m-form-col">
              <section className="m-section fin-account-section">
                <label className="m-field">
                  <input
                    className={touched.name && errors.name ? 'm-input has-error' : 'm-input'}
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={name}
                    placeholder="Например, Карта для поездок"
                    aria-label="Название счёта"
                    maxLength={80}
                    autoFocus
                    onChange={(event) => {
                      setName(event.target.value);
                      markTouched('name');
                    }}
                    onBlur={() => markTouched('name')}
                  />
                  {touched.name && errors.name ? (
                    <span className="m-error">{errors.name}</span>
                  ) : null}
                </label>
                <div className="m-field" style={{ marginTop: 10 }}>
                  <span className="m-field-label">Тип счёта</span>
                  <div className="m-kind-grid">
                    {SIGNAL_ACCOUNT_KINDS.map((kind) => (
                      <button
                        key={kind.id}
                        type="button"
                        className={kindUi === kind.id ? 'm-kind-tile active' : 'm-kind-tile'}
                        aria-pressed={kindUi === kind.id}
                        onClick={() => chooseKind(kind.id)}
                      >
                        <SignalIcon name={kind.icon} size={17} />
                        <span>{kind.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
              <section className="m-section fin-account-section">
                <div className="m-seg lg">
                  {CURRENCIES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className={currency === code ? 'active' : ''}
                      aria-pressed={currency === code}
                      onClick={() => chooseCurrency(code)}
                    >
                      {code}
                    </button>
                  ))}
                </div>
                <div className="m-form-grid-2" style={{ marginTop: 10 }}>
                  <SignalField
                    label={
                      kindUi === 'credit'
                        ? 'Текущая задолженность (отрицательная)'
                        : 'Начальный / текущий остаток'
                    }
                    value={balanceRaw}
                    onChange={(value) => {
                      setBalanceRaw(value);
                      markTouched('balance');
                    }}
                    onBlur={() => markTouched('balance')}
                    prefix={curMark}
                    suffix={currency}
                    placeholder="0"
                    inputMode="decimal"
                    error={touched.balance ? errors.balance : null}
                    ariaLabel={kindUi === 'credit' ? 'Текущая задолженность' : 'Начальный остаток'}
                  />
                  <label className="m-field">
                    <span className="m-field-label">Дата начала учёта</span>
                    <input
                      className={
                        touched.startDate && errors.startDate ? 'm-input has-error' : 'm-input'
                      }
                      type="date"
                      value={openingDate}
                      aria-label="Дата начала учёта"
                      onChange={(event) => {
                        setOpeningDate(event.target.value);
                        markTouched('startDate');
                      }}
                      onBlur={() => markTouched('startDate')}
                    />
                    {touched.startDate && errors.startDate ? (
                      <span className="m-error">{errors.startDate}</span>
                    ) : null}
                  </label>
                </div>
                <div className="m-form-grid-2" style={{ marginTop: 10 }}>
                  {currency !== 'BYN' ? (
                    <SignalField
                      label={`Курс к BYN (НБРБ ${defaultRateValue ? financeRate4(defaultRateValue) : '—'})`}
                      value={rateRaw}
                      onChange={(value) => {
                        setRateRaw(value);
                        markTouched('rate');
                      }}
                      onBlur={() => markTouched('rate')}
                      suffix="BYN"
                      inputMode="decimal"
                      error={touched.rate ? errors.rate : null}
                      ariaLabel="Курс к BYN"
                    />
                  ) : (
                    <div className="m-field">
                      <span className="m-field-label">Курс к BYN</span>
                      <div className="m-readonly-value">1 BYN · базисная валюта</div>
                    </div>
                  )}
                  {kindUi === 'credit' ? (
                    <SignalField
                      label="Кредитный лимит (необязательно)"
                      value={creditLimitRaw}
                      onChange={(value) => {
                        setCreditLimitRaw(value);
                        markTouched('creditLimit');
                      }}
                      onBlur={() => markTouched('creditLimit')}
                      prefix={curMark}
                      suffix={currency}
                      placeholder="5000"
                      inputMode="decimal"
                      error={touched.creditLimit ? errors.creditLimit : null}
                      ariaLabel="Кредитный лимит"
                    />
                  ) : (
                    <div className="m-field">
                      <span className="m-field-label">Учёт в капитале</span>
                      <div className="m-switch-box">
                        <button
                          type="button"
                          className="switch"
                          role="switch"
                          aria-checked={include}
                          aria-label="Учитывать в капитале"
                          onClick={() => setInclude((value) => !value)}
                        >
                          <i />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {kindUi === 'credit' ? (
                  <div className="m-field" style={{ marginTop: 10 }}>
                    <span className="m-field-label">Учёт в капитале</span>
                    <div className="m-switch-box">
                      <button
                        type="button"
                        className="switch"
                        role="switch"
                        aria-checked={include}
                        aria-label="Учитывать в капитале"
                        onClick={() => setInclude((value) => !value)}
                      >
                        <i />
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
              <SignalError error={apiError} />
            </div>
            <aside className="ticket-summary">
              <div className="summary-title">Превью счёта</div>
              <div className="m-account-preview">
                <span className={`acct-badge lg ${balanceTone}`}>
                  <SignalIcon name={kindMeta.icon} size={17} />
                </span>
                <div className="m-account-preview-main">
                  <b>{trimmedName || 'Новый счёт'}</b>
                  <small>
                    {kindMeta.label} · {currency}
                    {include ? ' · в капитале' : ' · вне капитала'}
                  </small>
                </div>
              </div>
              <div className={`summary-total ${balanceByn.lt(0) ? 'neg' : 'pos'}`}>
                <span>Баланс</span>
                <b>
                  {financeNumberNorm(balanceDec ? balanceDec.toFixed(2) : '0', 2)} {currency}
                </b>
              </div>
              <div className="m-kv">
                <span>В пересчёте на BYN</span>
                <b>{financeNumberNorm(balanceByn.toFixed(2), 2)} BYN</b>
              </div>
              {currency !== 'BYN' ? (
                <div className="m-kv">
                  <span>Курс</span>
                  <b>
                    1 {currency} = {financeRate4(effectiveRate.toFixed(8))} BYN
                  </b>
                </div>
              ) : null}
              <div className="m-kv">
                <span>Дата начала учёта</span>
                <b>{datePreview}</b>
              </div>
              {kindUi === 'credit' ? (
                <>
                  <div className="m-kv">
                    <span>Кредитный лимит</span>
                    <b>
                      {creditLimitDec && creditLimitDec.gt(0)
                        ? `${financeNumberNorm(creditLimitDec.toFixed(2), 0)} ${currency}`
                        : 'не задан'}
                    </b>
                  </div>
                  <div className="m-kv">
                    <span>Доступно</span>
                    <b>
                      {creditLimitDec && creditLimitDec.gt(0)
                        ? `${financeNumberNorm(
                            Decimal.max(
                              new Decimal(0),
                              creditLimitDec.plus(balanceDec ?? new Decimal(0)),
                            ).toFixed(2),
                            0,
                          )} ${currency}`
                        : '—'}
                    </b>
                  </div>
                </>
              ) : null}
            </aside>
          </div>
        </div>
        <SignalModalFooter
          note="Счёт сохранится в вашем профиле"
          onClose={onClose}
          onSubmit={submit}
          submitLabel={isEdit ? 'Сохранить счёт' : 'Добавить счёт'}
          saving={saveMutation.isPending}
          disabled={hasErrors}
        />
      </div>
    </SignalOverlay>
  );
}
