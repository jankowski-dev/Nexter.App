import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DesignProvider, useDesignSkin } from './design';

function Probe() {
  return <span>{useDesignSkin()}</span>;
}

describe('DesignProvider', () => {
  it('defaults to classic outside the provider', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('classic');
  });

  it('exposes studio inside the provider', () => {
    expect(
      renderToStaticMarkup(
        <DesignProvider skin="studio">
          <Probe />
        </DesignProvider>,
      ),
    ).toContain('studio');
  });

  it('exposes financial inside the provider', () => {
    expect(
      renderToStaticMarkup(
        <DesignProvider skin="financial">
          <Probe />
        </DesignProvider>,
      ),
    ).toContain('financial');
  });
});
