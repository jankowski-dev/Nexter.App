import { useMutation, useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionKind,
  FinanceTransfer,
  FinanceTransferKind,
} from '@nexter/contracts';
import {
  createFinanceTransaction,
  createFinanceTransfer,
  fetchFinanceSummary,
  updateFinanceTransaction,
  updateFinanceTransfer,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import type { FinanceOperationKind } from './finance-operation';
import { currentFinanceMonth } from './finance-period';
import { signalTransferHint } from './signal-finance-helpers';
import { SignalFinanceCategoryModal } from './signal-finance-category-modal';
import {
  SIGNAL_TRANSFER_TYPES,
  SignalError,
  SignalIcon,
  SignalModalFooter,
  SignalModalHead,
  SignalOverlay,
  accountBadgeTone,
  currencySymbol,
  defaultTransferKind,
  financeNumber,
  financeNumberNorm,
  financeSigned,
  localIsoDate,
  parseDecimal,
  shiftIsoDays,
  signalAccountKindFromAccount,
  signalAccountKindMeta,
  sortSignalAccounts,
  signalCategoryHex,
  signalCategoryIconName,
  signalTransferLabel,
  trimDecimalInput,
  useSignalModal,
  weekdayDateLabel,
} from './signal-finance-shared';

const KIND_LABELS: Record<FinanceOperationKind, string> = {
  expense: 'Расход',
  income: 'Доход',
  transfer: 'Перевод',
};

function accountShortKind(account: FinanceAccountWithBalance): string {
  const effective = signalAccountKindFromAccount(account);
  if (effective === 'fx') return 'Валютный';
  if (effective === 'savings') return 'Накопительный';
  return signalAccountKindMeta(effective).label;
}

export function SignalFinanceOperationModal({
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
  const isEdit = locked;
  const availableAccounts = useMemo(
    () =>
      sortSignalAccounts(
        accounts.filter(
          (account) =>
            !account.archivedAt ||
            account.id === transaction?.accountId ||
            account.id === transfer?.fromAccountId ||
            account.id === transfer?.toAccountId,
        ),
      ),
    [accounts, transaction?.accountId, transfer?.fromAccountId, transfer?.toAccountId],
  );
  const displayAccounts = useMemo(
    () =>
      [...availableAccounts].sort(
        (left, right) => Number(left.kind === 'credit') - Number(right.kind === 'credit'),
      ),
    [availableAccounts],
  );
  const activeAccounts = displayAccounts.filter((account) => !account.archivedAt);
  const defaultFromAccount =
    activeAccounts.find((account) => account.kind !== 'credit') ?? activeAccounts[0];
  const defaultToAccount =
    activeAccounts.find(
      (account) => account.id !== defaultFromAccount?.id && account.kind !== 'credit',
    ) ?? activeAccounts.find((account) => account.id !== defaultFromAccount?.id);

  const [kind, setKind] = useState<FinanceOperationKind>(
    transfer ? 'transfer' : (transaction?.kind ?? initialKind),
  );
  const [amountRaw, setAmountRaw] = useState(() =>
    transaction
      ? trimDecimalInput(transaction.amount, 2)
      : transfer
        ? trimDecimalInput(transfer.fromAmount, 2)
        : '',
  );
  const [accountId, setAccountId] = useState(
    transaction?.accountId ?? defaultFromAccount?.id ?? '',
  );
  const [fromAccountId, setFromAccountId] = useState(
    transfer?.fromAccountId ?? defaultFromAccount?.id ?? '',
  );
  const [toAccountId, setToAccountId] = useState(
    transfer?.toAccountId ?? defaultToAccount?.id ?? defaultFromAccount?.id ?? '',
  );
  const [categoryId, setCategoryId] = useState(() => {
    if (transaction?.categoryId) return transaction.categoryId;
    const firstCategory = categories.find(
      (category) =>
        category.kind === (initialKind === 'income' ? 'income' : 'expense') && !category.archivedAt,
    );
    return firstCategory?.id ?? '';
  });
  const [transferKind, setTransferKind] = useState<FinanceTransferKind>(() => {
    if (transfer) return transfer.kind;
    const from = accounts.find((account) => account.id === (defaultFromAccount?.id ?? ''));
    const to = accounts.find((account) => account.id === (defaultToAccount?.id ?? ''));
    return defaultTransferKind(from, to);
  });
  const [rateRaw, setRateRaw] = useState(() =>
    transfer && transfer.fromCurrency !== transfer.toCurrency
      ? trimDecimalInput(transfer.fxRate, 5)
      : '',
  );
  const [occurredOn, setOccurredOn] = useState(
    transaction?.occurredOn ?? transfer?.occurredOn ?? localIsoDate(),
  );
  const [comment, setComment] = useState(transaction?.description ?? transfer?.description ?? '');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [nestedCategoryOpen, setNestedCategoryOpen] = useState(false);
  const [extraCategories, setExtraCategories] = useState<FinanceCategory[]>([]);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  useSignalModal(onClose, !nestedCategoryOpen);

  const mergedCategories = useMemo(() => {
    const byId = new Map<string, FinanceCategory>();
    for (const category of categories) byId.set(category.id, category);
    for (const category of extraCategories) byId.set(category.id, category);
    return Array.from(byId.values());
  }, [categories, extraCategories]);

  const categoryKind: FinanceTransactionKind = kind === 'income' ? 'income' : 'expense';
  const availableCategories = useMemo(
    () =>
      mergedCategories.filter(
        (category) =>
          category.kind === categoryKind &&
          (!category.archivedAt ||
            category.id === transaction?.categoryId ||
            category.id === categoryId),
      ),
    [mergedCategories, categoryKind, transaction?.categoryId, categoryId],
  );
  const selectedCategory = mergedCategories.find((category) => category.id === categoryId);
  const filteredCategories = availableCategories.filter(
    (category) =>
      !categoryQuery.trim() ||
      category.name.toLowerCase().includes(categoryQuery.trim().toLowerCase()),
  );

  const fromAccount =
    kind === 'transfer'
      ? availableAccounts.find((account) => account.id === fromAccountId)
      : undefined;
  const toAccount =
    kind === 'transfer'
      ? availableAccounts.find((account) => account.id === toAccountId)
      : undefined;
  const selectedAccount =
    kind === 'transfer'
      ? fromAccount
      : availableAccounts.find((account) => account.id === accountId);
  const coverAccount = kind === 'transfer' ? fromAccount : selectedAccount;
  const coverCurrency = coverAccount?.currency ?? 'BYN';
  const curSymbol = currencySymbol(coverCurrency);
  const curMark = coverCurrency === 'BYN' ? undefined : curSymbol;
  const quickValues = coverCurrency === 'BYN' ? [10, 25, 50, 100] : [5, 10, 25, 50];

  const amountDec = parseDecimal(amountRaw);
  const fromRate =
    fromAccount && new Decimal(fromAccount.fxRate).gt(0)
      ? new Decimal(fromAccount.fxRate)
      : new Decimal(1);
  const toRate =
    toAccount && new Decimal(toAccount.fxRate).gt(0)
      ? new Decimal(toAccount.fxRate)
      : new Decimal(1);
  const sameCurrency =
    Boolean(fromAccount && toAccount) && fromAccount?.currency === toAccount?.currency;
  const defaultTransferRate =
    fromAccount && toAccount && toRate.gt(0) ? fromRate.div(toRate) : new Decimal(1);
  const parsedRate = rateRaw.trim() ? parseDecimal(rateRaw) : null;
  const effectiveTransferRate = sameCurrency
    ? new Decimal(1)
    : parsedRate && parsedRate.gt(0)
      ? parsedRate
      : defaultTransferRate;
  const amountByn =
    amountDec && selectedAccount && kind !== 'transfer'
      ? amountDec.mul(
          new Decimal(selectedAccount.fxRate).gt(0)
            ? new Decimal(selectedAccount.fxRate)
            : new Decimal(1),
        )
      : new Decimal(0);
  const transferFromByn = amountDec && fromAccount ? amountDec.mul(fromRate) : new Decimal(0);
  const transferToAmount =
    amountDec && kind === 'transfer' ? amountDec.mul(effectiveTransferRate) : new Decimal(0);
  const transferToByn =
    toAccount && kind === 'transfer' ? transferToAmount.mul(toRate) : new Decimal(0);
  const transferToRounded = transferToAmount.isFinite()
    ? transferToAmount.toDecimalPlaces(2)
    : new Decimal(0);
  const amountValid = Boolean(amountDec && amountDec.gt(0));

  const errors: Record<string, string | null> = {};
  if (!amountValid) {
    errors.amount = !amountRaw.trim() ? 'Укажите сумму' : 'Сумма должна быть больше 0';
  }
  if (kind === 'transfer') {
    if (!fromAccount) errors.account = 'Выберите счёт';
    if (!toAccount) errors.toAccount = 'Выберите счёт зачисления';
    if (fromAccount && toAccount && fromAccount.id === toAccount.id) {
      errors.toAccount = 'Счёт списания и зачисления должны различаться';
    }
    if (
      fromAccount &&
      toAccount &&
      fromAccount.currency !== toAccount.currency &&
      rateRaw.trim() !== '' &&
      (!parsedRate || parsedRate.lte(0))
    ) {
      errors.rate = 'Курс должен быть больше 0';
    }
    if (
      amountValid &&
      fromAccount &&
      toAccount &&
      fromAccount.currency !== toAccount.currency &&
      transferToRounded.lte(0)
    ) {
      errors.amount = 'Сумма слишком мала для зачисления';
    }
  } else {
    if (!selectedAccount) errors.account = 'Выберите счёт';
    if (availableCategories.length > 0 && !selectedCategory) {
      errors.category = 'Выберите категорию';
    }
  }
  if (!occurredOn) errors.date = 'Укажите дату';
  const hasErrors = Object.values(errors).some(Boolean);

  const show = (key: string) => Boolean(touched[key]);

  function mark(key: string): void {
    setTouched((current) => (current[key] ? current : { ...current, [key]: true }));
  }

  function firstCategoryOf(nextKind: FinanceOperationKind): string {
    if (nextKind === 'transfer') return '';
    const targetKind = nextKind === 'income' ? 'income' : 'expense';
    return (
      mergedCategories.find((category) => category.kind === targetKind && !category.archivedAt)
        ?.id ?? ''
    );
  }

  function changeKind(next: FinanceOperationKind): void {
    if (locked || next === kind) return;
    setKind(next);
    setCategoryId(firstCategoryOf(next));
    setCategoryPickerOpen(false);
    setCategoryQuery('');
    setTouched({});
    setApiError(null);
    if (next === 'transfer') {
      setTransferKind(defaultTransferKind(fromAccount, toAccount));
    }
  }

  function changeFromAccount(nextId: string): void {
    const nextFrom = availableAccounts.find((account) => account.id === nextId);
    let nextToId = toAccountId;
    if (nextId === toAccountId) {
      nextToId = activeAccounts.find((account) => account.id !== nextId)?.id ?? '';
      setToAccountId(nextToId);
    }
    const nextTo = availableAccounts.find((account) => account.id === nextToId);
    setFromAccountId(nextId);
    setRateRaw('');
    setTransferKind(defaultTransferKind(nextFrom, nextTo));
    setTouched((current) => ({ ...current, account: false, toAccount: false, rate: false }));
  }

  function changeToAccount(nextId: string): void {
    setToAccountId(nextId);
    const nextTo = availableAccounts.find((account) => account.id === nextId);
    setRateRaw('');
    setTransferKind(defaultTransferKind(fromAccount, nextTo));
    setTouched((current) => ({ ...current, account: false, toAccount: false, rate: false }));
  }

  function swapAccounts(): void {
    setFromAccountId(toAccountId);
    setToAccountId(fromAccountId);
    const newFrom = availableAccounts.find((account) => account.id === toAccountId);
    const newTo = availableAccounts.find((account) => account.id === fromAccountId);
    setRateRaw('');
    setTransferKind(defaultTransferKind(newFrom, newTo));
    setTouched((current) => ({ ...current, account: false, toAccount: false, rate: false }));
  }

  const monthKey = /^\d{4}-\d{2}/.test(occurredOn) ? occurredOn.slice(0, 7) : currentFinanceMonth();
  const summaryPreview = useQuery({
    queryKey: ['finance-summary', 'signal-operation-preview', monthKey],
    queryFn: () => fetchFinanceSummary({ month: monthKey, months: 1 }),
  });

  const oldEffects = useMemo(() => {
    let oldIncome = new Decimal(0);
    let oldExpense = new Decimal(0);
    let oldCapital = new Decimal(0);
    if (transaction) {
      const oldAccount = accounts.find((account) => account.id === transaction.accountId);
      const oldByn = new Decimal(transaction.baseAmount);
      if (transaction.kind === 'income') {
        oldIncome = oldByn;
        oldCapital = oldAccount?.includeInCapital ? oldByn : new Decimal(0);
      } else {
        oldExpense = oldByn;
        oldCapital = oldAccount?.includeInCapital ? oldByn.neg() : new Decimal(0);
      }
    } else if (transfer) {
      const oldFrom = accounts.find((account) => account.id === transfer.fromAccountId);
      const oldTo = accounts.find((account) => account.id === transfer.toAccountId);
      const oldFromByn = new Decimal(transfer.fromBaseAmount);
      const oldToByn = new Decimal(transfer.toBaseAmount);
      if (oldFrom && oldTo && oldTo.kind === 'credit' && oldFrom.kind !== 'credit') {
        oldExpense = oldFromByn;
      }
      oldCapital = (oldFrom?.includeInCapital ? oldFromByn.neg() : new Decimal(0)).plus(
        oldTo?.includeInCapital ? oldToByn : new Decimal(0),
      );
    }
    return { oldIncome, oldExpense, oldCapital };
  }, [accounts, transaction, transfer]);

  const newIncome = amountValid && kind === 'income' ? amountByn : new Decimal(0);
  const newExpense =
    amountValid && kind === 'expense'
      ? amountByn
      : amountValid &&
          kind === 'transfer' &&
          fromAccount &&
          toAccount &&
          toAccount.kind === 'credit' &&
          fromAccount.kind !== 'credit'
        ? transferFromByn
        : new Decimal(0);
  const newCapital =
    amountValid && kind !== 'transfer' && selectedAccount?.includeInCapital
      ? kind === 'income'
        ? amountByn
        : amountByn.neg()
      : amountValid && kind === 'transfer' && fromAccount && toAccount
        ? (fromAccount.includeInCapital ? transferFromByn.neg() : new Decimal(0)).plus(
            toAccount.includeInCapital ? transferToByn : new Decimal(0),
          )
        : new Decimal(0);
  const incomeDelta = newIncome.minus(oldEffects.oldIncome);
  const expenseDelta = newExpense.minus(oldEffects.oldExpense);
  const capitalDelta = newCapital.minus(oldEffects.oldCapital);
  const previewValid =
    amountValid &&
    !hasErrors &&
    (kind === 'transfer' ? Boolean(fromAccount && toAccount) : Boolean(selectedAccount));
  const currentMonthNet = summaryPreview.data ? new Decimal(summaryPreview.data.netBase) : null;
  const projectedNet = currentMonthNet
    ? currentMonthNet.plus(incomeDelta).minus(expenseDelta)
    : null;

  const fromBefore = fromAccount
    ? new Decimal(fromAccount.balanceBase)
    : selectedAccount
      ? new Decimal(selectedAccount.balanceBase)
      : new Decimal(0);
  const fromAfter =
    kind === 'transfer'
      ? fromBefore.minus(transferFromByn)
      : kind === 'income'
        ? fromBefore.plus(amountByn)
        : fromBefore.minus(amountByn);
  const toBefore = toAccount ? new Decimal(toAccount.balanceBase) : new Decimal(0);
  const toAfter = toBefore.plus(transferToByn);

  const categoryMonthCurrent = selectedCategory
    ? new Decimal(
        summaryPreview.data?.categories.find((item) => item.categoryId === selectedCategory.id)
          ?.amountBase ?? '0',
      )
    : new Decimal(0);
  let categoryPreviewDelta = new Decimal(0);
  if (previewValid && kind !== 'transfer') {
    categoryPreviewDelta = kind === 'income' ? amountByn : amountByn;
    if (
      transaction &&
      transaction.kind === kind &&
      transaction.categoryId === selectedCategory?.id
    ) {
      categoryPreviewDelta = categoryPreviewDelta.minus(transaction.baseAmount);
    }
  }
  const categoryMonthPreview = categoryMonthCurrent.plus(categoryPreviewDelta);
  const selectedHex = signalCategoryHex(selectedCategory?.color ?? null, 0);
  const selectedIcon = selectedCategory ? signalCategoryIconName(selectedCategory) : 'grid';

  const transferAffectsExpense = Boolean(
    fromAccount && toAccount && toAccount.kind === 'credit' && fromAccount.kind !== 'credit',
  );
  const effectiveTransferKind: FinanceTransferKind =
    toAccount?.kind === 'credit' ? 'credit' : transferKind;
  const transferHintFor = (kind: FinanceTransferKind): string =>
    kind === 'exchange' && sameCurrency
      ? 'Перевод между своими счетами; в расходах не учитывается'
      : signalTransferHint(kind);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!amountDec) throw new Error('missing amount');
      if (kind === 'transfer') {
        if (!fromAccount || !toAccount) throw new Error('missing accounts');
        const body = {
          kind: effectiveTransferKind,
          occurredOn,
          fromAccountId: fromAccount.id,
          toAccountId: toAccount.id,
          fromAmount: amountDec.toFixed(2),
          toAmount: transferToRounded.toFixed(2),
          description: comment.trim() || null,
        };
        if (transfer) return updateFinanceTransfer(transfer.id, body);
        return createFinanceTransfer(body);
      }
      if (!selectedAccount) throw new Error('missing account');
      const oldCategoryName = transaction?.categoryId
        ? mergedCategories.find((category) => category.id === transaction.categoryId)?.name
        : undefined;
      let title: string;
      if (transaction) {
        const initial = transaction.title.trim();
        if (initial && initial !== oldCategoryName) title = initial;
        else title = selectedCategory?.name ?? initial ?? KIND_LABELS[kind];
      } else {
        title = selectedCategory?.name ?? KIND_LABELS[kind];
      }
      const body = {
        kind: kind as FinanceTransactionKind,
        occurredOn,
        accountId: selectedAccount.id,
        categoryId: selectedCategory?.id ?? null,
        amount: amountDec.toFixed(2),
        title: title || (kind === 'income' ? 'Доход' : 'Расход'),
        description: comment.trim() || null,
      };
      if (transaction) return updateFinanceTransaction(transaction.id, body);
      return createFinanceTransaction(body);
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (error) => {
      setApiError(toRussianError(error, 'Не удалось сохранить операцию'));
    },
  });

  function submit(): void {
    setTouched({
      amount: true,
      account: true,
      toAccount: true,
      category: true,
      date: true,
      rate: true,
    });
    if (hasErrors) return;
    setApiError(null);
    saveMutation.mutate();
  }

  const title = isEdit ? 'Изменить операцию' : 'Новая операция';
  const today = localIsoDate();
  const yesterday = shiftIsoDays(today, -1);
  const coverName = coverAccount?.name ?? '—';
  const headerGlyphTone = kind === 'transfer' ? 'lavender' : kind === 'income' ? 'mint' : 'rose';
  const headerGlyphIcon =
    kind === 'transfer' ? 'swap' : kind === 'income' ? 'arrowDown' : 'arrowUp';
  const amountLabel =
    kind === 'income' ? 'Сумма дохода' : kind === 'transfer' ? 'Сумма списания' : 'Сумма расхода';
  const submitLabel = isEdit
    ? 'Сохранить изменения'
    : kind === 'transfer'
      ? 'Перевести'
      : kind === 'income'
        ? 'Добавить доход'
        : 'Добавить расход';
  const footerNote =
    kind === 'expense'
      ? 'Расход уменьшит баланс выбранного счёта'
      : kind === 'income'
        ? 'Доход увеличит баланс выбранного счёта'
        : 'Перевод не меняет общий капитал';
  const defaultRateText = sameCurrency
    ? '1'
    : trimDecimalInput(defaultTransferRate.toFixed(5), 5) || '0';
  const rateInputValue = rateRaw !== '' ? rateRaw : defaultRateText;

  return (
    <>
      <SignalOverlay onClose={onClose}>
        <div
          className="modal size-lg fin-modal fin-operation-modal"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          data-modal-type="operation"
          data-operation-kind={kind}
        >
          <SignalModalHead
            title={title}
            sub={`${KIND_LABELS[kind]} · ${coverName} · ${weekdayDateLabel(occurredOn)}`}
            identity={
              <span className={`m-head-glyph ${headerGlyphTone}`}>
                <SignalIcon name={headerGlyphIcon} size={18} />
              </span>
            }
            onClose={onClose}
          />
          <div className="modal-body pad">
            <div className="m-body-grid">
              <div className="m-form-col">
                {!isEdit ? (
                  <section className="m-section fin-kind-section" style={{ margin: 0 }}>
                    <div className="m-kind-seg m-seg lg" role="tablist" aria-label="Тип операции">
                      {(['expense', 'income', 'transfer'] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={kind === value ? 'active' : ''}
                          role="tab"
                          aria-selected={kind === value}
                          onClick={() => changeKind(value)}
                        >
                          {KIND_LABELS[value]}
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}

                <section className="m-section fin-amount-section">
                  <div
                    className={`m-amount-card${show('amount') && errors.amount ? ' has-error' : ''}`}
                  >
                    <div className="m-amount-label">
                      {amountLabel} <span className="muted">· {coverCurrency}</span>
                    </div>
                    <div className="m-amount-line">
                      {curMark ? <span className="m-currency">{curMark}</span> : null}
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={amountRaw}
                        placeholder="0"
                        aria-label="Сумма"
                        autoFocus
                        onChange={(event) => {
                          setAmountRaw(event.target.value);
                          mark('amount');
                        }}
                        onBlur={() => mark('amount')}
                      />
                      <span className="m-amount-tag">{coverCurrency}</span>
                    </div>
                    <div className="m-chips-row">
                      {quickValues.map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={`m-chip${parseDecimal(amountRaw)?.eq(value) ? ' active' : ''}`}
                          onClick={() => {
                            setAmountRaw(String(value));
                            setTouched((current) => ({ ...current, amount: false }));
                          }}
                        >
                          {coverCurrency === 'BYN' ? `${value} BYN` : `${curSymbol}${value}`}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="m-chip ghost"
                        onClick={() => {
                          setAmountRaw('');
                          setTouched((current) => ({ ...current, amount: false }));
                        }}
                      >
                        Очистить
                      </button>
                    </div>
                    {show('amount') && errors.amount ? (
                      <div className="m-error">{errors.amount}</div>
                    ) : null}
                  </div>
                </section>

                {kind === 'transfer' ? (
                  <section className="m-section fin-transfer-section">
                    <div className="m-transfer-accounts">
                      <label className="m-field">
                        <span className="m-field-label">Откуда</span>
                        <select
                          className="m-select"
                          aria-label="Откуда"
                          value={fromAccountId}
                          onChange={(event) => changeFromAccount(event.target.value)}
                        >
                          <option value="">Выберите счёт</option>
                          {availableAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.name} · {financeNumber(account.balanceBase, 2)} BYN
                            </option>
                          ))}
                        </select>
                        {fromAccount ? (
                          <span className="m-account-line">
                            <span
                              className={`acct-badge ${accountBadgeTone(fromAccount.balanceBase)}`}
                            />
                            Баланс: <b>{financeNumber(fromAccount.balanceBase, 2)} BYN</b>
                          </span>
                        ) : null}
                        {show('account') && errors.account ? (
                          <span className="m-error">{errors.account}</span>
                        ) : null}
                      </label>
                      <button
                        type="button"
                        className="m-swap-dir"
                        aria-label="Поменять счета местами"
                        onClick={swapAccounts}
                      >
                        <SignalIcon name="swap" size={16} />
                      </button>
                      <label className="m-field">
                        <span className="m-field-label">Куда</span>
                        <select
                          className="m-select"
                          aria-label="Куда"
                          value={toAccountId}
                          onChange={(event) => changeToAccount(event.target.value)}
                        >
                          <option value="">Выберите счёт</option>
                          {availableAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.name} · {financeNumber(account.balanceBase, 2)} BYN
                            </option>
                          ))}
                        </select>
                        {toAccount ? (
                          <span className="m-account-line">
                            <span
                              className={`acct-badge ${accountBadgeTone(toAccount.balanceBase)}`}
                            />
                            Баланс: <b>{financeNumber(toAccount.balanceBase, 2)} BYN</b>
                          </span>
                        ) : null}
                        {show('toAccount') && errors.toAccount ? (
                          <span className="m-error">{errors.toAccount}</span>
                        ) : null}
                      </label>
                    </div>

                    {fromAccount && toAccount && fromAccount.currency !== toAccount.currency ? (
                      <div className="m-rate-row">
                        <label className="m-field">
                          <span className="m-field-label">
                            Курс обмена · 1 {fromAccount.currency} = ? {toAccount.currency}
                          </span>
                          <input
                            className="m-input"
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={rateInputValue}
                            aria-label="Курс обмена"
                            onChange={(event) => {
                              setRateRaw(event.target.value);
                              mark('rate');
                            }}
                            onBlur={() => mark('rate')}
                          />
                        </label>
                        <div className="m-rate-info">
                          <span className="m-hint">
                            ≈ Курс НБРБ: 1 {fromAccount.currency} ={' '}
                            {financeNumber(defaultTransferRate.toFixed(5), 5)} {toAccount.currency}
                          </span>
                          {rateRaw !== '' ? (
                            <button
                              type="button"
                              className="m-chip ghost"
                              onClick={() => {
                                setRateRaw('');
                                setTouched((current) => ({ ...current, rate: false }));
                              }}
                            >
                              Сбросить к НБРБ
                            </button>
                          ) : null}
                        </div>
                        {show('rate') && errors.rate ? (
                          <div className="m-error">{errors.rate}</div>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="m-credit-preview">
                      <span>Зачисление на счёт «{toAccount?.name ?? '—'}»</span>
                      <b className="blue-num">
                        {amountValid && toAccount
                          ? `${financeNumber(transferToAmount.toFixed(2), 2)} ${toAccount.currency}`
                          : '—'}
                      </b>
                    </div>
                    <div className="m-section-head" style={{ marginTop: 11 }}>
                      <div className="m-field-label" style={{ margin: 0 }}>
                        Тип перевода
                      </div>
                    </div>
                    <div className="m-transfer-types">
                      {SIGNAL_TRANSFER_TYPES.map((type) => {
                        const disabled = toAccount?.kind === 'credit' && type.id !== 'credit';
                        const active = effectiveTransferKind === type.id;
                        return (
                          <button
                            key={type.id}
                            type="button"
                            className={`m-type-card${active ? ' active' : ''}`}
                            aria-pressed={active}
                            disabled={disabled}
                            title={
                              disabled
                                ? 'Для перевода на кредитный счёт доступно только погашение'
                                : transferHintFor(type.id)
                            }
                            onClick={() => setTransferKind(type.id)}
                          >
                            <b>{type.label}</b>
                          </button>
                        );
                      })}
                    </div>
                    <div
                      className="m-hint"
                      data-testid="signal-transfer-hint"
                      style={{ marginTop: 8 }}
                    >
                      {transferHintFor(effectiveTransferKind)}
                    </div>
                  </section>
                ) : (
                  <>
                    <section className="m-section m-cat-section">
                      <div className="m-cat-row">
                        <div className="m-cat-wrap">
                          <button
                            type="button"
                            className={`m-cat-select${categoryPickerOpen ? ' open' : ''}`}
                            aria-haspopup="listbox"
                            aria-expanded={categoryPickerOpen}
                            aria-label={`Категория: ${selectedCategory?.name ?? 'Выберите категорию'}`}
                            onClick={() => {
                              setCategoryPickerOpen((value) => !value);
                              setCategoryQuery('');
                            }}
                          >
                            <span
                              className="m-cat-icon"
                              style={
                                {
                                  '--c': selectedCategory ? selectedHex : '#8b95a7',
                                } as CSSProperties
                              }
                            >
                              <SignalIcon name={selectedIcon} size={15} />
                            </span>
                            <span className="m-cat-select-main">
                              <b>{selectedCategory?.name ?? 'Выберите категорию'}</b>
                            </span>
                            <span className={`m-chev${categoryPickerOpen ? ' up' : ''}`}>
                              <SignalIcon name="chevron" size={13} />
                            </span>
                          </button>
                          {categoryPickerOpen ? (
                            <div className="m-cat-menu" role="listbox" aria-label="Категории">
                              <label className="m-search-wrap">
                                <SignalIcon name="search" size={14} />
                                <input
                                  type="text"
                                  autoComplete="off"
                                  value={categoryQuery}
                                  placeholder="Поиск категории…"
                                  aria-label="Поиск категории"
                                  autoFocus
                                  onChange={(event) => setCategoryQuery(event.target.value)}
                                  onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                      event.preventDefault();
                                      const first = filteredCategories[0];
                                      if (first) {
                                        setCategoryId(first.id);
                                        setCategoryPickerOpen(false);
                                        setCategoryQuery('');
                                        setTouched((current) => ({
                                          ...current,
                                          category: false,
                                        }));
                                      }
                                    }
                                  }}
                                />
                              </label>
                              <div className="m-cat-menu-list">
                                {filteredCategories.map((category) => {
                                  const hex = signalCategoryHex(category.color, 0);
                                  const iconName = signalCategoryIconName(category);
                                  const active = category.id === categoryId;
                                  return (
                                    <button
                                      key={category.id}
                                      type="button"
                                      className={`m-cat-option${active ? ' active' : ''}`}
                                      role="option"
                                      aria-selected={active}
                                      onClick={() => {
                                        setCategoryId(category.id);
                                        setCategoryPickerOpen(false);
                                        setCategoryQuery('');
                                        setTouched((current) => ({
                                          ...current,
                                          category: false,
                                        }));
                                      }}
                                    >
                                      <span
                                        className="m-cat-icon"
                                        style={{ '--c': hex } as CSSProperties}
                                      >
                                        <SignalIcon name={iconName} size={14} />
                                      </span>
                                      <span>{category.name}</span>
                                      {active ? <SignalIcon name="check" size={12} /> : null}
                                    </button>
                                  );
                                })}
                                {filteredCategories.length === 0 ? (
                                  <div className="m-hint" style={{ padding: 10 }}>
                                    Ничего не найдено
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          className="m-cat-add"
                          aria-label="Новая категория"
                          title="Новая категория"
                          onClick={() => setNestedCategoryOpen(true)}
                        >
                          <SignalIcon name="plus" size={16} />
                        </button>
                      </div>
                      {show('category') && errors.category ? (
                        <div className="m-error" style={{ marginTop: 6 }}>
                          {errors.category}
                        </div>
                      ) : null}
                    </section>

                    <section className="m-section fin-accounts-section">
                      {show('account') && errors.account ? (
                        <div className="m-error" style={{ marginBottom: 6 }}>
                          {errors.account}
                        </div>
                      ) : null}
                      <div className="m-acct-grid">
                        {displayAccounts.map((account) => (
                          <button
                            key={account.id}
                            type="button"
                            className={`acct-pick${accountId === account.id ? ' active' : ''}`}
                            onClick={() => {
                              setAccountId(account.id);
                              setTouched((current) => ({ ...current, account: false }));
                            }}
                          >
                            <span
                              className={`acct-badge ${accountBadgeTone(account.balanceBase)}`}
                            />
                            <span className="acct-pick-main">
                              <b>{account.name}</b>
                              <small>
                                {account.currency} · {accountShortKind(account)}
                              </small>
                            </span>
                            <span
                              className={`acct-pick-val${Number(account.balanceBase) < 0 ? ' neg' : ''}`}
                            >
                              {financeNumberNorm(account.balanceBase, 2)} <small>BYN</small>
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  </>
                )}

                <section className="m-section fin-op-details">
                  <div className="fin-date-field">
                    <div className="m-date-row">
                      <button
                        type="button"
                        className={`m-chip${occurredOn === today ? ' active' : ''}`}
                        onClick={() => {
                          setOccurredOn(today);
                          setTouched((current) => ({ ...current, date: false }));
                        }}
                      >
                        Сегодня
                      </button>
                      <button
                        type="button"
                        className={`m-chip${occurredOn === yesterday ? ' active' : ''}`}
                        onClick={() => {
                          setOccurredOn(yesterday);
                          setTouched((current) => ({ ...current, date: false }));
                        }}
                      >
                        Вчера
                      </button>
                      <input
                        className="m-input m-date-input"
                        type="date"
                        value={occurredOn}
                        aria-label="Дата операции"
                        onChange={(event) => {
                          setOccurredOn(event.target.value);
                          mark('date');
                        }}
                        onBlur={() => mark('date')}
                      />
                    </div>
                    {show('date') && errors.date ? (
                      <span className="m-error">{errors.date}</span>
                    ) : null}
                  </div>
                  <label className="m-field fin-comment-field">
                    <textarea
                      className="m-textarea"
                      rows={2}
                      placeholder="Комментарий"
                      aria-label="Комментарий"
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                    />
                  </label>
                </section>
                <SignalError error={apiError} />
              </div>

              <aside className="ticket-summary">
                <div className="summary-title">Что изменится</div>
                <div className="summary-block">
                  <div className="m-block-title">
                    {kind === 'transfer' ? 'Счёт списания' : 'Баланс счёта'}
                  </div>
                  <div className="m-kv">
                    <span>
                      {kind === 'transfer'
                        ? (fromAccount?.name ?? '—')
                        : (selectedAccount?.name ?? '—')}
                    </span>
                    <b>{financeNumberNorm(fromBefore.toFixed(2), 2)} BYN</b>
                  </div>
                  <div className="m-balance-flow">
                    <span>{financeNumberNorm(fromBefore.toFixed(2), 2)} BYN</span>
                    <span className="flow-arrow">→</span>
                    <span
                      className={`flow-after ${
                        previewValid
                          ? fromAfter.lt(fromBefore)
                            ? 'neg'
                            : fromAfter.gt(fromBefore)
                              ? 'pos'
                              : ''
                          : ''
                      }`}
                    >
                      {previewValid ? `${financeNumberNorm(fromAfter.toFixed(2), 2)} BYN` : '—'}
                    </span>
                  </div>
                </div>
                {kind === 'transfer' && toAccount ? (
                  <div className="summary-block">
                    <div className="m-block-title">Счёт зачисления</div>
                    <div className="m-kv">
                      <span>{toAccount.name}</span>
                      <b>{financeNumberNorm(toBefore.toFixed(2), 2)} BYN</b>
                    </div>
                    <div className="m-balance-flow">
                      <span>{financeNumberNorm(toBefore.toFixed(2), 2)} BYN</span>
                      <span className="flow-arrow">→</span>
                      <span
                        className={`flow-after ${
                          previewValid && toAfter.gt(toBefore) ? 'pos' : ''
                        }`}
                      >
                        {previewValid ? `${financeNumberNorm(toAfter.toFixed(2), 2)} BYN` : '—'}
                      </span>
                    </div>
                    {rateRaw !== '' &&
                    fromAccount &&
                    toAccount &&
                    fromAccount.currency !== toAccount.currency ? (
                      <div className="m-kv" style={{ marginTop: 6 }}>
                        <span>Курс перевода</span>
                        <b>
                          ≈ 1 {fromAccount.currency} ={' '}
                          {financeNumber(effectiveTransferRate.toFixed(5), 5)} {toAccount.currency}
                        </b>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="summary-block">
                  <div className="m-block-title">Влияние на месяц и капитал</div>
                  <div className="m-kv">
                    <span>Доходы месяца</span>
                    <b className={incomeDelta.gte(0) ? 'pos' : 'neg'}>
                      {previewValid ? `${financeSigned(incomeDelta.toFixed(2), 2)} BYN` : '—'}
                    </b>
                  </div>
                  <div className="m-kv">
                    <span>Расходы месяца</span>
                    <b className={expenseDelta.gte(0) ? 'neg' : 'pos'}>
                      {previewValid
                        ? `${expenseDelta.gte(0) ? '+' : '−'}${financeNumber(expenseDelta.abs().toFixed(2), 2)} BYN`
                        : '—'}
                    </b>
                  </div>
                  <div className="m-kv">
                    <span>{kind === 'transfer' ? 'Капитал' : 'Капитал (счёт)'}</span>
                    <b className={capitalDelta.lt(0) ? 'neg' : ''}>
                      {previewValid
                        ? capitalDelta.isZero()
                          ? 'не изменится'
                          : `${financeSigned(capitalDelta.toFixed(2), 2)} BYN`
                        : '—'}
                    </b>
                  </div>
                  <div className="m-kv">
                    <span>Чистый поток месяца</span>
                    <b>
                      {previewValid && projectedNet
                        ? `${financeSigned(projectedNet.toFixed(2), 2)} BYN`
                        : '—'}
                    </b>
                  </div>
                </div>
                {kind !== 'transfer' ? (
                  <div className="summary-block">
                    <div className="m-block-title">Категория</div>
                    <div className="m-cat-preview-line">
                      <span
                        className="m-cat-icon"
                        style={
                          {
                            '--c': selectedCategory ? selectedHex : '#8b95a7',
                          } as CSSProperties
                        }
                      >
                        <SignalIcon name={selectedIcon} size={15} />
                      </span>
                      <div>
                        <b>{selectedCategory?.name ?? 'Не выбрана'}</b>
                        <small>
                          {kind === 'income' ? 'Доход' : 'Расход'}
                          {selectedCategory
                            ? ` · ${financeNumber(categoryMonthPreview.toFixed(2), 0)} BYN за месяц`
                            : ' · новая категория'}
                        </small>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="summary-block">
                    <div className="m-block-title">Тип перевода</div>
                    <div className="m-kv">
                      <span>{signalTransferLabel(effectiveTransferKind)}</span>
                      <b>
                        {transferAffectsExpense ? 'учитывается в расходах' : 'не влияет на расходы'}
                      </b>
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </div>
          <SignalModalFooter
            note={footerNote}
            onClose={onClose}
            onSubmit={submit}
            submitLabel={submitLabel}
            saving={saveMutation.isPending}
            disabled={hasErrors}
          />
        </div>
      </SignalOverlay>
      {nestedCategoryOpen ? (
        <SignalFinanceCategoryModal
          kind={kind === 'income' ? 'income' : 'expense'}
          categories={mergedCategories}
          accountName={displayAccounts.find((account) => !account.archivedAt)?.name}
          zIndex={62}
          onClose={() => setNestedCategoryOpen(false)}
          onSaved={onSaved}
          onCreated={(category) => {
            setExtraCategories((current) => [...current, category]);
            setCategoryId(category.id);
            setCategoryPickerOpen(false);
            setCategoryQuery('');
            setTouched((current) => ({ ...current, category: false }));
          }}
        />
      ) : null}
    </>
  );
}
