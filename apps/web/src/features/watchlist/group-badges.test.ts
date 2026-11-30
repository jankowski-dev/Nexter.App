import { describe, expect, it } from 'vitest';
import { selectGroupBadges } from './group-badges';

const groups = new Map([
  ['a', { id: 'a', name: 'Избранное' }],
  ['b', { id: 'b', name: 'Роботы' }],
  ['c', { id: 'c', name: 'Наблюдение' }],
] as const);

describe('selectGroupBadges', () => {
  it('returns two names and the remaining count', () => {
    expect(selectGroupBadges(['a', 'b', 'c'], groups, 2)).toEqual({
      names: ['Избранное', 'Роботы'],
      more: 1,
    });
  });

  it('keeps the input order and skips unknown groups', () => {
    expect(selectGroupBadges(['c', 'missing', 'a', 'b'], groups)).toEqual({
      names: ['Наблюдение', 'Избранное'],
      more: 1,
    });
  });

  it('returns no badges for an empty selection', () => {
    expect(selectGroupBadges([], groups)).toEqual({ names: [], more: 0 });
  });
});
