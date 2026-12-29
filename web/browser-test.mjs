// End-to-end smoke test. Use only synthetic records, even against the deployed URL.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BufferSource, Input, MP4 } from 'mediabunny';
import { chromium } from 'playwright-core';
import { encode, pack, sample, summarize } from './data.mjs';
const url = new URL('/garmin', process.env.SITE_URL || 'http://127.0.0.1:8787/');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const issues = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  ctx.on('page', (p) => p.on('pageerror', (e) => issues.push(e.message)));
  await ctx.route('**/*', (route) => {
    const request = route.request();
    if (
      !request.url().startsWith(url.origin + '/') ||
      !['GET', 'HEAD'].includes(request.method()) ||
      new URL(request.url()).search
    ) {
      issues.push('Unexpected network request');
      return route.abort();
    }
    return route.continue();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(16000);
  let documents = 0;
  p.on('request', (r) => {
    if (r.resourceType() === 'document') documents++;
  });
  await p.goto(url.href);
  const el = (q) => p.locator(q);
  assert.equal(
    await p.getByRole('link', { name: 'Source on GitHub' }).getAttribute('href'),
    'https://github.com/in-motion-labs/in-motion#garmin-connect',
  );
  const checkWidth = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await checkWidth();
  await el('#demo').click();
  await el('#studio').waitFor();
  const withMusic = await el('#music').isVisible();
  if (process.env.EXPECT_MUSIC != null) assert.equal(withMusic, process.env.EXPECT_MUSIC === '1');
  assert.equal(await el('#music').isChecked(), withMusic);
  await el('#toggle').click();
  await el('#back').click();
  await el('#home').waitFor();
  await el('#choose:enabled').waitFor();
  const choose = p.waitForEvent('filechooser');
  await el('#choose').click();
  await (
    await choose
  ).setFiles({ name: 'invalid.csv', mimeType: 'text/csv', buffer: Buffer.from('x,y\n1,2') });
  await el('#notice').waitFor();
  const header = 'Activity Type,Date,Time,Distance,Avg HR,Title\n';
  const upload = async (s) => {
    await el('#choose:enabled').waitFor();
    await el('#file').setInputFiles({
      name: 'Activities.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(header + s),
    });
    await el('#studio').waitFor();
  };
  const records = sample().map((r) =>
    [
      r.kind === 'r' ? 'Running' : 'Strength Training',
      r.day + ' 07:00:00',
      new Date(r.seconds * 1000).toISOString().slice(11, 19),
      r.km,
      156,
      'Berlin Running',
    ].join(','),
  );
  const csv = [
    ...records,
    ...records.map((r) => r.replace('2026-', '2025-')),
    ...records.map((r) => r.replace('2026-', '2024-')),
  ].join('\n');
  await upload(csv);
  assert.equal(await el('#year').inputValue(), '2026');
  assert.equal(await el('#period').inputValue(), '1');
  await checkWidth();
  await el('#custom summary').click();
  await el('#period').selectOption('3');
  assert.match(await el('#headline').textContent(), /2024–2026/);
  await el('#period').selectOption('2');
  await el('#period').selectOption('1');
  await el('#find').click();
  await el('#places input').first().check();
  await el('#custom summary').click();
  await el('#share').click();
  await el('#url').waitFor();
  const target = await el('#url').inputValue();
  assert(target.startsWith(url.href + '#v2.'));
  const viewer = await ctx.newPage();
  await viewer.goto(target);
  await viewer.locator('#studio').waitFor();
  assert.equal(await viewer.locator('#stats').textContent(), await el('#stats').textContent());
  assert.ok(await viewer.locator('#options').isHidden());
  await viewer.locator('#back').click();
  await viewer.locator('#home').waitFor();
  assert.equal(viewer.url(), url.href);
  assert.equal(await viewer.locator('#stats').textContent(), '');
  await viewer.close();
  // Bookmarks from before the source picker used the root for every version.
  // The hash must survive on the client, with the same recap behind it.
  async function legacyViewer(hash) {
    const legacy = await ctx.newPage();
    await legacy.goto(url.origin + '/' + hash, { waitUntil: 'commit' });
    await legacy.locator('#studio').waitFor();
    assert.equal(legacy.url(), url.href + hash);
    assert.ok(await legacy.locator('#options').isHidden());
    const stats = await legacy.locator('#stats').textContent();
    await legacy.close();
    return stats;
  }
  const original = summarize(sample(), '2026-12-31', 1, 'km');
  original.d.profile = null;
  const v1 = await encode(pack(original, false));
  assert.match(v1, /^#v1\./);
  assert.match(await legacyViewer(v1), /142\s*workouts/);
  assert.equal(await legacyViewer(new URL(target).hash), await el('#stats').textContent());
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 1280, height: 850 });
  await checkWidth();
  await el('#openGallery').click();
  await el('.pickCard').first().click();
  const snap = p.waitForEvent('download');
  await el('#saveCards').click();
  assert.match((await snap).suggestedFilename(), /\.png$/);
  await el('#gallery .close').click();
  // Hold the lazy video module so a slow network cannot mask a cancellation bug.
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const modulePattern = '**/video-*.js';
  await p.route(
    modulePattern,
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    const pending = p.waitForRequest(modulePattern);
    await el('#download').click();
    await pending;
    await el('#cancel').click();
    await el('#rendering').waitFor({ state: 'hidden', timeout: 1500 });
    assert.ok(await el('#download').isEnabled());
    await el('#download').click();
    await el('#back').click();
    await el('#choose:enabled').waitFor({ timeout: 1500 });
    assert.equal(await el('#url').inputValue(), '');
    assert.equal(await el('#places').textContent(), '');
    assert.equal(await el('#stats').textContent(), '');
    assert.equal(await el('#year option').count(), 0);
    assert.equal(documents, 1);
  } finally {
    release();
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await upload(
    [
      'Yoga,2025-05-02,00:30:00,0,122,Private',
      'Pool Swimming,2026-01-02,00:32:00,1500,120,Private',
      'Open Water Swimming,2026-02-15,00:40:00,2.0,119,Private',
      'Road Cycling,2026-02-19,01:00:00,20,117,Private',
      'Hiking,2026-03-01,00:31:00,3,111,Private',
    ].join('\n'),
  );
  await checkWidth();
  assert.match(await el('#stats').textContent(), /3,500 m/);
  assert.deepEqual(await el('#leaders li').allTextContents(), ['Swimming2', 'Cycling1', 'Hiking1']);
  await el('#pool').selectOption('yd');
  assert.match(await el('#poolInfo').textContent(), /1,372 m/);
  assert.match(await el('#openInfo').textContent(), /2,000 m/);
  assert.match(await el('#stats').textContent(), /3,372 m/);
  await el('#openWater').selectOption('mi');
  assert.match(await el('#stats').textContent(), /4,590 m/);
  await el('#custom summary').click();
  await el('#period').selectOption('2');
  assert.match(await el('#headline').textContent(), /2025–2026/);
  await el('#period').selectOption('1');
  await el('#custom summary').click();
  await el('#share').click();
  await el('#url').waitFor();
  const swimLink = await el('#url').inputValue();
  assert.ok(swimLink.startsWith(url.href + '#v3.'));
  assert.equal(await legacyViewer(new URL(swimLink).hash), await el('#stats').textContent());
  const friend = await ctx.newPage();
  await friend.goto(swimLink);
  await friend.locator('#studio').waitFor();
  assert.equal(await friend.locator('#leaders').textContent(), await el('#leaders').textContent());
  assert.equal(await friend.locator('#stats').textContent(), await el('#stats').textContent());
  assert.ok(await friend.locator('#swims').isHidden());
  await friend.close();
  await p.keyboard.press('Escape');
  if (process.env.TEST_VIDEO === '1') {
    await el('#download').click();
    await el('#save').waitFor({ timeout: 120000 });
    const result = await el('#save').evaluate(async (a) => {
      const v = document.createElement('video');
      v.src = a.href;
      await new Promise((r, e) => {
        v.onloadeddata = r;
        v.onerror = e;
      });
      return [v.videoWidth, v.videoHeight, Math.round(v.duration)];
    });
    const duration = Number(await el('#seek').getAttribute('max'));
    assert(duration > 0 && duration <= 40);
    assert.deepEqual(result, [1080, 1920, duration]);
    const download = p.waitForEvent('download');
    await el('#save').click();
    const bytes = await readFile(await (await download).path());
    const input = new Input({ source: new BufferSource(bytes), formats: [MP4] });
    try {
      assert.equal((await input.getPrimaryVideoTrack()).codec, 'avc');
      assert.equal((await input.getPrimaryAudioTrack())?.codec, withMusic ? 'aac' : undefined);
    } finally {
      input.dispose();
    }
    console.log('Verified H.264 playback at 1080 × 1920 ' + (withMusic ? 'with audio.' : 'without audio.'));
  }
  await el('#back').click();
  await el('#home').waitFor();
  await el('#choose:enabled').waitFor();
  assert.equal(documents, 1);
  assert.equal(await el('#save').getAttribute('href'), null);
  assert.equal(await el('#url').inputValue(), '');
  await upload('Strength Training,2023-01-02 01:00:00,00:15:00,0,101,Lift');
  assert.equal(await el('#year').inputValue(), '2023');
  await el('#toggle').click();
  assert.ok(await el('#swims').isHidden());
  assert.match(await el('#stats').textContent(), /15 min/);
  assert.deepEqual(issues, []);
  console.log(
    'Verified preview, import, annual defaults, comparisons, places, shared link, image, cancel, mixed-sport swimming, units, strength-only and network checks.',
  );
} finally {
  await browser.close();
}
