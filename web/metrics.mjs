// Only these fixed action codes may cross the wire. No event parameters,
// identifiers, filenames, sport names, links or recap values.
// Only a named entry point may affect this page's totals. Never save query strings
// or carry a source across page loads. A recap counts only after successful decoding.
const sources = ['guide', 'github', 'club', 'editorial', 'directory', 'community'];
let entry = null;
export const events = [
  ...[...sources, 'recap'].flatMap((key) => ['from_' + key, 'csv_' + key]),
  'visit',
  'sample',
  'import',
  'import_error',
  'play',
  'finish',
  'gallery',
  'edit',
  'png',
  'zip',
  'render',
  'ready',
  'cancel',
  'render_error',
  'download',
  'share_open',
  'short_create',
  'copy',
  'send_link',
  'send_video',
  'open_full',
  'open_short',
  'open_error',
  'tried',
  'shared',
];
const pref = 'inMotion.skipCounts';
const flags = 'inMotion.counted';
const respectsPrivacy = () => navigator.globalPrivacyControl || navigator.doNotTrack === '1';
export function initMetrics(source = null) {
  if (!__METRICS__) return;
  entry = sources.includes(source) ? source : null;
  const toggle = document.getElementById('countUsage');
  document.getElementById('metricsInfo').hidden = false;
  try {
    toggle.disabled = !!respectsPrivacy();
    toggle.checked = !toggle.disabled && !localStorage.getItem(pref);
    toggle.onchange = () => {
      if (toggle.checked) localStorage.removeItem(pref);
      else {
        localStorage.setItem(pref, '1');
        localStorage.removeItem(flags);
      }
    };
  } catch {
    toggle.disabled = true;
  }
  count('visit');
}
export function count(event) {
  if (!__METRICS__ || navigator.webdriver || respectsPrivacy()) return;
  try {
    if (localStorage.getItem(pref)) return;
    const today = new Date().toISOString().slice(0, 10);
    const seen = JSON.parse(localStorage.getItem(flags) || '{}');
    const batch = [event];
    if (event === 'open_short' || event === 'open_full') {
      entry = 'recap';
      batch.push('from_recap');
    }
    if (event === 'visit' && entry) batch.push('from_' + entry);
    if (event === 'import' && entry) batch.push('csv_' + entry);
    if (event === 'import' || event === 'sample') batch.push('tried');
    if (['copy', 'send_link', 'send_video'].includes(event)) batch.push('shared');
    const body = batch
      .map((name) => {
        // Send only whether this browser has already counted the action.
        const mode = !seen[name] ? 2 : seen[name] !== today ? 1 : 0;
        seen[name] = today;
        return name + ':' + mode;
      })
      .join(',');
    localStorage.setItem(flags, JSON.stringify(seen));
    fetch('/api/count', {
      method: 'POST',
      body,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Storage and connectivity are optional. Counting must never block playback.
  }
}
