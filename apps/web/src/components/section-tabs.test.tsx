import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SectionTabs } from './section-tabs';

describe('SectionTabs', () => {
  it('renders the section title and marks the active tab', () => {
    const html = renderToStaticMarkup(
      <SectionTabs
        title="Трейдинг"
        ariaLabel="Разделы трейдинга"
        value="overview"
        tabs={[
          { value: 'overview', label: 'Обзор' },
          { value: 'tokens', label: 'Токены' },
        ]}
        onChange={() => undefined}
      />,
    );

    expect(html).toContain('Трейдинг');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('Обзор');
    expect(html).toContain('Токены');
  });
});
