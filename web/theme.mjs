// Run synchronously in the head. The app, assistant and export guide share
// one origin-local choice. An absent setting always tracks the device.
(() => {
  const key = 'inMotion.theme';
  const media = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const tint = document.querySelector('meta[name="theme-color"]');
  let preference = 'system',
    refresh;

  function apply() {
    const dark = preference === 'system' ? media.matches : preference === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    if (tint) tint.content = dark ? '#161521' : '#faf9f5';
    refresh?.();
  }
  function restore() {
    try {
      const saved = localStorage.getItem(key);
      preference = saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      // A blocked storage area still permits per-tab changes.
    }
    apply();
  }
  restore();
  media.addEventListener('change', apply);
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) restore();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) restore();
  });

  function mount() {
    const header = document.querySelector('header');
    if (!header) return;
    const picker = document.createElement('div');
    picker.className = 'themePicker';
    const icons = {
      system: '<rect x="2" y="3.5" width="20" height="13.5" rx="2.5"/><path d="M12 17v4m-4 0h8"/>',
      light:
        '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
      dark: '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
    };
    const icon = (mode) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[mode] + '</svg>';
    const label = (mode) => mode[0].toUpperCase() + mode.slice(1);
    picker.innerHTML = `
      <button type="button" id="themeToggle" aria-controls="themeOptions" aria-expanded="false"></button>
      <div id="themeOptions" role="radiogroup" aria-label="Appearance" hidden>
        ${Object.keys(icons)
          .map(
            (mode) => `
          <label>${icon(mode)}${label(mode)}<input type="radio" name="appearance" value="${mode}"></label>
        `,
          )
          .join('')}
      </div>`;
    const button = picker.querySelector('button');
    const options = picker.querySelector('#themeOptions');
    const selected = () => options.querySelector('input[value="' + preference + '"]');
    refresh = () => {
      selected().checked = true;
      button.title = 'Appearance · ' + label(preference);
      button.setAttribute('aria-label', button.title);
      button.innerHTML =
        icon(preference) +
        '<b>' +
        label(preference) +
        '</b>' +
        '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5"/></svg>';
    };
    refresh();
    header.append(picker);

    function close(refocus = false) {
      options.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (refocus) button.focus({ preventScroll: true });
    }
    button.onclick = () => {
      if (!options.hidden) return close();
      options.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      selected().focus({ preventScroll: true });
    };
    options.onchange = ({ target }) => {
      preference = target.value;
      try {
        if (preference === 'system') localStorage.removeItem(key);
        else localStorage.setItem(key, preference);
      } catch {
        // Keep the selected appearance for this page.
      }
      apply();
    };
    // Native radios handle keyboard navigation and screen-reader announcements.
    // Keep the group open when using arrows to browse the options.
    let pointing = false;
    options.onpointerdown = () => {
      pointing = true;
    };
    options.onclick = ({ target }) => {
      if (target.tagName === 'INPUT' && pointing) close(true);
    };
    picker.onkeydown = (event) => {
      pointing = false;
      if (options.hidden || !['Escape', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      close(true);
    };
    document.addEventListener('pointerdown', (event) => {
      if (!options.hidden && !picker.contains(event.target)) close();
    });
    document.addEventListener('focusin', (event) => {
      if (!options.hidden && !picker.contains(event.target)) close();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
