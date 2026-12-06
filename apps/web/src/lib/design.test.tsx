import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudioDesignProvider, useStudioDesign } from './design';

function Probe() {
  return <span>{useStudioDesign() ? 'studio' : 'classic'}</span>;
}

describe('StudioDesignProvider', () => {
  it('defaults to classic outside the provider', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('classic');
  });

  it('exposes studio inside the provider', () => {
    expect(
      renderToStaticMarkup(
        <StudioDesignProvider active>
          <Probe />
        </StudioDesignProvider>,
      ),
    ).toContain('studio');
  });
});
