export function renderUiConfigScript(uiV2Enabled: boolean): string {
  return `window.__NEXTER_UI_V2_ENABLED__ = ${uiV2Enabled ? 'true' : 'false'};\n`;
}
