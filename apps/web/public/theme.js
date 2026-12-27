(function () {
  var root = document.documentElement;
  var theme = 'signal';
  var uiV2 = true;
  var density = 'comfortable';
  var accent = 'cobalt';
  var ticker = 'on';
  var motion = 'normal';
  var ACCENTS = {
    cobalt: {
      base: '#1f4fff',
      deep: '#143fd6',
      soft: '#edf2ff',
      ice: '#f1f6ff',
      darkSoft: '#1b2c52',
      darkIce: '#172742',
    },
    sage: {
      base: '#2f7a57',
      deep: '#245f44',
      soft: '#eaf6f0',
      ice: '#eef8f3',
      darkSoft: '#163128',
      darkIce: '#142b24',
    },
    rose: {
      base: '#b84a66',
      deep: '#983a53',
      soft: '#fdeef2',
      ice: '#fff2f5',
      darkSoft: '#3a1e2b',
      darkIce: '#341a26',
    },
    amber: {
      base: '#9a6a17',
      deep: '#7f5511',
      soft: '#fbf3e2',
      ice: '#fdf7ec',
      darkSoft: '#332811',
      darkIce: '#2d230f',
    },
  };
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
    var storedDensity = localStorage.getItem('nexter-signal-density');
    if (
      storedDensity === 'comfortable' ||
      storedDensity === 'standard' ||
      storedDensity === 'dense'
    ) {
      density = storedDensity;
    }
    var storedAccent = localStorage.getItem('nexter-signal-accent');
    if (
      storedAccent === 'cobalt' ||
      storedAccent === 'sage' ||
      storedAccent === 'rose' ||
      storedAccent === 'amber'
    ) {
      accent = storedAccent;
    }
    var storedTicker = localStorage.getItem('nexter-signal-ticker');
    if (storedTicker === 'on' || storedTicker === 'off') {
      ticker = storedTicker;
    }
    var storedMotion = localStorage.getItem('nexter-signal-motion');
    if (storedMotion === 'normal' || storedMotion === 'reduce') {
      motion = storedMotion;
    }
    var uiVersion = localStorage.getItem('nexter-ui-version');
    uiV2 = theme !== 'studio' || (uiVersion === 'v2' && window.__NEXTER_UI_V2_ENABLED__ !== false);
  } catch (_) {
    // Storage may be unavailable; keep Signal White defaults.
  }

  var dark = theme === 'signal-dark';
  if (theme !== 'studio') {
    var palette = ACCENTS[accent] || ACCENTS.cobalt;
    root.dataset.density = density;
    root.dataset.motion = motion;
    root.dataset.ticker = ticker;
    root.dataset.accent = accent;
    root.style.setProperty('--cobalt', palette.base);
    root.style.setProperty('--cobalt-deep', palette.deep);
    root.style.setProperty('--cobalt-soft', dark ? palette.darkSoft : palette.soft);
    root.style.setProperty('--ice', dark ? palette.darkIce : palette.ice);
    root.style.setProperty('--fa-accent', palette.base);
    root.style.setProperty('--fa-accent-deep', palette.deep);
    root.style.setProperty('--fa-accent-soft', palette.soft);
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

  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.design = 'signal';
  if (meta) meta.setAttribute('content', dark ? '#0e1420' : '#f3f5f9');
})();
