import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DesignProvider, useDesignSkin } from './design';

function Probe() {
  return <span>{useDesignSkin()}</span>;
}

describe('DesignProvider', () => {
  it('defaults to signal outside the provider', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('signal');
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

  it('exposes signal inside the provider', () => {
    expect(
      renderToStaticMarkup(
        <DesignProvider skin="signal">
          <Probe />
        </DesignProvider>,
      ),
    ).toContain('signal');
  });
});
