import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FLAT_FILE_META, FilesLineIcon, FlatFileIcon, GlassFolderIcon } from './files-icons';

describe('GlassFolderIcon', () => {
  it('renders the approved vb-glass-ref-v3 attributes and purple palette', () => {
    const html = renderToStaticMarkup(<GlassFolderIcon size={92} />);
    expect(html).toContain('data-folder-style="vb-glass-ref-v3"');
    expect(html).toContain('data-variant="purple"');
    expect(html).toContain('data-family="purple"');
    expect(html).toContain('data-icon="folder-closed"');
    expect(html).toContain('viewBox="0 0 96 96"');
    expect(html).toContain('width="92"');
    expect(html).toContain('#9283ff');
    expect(html).toContain('#7c6bf2');
    expect(html).toContain('#6655e4');
    expect(html).toContain('feDropShadow');
    expect(html).toContain('data-part="pocket"');
    expect(html).not.toContain('data-sheet="back"');
  });

  it('renders the open variant with two sheets and raised pocket', () => {
    const html = renderToStaticMarkup(<GlassFolderIcon open />);
    expect(html).toContain('data-icon="folder-open"');
    expect(html).toContain('data-sheet="back"');
    expect(html).toContain('translate(0 -3)');
  });

  it('uses unique gradient ids per instance', () => {
    const html = renderToStaticMarkup(
      <div>
        <GlassFolderIcon />
        <GlassFolderIcon open />
      </div>,
    );
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(10);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('FlatFileIcon', () => {
  it('renders all ten kinds with solid colours, labels and no gradients/filters', () => {
    const kinds = Object.keys(FLAT_FILE_META) as Array<keyof typeof FLAT_FILE_META>;
    expect(kinds).toHaveLength(10);
    for (const kind of kinds) {
      const meta = FLAT_FILE_META[kind];
      const html = renderToStaticMarkup(<FlatFileIcon kind={kind} />);
      expect(html).toContain('data-style="vb-flat-v1"');
      expect(html).toContain(`data-family="${meta.family}"`);
      expect(html).toContain(`data-label="${meta.label}"`);
      expect(html).toContain(`fill="${meta.bg}"`);
      expect(html).toContain(`fill="${meta.fold}"`);
      expect(html).toContain(`>${meta.label}</text>`);
      expect(html).toContain('viewBox="0 0 96 96"');
      expect(html).not.toMatch(/linearGradient|radialGradient|<filter|feDropShadow|opacity=/);
      expect(html).not.toContain('url(');
    }
  });
});

describe('FilesLineIcon', () => {
  it('renders 24px line icons with currentColor strokes', () => {
    const html = renderToStaticMarkup(<FilesLineIcon name="search" size={20} />);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('width="20"');
    expect(html).toContain('<circle cx="11" cy="11" r="6.5"/>');
  });
});
