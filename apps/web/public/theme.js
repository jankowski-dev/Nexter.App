(function () {
  var root = document.documentElement;
  var theme = 'signal';
  var uiV2 = true;
  try {
    var positive = localStorage.getItem('nexter-positive-color');
    var negative = localStorage.getItem('nexter-negative-color');
    if (positive && /^#[0-9a-f]{6}$/i.test(positive)) {
      root.style.setProperty('--positive', positive);
    }
    if (negative && /^#[0-9a-f]{6}$/i.test(negative)) {
      root.style.setProperty('--negative', negative);
    }
    var storedTheme = localStorage.getItem('nexter-theme');
    if (storedTheme === 'studio') {
      theme = 'studio';
    } else if (storedTheme === 'dark' || storedTheme === 'signal-dark') {
      theme = 'signal-dark';
    } else {
      theme = 'signal';
    }
    // Migrate removed themes (light, dark, financial) once.
    if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'financial') {
      try {
        localStorage.setItem('nexter-theme', theme);
      } catch (_) {
        // Storage may be unavailable; keep the normalized theme for this load.
      }
    }
    var uiVersion = localStorage.getItem('nexter-ui-version');
    uiV2 = theme !== 'studio' || (uiVersion === 'v2' && window.__NEXTER_UI_V2_ENABLED__ !== false);
  } catch (_) {
    // Storage may be unavailable; keep Signal White defaults.
  }

  if (uiV2) {
    root.dataset.ui = 'v2';
    try {
      var path = window.location.pathname;
      if (path.length > 1) path = path.replace(/\/+$/, '');
      if (
        path === '/settings' ||
        path.indexOf('/settings/') === 0 ||
        path === '/workspace' ||
        path.indexOf('/workspace/') === 0 ||
        path === '/health' ||
        path.indexOf('/health/') === 0
      ) {
        root.dataset.uiScope = 'settings-workspace';
      } else if (
        path === '/dashboard' ||
        path === '/import' ||
        path === '/trading' ||
        path === '/trading/overview' ||
        path === '/trading/tokens' ||
        path === '/trading/orders' ||
        path === '/trading/journal' ||
        path === '/trading/statistics' ||
        path === '/trading/robots' ||
        path === '/trading/sandbox' ||
        path.indexOf('/trading/trades/') === 0 ||
        path === '/finance' ||
        path.indexOf('/finance/') === 0
      ) {
        root.dataset.uiScope = 'trading-finance';
      }
    } catch (_) {
      // Ignore unusual location objects.
    }
  }

  var meta = document.querySelector('meta[name="theme-color"]');
  if (theme === 'studio') {
    root.dataset.theme = 'light';
    root.dataset.design = 'studio';
    if (meta) meta.setAttribute('content', uiV2 ? '#f5f6fa' : '#e7ebf1');
    return;
  }

  var dark = theme === 'signal-dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.design = 'signal';
  if (meta) meta.setAttribute('content', dark ? '#0e1420' : '#f3f5f9');
})();
