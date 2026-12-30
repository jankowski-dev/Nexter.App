import { renderToStaticMarkup } from 'react-dom/server';
import type { FileFolder } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildMoveRows,
  FilesV2ConfirmModal,
  FilesV2MoveDialog,
  FilesV2PromptModal,
} from './files-modals';

function folder(id: string, name: string, parentId: string | null = null): FileFolder {
  return {
    id,
    name,
    parentId,
    favorite: false,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
  };
}

const folders = [
  folder('f-work', 'Работа'),
  folder('f-report', 'Отчёты', 'f-work'),
  folder('f-nested', '2026', 'f-report'),
  folder('f-photo', 'Фото', 'f-work'),
  folder('f-archive', 'Архив'),
];

describe('FilesV2PromptModal', () => {
  it('renders a dialog form with label, input, alert error and buttons', () => {
    const html = renderToStaticMarkup(
      <FilesV2PromptModal
        title="Новая папка"
        description="Папка появится внутри «Хранилище»."
        label="Название"
        placeholder="Например, «Документы 2027»"
        confirmText="Создать папку"
        maxLength={120}
        validate={() => null}
        onSubmit={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Новая папка');
    expect(html).toContain('Папка появится внутри «Хранилище».');
    expect(html).toContain('data-testid="modal-input"');
    expect(html).toContain('maxLength="120"');
    expect(html).toContain('data-testid="modal-error"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('data-testid="modal-cancel"');
    expect(html).toContain('data-testid="modal-confirm"');
    expect(html).toContain('Создать папку');
    expect(html).toContain('placeholder="Например, «Документы 2027»"');
  });

  it('renders rename modal with initial value and danger styling', () => {
    const html = renderToStaticMarkup(
      <FilesV2PromptModal
        title="Переименовать папку"
        label="Название папки"
        initialValue="Отчёты"
        icon="pencil"
        danger
        confirmText="Сохранить"
        validate={() => null}
        onSubmit={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('value="Отчёты"');
    expect(html).toContain('fl-modal-ico danger');
    expect(html).toContain('fl-btn danger');
  });
});

describe('FilesV2ConfirmModal', () => {
  it('renders a danger confirm dialog', () => {
    const html = renderToStaticMarkup(
      <FilesV2ConfirmModal
        title="Удалить папку «Работа»?"
        description="Файлы и вложенные папки переместятся в корень хранилища — без потери данных."
        confirmText="Удалить папку"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Удалить папку «Работа»?');
    expect(html).toContain('переместятся в корень хранилища');
    expect(html).toContain('data-autofocus');
    expect(html).toContain('fl-btn danger');
    expect(html).toContain('Удалить папку');
  });
});

describe('move dialog rows', () => {
  it('builds a flattened tree with depth, root first, and disabled current parent', () => {
    const rows = buildMoveRows(folders, [], 'f-work');
    expect(rows.map((row) => row.name)).toEqual([
      'Корень хранилища',
      'Архив',
      'Работа',
      'Отчёты',
      '2026',
      'Фото',
    ]);
    expect(rows.find((row) => row.id === 'f-work')?.disabled).toBe(true);
    expect(rows.find((row) => row.id === 'f-report')?.disabled).toBe(false);
    expect(rows.find((row) => row.id === 'f-nested')?.depth).toBe(2);
    expect(rows[0]?.disabled).toBe(false);
  });

  it('excludes the moved subtree and disables root when moving from root', () => {
    const exclude = ['f-work', 'f-report', 'f-nested', 'f-photo'];
    const rows = buildMoveRows(folders, exclude, null);
    expect(rows.map((row) => row.name)).toEqual(['Корень хранилища', 'Архив']);
    expect(rows[0]?.disabled).toBe(true);
  });

  it('renders a listbox dialog without excluded destinations', () => {
    const html = renderToStaticMarkup(
      <FilesV2MoveDialog
        title="Переместить папку"
        description="«Работа» · выберите новое место"
        folders={folders}
        excludeIds={['f-work', 'f-report', 'f-nested', 'f-photo']}
        currentParent={null}
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('role="listbox"');
    expect(html).toContain('aria-label="Папки"');
    expect(html.match(/role="option"/g)).toHaveLength(2);
    expect(html).toContain('data-move-target="root"');
    expect(html).toContain('data-move-target="f-archive"');
    expect(html).toContain('текущая папка');
    expect(html).not.toContain('f-work');
    expect(html).not.toContain('f-report');
    expect(html).not.toContain('f-nested');
    expect(html).not.toContain('f-photo');
    expect(html).toContain('Отмена');
  });

  it('marks the current parent folder as disabled', () => {
    const html = renderToStaticMarkup(
      <FilesV2MoveDialog
        folders={folders}
        currentParent="f-archive"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('data-move-target="root"');
    expect(html).toMatch(/data-move-target="f-archive"[^>]*disabled/);
  });
});
