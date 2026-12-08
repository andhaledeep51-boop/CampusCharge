(function () {
  try {
    var stored = localStorage.getItem('campuscharge_color_scheme');
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (stored === 'light' || stored === 'dark') {
      if (meta) meta.setAttribute('content', stored);
      document.documentElement.setAttribute('data-resolved-theme', stored);
    } else if (window.matchMedia) {
      var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.setAttribute('data-resolved-theme', prefersDark ? 'dark' : 'light');
    }
  } catch (_err) {
    // Ignore storage access errors in restricted browsing contexts
  }
})();
