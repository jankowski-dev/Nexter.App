import { describe, expect, it } from 'vitest';
import { mainNavigation, visibleMainNavigation } from './navigation';

describe('mainNavigation', () => {
  it('exposes the nine sections in order', () => {
    expect(mainNavigation.map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/tasks',
      '/notes',
      '/secrets',
      '/files',
      '/health',
      '/settings',
    ]);
    expect(mainNavigation.map((item) => item.label)).toEqual([
      'Dashboard',
      'Trading',
      'Finance',
      'Tasks',
      'Notes',
      'Secrets',
      'Files',
      'Здоровье',
      'Settings',
    ]);
    expect(mainNavigation.map((item) => item.icon)).toEqual([
      'dashboard',
      'trading',
      'wallet',
      'tasks',
      'notes',
      'vault',
      'files',
      'heart',
      'settings',
    ]);
  });

  it('hides Health when the server flag is off', () => {
    expect(visibleMainNavigation(false).map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/tasks',
      '/notes',
      '/secrets',
      '/files',
      '/settings',
    ]);
    expect(visibleMainNavigation(true).map((item) => item.to)).toEqual([
      '/dashboard',
      '/trading',
      '/finance',
      '/tasks',
      '/notes',
      '/secrets',
      '/files',
      '/health',
      '/settings',
    ]);
  });
});
