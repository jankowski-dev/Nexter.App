import { describe, expect, it } from 'vitest';
import { renderUiConfigScript } from './ui-config';

describe('renderUiConfigScript', () => {
  it('exposes the enabled flag before the theme script runs', () => {
    expect(renderUiConfigScript(true)).toBe('window.__NEXTER_UI_V2_ENABLED__ = true;\n');
  });

  it('exposes the disabled kill switch flag', () => {
    expect(renderUiConfigScript(false)).toBe('window.__NEXTER_UI_V2_ENABLED__ = false;\n');
  });
});
