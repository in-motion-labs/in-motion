import { readFile } from 'node:fs/promises';
import { connectPages, travelURL } from './destinations.mjs';
import { stravaAssistantPage } from './strava-assistant.mjs';

// Only these documents are public search destinations. Recaps use client-side fragments.
const pages = [
  ['index.html', '/', 'WebSite'],
  ['garmin.html', '/garmin', 'WebApplication'],
  ['garmin-csv-export.html', '/garmin-csv-export', 'WebPage'],
  ['assistant.html', '/assistant', 'WebPage'],
];

// The pilot shares the studio, controls, gallery and privacy settings. Replace
// only named sections, failing the build if either template is out of sync.
async function studioPages() {
  const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');
  const [base, archive] = await Promise.all([read('garmin.html'), read('strava.html')]);
  const slots = new Map([...archive.matchAll(/<template id="(\w+)">([\s\S]*?)<\/template>/g)]
    .map(([, name, content]) => [name, content]));
  const pattern = /<!-- source:(\w+) -->([\s\S]*?)<!-- \/source -->/g;
  const strava = base.replace(pattern, (_, name) => {
    if (!slots.has(name)) throw Error('Missing Strava section ' + name);
    const html = slots.get(name);
    slots.delete(name);
    return html;
  }).replace('<body>', '<body data-source="strava">');
  if (slots.size) throw Error('Missing studio sections ' + [...slots].join(', '));
  return { 'garmin.html': base.replace(pattern, '$2'), 'strava.html': strava };
}

// This public reference is built from fixed instructions, independent of any visitor.
function referenceLink(origin, path) {
  return origin ? origin + path : path === '/' ? './' : '.' + path + '.html';
}

function agentReference(origin) {
  return [
    '# In Motion',
    '',
    '> Make a free year-in-review video and story cards. In Motion processes each file in the browser.',
    '',
    'Ask which device and year the person wants to use. For a walkthrough, open Play sample to use fictional workouts.',
    'Keep sign-in, file selection, downloads and sharing under the person’s control. Keep credentials, workout files and private recap links out of chat.',
    '',
    '- [Choose a recap](' + referenceLink(origin, '/') + ') — Start here to choose the source of your file.',
    '- [Travel in Motion](' + travelURL + ') — Use a Google Maps Timeline JSON for a travel film, a reel or cards.',
    '',
    '## Make a Garmin recap',
    '',
    '- [Export a CSV](' + referenceLink(origin, '/garmin-csv-export') + ') — In Garmin Connect on the web, open All Activities. Clear filters and scroll back through the whole year before selecting Export CSV.',
    '- [Open the Garmin studio](' + referenceLink(origin, '/garmin') + ') — Choose Garmin CSV on the device with the file. Check the year and units. Use Video activities to select sports, then preview the video.',
    '- [Assistant guide](' + referenceLink(origin, '/assistant') + ') — Choose Create MP4 then Download MP4 for video, or use Story gallery for individual cards.',
    '',
  ].join('\n');
}

function stravaReference(origin) {
  return [
    '# In Motion · Recaps from Strava exports',
    '',
    'Ask which device and year the person wants to use. Only demonstrate with Play sample.',
    'Leave signing in, requesting and downloading the export, selecting files and sharing to the person.',
    'Never request credentials, access to email, a private download URL, an archive or any workout data.',
    '',
    '- [Instructions](' + referenceLink(origin, '/strava-assistant') + ') — On the Strava website go to Settings → My Account → Download your account → Get Started → Request download.',
    '- [Make a recap](' + referenceLink(origin, '/strava') + ') — Extract the ZIP from the email. Choose the English activities.csv on the device. Check the time zone, units and private workouts before creating a recap.',
    '- Choose the year and Video activities. Excluded workouts stay out of all outputs. Individual sport cards remain available for sports omitted from the video.',
    '- Use Create MP4 then Download MP4, or Story gallery for PNGs. Stop before sharing.',
    '',
  ].join('\n');
}

export async function siteFiles(site) {
  const files = new Map();
  const origin = site ? new URL(site).origin : '';
  if (site && (!origin.startsWith('https://') || ![origin, origin + '/'].includes(site)))
    throw Error('Set MOTION_SITE_URL to a plain HTTPS origin.');
  const studio = await studioPages();
  // The chooser links to the beta, but keep it out of search until real exports are validated.
  const pilots = [
    ['strava.html', '/strava', 'WebApplication'],
    ['strava-assistant.html', '/strava-assistant', 'WebPage'],
  ];
  for (const [file, path, type] of [...pages, ...pilots]) {
    const archive = path === '/strava' || path === '/strava-assistant';
    const source = path === '/strava-assistant' ? 'assistant.html' : file;
    let html = studio[source] ?? await readFile(new URL(source, import.meta.url), 'utf8');
    if (path === '/strava-assistant') html = stravaAssistantPage(html);
    html = connectPages(html, path);
    const reference = archive ? 'strava-guide.txt' : 'llms.txt';
    if (path === '/assistant' || path === '/strava-assistant')
      html = html.replace('<!-- agent-reference -->',
        '<p class="reference"><a href="./' + reference + '">Plain-text guide for assistants</a></p>');
    const appearance = [
      '<link rel="stylesheet" href="./theme.css" />',
      '<script src="./theme.js"></script>',
    ];
    if (archive) appearance.push('<meta name="robots" content="noindex" />');
    html = html.replace('</head>', '  ' + appearance.join('\n    ') + '\n  </head>');
    // Portable builds can be served at any path, including hosts without clean URLs.
    if (origin) {
      const url = origin + path;
      const title = html.match(/<title>([^<]+)<\/title>/)[1];
      const description = html.match(/name="description"\s+content="([^"]+)"/)[1];
      const chooser = path === '/';
      const image = origin + (chooser ? '/recaps.jpg' : '/in-motion.jpg');
      const schema = {
        '@context': 'https://schema.org',
        '@type': type,
        name: path === '/' ? 'In Motion' : title,
        url,
        description,
        image,
        inLanguage: 'en',
        ...(type === 'WebApplication' && {
          applicationCategory: 'HealthApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        }),
      };
      const tags = [
        '<link rel="canonical" href="' + url + '" />',
        '<link rel="describedby" type="text/plain" href="./' + reference + '" />',
        ...Object.entries({
          type: 'website',
          site_name: 'In Motion',
          title,
          description,
          url,
          image,
          'image:alt': chooser
            ? 'In Motion recaps for Garmin Connect, Strava and Google Maps Timeline'
            : 'In Motion sample recap with illustrated sports cards',
          'image:width': 1200,
          'image:height': 630,
        }).map(([key, value]) => '<meta property="og:' + key + '" content="' + value + '" />'),
        '<meta name="twitter:card" content="summary_large_image" />',
        '<script type="application/ld+json">' + JSON.stringify(schema) + '</script>',
      ];
      if (path === '/assistant' || path === '/strava-assistant')
        html = html.replace('<!-- assistant-guide -->', '<span>Follow the public guide at ' + url + '</span>');
      html = html
        .replaceAll('./garmin-csv-export.html', './garmin-csv-export')
        .replaceAll('./assistant.html', './assistant')
        .replaceAll('./strava-assistant.html', './strava-assistant')
        .replaceAll('./garmin.html', './garmin')
        .replaceAll('./strava.html', './strava')
        .replace('</head>', '  ' + tags.join('\n    ') + '\n  </head>');
    }
    files.set(file, html);
  }
  files.set('llms.txt', agentReference(origin));
  files.set('strava-guide.txt', stravaReference(origin));
  if (origin) {
    files.set('robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml\n');
    files.set(
      'sitemap.xml',
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...pages.map(([, path]) => '  <url><loc>' + origin + path + '</loc></url>'),
        '</urlset>\n',
      ].join('\n'),
    );
  }
  return files;
}
