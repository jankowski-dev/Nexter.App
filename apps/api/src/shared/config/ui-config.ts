export function renderUiConfigScript(uiV2Enabled: boolean, healthEnabled = false): string {
  return `window.__NEXTER_UI_V2_ENABLED__ = ${uiV2Enabled ? 'true' : 'false'};\nwindow.__NEXTER_HEALTH_ENABLED__ = ${healthEnabled ? 'true' : 'false'};\n`;
}
