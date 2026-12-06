import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from './segmented-control';

const options = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];

describe('SegmentedControl variants', () => {
  it('renders an underline tablist without a pill container', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Tabs"
        role="tablist"
        variant="underline"
      />,
    );
    expect(html).toContain('border-b-2');
    expect(html).not.toContain('rounded-xl border-zinc-200 bg-zinc-50');
  });

  it('renders a studio pill group', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Filters"
        variant="studio"
      />,
    );
    expect(html).toContain('rounded-full');
    expect(html).toContain('bg-[#f1edff]');
  });
});
