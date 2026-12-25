import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useMemo, useState, type ReactNode } from 'react';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceFxRate,
} from '@nexter/contracts';
import { fetchFinanceSummary } from '@/lib/api';
import { pluralizeRu } from '@/lib/format';
import {
  SignalIcon,
  SignalKpi,
  SignalPageHead,
  financeNumber,
  financeNumberNorm,
  financeRate4,
  signalAccountKindFromAccount,
  signalAccountKindMeta,
  signalCategoryHex,
  signalCategoryIconName,
} from './signal-finance-shared';

export function SignalFinanceAccountsPage({
  tabs,
  accounts,
  fxRates,
  dashboardAccountIds,
  dashboardReady,
  onNewAccount,
  onEditAccount,
  onArchiveAccount,
  onNewCredit,
  onToggleDashboard,
  onToggleInclude,
}: {
  tabs: ReactNode;
  accounts: FinanceAccountWithBalance[];
  fxRates: FinanceFxRate[];
  dashboardAccountIds: string[];
  dashboardReady: boolean;
  onNewAccount: () => void;
  onEditAccount: (account: FinanceAccountWithBalance) => void;
  onArchiveAccount: (account: FinanceAccountWithBalance) => void;
  onNewCredit: () => void;
  onToggleDashboard: (account: FinanceAccountWithBalance, enabled: boolean) => void;
  onToggleInclude: (account: FinanceAccountWithBalance, included: boolean) => void;
}) {
  const included = accounts.filter((account) => !account.archivedAt && account.includeInCapital);
  const positive = included.filter((account) => new Decimal(account.balanceBase).gt(0));
  const negative = included.filter((account) => new Decimal(account.balanceBase).lt(0));
  const assets = positive.reduce((sum, account) => sum.plus(account.balanceBase), new Decimal(0));
  const liabilities = negative.reduce(
    (sum, account) => sum.plus(new Decimal(account.balanceBase).abs()),
    new Decimal(0),
  );
  const netWorth = assets.minus(liabilities);
  const usdRate = fxRates.find((rate) => rate.currency === 'USD')?.rate;
  const netWorthUsd =
    usdRate && new Decimal(usdRate).gt(0)
      ? netWorth.div(usdRate).toDecimalPlaces(2).toFixed(2)
      : null;
  const activeCurrencies = Array.from(
    new Set(accounts.filter((account) => !account.archivedAt).map((account) => account.currency)),
  );

  return (
    <div className="fa-page">
      <SignalPageHead
        title="Счета"
        actions={
          <>
            <button type="button" className="fa-btn" onClick={onNewCredit}>
              <SignalIcon name="credit-card" size={14} /> Получить кредит
            </button>
            <button type="button" className="fa-btn primary" onClick={onNewAccount}>
              <SignalIcon name="plus" size={14} /> Новый счёт
            </button>
          </>
        }
      />
      {tabs}
      <div className="fa-summary-strip">
        <SignalKpi
          label="Активы"
          value={`${financeNumber(assets.toFixed(2), 2)} BYN`}
          sub={`${positive.length} ${pluralizeRu(positive.length, 'счёт', 'счёта', 'счетов')}`}
          icon="wallet2"
          tone="mint"
        />
        <SignalKpi
          label="Обязательства"
          valueClass="neg"
          value={`−${financeNumber(liabilities.toFixed(2), 2)} BYN`}
          sub={`${negative.length} ${pluralizeRu(negative.length, 'кредитный', 'кредитных', 'кредитных')}`}
          icon="credit-card"
          tone="rose"
        />
        <SignalKpi
          label="Чистый капитал"
          value={`${financeNumber(netWorth.toFixed(2), 2)} BYN`}
          sub={netWorthUsd ? `≈ ${financeNumber(netWorthUsd, 2)} $` : '≈ — $'}
          icon="chart"
          tone="ice"
        />
        <SignalKpi
          label="Счетов всего"
          value={accounts.length}
          sub={activeCurrencies.length ? activeCurrencies.join(', ') : 'BYN, USD, EUR, CNY'}
          icon="grid"
          tone="lav"
        />
      </div>

      <div className="fa-account-grid">
        {accounts.map((account) => {
          const effectiveKind = signalAccountKindFromAccount(account);
          const kindMeta = signalAccountKindMeta(effectiveKind);
          const balanceBase = new Decimal(account.balanceBase);
          const balanceNative = new Decimal(account.balance);
          const badgeTone = balanceBase.lt(0) ? 'rose' : balanceBase.eq(0) ? 'neutral' : 'mint';
          const isCredit = account.kind === 'credit';
          const include = account.includeInCapital;
          const isDash = dashboardAccountIds.includes(account.id);
          const creditLimit = account.creditLimit != null ? new Decimal(account.creditLimit) : null;
          const creditAvailable =
            creditLimit != null
              ? Decimal.max(
                  new Decimal(0),
                  creditLimit.minus(Decimal.max(new Decimal(0), balanceNative.neg())),
                )
              : null;
          return (
            <div
              key={account.id}
              className={`fa-account-card${account.archivedAt ? ' sf-archived' : ''}`}
            >
              <div className="top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span className={`fa-ic-square ${badgeTone}`}>
                    <SignalIcon name={kindMeta.icon} size={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <h4>{account.name}</h4>
                    <small>
                      {isCredit ? 'Кредит' : kindMeta.label} · {account.currency}
                    </small>
                  </div>
                </div>
                {account.archivedAt ? (
                  <span className="fa-badge neutral">Архив</span>
                ) : include ? (
                  <span className="fa-badge info">В капитале</span>
                ) : (
                  <span className="fa-badge neutral">Вне капитала</span>
                )}
              </div>
              <div className={`bal${balanceBase.lt(0) ? ' neg' : ''}`}>
                {financeNumberNorm(account.balanceBase, 2)} <small>BYN</small>
                {account.currency !== 'BYN' ? (
                  <small style={{ display: 'block', marginTop: 2 }}>
                    {financeNumber(account.balance, 2)} {account.currency} · курс{' '}
                    {financeRate4(account.fxRate)}
                  </small>
                ) : null}
              </div>
              {isCredit ? (
                <div className="fa-small fa-muted">
                  Долг {financeNumber(balanceNative.abs().toFixed(2), 2)} {account.currency}
                  {creditLimit != null ? (
                    <>
                      {' '}
                      · лимит {financeNumber(creditLimit.toFixed(2), 0)} {account.currency} ·
                      доступно {financeNumber(creditAvailable?.toFixed(2) ?? '0', 0)}{' '}
                      {account.currency}
                    </>
                  ) : null}
                </div>
              ) : null}
              <div className="meta">
                <span>
                  {isCredit
                    ? 'Кредитная линия'
                    : account.openingDate
                      ? `с ${account.openingDate}`
                      : 'счёт'}
                </span>
                <span className="fa-main-action-bar">
                  {!account.archivedAt ? (
                    <button
                      type="button"
                      className="icon-btn"
                      style={
                        isDash
                          ? { color: 'var(--cobalt)', background: 'var(--cobalt-soft)' }
                          : undefined
                      }
                      disabled={!dashboardReady}
                      aria-label={
                        isDash
                          ? `Убрать счёт ${account.name} с дашборда`
                          : `Показать счёт ${account.name} на дашборде`
                      }
                      title={
                        isDash
                          ? 'Показывается на дашборде — нажмите, чтобы убрать'
                          : 'Не показывается на дашборде — нажмите, чтобы добавить'
                      }
                      onClick={() => onToggleDashboard(account, !isDash)}
                    >
                      <SignalIcon name="grid" size={15} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="fa-btn sm"
                    aria-label={`Изменить счёт ${account.name}`}
                    onClick={() => onEditAccount(account)}
                  >
                    Изменить
                  </button>
                  {!account.archivedAt ? (
                    <button
                      type="button"
                      className="fa-btn sm"
                      aria-label={
                        include
                          ? `Исключить счёт ${account.name} из капитала`
                          : `Включить счёт ${account.name} в капитал`
                      }
                      onClick={() => onToggleInclude(account, !include)}
                    >
                      {include ? 'Исключить' : 'Включить'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={
                      account.archivedAt
                        ? `Вернуть счёт ${account.name}`
                        : `Архивировать счёт ${account.name}`
                    }
                    title={account.archivedAt ? 'Вернуть' : 'В архив'}
                    onClick={() => onArchiveAccount(account)}
                  >
                    <SignalIcon name={account.archivedAt ? 'refresh' : 'archive'} size={15} />
                  </button>
                </span>
              </div>
            </div>
          );
        })}
        {accounts.length === 0 ? (
          <div className="fa-empty">Счетов пока нет — добавьте первый.</div>
        ) : null}
      </div>
    </div>
  );
}

export function SignalFinanceCategoriesPage({
  tabs,
  categories,
  onNewCategory,
  onEditCategory,
}: {
  tabs: ReactNode;
  categories: FinanceCategory[];
  onNewCategory: (kind: FinanceCategoryKind) => void;
  onEditCategory: (category: FinanceCategory) => void;
}) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const usage = useQuery({
    queryKey: ['finance-summary', 'signal-category-usage'],
    queryFn: () => fetchFinanceSummary({ all: true, months: 1 }),
  });
  const usageByCategory = useMemo(
    () => new Map((usage.data?.categories ?? []).map((item) => [item.categoryId, item])),
    [usage.data],
  );
  const visible = categories.filter((category) => category.kind !== 'transfer');
  const expenseCategories = visible.filter((category) => category.kind === 'expense');
  const incomeCategories = visible.filter((category) => category.kind === 'income');
  const list = kind === 'income' ? incomeCategories : expenseCategories;
  const active = list
    .filter((category) => !category.archivedAt)
    .slice()
    .sort((left, right) => {
      const leftAmount = Number(usageByCategory.get(left.id)?.amountBase ?? 0);
      const rightAmount = Number(usageByCategory.get(right.id)?.amountBase ?? 0);
      if (rightAmount !== leftAmount) return rightAmount - leftAmount;
      return left.name.localeCompare(right.name);
    });
  const archived = list.filter((category) => category.archivedAt);
  const maxAmount = Math.max(
    1,
    ...list.map((category) => Number(usageByCategory.get(category.id)?.amountBase ?? 0)),
  );

  return (
    <div className="fa-page">
      <SignalPageHead
        title="Категории"
        actions={
          <button type="button" className="fa-btn primary" onClick={() => onNewCategory(kind)}>
            <SignalIcon name="plus" size={14} /> Новая категория
          </button>
        }
      />
      {tabs}
      <div className="fa-toolbar">
        <div className="fa-pill-row">
          <button
            type="button"
            className={`fa-pill${kind === 'expense' ? ' active' : ''}`}
            aria-pressed={kind === 'expense'}
            onClick={() => setKind('expense')}
          >
            Расходы<span className="c">{expenseCategories.length}</span>
          </button>
          <button
            type="button"
            className={`fa-pill${kind === 'income' ? ' active' : ''}`}
            aria-pressed={kind === 'income'}
            onClick={() => setKind('income')}
          >
            Доходы<span className="c">{incomeCategories.length}</span>
          </button>
        </div>
      </div>

      <section className="fa-card">
        <div className="fa-card-head">
          <div>
            <h3>{kind === 'income' ? 'Категории доходов' : 'Категории расходов'}</h3>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {active.map((category, index) => {
            const use = usageByCategory.get(category.id);
            const amount = Number(use?.amountBase ?? 0);
            const hex = signalCategoryHex(category.color, index);
            const iconName = signalCategoryIconName(category);
            const width = Math.round((amount / maxAmount) * 100);
            return (
              <button
                type="button"
                key={category.id}
                className="fa-cat-list-row"
                title="Изменить категорию"
                onClick={() => onEditCategory(category)}
              >
                <span className="nm">
                  <span
                    className={`fa-ic-square ${kind === 'income' ? 'mint' : 'ice'}`}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 8,
                      color: hex,
                      background: `color-mix(in srgb, ${hex} 13%, white)`,
                    }}
                  >
                    <SignalIcon name={iconName} size={13} />
                  </span>
                  <b>{category.name}</b>
                </span>
                <span className={`bar${kind === 'income' ? ' inc' : ''}`}>
                  <i
                    style={{
                      width: `${width}%`,
                      ...(kind === 'expense' ? { background: hex } : {}),
                    }}
                  />
                </span>
                <span className="val">{financeNumber(amount, 0)}</span>
                <span style={{ color: 'var(--muted)', display: 'inline-flex' }}>
                  <SignalIcon name="chevron" size={14} />
                </span>
              </button>
            );
          })}
          {active.length === 0 ? (
            <div className="fa-empty">
              {kind === 'income' ? 'Доходных категорий нет' : 'Категорий нет'} — добавьте первую.
            </div>
          ) : null}
        </div>
      </section>

      {archived.length > 0 ? (
        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Архив</h3>
            </div>
          </div>
          <div className="fa-small fa-muted">
            {archived.map((category) => {
              const amount = Number(usageByCategory.get(category.id)?.amountBase ?? 0);
              return (
                <button
                  type="button"
                  key={category.id}
                  className="fa-pill"
                  style={{ margin: 2 }}
                  onClick={() => onEditCategory(category)}
                >
                  {category.name} · {financeNumber(amount, 0)} BYN
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
