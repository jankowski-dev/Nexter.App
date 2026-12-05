import { describe, expect, it } from 'vitest';
import { secureTabs } from './secure-tabs';

describe('secureTabs', () => {
  it('contains the Passwords tab', () => {
    expect(secureTabs.map((tab) => tab.value)).toEqual(['passwords']);
    expect(secureTabs.map((tab) => tab.label)).toEqual(['Пароли']);
  });
});
