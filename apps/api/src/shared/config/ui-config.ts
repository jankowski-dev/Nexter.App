export function renderUiConfigScript(healthEnabled = false): string {
  return `window.__NEXTER_HEALTH_ENABLED__ = ${healthEnabled ? 'true' : 'false'};\n`;
}
