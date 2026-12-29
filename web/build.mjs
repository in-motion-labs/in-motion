import { build } from 'esbuild';
import { siteFiles } from './discovery.mjs';
import { readFile, writeFile, mkdir, rm, copyFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import woff from 'wawoff2';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
// Only public geography. Rebuild from GeoNames if deliberately refreshing the dictionary.
const citiesInput = process.argv.indexOf('--cities');
if (citiesInput >= 0) {
  const inputPath = process.argv[citiesInput + 1];
  if (!inputPath || inputPath.startsWith('--'))
    throw Error('Pass the path to cities1000.json after --cities');
  const cities = Object.values(JSON.parse(await readFile(inputPath, 'utf8')));
  const known = new Map();
  for (const city of cities.sort((a, b) => b.population - a.population)) {
    const key = city.name
      .normalize('NFKD')
      .replace(/[^a-zA-Z]/g, '')
      .toLowerCase();
    if (!key || known.has(key) || !/^[\p{L} .'-]{1,30}$/u.test(city.name)) continue;
    known.set(key, city.countrycode + city.name);
  }
  await writeFile('assets/cities.txt.gz', gzipSync([...known.values()].join('\n'), { level: 9 }));
  if (process.argv.includes('--cities-only')) process.exit(0);
}
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
// Public checkouts have no music files. Include a score only if every supported
// length is available, so changing story options cannot break downloads.
const tracks = ['soundtrack.m4a', ...[12, 16, 20, 24, 28, 36, 40].map((n) => 'score-' + n + '.m4a')];
const assets = await readdir('assets');
const music = tracks.every((name) => assets.includes(name));
const media = music ? tracks.map((name) => 'assets/' + name) : [];
const pages = await siteFiles(process.env.MOTION_SITE_URL);
for (const [path, contents] of pages) await writeFile('dist/' + path, contents);
for (const file of [
  'style.css',
  'home.css',
  'assets/cover-garmin.webp',
  'assets/cover-strava.webp',
  'assets/cover-travel.webp',
  'strava.css',
  'theme.css',
  'assets/icon.svg',
  'assets/in-motion.jpg',
  'assets/recaps.jpg',
  'assets/cities.txt.gz',
  ...media,
]) {
  await copyFile(file, 'dist/' + file.split('/').pop());
}
console.log('MP4 export with ' + (music ? 'optional soundtrack' : 'silent video'));
const notices = [
  'In Motion • https://github.com/in-motion-labs/in-motion',
  'City names and country codes adapted from GeoNames via geonamescache. https://www.geonames.org/ • https://creativecommons.org/licenses/by/4.0/',
  'Mediabunny source and MPL 2.0 license: https://registry.npmjs.org/mediabunny/-/mediabunny-' +
    JSON.parse(await readFile('node_modules/mediabunny/package.json', 'utf8')).version +
    '.tgz',
  'geonamescache\n' + (await readFile('assets/geonamescache-license.txt', 'utf8')),
];
for (const [pkg, filename = 'LICENSE'] of [
  ['fflate'],
  ['papaparse'],
  ['opentype.js'],
  ['tiny-inflate'],
  ['string.prototype.codepointat', 'LICENSE-MIT.txt'],
  ['mediabunny'],
  ['@fontsource/dm-sans'],
]) {
  notices.push(pkg + '\n' + (await readFile('node_modules/' + pkg + '/' + filename, 'utf8')));
}
await writeFile('dist/third-party.txt', notices.join('\n\n'));
for (const weight of [400, 500, 700, 800, 900]) {
  const file = 'node_modules/@fontsource/dm-sans/files/dm-sans-latin-' + weight + '-normal.woff2';
  await copyFile(file, 'dist/' + weight + '.woff2');
  if (weight >= 700)
    await writeFile('dist/' + weight + '.ttf', await woff.decompress(await readFile(file)));
}
await copyFile('node_modules/@fontsource/dm-sans/LICENSE', 'dist/font-license.txt');
await writeFile(
  'dist/_headers',
  `/*
  Content-Security-Policy: default-src 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; img-src 'self' blob: data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache
/strava-guide.txt
  X-Robots-Tag: noindex
`,
);
// Run the preference check before paint, without inline code or a CSP exception.
await build({
  entryPoints: ['theme.mjs', 'home-route.mjs'],
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  target: 'es2022',
  minify: true,
});
await build({
  entryPoints: ['home.mjs', 'app.mjs', 'assistant.mjs', 'strava-worker.mjs'],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  define: {
    __SOUNDTRACK__: JSON.stringify(music),
    __METRICS__: JSON.stringify(process.env.MOTION_METRICS === '1'),
  },
  splitting: true,
  minify: true,
  legalComments: 'linked',
  entryNames: '[name]',
});
