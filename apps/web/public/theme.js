(function () {
  try {
    var positive = localStorage.getItem('nexter-positive-color');
    var negative = localStorage.getItem('nexter-negative-color');
    if (positive && /^#[0-9a-f]{6}$/i.test(positive)) {
      document.documentElement.style.setProperty('--positive', positive);
    }
    if (negative && /^#[0-9a-f]{6}$/i.test(negative)) {
      document.documentElement.style.setProperty('--negative', negative);
    }
    var uiVersion = localStorage.getItem('nexter-ui-version');
    if (uiVersion === 'v2' && window.__NEXTER_UI_V2_ENABLED__ !== false) {
      document.documentElement.dataset.ui = 'v2';
      var path = window.location.pathname;
      if (
        path === '/settings' ||
        path.indexOf('/settings/') === 0 ||
        path === '/workspace' ||
        path.indexOf('/workspace/') === 0
      ) {
        document.documentElement.dataset.uiScope = 'settings-workspace';
      }
    }
    var theme = localStorage.getItem('nexter-theme');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (theme === 'dark') {
      document.documentElement.dataset.theme = 'dark';
      if (meta) meta.setAttribute('content', '#202329');
      return;
    }
    if (theme === 'studio') {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.dataset.design = 'studio';
      if (meta) meta.setAttribute('content', '#e7ebf1');
      return;
    }
    if (theme === 'financial') {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.dataset.design = 'financial';
      if (meta) meta.setAttribute('content', '#c9c6d4');
    }
  } catch {
    // Storage may be unavailable; keep the light theme.
  }
})();
