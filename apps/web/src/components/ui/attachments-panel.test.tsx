import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttachmentsPanel } from './attachments-panel';

const image = {
  id: 'image-1',
  name: 'chart.jpg',
  mimeType: 'image/jpeg',
  dataUrl: 'data:image/jpeg;base64,AAAA',
  sizeBytes: 1024,
};

const file = {
  id: 'file-1',
  name: 'report.pdf',
  mimeType: 'application/pdf',
  dataUrl: 'data:application/pdf;base64,JVBERi0=',
  sizeBytes: 2048,
};

describe('AttachmentsPanel', () => {
  it('renders the file block, info hint and empty state without an add button', () => {
    const html = renderToStaticMarkup(
      <AttachmentsPanel items={[]} editable onFiles={() => undefined} />,
    );

    expect(html).toContain('Файлы');
    expect(html).toContain('Подсказка:');
    expect(html).not.toContain('Добавить файл');
    expect(html).toContain('Прикреплённых файлов нет');
  });

  it('renders a wide progress bar while uploading', () => {
    const html = renderToStaticMarkup(
      <AttachmentsPanel items={[]} editable adding onFiles={() => undefined} />,
    );

    expect(html).toContain('role="progressbar"');
    expect(html).toContain('Загрузка файлов');
    expect(html).toContain('absolute inset-0');
  });

  it('collapses a large photo row into a plus-count tile', () => {
    const images = Array.from({ length: 5 }, (_, index) => ({
      ...image,
      id: `image-${index + 1}`,
      name: `chart-${index + 1}.jpg`,
    }));
    const html = renderToStaticMarkup(
      <AttachmentsPanel items={images} editable={false} onFiles={() => undefined} />,
    );

    expect(html).toContain('+3');
    expect(html).toContain('файла');
    expect(html).toContain('Скачать оригинал');
  });

  it('renders image thumbnails and downloadable file cards', () => {
    const html = renderToStaticMarkup(
      <AttachmentsPanel
        items={[image, file]}
        editable={false}
        onFiles={() => undefined}
        onRemove={() => undefined}
      />,
    );

    expect(html).toContain('chart.jpg');
    expect(html).toContain('report.pdf');
    expect(html).toContain('Скачать оригинал');
    expect(html).not.toContain('Пока нет файлов');
  });
});
