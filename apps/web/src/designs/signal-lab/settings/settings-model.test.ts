import { describe, expect, it } from 'vitest';
import {
  SETTINGS_V3_SECTIONS,
  groupBelongsToSection,
  isInternalSettingsV3Path,
  resolveSettingsV3Section,
  settingsV3LegacyRedirect,
  shouldBlockSettingsV3Navigation,
} from './settings-model';

describe('settings V3 model', () => {
  it('exposes the ten approved sections in order with canonical paths', () => {
    expect(
      SETTINGS_V3_SECTIONS.map((section) => [section.id, section.label, section.path]),
    ).toEqual([
      ['general', 'Общие', '/settings/general'],
      ['interface', 'Интерфейс', '/settings/interface'],
      ['tasks', 'Задачи', '/settings/tasks'],
      ['notes', 'Заметки', '/settings/notes'],
      ['trading', 'Трейдинг', '/settings/trading'],
      ['finance', 'Финансы', '/settings/finance'],
      ['notifications', 'Оповещения', '/settings/notifications'],
      ['ai', 'ИИ-функции', '/settings/ai'],
      ['data', 'Данные', '/settings/data'],
      ['access', 'Доступ', '/settings/security'],
    ]);
    expect(SETTINGS_V3_SECTIONS.flatMap((section) => section.groups)).toHaveLength(25);
  });

  it('maps canonical screen ids to sections and ignores read-only legacy ids', () => {
    expect(resolveSettingsV3Section('settings.general')).toBe('general');
    expect(resolveSettingsV3Section('settings.interface')).toBe('interface');
    expect(resolveSettingsV3Section('settings.tasks')).toBe('tasks');
    expect(resolveSettingsV3Section('settings.notes')).toBe('notes');
    expect(resolveSettingsV3Section('settings.trading')).toBe('trading');
    expect(resolveSettingsV3Section('settings.finance')).toBe('finance');
    expect(resolveSettingsV3Section('settings.notifications')).toBe('notifications');
    expect(resolveSettingsV3Section('settings.ai')).toBe('ai');
    expect(resolveSettingsV3Section('settings.data')).toBe('data');
    expect(resolveSettingsV3Section('settings.security')).toBe('access');
    expect(resolveSettingsV3Section('settings.audit')).toBeNull();
    expect(resolveSettingsV3Section(null)).toBeNull();
  });

  it('redirects only merged editable legacy screens for Signal Lab', () => {
    expect(settingsV3LegacyRedirect('settings.market')).toEqual({
      to: '/settings/trading',
      group: 'market',
    });
    expect(settingsV3LegacyRedirect('settings.tokens')).toEqual({
      to: '/settings/trading',
      group: 'tokens',
    });
    expect(settingsV3LegacyRedirect('settings.bots')).toEqual({
      to: '/settings/trading',
      group: 'robot',
    });
    expect(settingsV3LegacyRedirect('settings.viber')).toEqual({
      to: '/settings/notifications',
      group: 'viber',
    });
    expect(settingsV3LegacyRedirect('settings.export')).toEqual({
      to: '/settings/data',
      group: 'export',
    });
    expect(settingsV3LegacyRedirect('settings.audit')).toBeNull();
    expect(settingsV3LegacyRedirect('settings.general')).toBeNull();
  });

  it('checks group ownership for deep links', () => {
    expect(groupBelongsToSection('market', 'trading')).toBe(true);
    expect(groupBelongsToSection('viber', 'notifications')).toBe(true);
    expect(groupBelongsToSection('viber', 'trading')).toBe(false);
    expect(groupBelongsToSection('unknown', 'trading')).toBe(false);
  });

  it('blocks leaving V3 drafts to legacy read-only paths and external routes', () => {
    expect(isInternalSettingsV3Path('/settings/general')).toBe(true);
    expect(isInternalSettingsV3Path('/settings/security')).toBe(true);
    expect(isInternalSettingsV3Path('/settings/notes')).toBe(true);
    expect(isInternalSettingsV3Path('/settings')).toBe(true);
    expect(isInternalSettingsV3Path('/settings/audit')).toBe(false);
    expect(isInternalSettingsV3Path('/settings/accounts')).toBe(false);
    expect(isInternalSettingsV3Path('/settings/market')).toBe(false);
    expect(isInternalSettingsV3Path('/dashboard')).toBe(false);

    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: true,
        currentPathname: '/settings/general',
        nextPathname: '/settings/trading',
      }),
    ).toBe(false);
    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: true,
        currentPathname: '/settings/general',
        nextPathname: '/settings/audit',
      }),
    ).toBe(true);
    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: true,
        currentPathname: '/settings/general',
        nextPathname: '/settings/accounts',
      }),
    ).toBe(true);
    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: true,
        currentPathname: '/settings/general',
        nextPathname: '/settings/market',
      }),
    ).toBe(true);
    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: true,
        currentPathname: '/settings/general',
        nextPathname: '/dashboard',
      }),
    ).toBe(true);
    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: true,
        currentPathname: '/settings/general',
        nextPathname: '/settings/general',
      }),
    ).toBe(false);
    expect(
      shouldBlockSettingsV3Navigation({
        hasDrafts: false,
        currentPathname: '/settings/general',
        nextPathname: '/settings/audit',
      }),
    ).toBe(false);
  });

  it('keeps field metadata on every non-layout group', () => {
    const groups = SETTINGS_V3_SECTIONS.flatMap((section) => section.groups);
    expect(
      groups.find((group) => group.id === 'deadlines')?.fields.map((field) => field.key),
    ).toEqual(['taskReminderLeadMinutes', 'taskDefaultDueTime']);
    expect(
      groups.find((group) => group.id === 'notes-store')?.fields.map((field) => field.key),
    ).toEqual(['autosaveIntervalSeconds']);
    expect(groups.find((group) => group.id === 'poll')?.fields).toHaveLength(4);
    expect(groups.find((group) => group.id === 'robot')?.fields).toHaveLength(9);
    expect(groups.find((group) => group.id === 'capital')?.layout).toBe('accounts');
    expect(
      groups.find((group) => group.id === 'ai-model')?.fields.find((field) => field.id === 'ai-key')
        ?.desc,
    ).toContain('Новый\u00a0ключ\u00a0заменит\u00a0старый.');
  });
});
