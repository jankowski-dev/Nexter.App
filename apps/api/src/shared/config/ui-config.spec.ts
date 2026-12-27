import { describe, expect, it } from 'vitest';
import { renderUiConfigScript } from './ui-config';

describe('renderUiConfigScript', () => {
  it('renders the health flag', () => {
    expect(renderUiConfigScript(true)).toBe('window.__NEXTER_HEALTH_ENABLED__ = true;\n');
    expect(renderUiConfigScript(false)).toBe('window.__NEXTER_HEALTH_ENABLED__ = false;\n');
  });

  it('defaults to disabled', () => {
    expect(renderUiConfigScript()).toBe('window.__NEXTER_HEALTH_ENABLED__ = false;\n');
  });
});
