// Public sample and synthetic inputs only, even when run against localhost.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { unzipSync } from 'fflate';
import { BufferSource, Input, MP4 } from 'mediabunny';
const url = new URL(process.env.SITE_URL || 'http://127.0.0.1:8790/');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'Start the local studio first');
const allowed = new Set(['/', ...(await readdir('dist')).map((f) => '/' + f)]);
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function run() {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  await ctx.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (
      r.resourceType() === 'media' ||
      /\.(m4a|mp3|wav|aac|ogg|opus)$/i.test(u.pathname) ||
      u.origin !== url.origin ||
      !allowed.has(u.pathname) ||
      u.search ||
      r.postData() ||
      !['GET', 'HEAD'].includes(r.method())
    ) {
      errors.push('Unexpected request to ' + u.origin + u.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(18000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 160));
  });
  const response = await p.goto(url.href);
  assert.equal(response.status(), 200);
  assert.match(response.headers()['content-security-policy'], /form-action 'none'/);
  const q = (s) => p.locator(s),
    text = (s) => q(s).textContent(),
    click = (s) => q(s).click();
  async function bounds() {
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Horizontal overflow',
    );
  }
  await q('#from:not(:empty)').waitFor();
  for (const width of [320, 390, 768, 900, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    await bounds();
  }
  assert.equal((await text('header .brand')).trim(), 'In Motion');
  const base = 'https://my.year-in-motion.workers.dev/';
  assert.deepEqual(await q('.switcher a').evaluateAll((links) => links.map((a) => a.href)), [
    base, base + 'garmin', base + 'strava',
  ]);
  assert.equal(
    await q('footer a[target="_blank"]').getAttribute('href'),
    'https://github.com/in-motion-labs/in-motion/tree/main/travel',
  );
  await click('.switcher summary');
  await q('.switcher nav').waitFor();
  await p.keyboard.press('Escape');
  assert(await q('.switcher nav').isHidden());
  await click('header [data-open="how"]');
  await click('#how [data-open="guide"]');
  assert(await q('#how').isHidden());
  await q('#guide[open]').waitFor();
  await p.keyboard.press('Escape');
  await click('.assistantLink');
  await q('#assistantPrompt').waitFor();
  assert.equal(await q('.agentLinks a').count(), 6);
  await click('header .plain');
  await q('#from:not(:empty)').waitFor();
  await click('#demo');
  await q('#studio').waitFor();
  assert.equal(await q('audio, #sound, #music').count(), 0);
  await p.waitForFunction(() => Number(document.querySelector('#scrub').value) > 0.1);
  await click('#toggle');
  assert.equal(await q('#list article').count(), 7);
  assert.match(await text('#meta'), /50,624 km/);
  await click('#full');
  assert(await q('#player.expanded').isVisible());
  await p.keyboard.press('Escape');
  await q('#year').selectOption('2025');
  assert.doesNotMatch(await text('#meta'), /50,624 km/);
  await q('#year').selectOption('2026');
  await q('#unit').selectOption('mi');
  assert.match(await text('#meta'), /mi/);
  await q('#unit').selectOption('km');
  await click('[data-key=air]');
  assert.doesNotMatch(await text('#meta'), /50,624 km/);
  await click('[data-key=air]');
  await click('#review');
  await q('#pairs input').first().uncheck();
  await q('#pairs button').last().click();
  await click('#apply');
  assert.equal(await q('#list .label').nth(1).textContent(), 'Kyoto → Osaka');
  await q('#places').uncheck();
  assert(!/London|Osaka/.test(await text('#list')));
  await click('#list article:nth-child(2) button:first-child');
  assert.equal(await q('#toggle').getAttribute('aria-label'), 'Pause');
  await click('#toggle');
  await q('#places').check();
  const download = async (selector) => {
    const promise = p.waitForEvent('download');
    await click(selector);
    const d = await promise;
    const buf = await readFile(await d.path());
    await d.delete();
    return buf;
  };
  const image = await download('#list article:first-child .save');
  assert.equal(image.readUInt32BE(16), 1080);
  assert.equal(image.readUInt32BE(20), 1920);
  await click('#zip');
  const cards = unzipSync(await download('#get'));
  assert.equal(Object.keys(cards).length, 7);
  await click('#cancel');
  await click('#download');
  await click('#cancel');
  await q('#saving').waitFor({ state: 'hidden' });
  for (const width of [320, 390, 700, 968, 1280]) {
    await p.setViewportSize({ width, height: 844 });
    await bounds();
  }
  await click('#back');
  const setFile = (raw) =>
    q('#file').setInputFiles({
      name: 'synthetic.json',
      mimeType: 'application/json',
      buffer: Buffer.from(raw),
    });
  await setFile('bad data');
  await p.getByText('This file could not be read', { exact: false }).waitFor();
  await setFile(
    JSON.stringify({
      semanticSegments: [
        {
          startTime: '2024-04-22T07:15:00Z',
          activity: {
            distanceMeters: 1234500,
            start: { latLng: '51.51°, -0.13°' },
            end: { latLng: '41.9°, 12.5°' },
            topCandidate: { type: 'FLYING' },
          },
        },
        {
          startTime: '2024-05-01T23:15:00Z',
          activity: { distanceMeters: 6000, topCandidate: { type: 'WALKING' } },
        },
      ],
    }),
  );
  await q('#studio').waitFor();
  assert.equal(await text('#meta'), '1,241 km · 2 activities · 2 days');
  assert.match(await text('#list'), /London → Rome/);
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.equal(await q('#format').inputValue(), 'full');
  await q('#format').selectOption('reel');
  assert.equal(await q('#scrub').getAttribute('max'), '42');
  await q('#format').selectOption('full');
  assert.equal(await q('#scrub').getAttribute('max'), '84');
  assert.equal(await q('#film').getAttribute('width'), '1280');
  await q('#scrub').evaluate((el) => {
    el.value = '73';
    el.dispatchEvent(new Event('input'));
  });
  assert.match(await text('#time'), /1:13/);
  for (const format of process.env.MP4 === '4k' ? ['4k'] : process.env.MP4 ? ['full', 'reel'] : []) {
    await q('#format').selectOption(format === 'reel' ? 'reel' : 'full');
    if (format === '4k') await q('#quality').selectOption('4k');
    await click('#download');
    await p.waitForFunction(
      () =>
        !document.querySelector('#get').hidden ||
        document.querySelector('#saveTitle').textContent.includes('unavailable'),
      null,
      { timeout: 600000 },
    );
    assert(await q('#get').isVisible(), await text('#status'));
    const data = await download('#get');
    const mp4 = new Input({ source: new BufferSource(data), formats: [MP4] });
    const v = await mp4.getPrimaryVideoTrack(),
      a = await mp4.getPrimaryAudioTrack();
    const duration = await mp4.computeDuration();
    assert(Math.abs(duration - (format === 'reel' ? 42 : 84)) < 0.04);
    assert.equal(v.displayWidth, format === '4k' ? 3840 : format === 'full' ? 1920 : 1080);
    assert.equal(v.displayHeight, format === '4k' ? 2160 : format === 'full' ? 1080 : 1920);
    assert.equal(a, null, 'The exported video must have no audio track');
    assert.equal(v.codec, 'avc');
    console.log('MP4 validated', duration, v.displayWidth, v.displayHeight, v.codec);
    mp4.dispose();
    await click('#cancel');
  }
  await click('#back');
  assert.equal(await q('#list article').count(), 0);
  assert(await q('#home .choose').evaluate((b) => b === document.activeElement));
  // The wordmark leaves Travel. Only the studio's back button resets it.
  const home = 'https://my.year-in-motion.workers.dev/';
  assert.equal(await q('header .brand').getAttribute('href'), home);
  await ctx.route(home, (route) => {
    assert.equal(route.request().headers().referer, undefined);
    return route.fulfill({ contentType: 'text/html', body: '<title>In Motion home</title>' });
  });
  await click('header .brand');
  await p.waitForURL(home);
  assert.equal(await p.title(), 'In Motion home');
  assert.deepEqual(errors, []);
  console.log('Browser checks passed for', url.origin);
}
try {
  await run();
} catch (e) {
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
