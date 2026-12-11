import { describe, expect, it } from 'vitest';
import { journalTabs } from './journal-page';

describe('journalTabs', () => {
  it('contains swap, deposit and withdrawal in order', () => {
    expect(journalTabs).toEqual([
      { value: 'swap', label: 'Обмен' },
      { value: 'deposit', label: 'Пополнение' },
      { value: 'withdrawal', label: 'Вывод' },
    ]);
  });
});
