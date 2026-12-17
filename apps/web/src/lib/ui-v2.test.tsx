import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Ui2ScopeProvider, useUi2Scope } from './ui-v2';

function Probe() {
  return <span>{useUi2Scope() ? 'v2-scope' : 'legacy-scope'}</span>;
}

describe('Ui2ScopeProvider', () => {
  it('defaults to inactive outside the provider', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('legacy-scope');
  });

  it('exposes the active UI 2.0 scope', () => {
    expect(
      renderToStaticMarkup(
        <Ui2ScopeProvider active>
          <Probe />
        </Ui2ScopeProvider>,
      ),
    ).toContain('v2-scope');
  });
});
