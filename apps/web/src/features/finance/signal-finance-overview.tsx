import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { FinanceAccountWithBalance, FinanceCategory, FinanceFxRate } from '@nexter/contracts';
import { fetchFinanceJournal, fetchFinanceSummary } from '@/lib/api';
import { currentFinanceMonth } from './finance-period';
import { financeJournalRows, type FinanceJournalRow } from './finance-view-model';
import {
  buildSignalOverviewCategoryRows,
  resolveSignalSelectedAccountId,
} from './signal-finance-helpers';
import {
  SIGNAL_JOURNAL_QUERY_KEY,
  SignalIcon,
  SignalPageHead,
  financeNumber,
  financeNumberNorm,
  financeRate4,
  financeSigned,
  localIsoDate,
  monthShortTitle,
  monthTitleFromKey,
  shiftIsoDays,
  shortDateLabel,
  signalCategoryHex,
  signalCategoryIconName,
  type SignalFinanceTabId,
} from './signal-finance-shared';
import type { ReactNode } from 'react';

function relativeDateLabel(iso: string): string {
  const today = localIsoDate();
  if (iso === today) return 'Сегодня';
  if (iso === shiftIsoDays(today, -1)) return 'Вчера';
  return shortDateLabel(iso);
}

function operationValueText(row: FinanceJournalRow): string {
  if (row.type === 'transfer' && row.transfer) {
    return `−${financeNumber(row.transfer.fromAmount, 2)} ${row.transfer.fromCurrency} → +${financeNumber(row.transfer.toAmount, 2)} ${row.transfer.toCurrency}`;
  }
  const sign = row.type === 'income' ? '+' : '−';
  return `${sign}${financeNumber(row.amount, 2)} ${row.currency}`;
}

function operationSubtitle(
  row: FinanceJournalRow,
  accountById: Map<string, FinanceAccountWithBalance>,
  categoryById: Map<string, FinanceCategory>,
): string {
  if (row.type === 'transfer' && row.transfer) {
    const fromName = accountById.get(row.transfer.fromAccountId)?.name ?? '—';
    const toName = accountById.get(row.transfer.toAccountId)?.name ?? row.transfer.kind;
    return `${fromName} → ${toName} · ${relativeDateLabel(row.date)}`;
  }
  const categoryName = row.transaction?.categoryId
    ? (categoryById.get(row.transaction.categoryId)?.name ?? 'Без категории')
    : 'Без категории';
  const accountName = row.transaction
    ? (accountById.get(row.transaction.accountId)?.name ?? '—')
    : '—';
  return `${categoryName} · ${accountName} · ${relativeDateLabel(row.date)}`;
}

function accountSubtitle(account: FinanceAccountWithBalance): string {
  if (account.currency !== 'BYN') {
    return `${financeNumber(account.balance, 2)} ${account.currency} · курс ${financeRate4(account.fxRate)}`;
  }
  const kindLabels: Record<string, string> = {
    card: 'Карта',
    cash: 'Наличные',
    bank: 'Банк',
    savings: 'Накопления',
    investment: 'Инвестиции',
    credit: 'Кредит',
  };
  return `${kindLabels[account.kind] ?? account.kind} · ${account.currency}`;
}

export function SignalOverviewAccountRow({
  account,
  selected,
  onSelect,
  onOpenAccounts,
}: {
  account: FinanceAccountWithBalance;
  selected: boolean;
  onSelect: (account: FinanceAccountWithBalance) => void;
  onOpenAccounts: () => void;
}) {
  return (
    <button
      type="button"
      className={`acct-row${selected ? ' selected' : ''}`}
      aria-pressed={selected}
      data-account-id={account.id}
      onClick={() => onSelect(account)}
      onDoubleClick={onOpenAccounts}
      title="Выбрать счёт · двойной клик — открыть счета"
    >
      <span className="acct-main">
        <b>{account.name}</b>
        <small>{accountSubtitle(account)}</small>
      </span>
      <span className={`acct-val${Number(account.balanceBase) < 0 ? ' neg' : ''}`}>
        {financeNumberNorm(account.balanceBase, 2)} <small>BYN</small>
      </span>
    </button>
  );
}

function OverviewChart({
  months,
}: {
  months: ReadonlyArray<{ month: string; incomeBase: string; expenseBase: string }>;
}) {
  const max = Math.max(
    1,
    ...months.map((month) => Math.max(Number(month.incomeBase), Number(month.expenseBase))),
  );
  const top = Math.max(500, Math.ceil(max / 500) * 500);
  const H = 150;
  const ticks = [top, (top * 2) / 3, top / 3, 0];
  return (
    <>
      <div className="fb-chart" role="img" aria-label="Доходы и расходы по месяцам, в BYN">
        <div className="fb-y">
          {ticks.map((tick, index) => (
            <span key={index}>{financeNumber(Math.round(tick), 0)}</span>
          ))}
        </div>
        <div className="fb-plot">
          <div className="fb-grid" aria-hidden="true">
            {ticks.map((_, index) => (
              <i key={index} />
            ))}
          </div>
          <div className="fb-cols">
            {months.map((month) => {
              const income = Number(month.incomeBase);
              const expense = Number(month.expenseBase);
              const label = monthTitleFromKey(month.month);
              return (
                <div
                  className="fb-col"
                  key={month.month}
                  title={`${label}: доходы ${financeNumber(income, 0)}, расходы ${financeNumber(expense, 0)} BYN`}
                >
                  <div className="fb-pair">
                    <span className="fb-bar-wrap">
                      <span className="fb-val">{financeNumber(income, 0)}</span>
                      <i
                        className="fb-bar inc"
                        style={{
                          height: `${Math.round((income / top) * H)}px`,
                          visibility: income > 0 ? 'visible' : 'hidden',
                        }}
                      />
                    </span>
                    <span className="fb-bar-wrap">
                      <span className="fb-val neg">{financeNumber(expense, 0)}</span>
                      <i
                        className="fb-bar exp"
                        style={{
                          height: `${Math.round((expense / top) * H)}px`,
                          visibility: expense > 0 ? 'visible' : 'hidden',
                        }}
                      />
                    </span>
                  </div>
                  <span className="fb-month">{monthShortTitle(month.month)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="chart-legend">
        <span>
          <i className="fb-legend inc" />
          Доходы
        </span>
        <span>
          <i className="fb-legend exp" />
          Расходы
        </span>
        <span className="muted" style={{ marginLeft: 'auto' }}>
          BYN · шкала 0 – {financeNumber(top, 0)}
        </span>
      </div>
    </>
  );
}

export function SignalFinanceOverview({
  tabs,
  accounts,
  categories,
  fxRates,
  onNavigate,
  onNewOperation,
  onNewAccount,
  onNewCredit,
  onEditCategory,
  onEditRow,
}: {
  tabs: ReactNode;
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  fxRates: FinanceFxRate[];
  onNavigate: (tab: SignalFinanceTabId) => void;
  onNewOperation: () => void;
  onEditRow: (row: FinanceJournalRow) => void;
  onNewAccount: () => void;
  onNewCredit: () => void;
  onEditCategory: (category: FinanceCategory) => void;
}) {
  const month = currentFinanceMonth();
  const summary = useQuery({
    queryKey: ['finance-summary', 'signal-overview', month],
    queryFn: () => fetchFinanceSummary({ month, months: 6 }),
  });
  const journal = useQuery({
    queryKey: SIGNAL_JOURNAL_QUERY_KEY,
    queryFn: () => fetchFinanceJournal({ includeArchived: true, limit: 500 }),
  });
  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const journalRows = useMemo(
    () =>
      financeJournalRows(
        journal.data ?? { transactions: [], transfers: [] },
        accountById,
        categoryById,
      ).sort((left, right) => {
        const dateCompare = right.date.localeCompare(left.date);
        if (dateCompare !== 0) return dateCompare;
        const leftCreated = left.transaction?.createdAt ?? left.transfer?.createdAt ?? '';
        const rightCreated = right.transaction?.createdAt ?? right.transfer?.createdAt ?? '';
        return rightCreated.localeCompare(leftCreated);
      }),
    [journal.data, accountById, categoryById],
  );
  const activeAccounts = useMemo(
    () => accounts.filter((account) => !account.archivedAt),
    [accounts],
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const effectiveSelectedAccountId = resolveSignalSelectedAccountId(
    activeAccounts,
    selectedAccountId,
  );
  const summaryCategories = summary.data?.categories;
  const expenseCats = useMemo(
    () => buildSignalOverviewCategoryRows(categories, summaryCategories ?? [], 'expense'),
    [categories, summaryCategories],
  );
  const incomeCats = useMemo(
    () => buildSignalOverviewCategoryRows(categories, summaryCategories ?? [], 'income'),
    [categories, summaryCategories],
  );

  if (summary.isPending) {
    return (
      <div className="fa-page fa-finance-overview">
        <SignalPageHead
          title="Обзор"
          actions={
            <button type="button" className="fa-btn primary" onClick={onNewOperation}>
              <SignalIcon name="plus" size={14} /> Новая операция
            </button>
          }
        />
        {tabs}
        <div className="fa-empty">Загрузка…</div>
      </div>
    );
  }

  if (summary.isError || !summary.data) {
    return (
      <div className="fa-page fa-finance-overview">
        <SignalPageHead
          title="Обзор"
          actions={
            <button type="button" className="fa-btn primary" onClick={onNewOperation}>
              <SignalIcon name="plus" size={14} /> Новая операция
            </button>
          }
        />
        {tabs}
        <div className="fa-empty">
          <b>Не удалось загрузить обзор финансов</b>
          <button
            type="button"
            className="fa-btn sm"
            style={{ marginLeft: 8 }}
            onClick={() => void summary.refetch()}
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  const data = summary.data;
  const monthTitle = monthTitleFromKey(month);
  const netPositive = Number(data.netBase) >= 0;
  const fxByCurrency = new Map(fxRates.map((rate) => [rate.currency, rate]));
  const usdRate = fxByCurrency.get('USD')?.rate;
  const usdValue =
    usdRate && Number(usdRate) > 0 ? Number(data.netWorthBase) / Number(usdRate) : null;
  const latestFetched = fxRates
    .map((rate) => rate.fetchedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const rateTime = latestFetched
    ? new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(
        new Date(latestFetched),
      )
    : 'НБРБ';

  const maxExpense = Math.max(1, ...expenseCats.map((item) => Number(item.amountBase)));
  const maxIncome = Math.max(1, ...incomeCats.map((item) => Number(item.amountBase)));
  const recentRows = journalRows.slice(0, 10);

  function categoryMeta(categoryId: string | null, name: string, fallbackIndex: number) {
    const category = categoryId ? categoryById.get(categoryId) : undefined;
    const color = category?.color ?? null;
    const hex = signalCategoryHex(color, fallbackIndex);
    const icon = category
      ? signalCategoryIconName(category)
      : ['Прочее', 'Остальные'].includes(name)
        ? 'grid'
        : 'grid';
    return { category, icon, hex };
  }

  return (
    <div className="fa-page fa-finance-overview">
      <SignalPageHead
        title="Обзор"
        actions={
          <button type="button" className="fa-btn primary" onClick={onNewOperation}>
            <SignalIcon name="plus" size={14} /> Новая операция
          </button>
        }
      />
      {tabs}
      <section className="fin-overview-top">
        <div className="fin-cap-card capital-card">
          <div className="hero-label">Чистый капитал</div>
          <div className="fin-cap-number">
            {financeNumberNorm(data.netWorthBase, 2)} <span className="cur">BYN</span>
          </div>
          <div className="hero-sub">
            <span className={`delta ${netPositive ? 'pos' : 'neg'}`}>
              <SignalIcon name={netPositive ? 'arrowUp' : 'arrowDown'} size={14} />{' '}
              {financeSigned(data.netBase, 0)} BYN
            </span>
            <span className="muted">за {monthTitle.toLowerCase()}</span>
            {usdValue != null ? (
              <>
                <span className="dot-sep">·</span>
                <span className="muted">≈ {financeNumber(usdValue, 2)} $</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="soft-card ice fin-flow-card">
          <div className="soft-label">
            <span className="fin-card-label">
              <span className="fa-ic-square ice">
                <SignalIcon name="chart" size={14} />
              </span>
              Поток за месяц
            </span>
            <span className="muted">{monthTitle}</span>
          </div>
          <div className="stat-grid">
            <div>
              <small>Доходы</small>
              <b className="pos">+{financeNumber(data.incomeBase, 0)} BYN</b>
            </div>
            <div>
              <small>Расходы</small>
              <b className="neg">−{financeNumber(data.expenseBase, 0)} BYN</b>
            </div>
            <div>
              <small>Активы</small>
              <b>{financeNumber(data.assetsBase, 2)} BYN</b>
            </div>
            <div>
              <small>Обязательства</small>
              <b>−{financeNumber(data.liabilitiesBase, 0)} BYN</b>
            </div>
          </div>
        </div>

        <div className="soft-card lavender fin-rates-card">
          <div className="soft-label">
            <span className="fin-card-label">
              <span className="fa-ic-square lav">
                <SignalIcon name="globe" size={14} />
              </span>
              Курсы НБРБ
            </span>
            <span className="muted">{rateTime}</span>
          </div>
          <div className="stat-grid">
            {(['USD', 'EUR', 'CNY'] as const).map((currency) => {
              const rate = fxByCurrency.get(currency);
              return (
                <div key={currency}>
                  <small>{currency}</small>
                  <b>{rate ? financeRate4(rate.rate) : '—'}</b>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <div>
            <h2 className="section-title">Доходы и расходы</h2>
          </div>
        </div>
        <div className="panel" style={{ padding: '18px 20px 14px' }}>
          <OverviewChart months={data.months} />
        </div>
      </section>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <h3>Счета</h3>
            <div className="head-actions">
              <button type="button" className="fa-btn sm" onClick={onNewAccount}>
                <SignalIcon name="plus" size={13} /> Новый счёт
              </button>
              <button type="button" className="fa-btn sm" onClick={onNewCredit}>
                Получить кредит
              </button>
              <a
                className="fa-btn sm"
                href="/finance/accounts"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate('accounts');
                }}
              >
                Все счета <SignalIcon name="chevron" size={12} />
              </a>
            </div>
          </div>
          <div className="acct-list">
            {activeAccounts.map((account) => (
              <SignalOverviewAccountRow
                key={account.id}
                account={account}
                selected={account.id === effectiveSelectedAccountId}
                onSelect={(next) => setSelectedAccountId(next.id)}
                onOpenAccounts={() => onNavigate('accounts')}
              />
            ))}
            {activeAccounts.length === 0 ? <div className="empty">Счетов пока нет.</div> : null}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>Категории</h3>
            <div className="head-actions">
              <a
                className="fa-btn sm"
                href="/finance/categories"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate('categories');
                }}
              >
                Все категории <SignalIcon name="chevron" size={12} />
              </a>
            </div>
          </div>
          <div className="cat-list">
            {expenseCats.map((item, index) => {
              const meta = categoryMeta(item.categoryId, item.name, index);
              const amount = Number(item.amountBase);
              const width = Math.round((amount / maxExpense) * 100);
              return (
                <button
                  type="button"
                  key={item.key}
                  className="cat-row"
                  title="Изменить категорию"
                  onClick={() => {
                    if (meta.category) onEditCategory(meta.category);
                    else onNavigate('categories');
                  }}
                >
                  <span className="cat-name">
                    <i className="cat-dot" style={{ background: meta.hex }} />
                    {item.name}
                  </span>
                  <span className="cat-bar">
                    <i style={{ width: `${width}%`, background: meta.hex }} />
                  </span>
                  <span className="cat-val">{financeNumber(amount, 0)}</span>
                </button>
              );
            })}
            {expenseCats.length === 0 ? (
              <div className="empty">Активных категорий нет — добавьте первую.</div>
            ) : null}
          </div>
          {incomeCats.length > 0 ? (
            <>
              <div className="cat-subhead">Категории доходов</div>
              <div className="cat-list">
                {incomeCats.map((item, index) => {
                  const meta = categoryMeta(item.categoryId, item.name, index + 4);
                  const amount = Number(item.amountBase);
                  const width = Math.round((amount / maxIncome) * 100);
                  return (
                    <button
                      type="button"
                      key={item.key}
                      className="cat-row"
                      title="Изменить категорию"
                      onClick={() => {
                        if (meta.category) onEditCategory(meta.category);
                        else onNavigate('categories');
                      }}
                    >
                      <span className="cat-name">
                        <i className="cat-dot" style={{ background: meta.hex }} />
                        {item.name}
                      </span>
                      <span className="cat-bar">
                        <i
                          style={{
                            width: `${width}%`,
                            background: 'var(--success)',
                          }}
                        />
                      </span>
                      <span className="cat-val">{financeNumber(amount, 0)}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Последние операции</h3>
          <div className="head-actions">
            <a
              className="fa-btn sm"
              href="/finance/journal"
              onClick={(event) => {
                event.preventDefault();
                onNavigate('journal');
              }}
            >
              Весь журнал <SignalIcon name="chevron" size={12} />
            </a>
          </div>
        </div>
        <div className="ops-list">
          {recentRows.map((row) => {
            const tone =
              row.type === 'income' ? 'income' : row.type === 'transfer' ? 'transfer' : 'expense';
            const iconName =
              row.type === 'income' ? 'arrowDown' : row.type === 'transfer' ? 'refresh' : 'arrowUp';
            const valueClass = row.type === 'transfer' ? '' : row.type === 'income' ? 'pos' : 'neg';
            return (
              <button type="button" className="op-row" key={row.id} onClick={() => onEditRow(row)}>
                <span className={`op-ic ${tone}`}>
                  <SignalIcon name={iconName} size={14} />
                </span>
                <span className="op-main">
                  <b>{row.title}</b>
                  <small>{operationSubtitle(row, accountById, categoryById)}</small>
                </span>
                <span className={`op-val ${valueClass}`}>{operationValueText(row)}</span>
              </button>
            );
          })}
          {recentRows.length === 0 ? <div className="empty">Операций нет.</div> : null}
        </div>
      </section>
    </div>
  );
}
