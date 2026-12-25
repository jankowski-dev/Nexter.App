import { fetchCryptoStatistics, fetchReports } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { StatisticsPreset } from '@nexter/contracts';
import { formatPeriodRange } from './crypto-statistics-utils';
import {
  fmt,
  num,
  pluralRu,
  signed,
  SignalEmpty,
  SignalPageFrame,
  SignalProgress,
  SignalTokenAvatar,
  tokenColor,
} from '../trading/signal-trading-ui';

const PERIODS: ReadonlyArray<{ value: StatisticsPreset; label: string }> = [
  { value: 'day', label: 'День' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
  { value: 'ytd', label: 'С начала года' },
  { value: 'year', label: 'Год' },
  { value: 'all', label: 'Всё время' },
];

function tone(value: number): 'pos' | 'neg' | '' {
  if (value > 0) return 'pos';
  if (value < 0) return 'neg';
  return '';
}

export function SignalCryptoStatisticsPage() {
  const queryClient = useQueryClient();
  const [preset, setPreset] = useState<StatisticsPreset>('all');

  const stats = useQuery({
    queryKey: ['crypto-statistics', preset],
    queryFn: () => fetchCryptoStatistics(preset),
    staleTime: 30_000,
  });
  const allTime = useQuery({
    queryKey: ['crypto-statistics', 'all'],
    queryFn: () => fetchCryptoStatistics('all'),
    staleTime: 30_000,
  });
  const reports = useQuery({
    queryKey: ['crypto-reports', 'all'],
    queryFn: () => fetchReports(),
    staleTime: 60_000,
  });

  const periodLabel = PERIODS.find((item) => item.value === preset)?.label ?? '';
  const data = stats.data;
  const allData = allTime.data ?? data;

  const monthly = useMemo(() => {
    if (allData) {
      return allData.series.buckets.map((bucket) => ({
        key: bucket.key,
        label: bucket.label,
        short: bucket.label.split(' ')[0] ?? bucket.label,
        realized: num(bucket.realizedPnlUsd),
        trades: bucket.tradesCount,
      }));
    }
    return (reports.data?.monthly ?? []).map((month) => ({
      key: month.month,
      label: month.month,
      short: month.month,
      realized: num(month.realizedPnlUsd),
      trades: month.transactionsCount,
    }));
  }, [allData, reports.data]);

  const monthlyTotal = monthly.reduce((sum, item) => sum + item.realized, 0);
  const maxMonthly = Math.max(1, ...monthly.map((item) => Math.abs(item.realized)));

  const breakdown = useMemo(() => {
    const items = allData?.byAsset ?? [];
    const totalAbs = items.reduce((sum, item) => sum + Math.abs(num(item.realizedPnlUsd)), 0);
    return items
      .map((item) => {
        const pl = num(item.realizedPnlUsd);
        const trades = item.winningTrades + item.losingTrades;
        return {
          id: item.asset.id,
          symbol: item.asset.symbol,
          name: item.asset.name,
          pl,
          sharePct: totalAbs > 0 ? (pl / totalAbs) * 100 : 0,
          trades: item.tradesCount,
          winRate:
            item.winRatePct !== null
              ? num(item.winRatePct)
              : trades > 0
                ? (item.winningTrades / trades) * 100
                : null,
          pf: item.profitFactor !== null ? num(item.profitFactor) : null,
        };
      })
      .sort((left, right) => right.pl - left.pl);
  }, [allData]);

  const summary = data?.summary;
  const rangeLabel =
    !data || (preset === 'all' && !data.period.from) ? 'Всё время' : formatPeriodRange(data.period);

  return (
    <div data-testid="crypto-statistics">
      <SignalPageFrame
        active="statistics"
        title="Статистика"
        meta={<span className="fa-badge neutral">{rangeLabel}</span>}
      >
        {stats.isError ? (
          <div className="fa-card">
            <div className="fa-empty" role="alert">
              <b>Не удалось загрузить статистику</b>
              {toRussianError(stats.error, 'Повторите позже')}{' '}
              <button type="button" className="text-link" onClick={() => void stats.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        ) : null}

        <div className="fa-pill-row">
          {PERIODS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`fa-pill${preset === item.value ? ' active' : ''}`}
              aria-pressed={preset === item.value}
              data-testid={`statistics-period-${item.value}`}
              onClick={() => setPreset(item.value)}
              onMouseEnter={() => {
                void queryClient.prefetchQuery({
                  queryKey: ['crypto-statistics', item.value],
                  queryFn: () => fetchCryptoStatistics(item.value),
                  staleTime: 30_000,
                });
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {stats.isPending || !summary ? (
          <section className="fa-card">
            <SignalEmpty>Загрузка статистики…</SignalEmpty>
          </section>
        ) : (
          <>
            <div className="fa-grid-4">
              <div className="fa-kpi">
                <small>Реализованный PL</small>
                <b className={tone(num(summary.realizedPnlUsd))}>
                  {signed(num(summary.realizedPnlUsd))} $
                </b>
                <span className="sub">за период · {periodLabel}</span>
              </div>
              <div className="fa-kpi">
                <small>Прибыль / убыток</small>
                <b>
                  {fmt(num(summary.grossProfitUsd), 0)} / {fmt(num(summary.grossLossUsd), 0)} $
                </b>
                <span className="sub">валовые результаты</span>
              </div>
              <div className="fa-kpi">
                <small>Профит-фактор</small>
                <b>{summary.profitFactor !== null ? fmt(num(summary.profitFactor)) : '—'}</b>
                <span className="sub">валовая прибыль / валовый убыток</span>
              </div>
              <div className="fa-kpi">
                <small>Чистые пополнения</small>
                <b>{fmt(num(summary.netDepositsUsd), 0).replace('-', '−')} $</b>
                <span className="sub">пополнения минус выводы</span>
              </div>
              <div className="fa-kpi">
                <small>Сделок</small>
                <b>{summary.tradesCount}</b>
                <span className="sub">
                  {summary.winningTrades} прибыльных · {summary.losingTrades} убыточных
                </span>
              </div>
              <div className="fa-kpi">
                <small>Доля прибыльных</small>
                <b>{summary.winRatePct !== null ? `${fmt(num(summary.winRatePct))}%` : '—'}</b>
                <span className="sub">доля прибыльных сделок</span>
              </div>
              <div className="fa-kpi">
                <small>Средняя прибыль</small>
                <b className="pos">
                  {summary.averageWinUsd !== null ? fmt(num(summary.averageWinUsd)) : '—'} $
                </b>
                <span className="sub">на сделку</span>
              </div>
              <div className="fa-kpi">
                <small>Средний убыток</small>
                <b className="neg">
                  {summary.averageLossUsd !== null
                    ? fmt(Math.abs(num(summary.averageLossUsd)))
                    : '—'}{' '}
                  $
                </b>
                <span className="sub">на сделку</span>
              </div>
            </div>

            <section className="fa-card">
              <div className="fa-card-head">
                <div>
                  <h3>
                    Реализованный P&amp;L по месяцам{' '}
                    <span className="fa-badge neutral" style={{ marginLeft: 4 }}>
                      за всё время
                    </span>
                  </h3>
                  <small>
                    KPI выше — за {periodLabel}; график и таблица — за всё время · {monthly.length}{' '}
                    {pluralRu(monthly.length, 'месяц', 'месяца', 'месяцев')}
                  </small>
                </div>
                <span className={`fa-badge ${monthlyTotal >= 0 ? 'pos' : 'neg'}`}>
                  {signed(monthlyTotal)} $
                </span>
              </div>
              {monthly.length > 0 ? (
                <>
                  <div className="fa-pl-bars">
                    {monthly.map((month) => {
                      const height = Math.max(
                        4,
                        Math.round((Math.abs(month.realized) / maxMonthly) * 44),
                      );
                      return (
                        <div key={month.key} className="fa-pl-col">
                          <div className="zero" />
                          <i
                            className={month.realized >= 0 ? 'pos' : 'neg'}
                            style={{ height: `${height}px` }}
                          />
                          <small>{month.short}</small>
                        </div>
                      );
                    })}
                  </div>
                  <div className="fa-table-wrap" style={{ marginTop: 10 }}>
                    <table className="fa-table">
                      <thead>
                        <tr>
                          <th>Месяц</th>
                          <th className="num">Прибыль</th>
                          <th className="num">Убыток</th>
                          <th className="num">PL</th>
                          <th className="num">Сделок</th>
                          <th className="num">Доля прибыльных</th>
                          <th className="num">PF</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthly.slice(-6).map((month) => (
                          <tr key={month.key}>
                            <td>{month.label}</td>
                            <td className="num pos">—</td>
                            <td className="num neg">—</td>
                            <td className={`num ${month.realized >= 0 ? 'pos' : 'neg'}`}>
                              <b>{signed(month.realized, 0)} $</b>
                            </td>
                            <td className="num">{month.trades}</td>
                            <td className="num">—</td>
                            <td className="num">—</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="fa-empty">Нет месячных данных за период</div>
              )}
            </section>

            <section className="fa-card">
              <div className="fa-card-head">
                <div>
                  <h3>
                    Разбивка по активам{' '}
                    <span className="fa-badge neutral" style={{ marginLeft: 4 }}>
                      за всё время
                    </span>
                  </h3>
                  <small>Вклад токенов в реализованный результат и доля сделок</small>
                </div>
                <span className="fa-badge neutral">
                  {breakdown.length} {pluralRu(breakdown.length, 'актив', 'актива', 'активов')}
                </span>
              </div>
              <div className="fa-table-wrap">
                <table className="fa-table">
                  <thead>
                    <tr>
                      <th>Актив</th>
                      <th className="num">PL</th>
                      <th className="num">Доля PL</th>
                      <th className="num">Сделок</th>
                      <th className="num">Доля прибыльных</th>
                      <th className="num">PF</th>
                      <th>Вклад</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakdown.length === 0 ? (
                      <tr>
                        <td colSpan={7}>Нет данных по активам</td>
                      </tr>
                    ) : (
                      breakdown.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <span className="fa-token-cell">
                              <SignalTokenAvatar
                                symbol={item.symbol}
                                color={tokenColor(item.symbol)}
                              />
                              <span>
                                <b>{item.symbol}</b>
                                <small>{item.name}</small>
                              </span>
                            </span>
                          </td>
                          <td className={`num ${item.pl >= 0 ? 'pos' : 'neg'}`}>
                            <b>{signed(item.pl, 0)} $</b>
                          </td>
                          <td className="num">{fmt(item.sharePct)}%</td>
                          <td className="num">{item.trades}</td>
                          <td className="num">
                            {item.winRate !== null ? `${fmt(item.winRate)}%` : '—'}
                          </td>
                          <td className="num">{item.pf !== null ? fmt(item.pf) : '—'}</td>
                          <td style={{ minWidth: 100 }}>
                            <SignalProgress
                              pct={Math.abs(item.sharePct)}
                              tone={item.pl >= 0 ? 'pos' : 'neg'}
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </SignalPageFrame>
    </div>
  );
}
