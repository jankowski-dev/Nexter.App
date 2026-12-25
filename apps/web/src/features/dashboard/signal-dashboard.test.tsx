import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Sparkline,
  chainLabel,
  computeCapitalTotals,
  formatAmount,
  formatDashboardDate,
  formatMonthYear,
  formatSignedByn,
  habitDays,
} from './signal-dashboard';

describe('Signal dashboard helpers', () => {
  it('formats hero amounts with Russian decimals', () => {
    expect(formatAmount('22945.28')).toBe('22\u00a0945,28');
    expect(formatAmount(0)).toBe('0,00');
    expect(formatAmount(null)).toBe('—');
  });

  it('signs BYN values and keeps zero neutral', () => {
    expect(formatSignedByn('1260.00')).toMatch(/^\+/);
    expect(formatSignedByn('-260.00')).toMatch(/^-/);
    expect(formatSignedByn('0.00')).not.toMatch(/^\+/);
  });

  it('sums crypto equity and selected finance accounts in USD and BYN', () => {
    expect(computeCapitalTotals('18642.80', '10756.84', '3.0000')).toEqual({
      totalUsd: '22228.41',
      totalByn: '66685.24',
      rateMissing: false,
    });
  });

  it('keeps finance out of the USD total when the USD rate is missing', () => {
    expect(computeCapitalTotals('18642.80', '10756.84', null)).toEqual({
      totalUsd: '18642.80',
      totalByn: '10756.84',
      rateMissing: true,
    });
    expect(computeCapitalTotals('18642.80', '0.00', '0')).toEqual({
      totalUsd: '18642.80',
      totalByn: '0.00',
      rateMissing: true,
    });
  });

  it('formats header date without the year suffix', () => {
    const date = new Date(2026, 11, 25, 12, 0, 0);
    expect(formatDashboardDate(date)).toBe('Пятница, 25 декабря');
    expect(formatMonthYear(date)).toBe('Декабрь 2026');
  });

  it('maps chain codes to readable network labels', () => {
    expect(chainLabel('bsc')).toBe('BSC');
    expect(chainLabel('ethereum')).toBe('Ethereum');
    expect(chainLabel('tron')).toBe('Tron');
    expect(chainLabel('arbitrum')).toBe('ARBITRUM');
    expect(chainLabel('')).toBe('—');
  });

  it('counts habit days inclusively from the start date', () => {
    const now = new Date(2026, 11, 25, 12, 0, 0);
    expect(habitDays('2026-12-25', now)).toBe(1);
    expect(habitDays('2026-12-20', now)).toBe(6);
  });
});

describe('Signal dashboard Sparkline', () => {
  it('renders a labelled path with a dot for multiple values', () => {
    const html = renderToStaticMarkup(
      <Sparkline values={[10, 12, 11, 14]} tone="positive" label="Динамика капитала" />,
    );
    expect(html).toContain('<svg');
    expect(html).toContain('aria-label="Динамика капитала"');
    expect(html).toContain('<path');
    expect(html).toContain('<circle');
    expect(html).toContain('var(--nx-success)');
  });

  it('is decorative without a label and tolerates single/flat series', () => {
    const html = renderToStaticMarkup(<Sparkline values={[5]} filled={false} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('aria-label=');
    expect(html).not.toContain('opacity="0.1"');
  });

  it('renders nothing without numeric values', () => {
    expect(renderToStaticMarkup(<Sparkline values={[]} />)).toBe('');
    expect(renderToStaticMarkup(<Sparkline values={[Number.NaN]} />)).toBe('');
  });
});
