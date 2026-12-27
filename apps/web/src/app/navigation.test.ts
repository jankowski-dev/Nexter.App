import { describe, expect, it } from 'vitest';
import { mainNavigation, visibleMainNavigation } from './navigation';

describe('mainNavigation', () => {
  it('exposes the six domain sections in order', () => {
    expect(mainNavigation.map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/workspace',
      '/health',
      '/settings',
    ]);
    expect(mainNavigation.map((item) => item.label)).toEqual([
      'Dashboard',
      'Trading',
      'Finance',
      'Workspace',
      'Здоровье',
      'Settings',
    ]);
  });

  it('hides Health when the server flag is off', () => {
    expect(visibleMainNavigation(false).map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/workspace',
      '/settings',
    ]);
    expect(visibleMainNavigation(true).map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/workspace',
      '/health',
      '/settings',
    ]);
  });
});
