import { describe, expect, it } from 'vitest';
import { resolveDesignScreenId } from './screens';

describe('resolveDesignScreenId', () => {
  it('maps the four standalone sections to their screen ids', () => {
    expect(resolveDesignScreenId('/tasks')).toBe('tasks');
    expect(resolveDesignScreenId('/notes')).toBe('notes');
    expect(resolveDesignScreenId('/secrets')).toBe('secrets');
    expect(resolveDesignScreenId('/files')).toBe('files');
  });

  it('maps the ten canonical Settings V3 paths including the new notes route', () => {
    expect(resolveDesignScreenId('/settings/general')).toBe('settings.general');
    expect(resolveDesignScreenId('/settings/interface')).toBe('settings.interface');
    expect(resolveDesignScreenId('/settings/tasks')).toBe('settings.tasks');
    expect(resolveDesignScreenId('/settings/notes')).toBe('settings.notes');
    expect(resolveDesignScreenId('/settings/trading')).toBe('settings.trading');
    expect(resolveDesignScreenId('/settings/finance')).toBe('settings.finance');
    expect(resolveDesignScreenId('/settings/notifications')).toBe('settings.notifications');
    expect(resolveDesignScreenId('/settings/ai')).toBe('settings.ai');
    expect(resolveDesignScreenId('/settings/data')).toBe('settings.data');
    expect(resolveDesignScreenId('/settings/security')).toBe('settings.security');
  });

  it('keeps merged editable and read-only legacy settings screen ids intact', () => {
    for (const [path, id] of [
      ['/settings/market', 'settings.market'],
      ['/settings/tokens', 'settings.tokens'],
      ['/settings/bots', 'settings.bots'],
      ['/settings/viber', 'settings.viber'],
      ['/settings/export', 'settings.export'],
      ['/settings/accounts', 'settings.accounts'],
      ['/settings/accounting', 'settings.accounting'],
      ['/settings/strategies', 'settings.strategies'],
      ['/settings/audit', 'settings.audit'],
      ['/settings/system', 'settings.system'],
      ['/settings/data-quality', 'settings.data-quality'],
      ['/settings/diagnostics', 'settings.diagnostics'],
    ] as const) {
      expect(resolveDesignScreenId(path)).toBe(id);
    }
  });

  it('no longer maps the removed workspace routes', () => {
    for (const path of [
      '/workspace',
      '/workspace/tasks',
      '/workspace/notes',
      '/workspace/secrets',
      '/workspace/files',
    ]) {
      expect(resolveDesignScreenId(path)).toBeNull();
    }
  });
});
