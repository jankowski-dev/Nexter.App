import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DesignModule, LoadedDesign } from './contract';
import { DesignsProvider, DesignScreen, useDesign } from './provider';

function loadedDesign(id: string, screens?: DesignModule['screens']): LoadedDesign {
  return {
    id,
    manifest: {
      id,
      name: id === 'signal' ? 'Signal' : 'Alt',
      description: `Design ${id}`,
      version: '1.0.0',
      themes: ['light', 'dark'],
    },
    module: {
      Shell: () => null,
      AuthLayout: () => null,
      screens,
    },
  };
}

function ActiveDesignLabel() {
  const design = useDesign();
  return <span>{design.designId}</span>;
}

describe('DesignsProvider and DesignScreen', () => {
  it('renders the design screen override when the active pack provides one', () => {
    const initial = loadedDesign('alt', {
      dashboard: ({ screenId }) => <div>Alt dashboard ({screenId})</div>,
    });
    const html = renderToStaticMarkup(
      <DesignsProvider initial={initial}>
        <DesignScreen id="dashboard" fallback={<div>Signal fallback</div>} />
        <ActiveDesignLabel />
      </DesignsProvider>,
    );
    expect(html).toContain('Alt dashboard (dashboard)');
    expect(html).toContain('alt');
    expect(html).not.toContain('Signal fallback');
  });

  it('falls back to the built-in screen when the pack has no override', () => {
    const initial = loadedDesign('alt', {});
    const html = renderToStaticMarkup(
      <DesignsProvider initial={initial}>
        <DesignScreen id="finance.overview" fallback={<div>Signal fallback</div>} />
      </DesignsProvider>,
    );
    expect(html).toContain('Signal fallback');
  });

  it('renders the fallback without a provider', () => {
    const html = renderToStaticMarkup(
      <DesignScreen id="dashboard" fallback={<div>Fallback without provider</div>} />,
    );
    expect(html).toContain('Fallback without provider');
  });
});
