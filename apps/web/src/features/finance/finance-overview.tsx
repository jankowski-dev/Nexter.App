import { Button } from '@/components/ui/button';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchFinanceJournal, fetchFinanceSummary } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceFxRate,
  FinanceMonthTotal,
} from '@nexter/contracts';
import type { FinanceJournalRow } from './finance-view-model';
import { currentFinanceMonth, shiftFinanceMonth } from './finance-period';
import { FinanceIcon, accountKindIcon } from './finance-icons';
import { FinanceCardHead, FinanceCategoryList, FinanceMonthStepper } from './finance-ui';
import {
  accountKindLabels,
  buildExpenseBreakdown,
  financeDayLabel,
  financeJournalRows,
  financeMoney,
  financeMonthTitle,
  savingsPercent,
  signedFinanceMoney,
  formatSignedPercent,
} from './finance-view-model';

function splitMoney(value: string): { amount: string; unit: string } {
  const normalized = financeMoney(value, 'BYN').replace(/\u00a0/g, ' ');
  const index = normalized.lastIndexOf(' ');
  return index === -1
    ? { amount: normalized, unit: '' }
    : { amount: normalized.slice(0, index), unit: normalized.slice(index + 1) };
}

function formatRate(value: string): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(number);
}

function formatFxNote(
  accounts: FinanceAccountWithBalance[],
  fxRates: FinanceFxRate[],
): string | null {
  const byCurrency = new Map<string, string>();
  for (const account of accounts) {
    if (account.archivedAt || account.currency === 'BYN') continue;
    if (!byCurrency.has(account.currency)) byCurrency.set(account.currency, account.fxRate);
  }
  for (const rate of fxRates) {
    if (!byCurrency.has(rate.currency)) byCurrency.set(rate.currency, rate.rate);
  }
  const entries = [...byCurrency.entries()];
  if (entries.length === 0) return null;
  return `Курсы пересчёта счетов: ${entries
    .map(([currency, rate]) => `${currency} ${formatRate(rate)}`)
    .join(' · ')}`;
}

function FlowChart({
  months,
  selectedMonth,
}: {
  months: FinanceMonthTotal[];
  selectedMonth: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const W = 760;
  const H = 252;
  const pad = { l: 54, r: 12, t: 16, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const baseY = pad.t + plotH;
  const maxData = Math.max(
    1,
    ...months.flatMap((month) => [Number(month.incomeBase), Number(month.expenseBase)]),
  );
  const niceSteps = [25, 50, 100, 200, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000];
  const step = niceSteps.find((candidate) => candidate * 4 >= maxData) ?? Math.ceil(maxData / 4);
  const maxValue = step * 4;
  const y = (value: number) => pad.t + ((maxValue - value) / maxValue) * plotH;
  const slot = plotW / Math.max(months.length, 1);
  const barW = Math.min(22, slot * 0.22);
  const gap = 6;
  const ticks = [0, step, step * 2, step * 3, step * 4];
  const hoveredMonth = hovered !== null ? months[hovered] : null;
  const hoveredCenter = hovered !== null ? pad.l + slot * (hovered + 0.5) : 0;

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Доходы и расходы по месяцам">
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? 'var(--fw-chart-line)' : 'var(--fw-chart-grid)'}
              strokeDasharray={tick === 0 ? undefined : '3 5'}
              strokeWidth="1"
            />
            <text
              x={pad.l - 10}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize="11.5"
              fill="var(--fw-chart-axis)"
            >
              {tick === 0 ? '0' : `${(tick / 1000).toLocaleString('ru-RU')} тыс.`}
            </text>
          </g>
        ))}
        {months.map((month, index) => {
          const center = pad.l + slot * (index + 0.5);
          const selected = month.month === selectedMonth;
          const income = Number(month.incomeBase);
          const expense = Number(month.expenseBase);
          const incomeH = Math.max(income > 0 ? 2 : 0, baseY - y(income));
          const expenseH = Math.max(expense > 0 ? 2 : 0, baseY - y(expense));
          const label = new Intl.DateTimeFormat('ru-RU', { month: 'short' })
            .format(new Date(`${month.month}-01T12:00:00`))
            .replace('.', '');
          return (
            <g key={month.month}>
              {selected ? (
                <rect
                  x={center - slot / 2 + 4}
                  y={pad.t}
                  width={Math.max(slot - 8, 4)}
                  height={plotH}
                  rx="10"
                  fill="var(--fw-chart-select)"
                />
              ) : null}
              <rect
                x={center - gap / 2 - barW}
                y={y(income)}
                width={barW}
                height={incomeH}
                rx="4"
                fill="#0b9f6e"
                opacity={selected || hovered === null ? 1 : 0.56}
              />
              <rect
                x={center + gap / 2}
                y={y(expense)}
                width={barW}
                height={expenseH}
                rx="4"
                fill="#e11d48"
                opacity={selected || hovered === null ? 1 : 0.56}
              />
              <text
                x={center}
                y={H - 11}
                textAnchor="middle"
                fontSize={selected ? 12.5 : 11.5}
                fontWeight={selected ? 700 : 500}
                fill={selected ? 'var(--fw-axis-strong)' : 'var(--fw-chart-axis)'}
              >
                {label}
              </text>
              <rect
                x={center - slot / 2}
                y={pad.t}
                width={slot}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHovered(index)}
                onMouseMove={() => setHovered(index)}
                onMouseLeave={() => setHovered((current) => (current === index ? null : current))}
              >
                <title>
                  {`${financeMonthTitle(month.month)}: доходы ${financeMoney(month.incomeBase, 'BYN')}, расходы ${financeMoney(month.expenseBase, 'BYN')}`}
                </title>
              </rect>
            </g>
          );
        })}
      </svg>
      {hoveredMonth ? (
        <div
          className="chart-tooltip show"
          data-testid="finance-month-tooltip"
          style={{
            left: `${(hoveredCenter / W) * 100}%`,
            top: '12px',
            transform: 'translate(-50%, 0)',
          }}
        >
          <b>{financeMonthTitle(hoveredMonth.month)}</b>
          <div>
            <span>Доходы</span>
            <span className="mono pos">{financeMoney(hoveredMonth.incomeBase, 'BYN')}</span>
          </div>
          <div>
            <span>Расходы</span>
            <span className="mono neg">{financeMoney(hoveredMonth.expenseBase, 'BYN')}</span>
          </div>
          <div>
            <span>Сальдо</span>
            <span className={`mono ${Number(hoveredMonth.netBase) >= 0 ? 'pos' : 'neg'}`}>
              {signedFinanceMoney(hoveredMonth.netBase, 'BYN')}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function FinanceOverview({
  accounts,
  categories,
  fxRates,
  dashboardAccountIds,
  onEdit,
  onNewIncome,
  onNewExpense,
  onTransfer,
  onOpenJournal,
  onManageAccounts,
  onOpenCategories,
}: {
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  fxRates: FinanceFxRate[];
  dashboardAccountIds: string[];
  onEdit: (row: FinanceJournalRow) => void;
  onNewIncome: () => void;
  onNewExpense: () => void;
  onTransfer: () => void;
  onOpenJournal: () => void;
  onManageAccounts: () => void;
  onOpenCategories: () => void;
}) {
  const currentMonth = currentFinanceMonth();
  const [month, setMonth] = useState(currentMonth);
  const summary = useQuery({
    queryKey: ['finance-summary', 'overview', month, 8],
    queryFn: () => fetchFinanceSummary({ month, months: 8 }),
  });
  const recent = useQuery({
    queryKey: ['finance-journal', 'recent'],
    queryFn: () => fetchFinanceJournal({ limit: 12 }),
  });

  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const recentRows = useMemo(
    () =>
      financeJournalRows(
        recent.data ?? { transactions: [], transfers: [] },
        accountById,
        categoryById,
      )
        .filter((row) => !row.archived)
        .sort(
          (left, right) => right.date.localeCompare(left.date) || right.id.localeCompare(left.id),
        )
        .slice(0, 6),
    [recent.data, accountById, categoryById],
  );
  const activeAccounts = accounts.filter((account) => !account.archivedAt);

  const composition = useMemo(() => {
    let liquid = 0;
    let fx = 0;
    let invested = 0;
    for (const account of accounts) {
      const value = Number(account.balanceBase);
      if (!Number.isFinite(value)) continue;
      if (account.kind === 'credit') {
        if (value > 0) liquid += value;
      } else if (account.kind === 'investment') invested += value;
      else if (account.currency !== 'BYN') fx += value;
      else liquid += value;
    }
    const total = liquid + fx + invested || 1;
    return {
      liquid,
      fx,
      invested,
      liquidPct: Math.max(0, (liquid / total) * 100),
      fxPct: Math.max(0, (fx / total) * 100),
      investedPct: Math.max(0, (invested / total) * 100),
    };
  }, [accounts]);

  if (summary.isPending) return <LoadingRows rows={8} />;
  if (summary.isError) {
    return (
      <ErrorState
        message="Не удалось загрузить обзор финансов"
        onRetry={() => void summary.refetch()}
      />
    );
  }

  const data = summary.data;
  const netWorth = splitMoney(data.netWorthBase);
  const breakdown = buildExpenseBreakdown(data.categories, categories, 6);
  const savings = savingsPercent(data.incomeBase, data.netBase);
  const creditRepaid = data.categories.find((item) => item.name === 'Погашение кредита');
  const fxNote = formatFxNote(accounts, fxRates);
  const selectedMonthData = data.months.find((item) => item.month === month) ?? data.months.at(-1);

  return (
    <div className="stack">
      <section className="card capital-card" aria-label="Капитал">
        <div>
          <div className="eyebrow">
            <FinanceIcon name="wallet" className="h-4 w-4" />
            Чистый капитал <span className="chip violet">на сегодня</span>
          </div>
          <div className="capital-value">
            {netWorth.amount}
            <small>{netWorth.unit}</small>
          </div>
          <div className="capital-sub">
            <span>
              Активы <b>{financeMoney(data.assetsBase, 'BYN')}</b>
            </span>
            <span>·</span>
            <span>
              Обязательства <b className="neg">{financeMoney(data.liabilitiesBase, 'BYN')}</b>
            </span>
          </div>
        </div>
        <div>
          <div className="comp-title">
            <span>Структура активов</span>
            <b>{financeMoney(data.assetsBase, 'BYN')}</b>
          </div>
          <div className="comp-bar" aria-label="Структура активов">
            <span style={{ width: `${composition.liquidPct}%`, background: '#0ea5e9' }} />
            <span style={{ width: `${composition.fxPct}%`, background: '#8b5cf6' }} />
            <span style={{ width: `${composition.investedPct}%`, background: '#10b981' }} />
          </div>
          <div className="comp-legend">
            <div className="comp-legend-item">
              <span>
                <i className="dot" style={{ background: '#0ea5e9' }} />
                Наличные и карты
              </span>
              <b>{financeMoney(composition.liquid, 'BYN')}</b>
            </div>
            <div className="comp-legend-item">
              <span>
                <i className="dot" style={{ background: '#8b5cf6' }} />
                Валютные счета
              </span>
              <b>{financeMoney(composition.fx, 'BYN')}</b>
            </div>
            <div className="comp-legend-item">
              <span>
                <i className="dot" style={{ background: '#10b981' }} />
                Инвестиции
              </span>
              <b>{financeMoney(composition.invested, 'BYN')}</b>
            </div>
          </div>
        </div>
        <div className="capital-side">
          <div className="quick-row">
            <button type="button" className="btn sm soft-green" onClick={onNewIncome}>
              <FinanceIcon name="arrowDown" className="h-4 w-4" /> Доход
            </button>
            <button type="button" className="btn sm soft-rose" onClick={onNewExpense}>
              <FinanceIcon name="arrowUp" className="h-4 w-4" /> Расход
            </button>
            <button type="button" className="btn sm soft-violet" onClick={onTransfer}>
              <FinanceIcon name="swap" className="h-4 w-4" /> Перевод
            </button>
          </div>
          {fxNote ? <div className="fx-note">{fxNote}</div> : null}
        </div>
      </section>

      <div className="overview-grid">
        <article className="card flow-card">
          <FinanceCardHead
            icon="chart"
            title="Движение денег"
            subtitle={`${financeMonthTitle(month)} · в BYN, с учётом погашений кредита`}
            actions={
              <FinanceMonthStepper
                month={month}
                onPrev={() => setMonth((value) => shiftFinanceMonth(value, -1))}
                onNext={() => setMonth((value) => shiftFinanceMonth(value, 1))}
                disableNext={month >= currentMonth}
              />
            }
          />
          <div className="flow-metrics">
            <div className="flow-metric green">
              <span>Доходы</span>
              <b>{financeMoney(data.incomeBase, 'BYN')}</b>
            </div>
            <div className="flow-metric rose">
              <span>Расходы</span>
              <b>{financeMoney(data.expenseBase, 'BYN')}</b>
            </div>
            <div className="flow-metric violet">
              <span>Чистый поток</span>
              <b>{signedFinanceMoney(data.netBase, 'BYN')}</b>
            </div>
            <div className="flow-metric">
              <span>Норма сбережений</span>
              <b>{savings === null ? '—' : formatSignedPercent(savings)}</b>
            </div>
          </div>
          <FlowChart months={data.months} selectedMonth={month} />
          <div className="chart-legend">
            <span>
              <i style={{ background: '#0b9f6e' }} />
              Доходы
            </span>
            <span>
              <i style={{ background: '#e11d48' }} />
              Расходы
            </span>
            <span style={{ marginLeft: 'auto' }}>
              {creditRepaid
                ? `Погашение кредита ${financeMoney(creditRepaid.amountBase, 'BYN')} включено в расходы`
                : selectedMonthData
                  ? `Операций: ${selectedMonthData.incomeCount + selectedMonthData.expenseCount}`
                  : null}
            </span>
          </div>
        </article>

        <article className="card categories-card">
          <FinanceCardHead
            tone="rose"
            icon="folder"
            title="Расходы по категориям"
            subtitle={`${financeMonthTitle(month)} · ${data.months.find((item) => item.month === month)?.expenseCount ?? '—'} операций`}
          />
          <FinanceCategoryList items={breakdown} />
          <div className="category-card-footer">
            <button type="button" className="link-btn" onClick={onOpenCategories}>
              Все категории <FinanceIcon name="chevronRight" className="h-3.5 w-3.5" />
            </button>
          </div>
        </article>

        <article className="card accounts-card">
          <FinanceCardHead
            tone="sky"
            icon="wallet"
            title="Счета"
            subtitle={`${activeAccounts.length} счёт · баланс на сегодня`}
            actions={
              <button type="button" className="link-btn" onClick={onManageAccounts}>
                Управлять <FinanceIcon name="chevronRight" className="h-3.5 w-3.5" />
              </button>
            }
          />
          {activeAccounts.length === 0 ? (
            <div className="empty-state">Счетов пока нет.</div>
          ) : (
            <div className="account-grid">
              {activeAccounts.map((account) => {
                const isDash = dashboardAccountIds.includes(account.id);
                return (
                  <div className="account-tile" key={account.id}>
                    <span
                      className={`icon-tile ${
                        account.kind === 'credit'
                          ? 'rose'
                          : account.currency !== 'BYN'
                            ? 'violet'
                            : account.kind === 'investment'
                              ? 'green'
                              : 'sky'
                      }`}
                    >
                      <FinanceIcon
                        name={accountKindIcon[account.kind] ?? 'wallet'}
                        className="h-4 w-4"
                      />
                    </span>
                    <div className="account-tile-main">
                      <div className="account-tile-name">
                        {account.name}
                        {isDash ? (
                          <span
                            className="dot"
                            title="Показывается на дашборде"
                            style={{ background: '#8b5cf6' }}
                          />
                        ) : null}
                      </div>
                      <div className="account-tile-meta">
                        {accountKindLabels[account.kind]} · {account.currency}
                        {account.currency !== 'BYN' ? ` · ${formatRate(account.fxRate)}` : ''}
                      </div>
                    </div>
                    <div className="account-tile-balance">
                      <b className={Number(account.balance) < 0 ? 'neg' : undefined}>
                        {financeMoney(account.balance, account.currency)}
                      </b>
                      <small>
                        {account.currency === 'BYN'
                          ? account.kind === 'credit'
                            ? 'обязательство'
                            : 'BYN'
                          : `≈ ${financeMoney(account.balanceBase, 'BYN')}`}
                      </small>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="totals-strip">
            <div>
              <span>Активы</span>
              <b className="pos">{financeMoney(data.assetsBase, 'BYN')}</b>
            </div>
            <div>
              <span>Обязательства</span>
              <b className="neg">{financeMoney(data.liabilitiesBase, 'BYN')}</b>
            </div>
            <div>
              <span>Итого капитал</span>
              <b>{financeMoney(data.netWorthBase, 'BYN')}</b>
            </div>
          </div>
        </article>

        <article className="card recent-card">
          <FinanceCardHead
            tone="green"
            icon="list"
            title="Последние операции"
            subtitle="Свежие движения по счетам"
            actions={
              <button type="button" className="link-btn" onClick={onOpenJournal}>
                Весь журнал <FinanceIcon name="chevronRight" className="h-3.5 w-3.5" />
              </button>
            }
          />
          {recent.isPending ? (
            <div className="empty-state">Загружаю операции…</div>
          ) : recent.isError ? (
            <div className="empty-state">
              <p>Не удалось загрузить операции.</p>
              <button
                type="button"
                className="link-btn"
                style={{ marginTop: 8 }}
                onClick={() => void recent.refetch()}
              >
                Повторить
              </button>
            </div>
          ) : recentRows.length === 0 ? (
            <div className="empty-state">Операций пока нет.</div>
          ) : (
            <div className="recent-list">
              {recentRows.map((row) => {
                const tone =
                  row.type === 'income' ? 'green' : row.type === 'expense' ? 'rose' : 'violet';
                const amountClass =
                  row.type === 'income' ? 'pos' : row.type === 'expense' ? 'neg' : 'violet';
                const sign = row.type === 'income' ? '+' : row.type === 'expense' ? '−' : '';
                const iconName =
                  row.type === 'income' ? 'arrowDown' : row.type === 'expense' ? 'arrowUp' : 'swap';
                return (
                  <button
                    key={row.id}
                    type="button"
                    className="recent-row"
                    onClick={() => onEdit(row)}
                  >
                    <span className={`recent-icon ${tone}`}>
                      <FinanceIcon name={iconName} className="h-4 w-4" />
                    </span>
                    <span className="recent-main">
                      <span className="recent-title">{row.title}</span>
                      <span className="recent-meta">
                        {[row.subtitle, financeDayLabel(row.date)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="recent-amount">
                      <b className={amountClass}>
                        {sign}
                        {financeMoney(row.amount, row.currency)}
                      </b>
                      <small>
                        {row.currency === 'BYN'
                          ? row.type === 'transfer'
                            ? 'перевод'
                            : ''
                          : `≈ ${sign}${financeMoney(row.baseAmount, 'BYN')}`}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </article>
      </div>

      {accounts.length === 0 ? (
        <div className="card empty-state">
          <p>Счетов пока нет. Добавьте первый счёт, чтобы вести учёт.</p>
          <Button className="mt-3" onClick={onManageAccounts}>
            Перейти к счетам
          </Button>
        </div>
      ) : null}
    </div>
  );
}
