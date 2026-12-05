import { describe, expect, it } from 'vitest';
import { mainNavigation } from './navigation';

describe('mainNavigation', () => {
  it('exposes the six domain sections in order', () => {
    expect(mainNavigation.map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/workspace',
      '/secure',
      '/settings',
    ]);
    expect(mainNavigation.map((item) => item.label)).toEqual([
      'Дашборд',
      'Трейдинг',
      'Финансы',
      'Рабочее пространство',
      'Хранилище',
      'Настройки',
    ]);
  });
});
