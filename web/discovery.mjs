import { readFile } from 'node:fs/promises';

// Only these documents are public search destinations. Recaps use client-side fragments.
const pages = [
  ['index.html', '/', 'WebApplication'],
  ['garmin-csv-export.html', '/garmin-csv-export', 'WebPage'],
];
export async function siteFiles(site) {
  const files = new Map();
  const origin = site ? new URL(site).origin : '';
  if (site && (!origin.startsWith('https://') || ![origin, origin + '/'].includes(site)))
    throw Error('Set MOTION_SITE_URL to a plain HTTPS origin.');
  for (const [file, path, type] of pages) {
    let html = await readFile(new URL(file, import.meta.url), 'utf8');
    // Portable builds can be served at any path, including hosts without clean URLs.
    if (origin) {
      const url = origin + path;
      const title = html.match(/<title>([^<]+)<\/title>/)[1];
      const description = html.match(/name="description"\s+content="([^"]+)"/)[1];
      const image = origin + '/in-motion.jpg';
      const schema = {
        '@context': 'https://schema.org',
        '@type': type,
        name: path === '/' ? 'In Motion' : title,
        url,
        description,
        image,
        inLanguage: 'en',
        ...(path === '/' && {
          applicationCategory: 'HealthApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        }),
      };
      const tags = [
        '<link rel="canonical" href="' + url + '" />',
        ...Object.entries({
          type: 'website',
          site_name: 'In Motion',
          title,
          description,
          url,
          image,
          'image:alt': 'In Motion sample Garmin recap with illustrated sports cards',
          'image:width': 1200,
          'image:height': 630,
        }).map(([key, value]) => '<meta property="og:' + key + '" content="' + value + '" />'),
        '<meta name="twitter:card" content="summary_large_image" />',
        '<script type="application/ld+json">' + JSON.stringify(schema) + '</script>',
      ];
      html = html
        .replaceAll('./garmin-csv-export.html', './garmin-csv-export')
        .replace('</head>', '  ' + tags.join('\n    ') + '\n  </head>');
    }
    files.set(file, html);
  }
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
