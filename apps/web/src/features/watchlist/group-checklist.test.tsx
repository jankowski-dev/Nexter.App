import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WatchlistGroup } from '@nexter/contracts';
import { GroupChecklist, toggleGroupSelection } from './group-checklist';

const groups: WatchlistGroup[] = [
  {
    id: 'a',
    name: 'Избранное',
    sortOrder: 0,
    isDefault: true,
    entryCount: 1,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  },
  {
    id: 'b',
    name: 'Роботы',
    sortOrder: 1,
    isDefault: false,
    entryCount: 1,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  },
];

function inputTag(html: string, groupId: string): string {
  const tags = html
    .split('<input')
    .map((part) => part.slice(0, part.indexOf('>') + 1))
    .filter((part) => part.includes(`value="${groupId}"`));
  return tags[0] ?? '';
}

describe('toggleGroupSelection', () => {
  it('adds a missing group', () => {
    expect(toggleGroupSelection(['a'], 'b')).toEqual(['a', 'b']);
  });

  it('removes a selected group when another remains', () => {
    expect(toggleGroupSelection(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('keeps the last selected group', () => {
    const value = ['a'];
    expect(toggleGroupSelection(value, 'a')).toBe(value);
  });

  it('returns unique ids', () => {
    expect(toggleGroupSelection(['a', 'b', 'b'], 'b')).toEqual(['a']);
    expect(toggleGroupSelection(['a', 'a'], 'b')).toEqual(['a', 'b']);
  });
});

describe('GroupChecklist', () => {
  it('renders a labelled checkbox per group and marks the primary group', () => {
    const html = renderToStaticMarkup(
      <GroupChecklist
        groups={groups}
        value={['a']}
        onChange={() => undefined}
        primaryId="a"
        label="Группы токена"
      />,
    );

    expect(html).toContain('Группы токена');
    expect(html).toContain('Избранное');
    expect(html).toContain('Роботы');
    expect(html).toContain('Основная');
    expect(inputTag(html, 'a')).toContain('checked');
    expect(inputTag(html, 'b')).not.toContain('checked');
  });

  it('checks every selected group', () => {
    const html = renderToStaticMarkup(
      <GroupChecklist groups={groups} value={['a', 'b']} onChange={() => undefined} />,
    );

    expect(inputTag(html, 'a')).toContain('checked');
    expect(inputTag(html, 'b')).toContain('checked');
    expect(html).not.toContain('Основная');
  });

  it('disables every checkbox when disabled', () => {
    const html = renderToStaticMarkup(
      <GroupChecklist groups={groups} value={['a']} onChange={() => undefined} disabled />,
    );

    expect(inputTag(html, 'a')).toContain('disabled');
    expect(inputTag(html, 'b')).toContain('disabled');
  });
});
