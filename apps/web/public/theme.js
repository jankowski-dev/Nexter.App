(function () {
  var root = document.documentElement;
  var theme = 'signal';
  var design = 'signal';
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
    var storedDesign = localStorage.getItem('nexter-design');
    if (storedDesign && /^[a-z][a-z0-9-]{0,31}$/.test(storedDesign)) {
      design = storedDesign;
    }
    var storedTheme = localStorage.getItem('nexter-theme');
    theme = storedTheme === 'signal-dark' || storedTheme === 'dark' ? 'signal-dark' : 'signal';
    // Migrate removed legacy themes once.
    if (storedTheme !== null && storedTheme !== theme) {
      try {
        localStorage.setItem('nexter-theme', theme);
      } catch {
        // Storage may be unavailable; keep the normalized theme for this load.
      }
    }
    try {
      localStorage.removeItem('nexter-ui-version');
    } catch {
      // Ignore unavailable storage.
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
  } catch {
    // Storage may be unavailable; keep Signal White defaults.
  }

  var dark = theme === 'signal-dark';
  if (design === 'signal') {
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

  try {
    var path = window.location.pathname;
    if (path.length > 1) path = path.replace(/\/+$/, '');
    if (
      path === '/settings' ||
      path.indexOf('/settings/') === 0 ||
      path === '/tasks' ||
      path === '/notes' ||
      path === '/secrets' ||
      path === '/files' ||
      path === '/health' ||
      path.indexOf('/health/') === 0
    ) {
      root.dataset.pageScope = 'settings-workspace';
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
      root.dataset.pageScope = 'trading-finance';
    } else {
      delete root.dataset.pageScope;
    }
  } catch {
    // Ignore unusual location objects.
  }

  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.design = design;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0e1420' : '#f3f5f9');
})();
