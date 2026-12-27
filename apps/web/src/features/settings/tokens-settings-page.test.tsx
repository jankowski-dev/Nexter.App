import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WatchlistGroup } from '@nexter/contracts';
import { groupSelectOptions, TokensSettingsView } from './tokens-settings-page';

const groups: WatchlistGroup[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Роботы',
    sortOrder: 1,
    isDefault: false,
    entryCount: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Наблюдение',
    sortOrder: 2,
    isDefault: true,
    entryCount: 5,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('groupSelectOptions', () => {
  it('puts the default option first and includes every group by id and name', () => {
    const options = groupSelectOptions(groups);

    expect(options[0]).toEqual({ value: '', label: 'По умолчанию (Избранное)' });
    expect(options).toHaveLength(groups.length + 1);
    expect(options).toContainEqual({ value: groups[0].id, label: 'Роботы' });
    expect(options).toContainEqual({ value: groups[1].id, label: 'Наблюдение' });
  });

  it('keeps the default option for an empty group list', () => {
    const options = groupSelectOptions([]);

    expect(options).toEqual([{ value: '', label: 'По умолчанию (Избранное)' }]);
  });
});

describe('TokensSettingsView', () => {
  it('renders the title, both field labels, the default option and the group names', () => {
    const html = renderToStaticMarkup(
      <TokensSettingsView
        groups={groups}
        values={{ buyGroupId: '', robotGroupId: '' }}
        onBuyGroupChange={() => {}}
        onRobotGroupChange={() => {}}
        pending={false}
        saved={false}
        error={null}
        onSave={() => {}}
      />,
    );

    expect(html).toContain('Токены');
    expect(html).toContain('aria-label="Группа для покупки"');
    expect(html).toContain('aria-label="Группа для роботов"');
    expect(html).toContain('По умолчанию (Избранное)');
    expect(html).toContain('Роботы');
    expect(html).toContain('Наблюдение');
  });

  it('reflects a selected custom group in the select', () => {
    const selectedId = groups[0].id;
    const html = renderToStaticMarkup(
      <TokensSettingsView
        groups={groups}
        values={{ buyGroupId: selectedId, robotGroupId: '' }}
        onBuyGroupChange={() => {}}
        onRobotGroupChange={() => {}}
        pending={false}
        saved={false}
        error={null}
        onSave={() => {}}
      />,
    );

    expect(html).toContain(`value="${selectedId}"`);
    expect(html).toContain('selected=""');
  });
});
