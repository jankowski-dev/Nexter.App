import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FilesV2MenuList, resolveMenuPosition, type FilesV2MenuEntry } from './files-menu';

describe('resolveMenuPosition', () => {
  const menu = { width: 240, height: 180 };
  const viewport = { width: 1920, height: 1080 };

  it('keeps the menu at the pointer when there is room', () => {
    expect(resolveMenuPosition({ x: 500, y: 300, menu, viewport })).toEqual({
      left: 500,
      top: 300,
    });
  });

  it('clamps to the right and bottom edges with padding', () => {
    expect(resolveMenuPosition({ x: 1900, y: 1060, menu, viewport })).toEqual({
      left: 1670,
      top: 890,
    });
    expect(resolveMenuPosition({ x: 1900, y: 1060, menu, viewport, pad: 12 })).toEqual({
      left: 1668,
      top: 888,
    });
  });

  it('clamps to the left/top edges and survives tiny viewports', () => {
    expect(resolveMenuPosition({ x: 2, y: 4, menu, viewport })).toEqual({ left: 10, top: 10 });
    expect(
      resolveMenuPosition({
        x: 50,
        y: 50,
        menu: { width: 400, height: 400 },
        viewport: { width: 300, height: 300 },
      }),
    ).toEqual({ left: 10, top: 10 });
  });
});

const items: FilesV2MenuEntry[] = [
  { kind: 'heading', id: 'sort-title', label: 'Сортировка' },
  {
    kind: 'item',
    id: 'sort-updated',
    label: 'По изменению',
    icon: 'arrowsUpDown',
    checked: true,
    onSelect: () => undefined,
  },
  { kind: 'separator', id: 'sep' },
  {
    kind: 'item',
    id: 'disabled-item',
    label: 'Недоступно',
    icon: 'folder',
    disabled: true,
    onSelect: () => undefined,
  },
  {
    kind: 'item',
    id: 'delete',
    label: 'Удалить',
    icon: 'trash',
    danger: true,
    onSelect: () => undefined,
  },
];

describe('FilesV2MenuList', () => {
  it('renders menu roles, headings, separators, checked and danger items', () => {
    const html = renderToStaticMarkup(
      <FilesV2MenuList items={items} kind="background" label="Действия с файлами" />,
    );
    expect(html).toContain('role="menu"');
    expect(html).toContain('data-testid="context-menu"');
    expect(html).toContain('data-context-kind="background"');
    expect(html).toContain('aria-label="Действия с файлами"');
    expect(html.match(/role="menuitem"/g)).toHaveLength(3);
    expect(html).toContain('role="separator"');
    expect(html).toContain('Сортировка');
    expect(html).toContain('data-opt="sort-updated"');
    expect(html).toContain('class="mk"');
    expect(html).toContain('role="menuitem" data-opt="disabled-item" disabled=""');
    expect(html).toContain('fl-menu-item danger');
    expect(html).toContain('Удалить');
  });

  it('supports file/folder context kinds and custom test ids', () => {
    const fileHtml = renderToStaticMarkup(
      <FilesV2MenuList items={items.slice(0, 1)} kind="file" testId="context-menu" />,
    );
    expect(fileHtml).toContain('data-context-kind="file"');
    const folderHtml = renderToStaticMarkup(
      <FilesV2MenuList items={items.slice(0, 1)} kind="folder" testId="sort-menu" width={236} />,
    );
    expect(folderHtml).toContain('data-context-kind="folder"');
    expect(folderHtml).toContain('data-testid="sort-menu"');
    expect(folderHtml).toContain('width:236px');
  });
});
