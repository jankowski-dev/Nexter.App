import { describe, expect, it } from 'vitest';
import {
  capitalAlertCopy,
  capitalChangePct,
  dailyStep,
  leadingAsset,
  localDay,
  type CapitalAlertState,
} from './capital-alert.service';

function state(positions: CapitalAlertState['positions']): CapitalAlertState {
  return {
    version: 2,
    day: '2026-12-04',
    dayStartAt: '2026-12-04T00:00:00.000Z',
    sampledAt: '2026-12-04T18:00:00.000Z',
    equityUsd: '1650.00',
    cashUsd: '0.00',
    positions,
    missingPrices: [],
    lastStep: 0,
    lastAlertAt: null,
  };
}

describe('capital alerts', () => {
  it('formats the owner example and the decrease case', () => {
    const up = capitalAlertCopy({
      direction: 'up',
      equityUsd: '1650.00',
      changeUsd: '76.30',
      leading: { symbol: 'POP', changePct: '7.20', contributionUsd: '76.30' },
    });
    expect(up).toEqual({
      title: 'Увеличение капитала',
      body: '1650 USD (+76 USD) POP (+7%)',
    });

    const down = capitalAlertCopy({
      direction: 'down',
      equityUsd: '1490.00',
      changeUsd: '-110.00',
      leading: { symbol: 'POP', changePct: '-9.10', contributionUsd: '-110.00' },
    });
    expect(down).toEqual({
      title: 'Уменьшение капитала',
      body: '1490 USD (-110 USD) POP (-9%)',
    });
  });

  it('omits the asset suffix when no same-direction contributor exists', () => {
    expect(
      capitalAlertCopy({
        direction: 'up',
        equityUsd: '1650.00',
        changeUsd: '76.30',
        leading: null,
      }).body,
    ).toBe('1650 USD (+76 USD)');
  });

  it('treats exactly five percent as a daily step and 4.99 as noise', () => {
    expect(capitalChangePct('100', '105')?.toFixed(2)).toBe('5.00');
    expect(capitalChangePct('100', '104.99')?.toFixed(2)).toBe('4.99');
    expect(capitalChangePct('100', '95')?.toFixed(2)).toBe('-5.00');
    expect(capitalChangePct('0', '100')).toBeNull();
  });

  it('maps daily percent to signed 5% steps', () => {
    expect(dailyStep(capitalChangePct('100', '104.99'))).toBe(0);
    expect(dailyStep(capitalChangePct('100', '105'))).toBe(1);
    expect(dailyStep(capitalChangePct('100', '109.99'))).toBe(1);
    expect(dailyStep(capitalChangePct('100', '110'))).toBe(2);
    expect(dailyStep(capitalChangePct('100', '95'))).toBe(-1);
    expect(dailyStep(null)).toBe(0);
  });

  it('resets the daily baseline at local midnight', () => {
    expect(localDay(new Date('2026-12-04T20:59:00.000Z'), 'Europe/Minsk')).toBe('2026-12-04');
    expect(localDay(new Date('2026-12-04T21:00:00.000Z'), 'Europe/Minsk')).toBe('2026-12-05');
  });

  it('picks the largest contributor in the direction of the move', () => {
    const previous = state([
      { assetId: 'pop', symbol: 'POP', amount: '1000', priceUsd: '1' },
      { assetId: 'xny', symbol: 'XNY', amount: '100', priceUsd: '10' },
      { assetId: 'flat', symbol: 'FLAT', amount: '100', priceUsd: '1' },
    ]).positions;
    const current = state([
      { assetId: 'pop', symbol: 'POP', amount: '1000', priceUsd: '1.07' },
      { assetId: 'xny', symbol: 'XNY', amount: '100', priceUsd: '10.1' },
      { assetId: 'flat', symbol: 'FLAT', amount: '100', priceUsd: '1' },
    ]).positions;

    const up = leadingAsset(previous, current, 'up');
    expect(up).toMatchObject({ symbol: 'POP', changePct: '7.00' });

    const down = leadingAsset(previous, current, 'down');
    expect(down).toBeNull();
  });
});
