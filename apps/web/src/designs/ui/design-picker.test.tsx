import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DesignManifest } from '../contract';
import { DesignPicker } from './design-picker';

const designs: DesignManifest[] = [
  {
    id: 'signal',
    name: 'Signal',
    description: 'Светлый Signal',
    version: '1.0.0',
    themes: ['light', 'dark'],
  },
  {
    id: 'alt',
    name: 'Alt',
    description: 'Альтернативный дизайн',
    version: '0.1.0',
    themes: ['light', 'dark'],
  },
];

describe('DesignPicker', () => {
  it('renders every installed design and marks the active one', () => {
    const html = renderToStaticMarkup(
      <DesignPicker designs={designs} activeId="signal" onSelect={() => undefined} />,
    );
    expect(html).toContain('aria-label="Дизайн"');
    expect(html).toContain('aria-label="Дизайн Signal"');
    expect(html).toContain('aria-label="Дизайн Alt"');
    expect(html).toContain('aria-label="Дизайн Signal" aria-pressed="true"');
    expect(html).toContain('aria-label="Дизайн Alt" aria-pressed="false"');
    expect(html).toContain('выбран');
    expect(html).toContain('доступен');
  });
});
