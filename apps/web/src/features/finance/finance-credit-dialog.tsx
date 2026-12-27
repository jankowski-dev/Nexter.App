import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { ExpressionInput } from '@/components/ui/expression-input';
import { Select } from '@/components/ui/select';
import { createFinanceCreditDrawdown } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { normalizeAmountInput } from '@/lib/expression';
import { Decimal } from 'decimal.js';
import { useState } from 'react';
import { FinanceIcon, accountKindIcon } from './finance-icons';
import { FinanceModalError, FinanceModalFooter, FinanceModalHead } from './finance-modal-kit';
import { rateInputValue } from './finance-view-model';
import type { FinanceAccountWithBalance, FinanceCurrency, FinanceFxRate } from '@nexter/contracts';

function today(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function FinanceCreditDialog({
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
  const [creditAccountId, setCreditAccountId] = useState(creditAccounts[0]?.id ?? '');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<FinanceCurrency>('BYN');
  const [fxRate, setFxRate] = useState('1');
  const [amount, setAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(today());
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [destinationAmount, setDestinationAmount] = useState('');
  const [description, setDescription] = useState('Получение кредита');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedCredit = creditAccounts.find((account) => account.id === creditAccountId);
  const selectedDestination = destinationAccounts.find(
    (account) => account.id === destinationAccountId,
  );
  const creditCurrency = mode === 'existing' ? selectedCredit?.currency : currency;
  const currenciesDiffer =
    Boolean(selectedDestination) && selectedDestination?.currency !== creditCurrency;
  const selectedRate = fxRates.find((rate) => rate.currency === currency);

  async function save(): Promise<void> {
    const normalizedAmount = normalizeAmountInput(amount);
    const normalizedFxRate = normalizeAmountInput(fxRate);
    const normalizedDestinationAmount = normalizeAmountInput(destinationAmount);

    if (!normalizedAmount || (mode === 'new' && !name.trim())) {
      setError('Заполните сумму и название кредита.');
      return;
    }
    if (
      mode === 'new' &&
      currency !== 'BYN' &&
      (!normalizedFxRate || new Decimal(normalizedFxRate).lte(0))
    ) {
      setError('Укажите положительный курс кредита к BYN.');
      return;
    }
    if (currenciesDiffer && !normalizedDestinationAmount) {
      setError('Укажите сумму зачисления в валюте счёта.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await createFinanceCreditDrawdown({
        ...(mode === 'existing'
          ? { creditAccountId }
          : {
              name: name.trim(),
              currency,
              fxRate: currency === 'BYN' ? '1' : normalizedFxRate,
            }),
        amount: normalizedAmount,
        occurredOn,
        destinationAccountId: destinationAccountId || null,
        ...(currenciesDiffer ? { destinationAmount: normalizedDestinationAmount } : {}),
        description: description.trim() || null,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось оформить получение кредита'));
    } finally {
      setSaving(false);
    }
  }

  const creditBalanceTone = selectedCredit?.balance.startsWith('-')
    ? 'fin-debt-value'
    : 'fin-debt-value';
  const projectedDebt =
    mode === 'existing' && selectedCredit && positiveAmount(amount)
      ? new Decimal(selectedCredit.balance).minus(normalizeAmountInput(amount)).toFixed(2)
      : null;
  const destinationOptions = destinationAccounts;

  return (
    <Drawer
      open
      onClose={onClose}
      title="Получить кредит"
      headerStart={
        <FinanceModalHead
          icon="credit"
          tone="amber"
          title="Получить кредит"
          subtitle="Долг увеличивается, но это не попадает в доходы и расходы"
        />
      }
      size="lg"
      panelClassName="fin-modal fin-modal--credit"
      headerClassName="fin-header"
      bodyClassName="fin-body"
      footerClassName="fin-footer"
      footer={
        <FinanceModalFooter
          onClose={onClose}
          onSubmit={() => void save()}
          saving={saving}
          submitLabel="Получить кредит"
          note="Зачисление на счёт не изменит капитал"
        />
      }
    >
      <div className="fin-content">
        <div className="fin-seg-cards" role="group" aria-label="Тип кредита">
          <button
            type="button"
            className={`fin-seg-card${mode === 'existing' ? ' is-active' : ''}`}
            disabled={creditAccounts.length === 0}
            onClick={() => setMode('existing')}
          >
            <span className="fin-seg-icon">
              <FinanceIcon name="credit" className="h-4 w-4" />
            </span>
            <span>
              <b>Существующий кредит</b>
              <small>Добавить к текущему долгу</small>
            </span>
          </button>
          <button
            type="button"
            className={`fin-seg-card${mode === 'new' ? ' is-active' : ''}`}
            onClick={() => setMode('new')}
          >
            <span className="fin-seg-icon">
              <FinanceIcon name="chart" className="h-4 w-4" />
            </span>
            <span>
              <b>Новый кредит</b>
              <small>Создать кредитный счёт</small>
            </span>
          </button>
        </div>

        {mode === 'existing' ? (
          <label className="fin-field">
            <span className="fin-field-label">Кредитный счёт</span>
            <Select
              value={creditAccountId}
              onChange={(event) => setCreditAccountId(event.target.value)}
            >
              {creditAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency} · долг {account.balance}
                </option>
              ))}
            </Select>
            {selectedCredit ? (
              <div className="fin-credit-option">
                <span className="fin-credit-option-icon">
                  <FinanceIcon name="credit" className="h-4 w-4" />
                </span>
                <div className="fin-credit-option-main">
                  <b>{selectedCredit.name}</b>
                  <small>Кредит · {selectedCredit.currency}</small>
                </div>
                <div className={creditBalanceTone}>
                  {selectedCredit.balance} {selectedCredit.currency}
                  <small>текущий долг</small>
                </div>
              </div>
            ) : null}
          </label>
        ) : (
          <div className="fin-grid-2">
            <label className="fin-field">
              <span className="fin-field-label">Название</span>
              <Input
                className="fin-soft-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Кредит на автомобиль"
              />
            </label>
            <div className="fin-field">
              <span className="fin-field-label">Валюта</span>
              <div className="fin-currency-tabs" role="group" aria-label="Валюта кредита">
                {(['BYN', 'USD', 'EUR', 'CNY'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={currency === code}
                    className={`fin-currency-tab${currency === code ? ' is-active' : ''}`}
                    onClick={() => {
                      const nextRate = fxRates.find((rate) => rate.currency === code);
                      setCurrency(code);
                      setFxRate(code === 'BYN' ? '1' : rateInputValue(nextRate?.rate));
                    }}
                  >
                    {code}
                  </button>
                ))}
              </div>
              {currency !== 'BYN' ? (
                <label className="fin-field fin-subfield">
                  <span className="fin-field-label">Курс к BYN</span>
                  <ExpressionInput
                    className="fin-soft-input"
                    value={fxRate}
                    onChange={setFxRate}
                    placeholder="2.965"
                  />
                  {selectedRate ? (
                    <span className="fin-hint">
                      {selectedRate.source === 'manual'
                        ? 'Ручной курс'
                        : `Курс НБРБ на ${selectedRate.rateDate}`}
                    </span>
                  ) : null}
                </label>
              ) : null}
            </div>
          </div>
        )}

        <div className="fin-grid-2">
          <label className="fin-field fin-amount-hero fin-amount-hero--soft fin-amount-hero--compact">
            <span className="fin-amount-top">
              <span className="fin-amount-label">Сумма кредита</span>
              <span className="fin-currency-badge">{creditCurrency ?? 'BYN'}</span>
            </span>
            <ExpressionInput
              className="fin-amount-input"
              aria-label="Сумма кредита"
              value={amount}
              onChange={setAmount}
              placeholder="0,00"
            />
            <div className="fin-quick-chips">
              {['1000', '5000', '10000'].map((value) => (
                <button
                  key={value}
                  type="button"
                  className="fin-chip"
                  onClick={() => setAmount(value)}
                >
                  {new Intl.NumberFormat('ru-RU').format(Number(value))}
                </button>
              ))}
            </div>
          </label>
          <div className="fin-field">
            <span className="fin-field-label">Дата</span>
            <DatePicker label="Дата" value={occurredOn} onChange={setOccurredOn} />
            <label className="fin-field fin-subfield">
              <span className="fin-field-label">Описание</span>
              <Input
                className="fin-soft-input"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Необязательно"
              />
            </label>
          </div>
        </div>

        <label className="fin-field">
          <span className="fin-field-label">Куда зачислить деньги</span>
          <Select
            value={destinationAccountId}
            onChange={(event) => {
              setDestinationAccountId(event.target.value);
              setDestinationAmount('');
            }}
          >
            <option value="">Не зачислять — только увеличить долг</option>
            {destinationOptions.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currency}
              </option>
            ))}
          </Select>
        </label>

        <div className="fin-dest-grid" aria-label="Быстрый выбор счёта зачисления">
          <button
            type="button"
            className={`fin-dest-card${destinationAccountId === '' ? ' is-active' : ''}`}
            onClick={() => {
              setDestinationAccountId('');
              setDestinationAmount('');
            }}
          >
            <span className="fin-dest-icon">
              <FinanceIcon name="x" className="h-4 w-4" />
            </span>
            <b>Не зачислять</b>
            <small>только долг</small>
          </button>
          {destinationAccounts.slice(0, 2).map((account) => (
            <button
              key={account.id}
              type="button"
              className={`fin-dest-card${destinationAccountId === account.id ? ' is-active' : ''}`}
              onClick={() => {
                setDestinationAccountId(account.id);
                setDestinationAmount('');
              }}
            >
              <span className="fin-dest-icon">
                <FinanceIcon name={accountKindIcon[account.kind] ?? 'wallet'} className="h-4 w-4" />
              </span>
              <b>{account.name}</b>
              <small>
                {account.balance} {account.currency}
              </small>
            </button>
          ))}
        </div>

        {currenciesDiffer ? (
          <label className="fin-field">
            <span className="fin-field-label">
              Сумма зачисления в {selectedDestination?.currency}
            </span>
            <ExpressionInput
              className="fin-soft-input"
              value={destinationAmount}
              onChange={setDestinationAmount}
              placeholder="0.00"
            />
          </label>
        ) : null}

        {projectedDebt ? (
          <div className="fin-summary-banner">
            <span>Долг после операции</span>
            <span>
              <b>{selectedCredit?.balance.replace('-', '−')}</b>
              <span className="fin-summary-arrow"> → </span>
              <b className="neg">{projectedDebt.replace('-', '−')} BYN</b>
            </span>
          </div>
        ) : mode === 'existing' && selectedCredit ? (
          <p className="fin-hint">
            Текущий долг: {selectedCredit.balance.replace('-', '')} {selectedCredit.currency}. Долг
            увеличится на {amount || '0'}.
          </p>
        ) : null}

        <FinanceModalError error={error} />
      </div>
    </Drawer>
  );
}

function positiveAmount(value: string): boolean {
  const normalized = normalizeAmountInput(value);
  return Boolean(normalized) && new Decimal(normalized).gt(0);
}
