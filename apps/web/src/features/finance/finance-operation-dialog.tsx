import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { ExpressionInput } from '@/components/ui/expression-input';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  createFinanceTransaction,
  createFinanceTransfer,
  fetchFinanceCategorySuggestions,
  updateFinanceTransaction,
  updateFinanceTransfer,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { normalizeAmountInput } from '@/lib/expression';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionKind,
  FinanceTransfer,
  FinanceTransferKind,
} from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useState } from 'react';
import { FinanceAccountOption } from './finance-account-option';
import { FinanceIcon } from './finance-icons';
import {
  FinanceModalError,
  FinanceModalFooter,
  FinanceModalHead,
  type FinanceModalTone,
} from './finance-modal-kit';
import { FinanceCategoryPicker } from './finance-category-picker';
import {
  accountOptionLabel,
  operationKindLabels,
  resolveOperationTitle,
  type FinanceOperationKind,
} from './finance-operation';
import { categoryColorClass } from './category-colors';

const transferKindLabels: Record<FinanceTransferKind, string> = {
  exchange: 'Обмен валют',
  card_topup: 'Пополнение карты',
  credit: 'Кредит / погашение',
  other: 'Другое',
};

function today(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function OperationTypeSwitch({
  value,
  onChange,
  disabled,
}: {
  value: FinanceOperationKind;
  onChange: (value: FinanceOperationKind) => void;
  disabled: boolean;
}) {
  const kinds: Array<{
    value: FinanceOperationKind;
    icon: 'arrowUp' | 'arrowDown' | 'swap';
    tone: string;
  }> = [
    { value: 'expense', icon: 'arrowUp', tone: 'rose' },
    { value: 'income', icon: 'arrowDown', tone: 'green' },
    { value: 'transfer', icon: 'swap', tone: 'primary' },
  ];

  return (
    <div className="fin-type-tabs" role="group" aria-label="Тип операции">
      {kinds.map((item) => (
        <button
          key={item.value}
          type="button"
          disabled={disabled}
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
          className={`fin-type-tab${value === item.value ? ` is-active fin-type-tab--${item.tone}` : ''}`}
        >
          <FinanceIcon name={item.icon} className="h-4 w-4" />
          {operationKindLabels[item.value]}
        </button>
      ))}
    </div>
  );
}

export function FinanceOperationDialog({
  kind: initialKind = 'expense',
  transaction,
  transfer,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  kind?: FinanceOperationKind;
  transaction?: FinanceTransaction;
  transfer?: FinanceTransfer;
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const locked = Boolean(transaction || transfer);
  const [kind, setKind] = useState<FinanceOperationKind>(
    transfer ? 'transfer' : (transaction?.kind ?? initialKind),
  );
  const [occurredOn, setOccurredOn] = useState(
    transaction?.occurredOn ?? transfer?.occurredOn ?? today(),
  );
  const [accountId, setAccountId] = useState(
    transaction?.accountId ?? accounts.find((account) => !account.archivedAt)?.id ?? '',
  );
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [amount, setAmount] = useState(transaction?.amount ?? '');
  const [title, setTitle] = useState(transaction?.title ?? '');
  const [transferKind, setTransferKind] = useState<FinanceTransferKind>(
    transfer?.kind ?? 'card_topup',
  );
  const [fromAccountId, setFromAccountId] = useState(
    transfer?.fromAccountId ?? accounts.find((account) => !account.archivedAt)?.id ?? '',
  );
  const [toAccountId, setToAccountId] = useState(
    transfer?.toAccountId ?? accounts.filter((account) => !account.archivedAt)[1]?.id ?? '',
  );
  const [fromAmount, setFromAmount] = useState(transfer?.fromAmount ?? '');
  const [toAmount, setToAmount] = useState(transfer?.toAmount ?? '');
  const [description, setDescription] = useState(
    transaction?.description ?? transfer?.description ?? '',
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const availableAccounts = accounts.filter(
    (account) =>
      !account.archivedAt ||
      account.id === transaction?.accountId ||
      account.id === transfer?.fromAccountId ||
      account.id === transfer?.toAccountId,
  );
  const availableCategories = categories.filter(
    (category) =>
      category.kind === kind && (!category.archivedAt || category.id === transaction?.categoryId),
  );
  const suggestions = useQuery({
    queryKey: ['finance-category-suggestions', kind],
    queryFn: () => fetchFinanceCategorySuggestions(kind === 'income' ? 'income' : 'expense', 5),
    enabled: kind !== 'transfer',
    staleTime: 60_000,
  });
  const quickCategories = (suggestions.data?.categories ?? availableCategories)
    .filter((category) => category.kind === kind)
    .slice(0, 5);
  const selectedCategory = availableCategories.find((category) => category.id === categoryId);
  const selectedFrom = accounts.find((account) => account.id === fromAccountId);
  const selectedTo = accounts.find((account) => account.id === toAccountId);
  const renderAccountOption = (option: SelectOption) => {
    const account = availableAccounts.find((item) => item.id === option.value);
    return account ? <FinanceAccountOption account={account} /> : option.label;
  };

  function changeKind(next: FinanceOperationKind): void {
    if (locked || next === kind) return;
    setKind(next);
    setCategoryId('');
  }

  function changeFromAmount(value: string): void {
    setFromAmount(value);
    if (selectedFrom && selectedTo && selectedFrom.currency === selectedTo.currency) {
      setToAmount(value);
    }
  }

  async function save(): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      if (kind === 'transfer') {
        const normalizedFrom = normalizeAmountInput(fromAmount);
        const normalizedTo = normalizeAmountInput(toAmount);
        if (!fromAccountId || !toAccountId || !normalizedFrom || !normalizedTo) {
          setError('Заполните счета и суммы.');
          return;
        }
        const body = {
          kind: transferKind,
          occurredOn,
          fromAccountId,
          toAccountId,
          fromAmount: normalizedFrom,
          toAmount: normalizedTo,
          description: description.trim() || null,
        };
        if (transfer) await updateFinanceTransfer(transfer.id, body);
        else await createFinanceTransfer(body);
      } else {
        const normalizedAmount = normalizeAmountInput(amount);
        if (!normalizedAmount || !accountId) {
          setError('Заполните сумму и счёт.');
          return;
        }
        const body = {
          kind: kind as FinanceTransactionKind,
          occurredOn,
          accountId,
          categoryId: categoryId || null,
          amount: normalizedAmount,
          title: resolveOperationTitle(
            title,
            selectedCategory?.name,
            kind as FinanceTransactionKind,
          ),
          description: description.trim() || null,
        };
        if (transaction) await updateFinanceTransaction(transaction.id, body);
        else await createFinanceTransaction(body);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось сохранить операцию'));
    } finally {
      setSaving(false);
    }
  }

  const tone: FinanceModalTone =
    kind === 'transfer' ? 'primary' : kind === 'income' ? 'green' : 'rose';
  const heading = transfer
    ? 'Изменить перевод'
    : transaction
      ? 'Изменить операцию'
      : 'Новая операция';
  const subtitle = locked
    ? 'Тип существующей записи изменить нельзя'
    : kind === 'transfer'
      ? 'Перевод между счетами · без изменения капитала'
      : kind === 'income'
        ? 'Доход по счёту · ручной учёт'
        : 'Расход по счёту · ручной учёт';
  const headingIcon = kind === 'transfer' ? 'swap' : kind === 'income' ? 'arrowDown' : 'arrowUp';

  function bumpAmount(delta: string): void {
    const current = normalizeAmountInput(amount);
    const base = current ? new Decimal(current) : new Decimal(0);
    if (base.isNaN()) return;
    setAmount(base.plus(delta).toString());
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={heading}
      headerStart={
        <FinanceModalHead icon={headingIcon} tone={tone} title={heading} subtitle={subtitle} />
      }
      size="lg"
      panelClassName={`fin-modal fin-modal--operation fin-tone--${tone}`}
      headerClassName="fin-header"
      bodyClassName="fin-body"
      footerClassName="fin-footer"
      footer={
        <FinanceModalFooter
          onClose={onClose}
          onSubmit={() => void save()}
          saving={saving}
          submitLabel="Сохранить"
          note={
            kind === 'expense'
              ? 'Расход уменьшит баланс выбранного счёта'
              : kind === 'income'
                ? 'Доход увеличит баланс выбранного счёта'
                : 'Перевод не меняет общий капитал'
          }
        />
      }
    >
      <div className="fin-content">
        <OperationTypeSwitch value={kind} onChange={changeKind} disabled={locked} />

        {kind === 'transfer' ? (
          <>
            <div className="fin-grid-2">
              <label className="fin-field">
                <span className="fin-field-label">Откуда</span>
                <Select
                  value={fromAccountId}
                  onChange={(event) => setFromAccountId(event.target.value)}
                  renderOption={renderAccountOption}
                  renderValue={renderAccountOption}
                >
                  {availableAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {accountOptionLabel(account)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="fin-field">
                <span className="fin-field-label">Куда</span>
                <Select
                  value={toAccountId}
                  onChange={(event) => setToAccountId(event.target.value)}
                  renderOption={renderAccountOption}
                  renderValue={renderAccountOption}
                >
                  {availableAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {accountOptionLabel(account)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>

            <div className="fin-grid-2">
              <label className="fin-field fin-amount-hero fin-amount-hero--pay">
                <span className="fin-amount-top">
                  <span className="fin-amount-label">Сумма списания</span>
                  <span className="fin-currency-badge">{selectedFrom?.currency ?? 'BYN'}</span>
                </span>
                <ExpressionInput
                  className="fin-amount-input"
                  value={fromAmount}
                  onChange={changeFromAmount}
                  placeholder="0.00"
                />
              </label>
              <label className="fin-field fin-amount-hero fin-amount-hero--receive">
                <span className="fin-amount-top">
                  <span className="fin-amount-label">Сумма зачисления</span>
                  <span className="fin-currency-badge">{selectedTo?.currency ?? 'BYN'}</span>
                </span>
                <ExpressionInput
                  className="fin-amount-input"
                  value={toAmount}
                  onChange={setToAmount}
                  placeholder="0.00"
                />
              </label>
            </div>

            <div className="fin-grid-2">
              <label className="fin-field">
                <span className="fin-field-label">Тип перевода</span>
                <Select
                  value={transferKind}
                  onChange={(event) => setTransferKind(event.target.value as FinanceTransferKind)}
                >
                  {Object.entries(transferKindLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="fin-field">
                <span className="fin-field-label">Дата</span>
                <DatePicker label="Дата" value={occurredOn} onChange={setOccurredOn} />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="fin-amount-hero fin-amount-hero--soft">
              <div className="fin-amount-top">
                <span className="fin-amount-label">
                  {kind === 'income' ? 'Сумма дохода' : 'Сумма расхода'}
                </span>
                <span className="fin-currency-badge">BYN · Белорусский рубль</span>
              </div>
              <ExpressionInput
                className="fin-amount-input"
                aria-label="Сумма"
                value={amount}
                onChange={setAmount}
                placeholder="0,00"
              />
              <div className="fin-quick-chips">
                {['10', '25', '50', '100'].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="fin-chip"
                    onClick={() => bumpAmount(value)}
                  >
                    + {value}
                  </button>
                ))}
                <span className="fin-quick-spacer" />
                {amount ? (
                  <button
                    type="button"
                    className="fin-chip fin-chip--ghost"
                    onClick={() => setAmount('')}
                  >
                    Очистить
                  </button>
                ) : null}
              </div>
            </div>

            <div className="fin-field">
              <span className="fin-field-label">Часто используемые категории</span>
              <div className="fin-quick-cats">
                {quickCategories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(category.id);
                      if (!title.trim()) setTitle(category.name);
                    }}
                    className={`fin-chip fin-cat-chip${categoryId === category.id ? ' is-active' : ''}`}
                  >
                    <span
                      className={`fin-dot ${categoryColorClass[category.color ?? 'default'] ?? categoryColorClass.default}`}
                    />
                    {category.name}
                  </button>
                ))}
                {quickCategories.length === 0 ? (
                  <span className="fin-muted">Категорий пока нет.</span>
                ) : null}
              </div>
            </div>

            <div className="fin-grid-2">
              <div className="fin-field">
                <span className="fin-field-label">Категория</span>
                <FinanceCategoryPicker
                  categories={availableCategories}
                  value={categoryId}
                  onChange={setCategoryId}
                />
              </div>
              <label className="fin-field">
                <span className="fin-field-label">Счёт списания</span>
                <Select
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                  renderOption={renderAccountOption}
                  renderValue={renderAccountOption}
                >
                  {availableAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {accountOptionLabel(account)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>

            <div className="fin-grid-2">
              <label className="fin-field">
                <span className="fin-field-label">
                  Название <small>необязательно</small>
                </span>
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={selectedCategory?.name ?? 'Например, продукты'}
                />
              </label>
              <div className="fin-field">
                <span className="fin-field-label">Дата</span>
                <DatePicker label="Дата" value={occurredOn} onChange={setOccurredOn} />
              </div>
            </div>
          </>
        )}

        <label className="fin-field">
          <span className="fin-field-label">Комментарий</span>
          <Textarea
            aria-label="Описание"
            className="fin-textarea"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Заметка к операции"
          />
        </label>

        <FinanceModalError error={error} />
      </div>
    </Drawer>
  );
}
