import { describe, expect, it } from 'vitest';
import {
  financeDashboardAccountKindLabels,
  toggleDashboardAccountId,
} from './finance-dashboard-accounts';

describe('dashboard finance account helpers', () => {
  it('adds and removes an account without mutating the input', () => {
    const source = ['a', 'b'];
    expect(toggleDashboardAccountId(source, 'c')).toEqual(['a', 'b', 'c']);
    expect(toggleDashboardAccountId(source, 'a')).toEqual(['b']);
    expect(source).toEqual(['a', 'b']);
  });

  it('labels every account kind', () => {
    expect(financeDashboardAccountKindLabels.card).toBe('Карта');
    expect(financeDashboardAccountKindLabels.cash).toBe('Наличные');
    expect(financeDashboardAccountKindLabels.credit).toBe('Кредит');
  });
});
