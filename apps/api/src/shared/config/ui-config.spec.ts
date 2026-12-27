import { describe, expect, it } from 'vitest';
import { renderUiConfigScript } from './ui-config';

describe('renderUiConfigScript', () => {
  it('exposes the enabled flags before the theme script runs', () => {
    expect(renderUiConfigScript(true, true)).toBe(
      'window.__NEXTER_UI_V2_ENABLED__ = true;\nwindow.__NEXTER_HEALTH_ENABLED__ = true;\n',
    );
  });

  it('exposes disabled flags and defaults Health to off', () => {
    expect(renderUiConfigScript(false)).toBe(
      'window.__NEXTER_UI_V2_ENABLED__ = false;\nwindow.__NEXTER_HEALTH_ENABLED__ = false;\n',
    );
  });
});
