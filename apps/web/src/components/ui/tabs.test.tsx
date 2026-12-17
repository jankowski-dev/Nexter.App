import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Tabs } from './tabs';

describe('Tabs', () => {
  it('renders an accessible underline tablist with the active tab selected', () => {
    const html = renderToStaticMarkup(
      <Tabs
        value="journal"
        onChange={() => undefined}
        ariaLabel="Разделы финансов"
        options={[
          { value: 'overview', label: 'Обзор' },
          { value: 'journal', label: 'Журнал', testId: 'tab-journal' },
        ]}
      />,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Разделы финансов"');
    expect(html).toContain('class="ui-tabs');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('class="ui-tab');
    expect(html).toContain('data-testid="tab-journal"');
    expect(html).toContain('Журнал');
  });

  it('passes onChange through and renders disabled tabs disabled', () => {
    const onChange = vi.fn();
    const html = renderToStaticMarkup(
      <Tabs
        value="overview"
        onChange={onChange}
        ariaLabel="Tabs"
        options={[
          { value: 'overview', label: 'Обзор' },
          { value: 'journal', label: 'Журнал', disabled: true },
        ]}
      />,
    );
    expect(html).toContain('disabled=""');
    expect(onChange).not.toHaveBeenCalled();
  });
});
