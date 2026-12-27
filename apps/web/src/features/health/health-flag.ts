declare global {
  interface Window {
    __NEXTER_HEALTH_ENABLED__?: boolean;
  }
}

/** Server flag from /ui-config.js: the Health section is exposed only when explicitly enabled. */
export function isHealthEnabled(): boolean {
  return typeof window !== 'undefined' && window.__NEXTER_HEALTH_ENABLED__ === true;
}
