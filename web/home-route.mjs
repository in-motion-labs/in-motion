// Route older Garmin recap links and guide bookmarks before paint.
// Keep the fragment entirely in the browser.
(() => {
  const target = document.currentScript.dataset.garmin;
  function route() {
    const { hash, search } = location;
    const legacyGuide = ['guide', 'assistant'].includes(new URLSearchParams(search).get('via'));
    if (/^#(?:v[123]|s)\./.test(hash) || (!hash && legacyGuide)) {
      document.documentElement.hidden = true;
      location.replace(target + search + hash);
    }
  }
  route();
  addEventListener('hashchange', route);
})();
