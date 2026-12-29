import { build } from 'esbuild';
import { mkdir, rm, copyFile, readFile, writeFile } from 'node:fs/promises';
import { siteFiles } from './discovery.mjs';
const pages = await siteFiles(process.env.TRAVEL_SITE_URL);
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await build({
  entryPoints: ['src/app.mjs', 'src/read.mjs'],
  outdir: 'dist',
  format: 'esm',
  bundle: true,
  splitting: true,
  minify: true,
  target: 'es2022',
  legalComments: 'eof',
});
// Explicit, closed list. Never scan the working tree for media or data.
for (const [file, content] of pages) await writeFile('dist/' + file, content);
for (const file of [
  'style.css',
  'theme.css',
  'theme.js',
  'icon.svg',
  '_headers',
  'assistant.css',
  'assistant.js',
]) await copyFile(file, 'dist/' + file);
for (const file of [
  'earth.jpg',
  'night.webp',
  'atlas1.webp',
  'atlas2.webp',
  'lights.jpg',
  'travel.jpg',
  'coast.bin',
  'cities.txt',
])
  await copyFile('media/' + file, 'dist/' + file);
const notices = [
  'Coastlines simplified from Natural Earth 1:10m public domain coastline data. https://www.naturalearthdata.com/',
  'Maps adapted from NASA Blue Marble Next Generation and Black Marble (Earth Observatory, NASA/NOAA).',
  'Night imagery (night.webp, atlas1.webp and atlas2.webp) adapted from NASA Earth Observatory Black Marble 2016, NASA/NOAA. https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/',
  'NASA media guidelines: https://www.nasa.gov/nasa-brand-center/images-and-media/',
  'City coordinates, populations and names adapted from GeoNames via geonamescache 3.0.2, rounded for local lookup. https://www.geonames.org/ • https://creativecommons.org/licenses/by/4.0/',
  await readFile('media/geonamescache-license.txt', 'utf8'),
];
for (const [pkg, file, name] of [
  ['@fontsource-variable/dm-sans', 'dm-sans-latin-wght-normal', 'sans'],
  ['@fontsource-variable/dm-sans', 'dm-sans-latin-wght-italic', 'italic'],
  ['@fontsource/ibm-plex-mono', 'ibm-plex-mono-latin-500-normal', 'mono'],
  ['@fontsource/barlow-condensed', 'barlow-condensed-latin-700-normal', 'display'],
  ['@fontsource/barlow-condensed', 'barlow-condensed-latin-ext-700-normal', 'extended'],
  ['fflate'],
  ['mediabunny'],
]) {
  if (file) await copyFile('node_modules/' + pkg + '/files/' + file + '.woff2', 'dist/' + name + '.woff2');
  if (!notices.includes(pkg)) notices.push(pkg, await readFile('node_modules/' + pkg + '/LICENSE', 'utf8'));
}
await writeFile('dist/credits.txt', notices.join('\n\n'));
