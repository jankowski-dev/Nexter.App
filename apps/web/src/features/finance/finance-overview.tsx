import { Button } from '@/components/ui/button';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchFinanceSummary } from '@/lib/api';
import { useSignalDesign } from '@/lib/design';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceFxRate,
  FinanceMonthTotal,
} from '@nexter/contracts';
import { currentFinanceMonth, shiftFinanceMonth } from './finance-period';
import { FinanceIcon, accountKindIcon } from './finance-icons';
import { FinanceCardHead, FinanceCategoryList, FinanceMonthStepper } from './finance-ui';
import {
  accountKindLabels,
  buildExpenseBreakdown,
  financeMoney,
  financeMonthTitle,
  savingsPercent,
  signedFinanceMoney,
  formatSignedBase,
  formatSignedPercent,
  usdEquivalent,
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

function FlowChart({
  months,
  selectedMonth,
  signal = false,
}: {
  months: FinanceMonthTotal[];
  selectedMonth: string;
  signal?: boolean;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const W = signal ? 1100 : 760;
  const H = signal ? 270 : 252;
  const pad = { l: 54, r: 14, t: 16, b: 34 };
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
  const barW = Math.min(signal ? 26 : 22, slot * 0.22);
  const gap = signal ? 8 : 6;
  const ticks = [0, step, step * 2, step * 3, step * 4];
  const hoveredMonth = hovered !== null ? months[hovered] : null;
  const hoveredCenter = hovered !== null ? pad.l + slot * (hovered + 0.5) : 0;

  return (
    <div className={signal ? 'chart-wrap sf-chart' : 'chart-wrap'}>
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
                className="sf-bar-inc"
                x={center - gap / 2 - barW}
                y={y(income)}
                width={barW}
                height={incomeH}
                rx="4"
                fill={signal ? '#1f4fff' : '#0b9f6e'}
                opacity={selected || hovered === null ? 1 : 0.56}
              />
              <rect
                className="sf-bar-exp"
                x={center + gap / 2}
                y={y(expense)}
                width={barW}
                height={expenseH}
                rx="4"
                fill={signal ? '#e14b63' : '#e11d48'}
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
  dashboardAccountIds,
  fxRates = [],
  onNewIncome,
  onNewExpense,
  onTransfer,
  onManageAccounts,
  onOpenCategories,
  onNewAccount,
  onNewCredit,
}: {
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  dashboardAccountIds: string[];
  fxRates?: FinanceFxRate[];
  onNewIncome: () => void;
  onNewExpense: () => void;
  onTransfer: () => void;
  onManageAccounts: () => void;
  onOpenCategories: () => void;
  onNewAccount?: () => void;
  onNewCredit?: () => void;
}) {
  const signal = useSignalDesign();
  const currentMonth = currentFinanceMonth();
  const [month, setMonth] = useState(currentMonth);
  const summary = useQuery({
    queryKey: ['finance-summary', 'overview', month, 8],
    queryFn: () => fetchFinanceSummary({ month, months: 8 }),
  });
  const activeAccounts = accounts.filter((account) => !account.archivedAt);

  const composition = useMemo(() => {
    let liquid = 0;
    let fx = 0;
    let invested = 0;
    for (const account of accounts) {
      if (!account.includeInCapital) continue;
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
  const selectedMonthData = data.months.find((item) => item.month === month) ?? data.months.at(-1);

  if (signal) {
    const monthTitle = financeMonthTitle(month);
    const fxByCurrency = new Map(fxRates.map((rate) => [rate.currency, rate]));
    const usdRate = fxByCurrency.get('USD')?.rate;
    const usdValue = usdEquivalent(data.netWorthBase, usdRate);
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
    const netPositive = Number(data.netBase) >= 0;

    return (
      <div className="stack sf-overview">
        <section className="sf-top-grid" aria-label="Капитал">
          <div className="card capital-card sf-cap-card">
            <div className="sf-cap-label">Чистый капитал</div>
            <div className="fin-cap-number sf-cap-number">
              {netWorth.amount} <span className="cur">{netWorth.unit}</span>
            </div>
            <div className="hero-sub sf-cap-sub">
              <span className={`sf-delta ${netPositive ? 'pos' : 'neg'}`}>
                <FinanceIcon name={netPositive ? 'arrowUp' : 'arrowDown'} className="h-3.5 w-3.5" />
                {formatSignedBase(data.netBase)} BYN
              </span>
              <span className="muted">за {monthTitle.toLowerCase()}</span>
              {usdValue ? (
                <>
                  <span className="dot-sep">·</span>
                  <span className="muted">≈ {financeMoney(usdValue, 'USD')}</span>
                </>
              ) : null}
            </div>
            <div className="quick-row sf-cap-actions">
              <button type="button" className="sf-quick-btn green" onClick={onNewIncome}>
                <FinanceIcon name="arrowDown" className="h-3.5 w-3.5" /> Доход
              </button>
              <button type="button" className="sf-quick-btn rose" onClick={onNewExpense}>
                <FinanceIcon name="arrowUp" className="h-3.5 w-3.5" /> Расход
              </button>
              <button type="button" className="sf-quick-btn violet" onClick={onTransfer}>
                <FinanceIcon name="swap" className="h-3.5 w-3.5" /> Перевод
              </button>
            </div>
          </div>

          <div className="soft-card ice sf-soft-card fin-flow-card">
            <div className="sf-soft-head">
              <span className="sf-soft-title">
                <span className="sf-ic-square ice">
                  <FinanceIcon name="chart" className="h-3.5 w-3.5" />
                </span>
                Поток за месяц
              </span>
              <span className="sf-soft-meta">{monthTitle}</span>
            </div>
            <div className="sf-stat-grid">
              <div>
                <small>Доходы</small>
                <b className="pos">+{financeMoney(data.incomeBase, 'BYN')}</b>
              </div>
              <div>
                <small>Расходы</small>
                <b className="neg">−{financeMoney(data.expenseBase, 'BYN')}</b>
              </div>
              <div>
                <small>Активы</small>
                <b>{financeMoney(data.assetsBase, 'BYN')}</b>
              </div>
              <div>
                <small>Обязательства</small>
                <b>−{financeMoney(data.liabilitiesBase, 'BYN')}</b>
              </div>
            </div>
          </div>

          <div className="soft-card lavender sf-soft-card fin-rates-card">
            <div className="sf-soft-head">
              <span className="sf-soft-title">
                <span className="sf-ic-square lav">
                  <FinanceIcon name="trend" className="h-3.5 w-3.5" />
                </span>
                Курсы НБРБ
              </span>
              <span className="sf-soft-meta">{rateTime}</span>
            </div>
            <div className="sf-stat-grid cols-3">
              {(['USD', 'EUR', 'CNY'] as const).map((currency) => {
                const rate = fxByCurrency.get(currency);
                return (
                  <div key={currency}>
                    <small>{currency}</small>
                    <b>{rate ? formatRate(rate.rate) : '—'}</b>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="sf-block">
          <div className="sf-block-head">
            <h2 className="sf-section-title">Доходы и расходы</h2>
            <FinanceMonthStepper
              month={month}
              onPrev={() => setMonth((value) => shiftFinanceMonth(value, -1))}
              onNext={() => setMonth((value) => shiftFinanceMonth(value, 1))}
              disableNext={month >= currentMonth}
            />
          </div>
          <div className="card sf-panel sf-chart-panel flow-card">
            <FlowChart months={data.months} selectedMonth={month} signal />
            <div className="chart-legend sf-legend">
              <span>
                <i style={{ background: 'var(--sf-income, #1f4fff)' }} />
                Доходы
              </span>
              <span>
                <i style={{ background: 'var(--sf-expense, #e14b63)' }} />
                Расходы
              </span>
              <span className="sf-legend-note">
                {creditRepaid
                  ? `Погашение кредита ${financeMoney(creditRepaid.amountBase, 'BYN')} включено в расходы`
                  : selectedMonthData
                    ? `Операций: ${selectedMonthData.incomeCount + selectedMonthData.expenseCount} · BYN`
                    : 'BYN'}
              </span>
            </div>
          </div>
        </section>

        <div className="sf-two-col">
          <section className="card sf-panel accounts-card">
            <div className="sf-panel-head">
              <h3>Счета</h3>
              <div className="sf-panel-actions">
                {onNewAccount ? (
                  <button type="button" className="sf-btn sm" onClick={onNewAccount}>
                    <FinanceIcon name="plus" className="h-3.5 w-3.5" /> Новый счёт
                  </button>
                ) : null}
                {onNewCredit ? (
                  <button type="button" className="sf-btn sm" onClick={onNewCredit}>
                    Получить кредит
                  </button>
                ) : null}
              </div>
            </div>
            {activeAccounts.length === 0 ? (
              <div className="sf-empty">Счетов пока нет — добавьте первый.</div>
            ) : (
              <div className="sf-acct-list">
                {activeAccounts.map((account, index) => {
                  const negative = Number(account.balanceBase) < 0;
                  return (
                    <button
                      key={account.id}
                      type="button"
                      className={`sf-acct-row ${index === 0 ? 'selected' : ''}`}
                      onClick={onManageAccounts}
                      title="Открыть счета"
                    >
                      <span className="sf-acct-main">
                        <b>{account.name}</b>
                        <small>
                          {accountKindLabels[account.kind]} · {account.currency}
                          {account.currency !== 'BYN'
                            ? ` · курс ${formatRate(account.fxRate)}`
                            : ''}
                        </small>
                      </span>
                      <span className={`sf-acct-val ${negative ? 'neg' : ''}`}>
                        {financeMoney(account.balance, account.currency)}
                        {account.currency !== 'BYN' ? (
                          <small> ≈ {financeMoney(account.balanceBase, 'BYN')}</small>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card sf-panel categories-card">
            <div className="sf-panel-head">
              <h3>Категории</h3>
              <button type="button" className="sf-btn sm" onClick={onOpenCategories}>
                Все категории <FinanceIcon name="chevronRight" className="h-3.5 w-3.5" />
              </button>
            </div>
            <FinanceCategoryList
              items={breakdown}
              variant="signal"
              emptyText="Активных категорий нет — добавьте первую."
            />
          </section>
        </div>
      </div>
    );
  }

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
