import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FilterTabs } from './filter-tabs';

describe('FilterTabs', () => {
  it('renders Tokens/Files style chips with tabs, counts and test ids', () => {
    const html = renderToStaticMarkup(
      <FilterTabs
        value="closed"
        onChange={() => undefined}
        ariaLabel="Фильтр ордеров"
        options={[
          { value: 'closed', label: 'Закрытые', count: 3, testId: 'orders-tab-closed' },
          { value: 'losing', label: 'Убыточные', count: 1, testId: 'orders-tab-losing' },
        ]}
      />,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Фильтр ордеров"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('data-testid="orders-tab-closed"');
    expect(html).toContain('rounded-full border px-3 text-sm');
    expect(html).toContain('border-emerald-200 bg-emerald-50');
    expect(html).toContain('>3<');
  });
});
