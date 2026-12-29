import { readFile } from 'node:fs/promises';

// Keep file-based routes for static hosts. Only a configured public origin
// can supply absolute canonical and preview URLs.
export async function siteFiles(site) {
  const origin = site ? new URL(site).origin : '';
  if (site && (!origin.startsWith('https://') || ![origin, origin + '/'].includes(site)))
    throw Error('Set TRAVEL_SITE_URL to a plain HTTPS origin.');
  const files = new Map();
  const base = origin || '.';
  for (const file of ['index.html', 'assistant.html']) {
    const html = await readFile(new URL(file, import.meta.url), 'utf8');
    const studio = file === 'index.html';
    const url = origin + (studio ? '/' : '/assistant.html');
    const image = origin + '/travel.jpg';
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const description = studio
      ? 'Make a full travel film, a vertical reel and seven story cards. Your Timeline stays on your device.'
      : 'Use the fictional sample to learn how to make a Google Maps Timeline video. Keep your Timeline file and private places out of chat.';
    const tags = [
      '<link rel="describedby" type="text/plain" href="./llms.txt" />',
      '<meta property="og:site_name" content="Travel in Motion" />',
      '<meta property="og:type" content="website" />',
      '<meta property="og:title" content="' + title + '" />',
      '<meta property="og:description" content="' + description + '" />',
    ];
    if (origin) tags.push(
      '<link rel="canonical" href="' + url + '" />',
      '<meta property="og:url" content="' + url + '" />',
      '<meta property="og:image" content="' + image + '" />',
      '<meta property="og:image:type" content="image/jpeg" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta property="og:image:alt" content="A globe with sample flights connecting London, Tokyo, Bangkok, Dubai and Cape Town." />',
      '<meta name="twitter:card" content="summary_large_image" />',
    );
    if (studio) {
      const app = {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'Travel in Motion',
        ...(origin && { url, image }),
        description: 'Turn a Google Maps Timeline JSON export into a travel film, a vertical reel and story cards in your browser.',
        applicationCategory: 'TravelApplication',
        operatingSystem: 'Web',
        inLanguage: 'en',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      };
      tags.push('<script type="application/ld+json">' + JSON.stringify(app) + '</script>');
    }
    files.set(file, html.replace('<!-- preview -->', tags.join('\n    ')));
  }
  files.set('llms.txt', [
    '# Travel in Motion',
    '',
    'Make a silent travel film, vertical reel or seven story cards from a Google Maps Timeline JSON export in your browser.',
    '',
    '- [Travel studio](' + base + '/) — Choose Play sample to explore a fictional itinerary.',
    '- [Assistant guide](' + base + '/assistant.html) — Ask which phone and year the traveler uses. Guide them through export and route review.',
    '',
    'Use only the fictional sample for demonstrations. Keep Timeline files, private places, links and credentials out of chat.',
    'Leave file selection, downloads and sharing to the traveler. Remind them to check dates and routes before sharing.',
    '',
  ].join('\n'));
  return files;
}
