import { describe, expect, it } from 'vitest';
import type { StatisticsBucket, StatisticsSummary } from '@nexter/contracts';
import {
  assetShareWidth,
  barChartData,
  cumulativePnlChartData,
  emptyTradesText,
  equityChartData,
  formatAverageHolding,
  formatPercentPlain,
  formatPeriodRange,
  formatSignedDeltaUsd,
  formatSignedPercent,
  formatSignedPp,
  formatSignedRatioDelta,
  maxAbsRealized,
  statisticsBucketHint,
  statisticsPeriods,
  waterfallRows,
} from './crypto-statistics-utils';

const bucket = (realizedPnlUsd: string, label = 'Янв'): StatisticsBucket => ({
  key: label,
  label,
  realizedPnlUsd,
  feesUsd: '1.00000000',
  gasUsd: '0.50000000',
  depositsUsd: '0.00000000',
  withdrawalsUsd: '0.00000000',
  netPnlUsd: realizedPnlUsd,
  tradesCount: 1,
});

const summary = {
  grossProfitUsd: '100.00000000',
  grossLossUsd: '40.00000000',
  realizedPnlUsd: '60.00000000',
  incomeUsd: '5.00000000',
  adjustmentsUsd: '-2.00000000',
  feesUsd: '3.00000000',
  netPnlUsd: '60.00000000',
} as StatisticsSummary;

describe('crypto statistics utils', () => {
  it('lists the six presets in the approved order', () => {
    expect(statisticsPeriods.map((period) => period.value)).toEqual([
      'day',
      'week',
      'month',
      'ytd',
      'year',
      'all',
    ]);
    expect(statisticsPeriods.map((period) => period.label)).toEqual([
      'Сегодня',
      'Неделя',
      'Месяц',
      'Текущий год',
      'Последний год',
      'Всё время',
    ]);
    expect(statisticsBucketHint('month')).toBe('Детализация по 3 дням');
    expect(emptyTradesText('day')).toBe('За сегодня реализованных сделок не было');
    expect(emptyTradesText('week')).toBe('Нет реализованных сделок за выбранный период');
  });

  it('formats period ranges in human-readable Russian', () => {
    expect(formatPeriodRange({ from: null, to: null, timezone: 'Europe/Minsk' })).toBe(
      'За всё время',
    );
    expect(
      formatPeriodRange({ from: '2026-12-16', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('16 декабря 2026');
    expect(
      formatPeriodRange({ from: '2026-12-10', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('10 — 16 декабря 2026');
    expect(
      formatPeriodRange({ from: '2026-11-17', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('17 ноября — 16 декабря 2026');
    expect(
      formatPeriodRange({ from: '2025-12-17', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('17 декабря 2025 — 16 декабря 2026');
  });

  it('formats deltas and nullable values', () => {
    expect(formatSignedDeltaUsd('20.5')).toBe('+20,50 $');
    expect(formatSignedDeltaUsd('-4')).toBe('−4,00 $');
    expect(formatSignedDeltaUsd(null)).toBe('—');
    expect(formatSignedPp('4.25')).toBe('+4,3 п.п.');
    expect(formatSignedPercent('33.333')).toBe('+33,3%');
    expect(formatSignedPercent('-50')).toBe('−50,0%');
    expect(formatSignedPercent(null)).toBe('—');
    expect(formatSignedRatioDelta('-0.125')).toBe('−0,13');
    expect(formatPercentPlain(null, 1)).toBe('—');
    expect(formatPercentPlain('42.24', 1)).toBe('42,2%');
    expect(formatAverageHolding('4.25')).toBe('4,3 дн.');
    expect(formatAverageHolding(null)).toBe('—');
  });

  it('builds cumulative PL and equity chart data', () => {
    expect(
      cumulativePnlChartData([bucket('10.00000000', 'Янв'), bucket('-4.00000000', 'Фев')]),
    ).toEqual([
      { label: 'Янв', value: 10 },
      { label: 'Фев', value: 6 },
    ]);
    expect(
      equityChartData([
        {
          at: '2026-12-16T00:00:00.000Z',
          label: '16 дек',
          equityUsd: '1201.40000000',
          cashUsd: '50.00000000',
          positionsValueUsd: '1151.40000000',
        },
      ]),
    ).toEqual([{ label: '16 дек', value: 1201.4 }]);
    expect(barChartData([bucket('-4.00000000')])).toEqual([
      {
        key: 'Янв',
        label: 'Янв',
        realized: -4,
        tradesCount: 1,
        feesUsd: '1.00000000',
      },
    ]);
  });

  it('builds waterfall rows and asset shares', () => {
    const rows = waterfallRows(summary);
    expect(rows.map((row) => row.label)).toEqual([
      'Валовая прибыль',
      'Валовый убыток',
      'Реализованный PL',
      'Доход',
      'Корректировки',
      'Комиссии',
      'Чистый PL',
    ]);
    expect(rows[1]?.value).toBe(-40);
    expect(rows[5]?.value).toBe(-3);
    expect(rows[6]).toMatchObject({ total: true, value: 60 });
    expect(rows.every((row) => row.widthPct >= 3 && row.widthPct <= 100)).toBe(true);
    expect(
      maxAbsRealized([
        { realizedPnlUsd: '-10.00000000' },
        { realizedPnlUsd: '25.00000000' },
      ] as never),
    ).toBe(25);
    expect(assetShareWidth('0.00000000', 25)).toBe(0);
    expect(assetShareWidth('-10.00000000', 25)).toBe(40);
    expect(assetShareWidth('0.1', 25)).toBe(4);
  });
});
