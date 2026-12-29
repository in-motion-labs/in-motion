// Keep the chooser and both fitness switchers on the same explicit routes.
// Travel is a separate site. It receives no file, fragment or referral data.
export const travelURL = 'https://travel.year-in-motion.workers.dev/';
const sources = [
  { key: 'garmin', name: 'Garmin Connect', href: './garmin.html', file: 'Activities CSV' },
  { key: 'strava', name: 'Strava', href: './strava.html', file: 'Archive CSV' },
  {
    key: 'travel',
    name: 'Google Maps Timeline',
    href: travelURL,
    file: 'Timeline JSON',
  },
];
function label({ key, name }) {
  return name + (key === 'strava' ? ' <small>Beta</small>' : '');
}
function card({ key, name, href, file }) {
  return `<a class="destination" data-recap="${key}" href="${href}" rel="noreferrer">
            <div class="cover"><img src="./cover-${key}.webp" width="1080" height="660" alt="" /></div>
            <div class="caption">
              <div><h2>${label({ key, name })}</h2><p>${file}</p></div>
              <span class="go"><svg aria-hidden="true"><use href="#arrow" /></svg></span>
            </div>
          </a>`;
}
function switcher(key) {
  const links = sources
    .filter((source) => source.key !== key)
    .map(
      (source) =>
        `<a href="${source.href}" rel="noreferrer">${label(source)}<svg aria-hidden="true"><use href="#arrow" /></svg></a>`,
    );
  return `<details class="switcher">
        <summary title="Switch recap" class="sourceMark">
          <!-- badge -->
          <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
        </summary>
        <nav aria-label="Switch recap">
          <a href="./">All recaps<svg aria-hidden="true"><use href="#arrow" /></svg></a>
          ${links.join('\n          ')}
        </nav>
      </details>`;
}

export function connectPages(html, path) {
  if (path === '/')
    return html.replace('<!-- destinations -->', sources.map(card).join('\n          '));
  if (path === '/garmin' || path === '/strava') {
    const menu = switcher(path.slice(1));
    const mark = /<span class="sourceMark">([\s\S]*?)<\/span>/;
    if (!mark.test(html)) throw Error('Missing recap badge on ' + path);
    return html.replace(mark, (_, badge) => menu.replace('<!-- badge -->', badge.trim()));
  }
  return html;
}
