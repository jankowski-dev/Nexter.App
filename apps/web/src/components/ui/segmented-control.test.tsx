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

  it('renders a red active tone for the falling market filter', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Filters"
        variant="studio"
        tone="rose"
      />,
    );
    expect(html).toContain('bg-negative-soft');
    expect(html).toContain('text-negative');
    expect(html).not.toContain('bg-[#f1edff]');
  });

  it('marks a danger-tone option and applies the danger active state', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="rejected"
        options={[
          { value: 'ok', label: 'OK' },
          { value: 'rejected', label: 'Rejected', tone: 'danger' },
        ]}
        onChange={() => undefined}
        ariaLabel="Verdict"
      />,
    );
    expect(html).toContain('data-tone="danger"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('bg-rose-50');
    expect(html).toContain('text-rose-700');
  });

  it('renders a financial underline group', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Tabs"
        role="tablist"
        variant="financial"
      />,
    );
    expect(html).toContain('text-lg');
    expect(html).toContain('border-[#6d4aff]');
  });

  it('renders a financial pill group', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="a"
        options={options}
        onChange={() => undefined}
        ariaLabel="Filters"
        variant="financialPill"
      />,
    );
    expect(html).toContain('bg-[#f6f4fb]');
    expect(html).toContain('bg-white');
  });
});
