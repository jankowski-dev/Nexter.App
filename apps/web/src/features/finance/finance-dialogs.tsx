import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { ExpressionInput } from '@/components/ui/expression-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  createFinanceAccount,
  createFinanceCategory,
  createFinanceTransaction,
  createFinanceTransfer,
  updateFinanceAccount,
  updateFinanceCategory,
  updateFinanceTransaction,
  updateFinanceTransfer,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { normalizeAmountInput } from '@/lib/expression';
import { Decimal } from 'decimal.js';
import { useState } from 'react';
import type {
  FinanceAccount,
  FinanceAccountKind,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceCurrency,
  FinanceFxRate,
  FinanceTransaction,
  FinanceTransactionKind,
  FinanceTransfer,
  FinanceTransferKind,
} from '@nexter/contracts';
import { CategoryColorPicker } from './category-color-picker';
import { categoryColorHex } from './category-colors';
import { FinanceIcon, accountKindIcon } from './finance-icons';
import { FinanceModalError, FinanceModalFooter, FinanceModalHead } from './finance-modal-kit';
import { rateInputValue } from './finance-view-model';

const accountKindLabels: Record<FinanceAccountKind, string> = {
  cash: 'Наличные',
  card: 'Карта',
  bank: 'Банк',
  savings: 'Накопления',
  investment: 'Инвестиции',
  credit: 'Кредит',
};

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

function DialogError({ error }: { error: string | null }) {
  return error ? (
    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      {error}
    </div>
  ) : null;
}

export function FinanceTransactionDialog({
  transaction,
  kind: initialKind,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  transaction?: FinanceTransaction;
  kind?: FinanceTransactionKind;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<FinanceTransactionKind>(
    transaction?.kind ?? initialKind ?? 'expense',
  );
  const [occurredOn, setOccurredOn] = useState(transaction?.occurredOn ?? today());
  const [accountId, setAccountId] = useState(
    transaction?.accountId ?? accounts.find((account) => !account.archivedAt)?.id ?? '',
  );
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [amount, setAmount] = useState(transaction?.amount ?? '');
  const [title, setTitle] = useState(transaction?.title ?? '');
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const availableCategories = categories.filter(
    (category) =>
      category.kind === kind && (!category.archivedAt || category.id === transaction?.categoryId),
  );
  const availableAccounts = accounts.filter(
    (account) => !account.archivedAt || account.id === transaction?.accountId,
  );

  async function save(): Promise<void> {
    const normalizedAmount = normalizeAmountInput(amount);
    if (!title.trim() || !normalizedAmount || !accountId) {
      setError('Заполните название, сумму и счёт.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const body = {
        kind,
        occurredOn,
        accountId,
        categoryId: categoryId || null,
        amount: normalizedAmount,
        title: title.trim(),
        description: description.trim() || null,
      };
      if (transaction) await updateFinanceTransaction(transaction.id, body);
      else await createFinanceTransaction(body);
      onSaved();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось сохранить операцию'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={transaction ? 'Изменить операцию' : 'Новая операция'}
      description="Доход или расход по счёту. Переводы оформляются отдельно."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? 'Сохраняю…' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-zinc-600">
            Тип
            <Select
              className="mt-1"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as FinanceTransactionKind);
                setCategoryId('');
              }}
            >
              <option value="expense">Расход</option>
              <option value="income">Доход</option>
            </Select>
          </label>
          <div className="block text-sm text-zinc-600">
            Дата
            <div className="mt-1">
              <DatePicker label="Дата" value={occurredOn} onChange={setOccurredOn} />
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-zinc-600">
            Счёт
            <Select
              className="mt-1"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              {availableAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-sm text-zinc-600">
            Категория
            <Select
              className="mt-1"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">Без категории</option>
              {availableCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <label className="block text-sm text-zinc-600">
          Сумма
          <ExpressionInput
            className="mt-1"
            value={amount}
            onChange={setAmount}
            placeholder="0.00"
          />
        </label>
        <label className="block text-sm text-zinc-600">
          Название
          <Input
            className="mt-1"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Продукты, зарплата, подписка"
          />
        </label>
        <label className="block text-sm text-zinc-600">
          Описание
          <Textarea
            className="mt-1"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Необязательно"
          />
        </label>
        <DialogError error={error} />
      </div>
    </Drawer>
  );
}

export function FinanceTransferDialog({
  transfer,
  accounts,
  onClose,
  onSaved,
}: {
  transfer?: FinanceTransfer;
  accounts: FinanceAccount[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const activeAccounts = accounts.filter(
    (account) =>
      !account.archivedAt ||
      account.id === transfer?.fromAccountId ||
      account.id === transfer?.toAccountId,
  );
  const [kind, setKind] = useState<FinanceTransferKind>(transfer?.kind ?? 'card_topup');
  const [occurredOn, setOccurredOn] = useState(transfer?.occurredOn ?? today());
  const [fromAccountId, setFromAccountId] = useState(
    transfer?.fromAccountId ?? activeAccounts[0]?.id ?? '',
  );
  const [toAccountId, setToAccountId] = useState(
    transfer?.toAccountId ?? activeAccounts[1]?.id ?? '',
  );
  const [fromAmount, setFromAmount] = useState(transfer?.fromAmount ?? '');
  const [toAmount, setToAmount] = useState(transfer?.toAmount ?? '');
  const [description, setDescription] = useState(transfer?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(): Promise<void> {
    const normalizedFromAmount = normalizeAmountInput(fromAmount);
    const normalizedToAmount = normalizeAmountInput(toAmount);
    if (!fromAccountId || !toAccountId || !normalizedFromAmount || !normalizedToAmount) {
      setError('Заполните счета и суммы.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const body = {
        kind,
        occurredOn,
        fromAccountId,
        toAccountId,
        fromAmount: normalizedFromAmount,
        toAmount: normalizedToAmount,
        description: description.trim() || null,
      };
      if (transfer) await updateFinanceTransfer(transfer.id, body);
      else await createFinanceTransfer(body);
      onSaved();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось сохранить перевод'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={transfer ? 'Изменить перевод' : 'Новый перевод'}
      description="Перевод между счетами не меняет баланс. Погашение кредита учитывается в расходах; итоговый капитал не меняется."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? 'Сохраняю…' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-zinc-600">
            Тип
            <Select
              className="mt-1"
              value={kind}
              onChange={(event) => setKind(event.target.value as FinanceTransferKind)}
            >
              {Object.entries(transferKindLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <div className="block text-sm text-zinc-600">
            Дата
            <div className="mt-1">
              <DatePicker label="Дата" value={occurredOn} onChange={setOccurredOn} />
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-zinc-600">
            Откуда
            <Select
              className="mt-1"
              value={fromAccountId}
              onChange={(event) => setFromAccountId(event.target.value)}
            >
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-sm text-zinc-600">
            Сумма списания
            <ExpressionInput
              className="mt-1"
              value={fromAmount}
              onChange={setFromAmount}
              placeholder="0.00"
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-zinc-600">
            Куда
            <Select
              className="mt-1"
              value={toAccountId}
              onChange={(event) => setToAccountId(event.target.value)}
            >
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-sm text-zinc-600">
            Сумма зачисления
            <ExpressionInput
              className="mt-1"
              value={toAmount}
              onChange={setToAmount}
              placeholder="0.00"
            />
          </label>
        </div>
        <label className="block text-sm text-zinc-600">
          Описание
          <Textarea
            className="mt-1"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Необязательно"
          />
        </label>
        <DialogError error={error} />
      </div>
    </Drawer>
  );
}

export function FinanceAccountDialog({
  account,
  fxRates = [],
  onClose,
  onSaved,
}: {
  account?: FinanceAccount;
  fxRates?: readonly FinanceFxRate[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(account?.name ?? '');
  const [kind, setKind] = useState<FinanceAccountKind>(account?.kind ?? 'card');
  const [currency, setCurrency] = useState<FinanceCurrency>(account?.currency ?? 'BYN');
  const [openingBalance, setOpeningBalance] = useState(account?.openingBalance ?? '0');
  const [openingDate, setOpeningDate] = useState(account?.openingDate ?? today());
  const [fxRate, setFxRate] = useState(account ? rateInputValue(account.fxRate) : '1');
  const [creditLimit, setCreditLimit] = useState(account?.creditLimit ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const selectedRate = fxRates.find((rate) => rate.currency === currency);
  const heading = account ? 'Изменить счёт' : 'Новый счёт';
  const kindEntries = Object.entries(accountKindLabels) as Array<[FinanceAccountKind, string]>;

  function chooseCurrency(next: FinanceCurrency): void {
    const nextRate = fxRates.find((rate) => rate.currency === next);
    setCurrency(next);
    setFxRate(next === 'BYN' ? '1' : rateInputValue(nextRate?.rate));
  }

  async function save(): Promise<void> {
    if (!name.trim()) {
      setError('Укажите название счёта.');
      return;
    }

    const normalizedOpeningBalance = normalizeAmountInput(openingBalance);
    const normalizedFxRate = normalizeAmountInput(fxRate);
    const normalizedCreditLimit = creditLimit.trim() ? normalizeAmountInput(creditLimit) : '';

    if (currency !== 'BYN' && (!normalizedFxRate || new Decimal(normalizedFxRate).lte(0))) {
      setError(`Укажите курс к BYN — сколько BYN стоит 1 ${currency}.`);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const body = {
        name: name.trim(),
        kind,
        currency,
        openingBalance: normalizedOpeningBalance,
        openingDate,
        fxRate: currency === 'BYN' ? '1' : normalizedFxRate,
        creditLimit: normalizedCreditLimit || null,
      };
      if (account) await updateFinanceAccount(account.id, body);
      else await createFinanceAccount(body);
      onSaved();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось сохранить счёт'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={heading}
      headerStart={
        <FinanceModalHead
          icon="wallet"
          tone="primary"
          title={heading}
          subtitle="Начальный остаток — это баланс на дату начала учёта"
        />
      }
      size="lg"
      panelClassName="fin-modal fin-modal--account"
      headerClassName="fin-header"
      bodyClassName="fin-body"
      footerClassName="fin-footer"
      footer={
        <FinanceModalFooter
          onClose={onClose}
          onSubmit={() => void save()}
          saving={saving}
          submitLabel="Сохранить"
          note="Счёт можно включить или исключить из капитала в настройках"
        />
      }
    >
      <div className="fin-content">
        <label className="fin-field fin-name-field">
          <span className="fin-field-label">Название</span>
          <input
            className="fin-name-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Например, Карта"
            autoComplete="off"
          />
        </label>

        <div className="fin-field">
          <span className="fin-field-label">Тип счёта</span>
          <div className="fin-kind-grid">
            {kindEntries.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                className={`fin-kind-card${kind === value ? ' is-active' : ''}`}
                onClick={() => setKind(value)}
              >
                <span className="fin-kind-icon">
                  <FinanceIcon name={accountKindIcon[value] ?? 'wallet'} className="h-4 w-4" />
                </span>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="fin-grid-2">
          <div className="fin-field">
            <span className="fin-field-label">Валюта</span>
            <div className="fin-currency-tabs" role="group" aria-label="Валюта">
              {(['BYN', 'USD', 'EUR', 'CNY'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={currency === code}
                  className={`fin-currency-tab${currency === code ? ' is-active' : ''}`}
                  onClick={() => chooseCurrency(code)}
                >
                  {code}
                </button>
              ))}
            </div>
            <span className="fin-hint">
              {currency === 'BYN' ? (
                <>
                  Для BYN курс всегда <b>1,0000</b>
                </>
              ) : selectedRate ? (
                selectedRate.source === 'manual' ? (
                  'Ручной курс'
                ) : (
                  `Курс НБРБ на ${selectedRate.rateDate}`
                )
              ) : (
                'Укажите курс вручную'
              )}
            </span>
          </div>

          <label className="fin-field">
            <span className="fin-field-label">Начальный остаток</span>
            <div className="fin-balance-hero">
              <ExpressionInput
                aria-label="Начальный остаток"
                className="fin-balance-input"
                value={openingBalance}
                onChange={setOpeningBalance}
              />
              <span>{currency}</span>
            </div>
          </label>
        </div>

        <div className="fin-grid-2">
          <div className="fin-field">
            <span className="fin-field-label">Дата начала учёта</span>
            <DatePicker label="Дата начала" value={openingDate} onChange={setOpeningDate} />
          </div>
          <label className="fin-field">
            <span className="fin-field-label">Курс к BYN</span>
            <ExpressionInput
              className="fin-soft-input"
              value={currency === 'BYN' ? '1' : fxRate}
              disabled={currency === 'BYN'}
              onChange={setFxRate}
            />
          </label>
        </div>

        <label className="fin-field">
          <span className="fin-field-label">
            Кредитный лимит <small>необязательно</small>
          </span>
          <ExpressionInput
            className="fin-soft-input"
            value={creditLimit}
            onChange={setCreditLimit}
            placeholder="Необязательно"
          />
        </label>

        <FinanceModalError error={error} />
      </div>
    </Drawer>
  );
}

export function FinanceCategoryDialog({
  category,
  kind: initialKind,
  onClose,
  onSaved,
}: {
  category?: FinanceCategory;
  kind?: FinanceCategoryKind;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [kind, setKind] = useState<FinanceCategoryKind>(category?.kind ?? initialKind ?? 'expense');
  const [color, setColor] = useState(category?.color ?? 'gray');
  const [icon, setIcon] = useState(category?.icon ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const heading = category ? 'Изменить категорию' : 'Новая категория';
  const previewColor = categoryColorHex[color] ?? categoryColorHex.default;
  const previewName = name.trim() || 'Название категории';

  async function save(): Promise<void> {
    if (!name.trim()) {
      setError('Укажите название категории.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (category) {
        await updateFinanceCategory(category.id, {
          name: name.trim(),
          color,
          icon: icon.trim() || null,
        });
      } else {
        await createFinanceCategory({
          name: name.trim(),
          kind,
          color,
          icon: icon.trim() || null,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось сохранить категорию'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={heading}
      headerStart={
        <FinanceModalHead
          icon="folder"
          tone="primary"
          title={heading}
          subtitle="Как категория выглядит в журнале и статистике"
        />
      }
      size="lg"
      panelClassName="fin-modal fin-modal--category"
      headerClassName="fin-header"
      bodyClassName="fin-body"
      footerClassName="fin-footer"
      footer={
        <FinanceModalFooter
          onClose={onClose}
          onSubmit={() => void save()}
          saving={saving}
          submitLabel="Сохранить"
          note="Категорию можно архивировать без удаления истории"
        />
      }
    >
      <div className="fin-content">
        {!category ? (
          <div className="fin-type-tabs fin-type-tabs--2" role="group" aria-label="Тип категории">
            <button
              type="button"
              aria-pressed={kind === 'expense'}
              className={`fin-type-tab${kind === 'expense' ? ' is-active fin-type-tab--rose' : ''}`}
              onClick={() => setKind('expense')}
            >
              <FinanceIcon name="arrowUp" className="h-4 w-4" />
              Расход
            </button>
            <button
              type="button"
              aria-pressed={kind === 'income'}
              className={`fin-type-tab${kind === 'income' ? ' is-active fin-type-tab--green' : ''}`}
              onClick={() => setKind('income')}
            >
              <FinanceIcon name="arrowDown" className="h-4 w-4" />
              Доход
            </button>
          </div>
        ) : null}

        <div className="fin-cat-preview">
          <span className="fin-cat-preview-icon" style={{ color: previewColor }}>
            <FinanceIcon name="folder" className="h-5 w-5" />
          </span>
          <div>
            <b>{previewName}</b>
            <small>
              {kind === 'income' ? 'Категория дохода' : 'Категория расхода'} · будет доступна в
              операциях
            </small>
          </div>
        </div>

        <label className="fin-field fin-name-field">
          <span className="fin-field-label">Название</span>
          <input
            className="fin-name-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Например, продукты"
            autoComplete="off"
          />
        </label>

        <div className="fin-grid-2">
          <CategoryColorPicker value={color} onChange={setColor} />
          <label className="fin-field">
            <span className="fin-field-label">Иконка</span>
            <Input
              className="fin-soft-input"
              value={icon}
              onChange={(event) => setIcon(event.target.value)}
              placeholder="emoji или имя"
            />
          </label>
        </div>

        <div className="fin-preview-row">
          <span className="fin-cat-preview-icon" style={{ color: previewColor }}>
            <FinanceIcon name="folder" className="h-4 w-4" />
          </span>
          <div className="fin-preview-main">
            <b>{previewName}</b>
            <small>Предпросмотр в журнале операций</small>
          </div>
          <span className={kind === 'income' ? 'fin-preview-amount pos' : 'fin-preview-amount'}>
            {kind === 'income' ? '+' : '−'}25,00 BYN
          </span>
        </div>

        <FinanceModalError error={error} />
      </div>
    </Drawer>
  );
}
