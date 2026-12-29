// Check actual glyph pixels for occlusion. The test-only hook runs on outlines
// immediately after painting. It is never included in the application bundle.
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { stories } from '../review/examples.mjs';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const bundle = await build({
  stdin: {
    contents:
      "import {parse} from 'opentype.js';import scenes from '../scenes.cjs';window.tools={parse,...scenes};",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  plugins: [
    {
      name: 'observe-labels',
      setup(b) {
        b.onLoad({ filter: /\/scenes\.cjs$/ }, async ({ path }) => {
          const src = await readFile(path, 'utf8');
          assert(src.includes('c.fill(word.path);'));
          return {
            contents: src.replace(
              'c.fill(word.path);',
              'c.fill(word.path); window.record(c,word,String(value));',
            ),
            loader: 'js',
          };
        });
      },
    },
  ],
});
const fonts = await Promise.all(
  [700, 800, 900].map(async (n) => [n, (await readFile('dist/' + n + '.ttf')).toString('base64')]),
);
// The archive uses the same artwork with neutral source labels on every output.
for (const history of [false, true]) {
  const base = stories.find((s) => !!s.recap.history === history && !s.recap.locations);
  stories.push({ name: 'Archive ' + base.name, recap: { ...base.recap, archive: true } });
}
// Include ties, strong increases and declines, a large total, and a tiny
// first year. Sweep all non-transition frames of the running-distance chart.
for (const n of [2, 3]) {
  const baseline = stories.find((x) => x.recap.history?.annual.length === n);
  for (const values of [
    [1, 1, 1],
    [1, 0.1, 0.25],
    [0.05, 1, 0.2],
    [0.72, 0.8, 1],
    [1, 0.95, 0.93],
  ]) {
    const recap = structuredClone(baseline.recap);
    recap.history.annual.forEach((r, j) => (r.run_km = values[j] * 12345.6));
    stories.push({ name: 'Chart ' + n + ' years ' + values.join('/'), recap, only: 'mileage' });
  }
}
const cityExample = stories.find((x) => x.recap.locations?.places.length === 10);
for (const codes of [
  ['GB', 'US'],
  ['AE', 'GB', 'US', 'ZA', 'BA', 'CF', 'TT', 'NZ', 'PG', 'SS'],
]) {
  const recap = structuredClone(cityExample.recap);
  recap.locations.places.forEach((place, i) => (place.country = codes[i % codes.length]));
  stories.push({ name: codes.length + ' countries', recap, only: 'nextPage' });
}
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(
    ({ stories, fonts }) => {
      const faces = new Map(
        fonts.map(([n, b]) => [n, tools.parse(Uint8Array.from(atob(b), (ch) => ch.charCodeAt(0)).buffer)]),
      );
      const w = 432,
        h = 768;
      const ctx = () => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
      const c = ctx(),
        mask = ctx();
      c.scale(w / 1080, h / 1920);
      const failures = new Map();
      let chapter,
        story,
        frame,
        samples = 0,
        labels = 0,
        expected;
      const issue = (msg, size) => {
        const key = chapter + ' ' + msg;
        if ((failures.get(key)?.size ?? -1) < size) failures.set(key, { key, story, frame, size });
      };
      window.record = (ctx, word, text) => {
        if (ctx.globalAlpha < 0.93) return;
        const m = ctx.getTransform();
        const points = [-1, 1].flatMap((a) =>
          [-1, 1].map((b) =>
            m.transformPoint({ x: word.x + (a * word.w) / 2, y: word.y + (b * word.h) / 2 }),
          ),
        );
        const low = (k) => Math.floor(Math.min(...points.map((p) => p[k])));
        const high = (k) => Math.ceil(Math.max(...points.map((p) => p[k])));
        const left = low('x'),
          top = low('y'),
          width = high('x') - left,
          height = high('y') - top;
        if (left < 0 || top < 0 || left + width > w || top + height > h)
          issue('outside canvas ' + text, width);
        if (chapter === 'nextPage' && top > 0.8 * h && height < (24 * h) / 1920)
          issue('country list too small ' + text, height);
        if (!width || !height) return;
        mask.resetTransform();
        mask.clearRect(left, top, width, height);
        mask.setTransform(m);
        mask.fill(word.path);
        const pixels = mask.getImageData(left, top, width, height).data;
        const orig = ctx.getImageData(left, top, width, height).data;
        expected.push({ text, pixels, orig, left, top, width });
        labels++;
      };
      // Sample the moving text and settled layout, excluding intentional chapter wipes.
      for (const example of stories) {
        story = example.name;
        const film = tools.createFilm({
          c,
          Path2D,
          faces,
          ...example.recap,
          compact: true,
          adaptive: true,
        });
        if (film.cards.length !== film.scenes.length) throw Error('Missing gallery cards');
        film.scenes.forEach((fn, j) => {
          const card = film.cards[j];
          if (!card.title || card.frame !== j * 120 + 68)
            throw Error('Invalid gallery card for ' + fn.name);
          chapter = fn.name;
          if (example.only && chapter !== example.only) return;
          const sampleFrames =
            chapter === 'mileage'
              ? Array.from({ length: 101 }, (_, i) => 10 + i)
              : [11, 15, 19, 23, 28, 33, 40, 48, 56, 68, 75, 86, 99, 109];
          for (frame of sampleFrames) {
            expected = [];
            film.draw(j * 120 + frame);
            samples++;
            const end = c.getImageData(0, 0, w, h).data;
            for (const { text, pixels, orig, left, top, width } of expected) {
              if (example.recap.archive && /GARMIN/i.test(text)) throw Error('Incorrect archive attribution');
              let n = 0,
                lost = 0;
              for (let p = 0; p < pixels.length; p += 4) {
                if (pixels[p + 3] < 230) continue;
                n++;
                const pos = 4 * ((top + Math.floor(p / 4 / width)) * w + left + ((p / 4) % width));
                if (
                  Math.abs(end[pos] - orig[p]) +
                    Math.abs(end[pos + 1] - orig[p + 1]) +
                    Math.abs(end[pos + 2] - orig[p + 2]) >
                  32
                )
                  lost++;
              }
              if (lost >= 3 && lost > n * 0.002)
                issue('covered ' + text, Math.round((1000 * lost) / n) / 10);
            }
          }
        });
      }
      return { samples, labels, failures: [...failures.values()] };
    },
    { stories, fonts },
  );
  console.log(result.samples + ' frames, ' + result.labels + ' visible text runs');
  assert(result.labels > 1000);
  if (result.failures.length) console.table(result.failures.slice(0, 45));
  assert.equal(result.failures.length, 0, 'Text overlapped or clipped');
} finally {
  await browser.close();
}
