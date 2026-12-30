import { renderToStaticMarkup } from 'react-dom/server';
import type { FileItem } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import { FilesV2Toast } from './files-ui';
import { Lightbox, prettyJson, QuickPreview, stepIndex } from './files-lightbox';

function file(overrides: Partial<FileItem> = {}): FileItem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'photo.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
    sourceKind: 'upload',
    sourceId: null,
    folderId: null,
    favorite: false,
    deletedAt: null,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

describe('stepIndex', () => {
  it('wraps cyclically in both directions', () => {
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(1, 1, 3)).toBe(2);
    expect(stepIndex(0, 0, 3)).toBe(0);
    expect(stepIndex(5, 1, 0)).toBe(0);
  });
});

describe('Lightbox', () => {
  it('renders counter, name, image, navigation and dots', () => {
    const images = [file(), file({ id: '22222222-2222-4222-8222-222222222222', name: 'b.png' })];
    const html = renderToStaticMarkup(
      <Lightbox
        images={images}
        index={1}
        imageUrl={(item) => `/api/v1/files/${item.id}/content?disposition=inline`}
        folderLabelOf={() => 'Работа / Фото'}
        onIndexChange={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('data-testid="lightbox"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('data-testid="lightbox-counter">2 / 2<');
    expect(html).toContain('data-testid="lightbox-name">b.png<');
    expect(html).toContain('Работа / Фото');
    expect(html).toContain('data-testid="lightbox-img"');
    expect(html).toContain('data-testid="lightbox-prev"');
    expect(html).toContain('data-testid="lightbox-next"');
    expect(html).toContain('data-testid="lightbox-close"');
    expect(html.match(/data-dot="/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Изображение 2: b.png"');
    expect(html).toContain('Просмотр изображения');
  });
});

describe('prettyJson', () => {
  it('pretty-prints valid JSON and returns raw text on parse errors', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('{broken')).toBe('{broken');
  });
});

describe('QuickPreview', () => {
  const noop = () => undefined;

  it('renders loading text preview with metadata and download action', () => {
    const html = renderToStaticMarkup(
      <QuickPreview
        file={file({ name: 'note.txt', mimeType: 'text/plain', sourceKind: 'note' })}
        folderLabel="Хранилище"
        inlineUrl="/api/v1/files/1/content?disposition=inline"
        loadText={async () => 'hello'}
        onDownload={noop}
        onClose={noop}
      />,
    );
    expect(html).toContain('data-testid="quick-preview"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('note.txt');
    expect(html).toContain('data-testid="preview-text"');
    expect(html).toContain('Загрузка…');
    expect(html).toContain('Источник: <b>Из заметки</b>');
    expect(html).toContain('data-testid="preview-download"');
  });

  it('renders audio and video players on the inline URL', () => {
    const audio = renderToStaticMarkup(
      <QuickPreview
        file={file({ name: 'voice.ogg', mimeType: 'audio/ogg' })}
        folderLabel="Хранилище"
        inlineUrl="/api/v1/files/1/content?disposition=inline"
        loadText={async () => ''}
        onDownload={noop}
        onClose={noop}
      />,
    );
    expect(audio).toContain('data-testid="preview-audio"');
    expect(audio).toContain('<audio');
    expect(audio).toContain('controls');
    expect(audio).toContain('disposition=inline');

    const video = renderToStaticMarkup(
      <QuickPreview
        file={file({ name: 'clip.mp4', mimeType: 'video/mp4' })}
        folderLabel="Хранилище"
        inlineUrl="/api/v1/files/1/content?disposition=inline"
        loadText={async () => ''}
        onDownload={noop}
        onClose={noop}
      />,
    );
    expect(video).toContain('data-testid="preview-video"');
    expect(video).toContain('<video');
    expect(video).toContain('controls');
  });

  it('explains unsupported formats (svg/html) without inline rendering', () => {
    const html = renderToStaticMarkup(
      <QuickPreview
        file={file({ name: 'logo.svg', mimeType: 'image/svg+xml' })}
        folderLabel="Хранилище"
        inlineUrl="/api/v1/files/1/content?disposition=inline"
        loadText={async () => ''}
        onDownload={noop}
        onClose={noop}
      />,
    );
    expect(html).toContain('предпросмотр недоступен в браузере');
    expect(html).toContain('Скачать');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<audio');
    expect(html).not.toContain('data-testid="preview-unsupported"');
  });

  it('renders a size gate message instead of loading huge text files', () => {
    const html = renderToStaticMarkup(
      <QuickPreview
        file={file({ name: 'huge.txt', mimeType: 'text/plain', sizeBytes: 700 * 1024 })}
        folderLabel="Хранилище"
        inlineUrl="/api/v1/files/1/content?disposition=inline"
        loadText={async () => 'never'}
        onDownload={noop}
        onClose={noop}
      />,
    );
    expect(html).toContain('Файл слишком большой для предпросмотра — скачайте');
    expect(html).not.toContain('Загрузка…');
  });
});

describe('FilesV2Toast', () => {
  it('renders nothing without a toast', () => {
    expect(renderToStaticMarkup(<FilesV2Toast toast={null} />)).toBe('');
  });
});
