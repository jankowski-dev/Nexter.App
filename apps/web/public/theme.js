(function () {
  try {
    var theme = localStorage.getItem('nexter-theme');
    if (theme === 'dark') {
      document.documentElement.dataset.theme = 'dark';
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', '#202329');
      return;
    }
    if (theme === 'studio') {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.dataset.design = 'studio';
      var studioMeta = document.querySelector('meta[name="theme-color"]');
      if (studioMeta) studioMeta.setAttribute('content', '#e7ebf1');
    }
  } catch {
    // Storage may be unavailable; keep the light theme.
  }
})();
