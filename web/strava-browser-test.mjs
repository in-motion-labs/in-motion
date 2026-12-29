// Synthetic files only. Run against a local or hosted In Motion site.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BufferSource, Input, MP4 } from 'mediabunny';
import { chromium, webkit } from 'playwright-core';

const url = new URL('/strava', process.env.SITE_URL || 'http://127.0.0.1:8787/');
const csv = [
  'Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Moving Time,Distance,Elevation Gain',
  '77,"Jan 8, 2026, 9:00:00 AM",PRIVATE TITLE,Yoga,1800,0,0,0,0',
  '76,"Jan 7, 2026, 8:00:00 AM",PRIVATE TITLE,Swim,960,0.50,900,500,0',
  '75,"Jan 6, 2026, 7:00:00 AM",PRIVATE TITLE,Swim,1920,1.00,1800,1000,0',
  '75,"Jan 6, 2026, 7:00:00 AM",PRIVATE TITLE,Swim,1920,1.00,1800,1000,0',
  '74,"Jan 5, 2026, 8:00:00 AM",PRIVATE TITLE,Ride,1300,6.00,1200,6000,50',
  '73,"Dec 31, 2025, 8:00:00 PM",PRIVATE TITLE,Run,2200,5.00,2100,5000,18',
  '72,"Jan 6, 2025, 7:00:00 AM",PRIVATE TITLE,Weight Training,1500,0,0,0,0',
].join('\r\n');
const browser = process.env.ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
    serviceWorkers: 'block',
  });
  const issues = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => issues.push(e.message)));
  await ctx.route('**/*', (route) => {
    const request = route.request();
    const target = new URL(request.url());
    const handoff = target.pathname === '/strava' && target.search === '?import=garmin';
    if (
      target.origin !== url.origin ||
      target.pathname.startsWith('/api/') ||
      (target.search && !handoff) ||
      !['GET', 'HEAD'].includes(request.method())
    ) {
      issues.push('Unexpected request ' + request.method() + ' ' + target.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(18000);
  const el = (s) => page.locator(s);
  const click = (s) => el(s).click();
  const checkWidth = async () =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const upload = async (text, name = 'activities.csv') => {
    await el('#choose:enabled').waitFor();
    await el('#file').setInputFiles({
      name,
      mimeType: name.endsWith('.zip') ? 'application/zip' : 'text/csv',
      buffer: Buffer.from(text),
    });
  };
  const galleryTitles = () => el('#cardGrid .enlarge span').allTextContents();
  const download = async (selector) => {
    const result = page.waitForEvent('download');
    await click(selector);
    const file = await result;
    return readFile(await file.path());
  };
  const yoga = el('#reviewList label').filter({ hasText: 'Yoga' }).locator('input[type=checkbox]');

  // Neither a recap fragment nor the Garmin bookmarklet should activate on this route.
  await page.addInitScript(() => {
    window.sent = [];
    window.opener = { closed: false, postMessage: (message) => window.sent.push(message) };
  });
  await page.goto(url.href + '?import=garmin');
  await el('#choose:enabled').waitFor();
  assert.deepEqual(await page.evaluate(() => window.sent), []);
  assert.ok(await el('#notice').isHidden());
  await upload('Activity Type,Date,Time,Distance\nRunning,2026-01-02,00:25:00,5');
  await el('#notice').waitFor();
  assert.ok(await el('#review').isHidden());
  await page.goto(url.href + '#s.' + 'a'.repeat(43));
  await el('#choose:enabled').waitFor();
  assert.ok(await el('#notice').isHidden());
  await checkWidth();
  await click('#getExport');
  await el('#exportDialog').waitFor();
  assert.match(await el('#exportDialog').innerText(), /activities\.csv/i);
  await click('#exportDialog .close');
  await click('header [data-dialog="helpDialog"]');
  await click('#showExport');
  await el('#exportDialog').waitFor();
  assert.ok(await el('#helpDialog').isHidden());
  await click('#exportDialog .close');
  await click('#demo');
  await el('#studio').waitFor();
  assert.equal(await el('#share, #shareDialog').count(), 0);
  await click('#back');
  await el('#home').waitFor();
  await upload(csv, 'archive.zip');
  await el('#notice').waitFor();
  assert.ok(await el('#review').isHidden());

  await upload(csv);
  await el('#review').waitFor();
  await checkWidth();
  assert.equal(await el('#reviewList input[type=checkbox]').count(), 6);
  assert.doesNotMatch(await el('#reviewList').innerText(), /PRIVATE TITLE/);
  await el('#zone').selectOption('UTC');
  await yoga.uncheck();
  await el('#zone').selectOption('Asia/Kolkata');
  await el('#review:not([inert])').waitFor();
  assert.equal(await yoga.isChecked(), false);
  await el('#reviewDate').fill('2026-01-01');
  assert.equal(await el('#reviewList label').count(), 1);
  assert.match(await el('#reviewList').innerText(), /01:30/);
  await click('#clearFilters');
  await click('#createRecap');
  await el('#studio').waitFor();
  assert.equal(await el('#year').inputValue(), '2026');
  assert.equal(await el('#period').inputValue(), '1');
  const leaders = ['Swimming2', 'Running1', 'Cycling1'];
  assert.deepEqual(await el('#leaders li').allTextContents(), leaders);
  assert.match(await el('#stats').innerText(), /1,500 m/);
  assert.ok(await el('#find').isHidden());
  await checkWidth();

  await page.setViewportSize({ width: 1280, height: 850 });
  await el('#year').selectOption('2025');
  assert.deepEqual(await el('#leaders li').allTextContents(), ['Strength training1']);
  assert.match(await el('#stats').innerText(), /25 min/);
  await el('#year').selectOption('2026');
  assert.deepEqual(await el('#leaders li').allTextContents(), leaders);
  await checkWidth();
  await click('#editSports');
  assert.deepEqual(await galleryTitles(), ['Swimming', 'Running', 'Cycling']);
  await click('#allCards');
  await page.getByRole('button', { name: 'Select Swimming', exact: true }).click();
  await click('#applySports');
  assert.deepEqual(await el('#leaders li').allTextContents(), ['Swimming2']);
  await click('#openGallery');
  const titles = await galleryTitles();
  for (const name of ['Swimming', 'Running', 'Cycling']) assert.ok(titles.includes(name));
  assert.ok(!titles.includes('Yoga'));
  await page.getByRole('button', { name: 'Select Swimming', exact: true }).click();
  const png = await download('#saveCards');
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1920]);
  await click('#gallery .close');
  if (process.env.TEST_VIDEO === '1') {
    if (await el('#music').isVisible()) await el('#music').uncheck();
    await click('#download');
    await el('#save').waitFor({ timeout: 150000 });
    const input = new Input({ source: new BufferSource(await download('#save')), formats: [MP4] });
    try {
      const track = await input.getPrimaryVideoTrack();
      assert.equal(track.codec, 'avc');
      assert.deepEqual([await track.getDisplayWidth(), await track.getDisplayHeight()], [1080, 1920]);
      assert.ok(!(await input.getPrimaryAudioTrack()));
      assert.ok(
        Math.abs((await input.computeDuration()) - Number(await el('#seek').getAttribute('max'))) < 0.05,
      );
    } finally {
      input.dispose();
    }
    console.log('Verified silent 1080 × 1920 H.264 MP4.');
  }
  await click('#reviewAgain');
  await el('#review').waitFor();
  assert.equal(await yoga.isChecked(), false);
  await checkWidth();
  await click('#clearReview');
  await el('#home').waitFor();
  assert.equal(await el('#reviewList input').count(), 0);
  assert.equal(await el('#save').getAttribute('href'), null);
  await upload(csv);
  await el('#review').waitFor();
  assert.ok(await yoga.isChecked());
  await click('#clearReview');
  await upload('Activity ID,Activity Date,Activity Type,Elapsed Time,Distance\n81,2026-01-06,Swim,1800,1500');
  await el('#swimUnit').waitFor();
  assert.ok(await el('#createRecap').isDisabled());
  await el('#swimUnit').selectOption('m');
  await click('#createRecap');
  await el('#studio').waitFor();
  assert.match(await el('#stats').innerText(), /1,500 m/);
  await click('#back');
  const header = 'Activity ID,Activity Date,Activity Type,Elapsed Time,Distance';
  const many = Array.from({ length: 67 }, (_, i) => [i + 1, '2026-02-01', i === 1 ? 'Swim' : 'Run', 1800, 5]);
  await upload([header, ...many].join('\n'));
  await el('#review').waitFor();
  await el('#archiveUnit').selectOption('mi');
  await click('#nextPage');
  assert.equal(await el('#pageCount').innerText(), '2 / 3');
  await el('#reviewSport').selectOption('Swimming');
  await click('#toggleMatches');
  await click('#clearFilters');
  assert.equal(await el('#selectedTotal').innerText(), '66 of 67 selected');
  await click('#createRecap');
  await el('#studio').waitFor();
  assert.match(await el('#stats').innerText(), /531\.1 km/);
  assert.deepEqual(await el('#leaders li').allTextContents(), ['Running66']);
  assert.doesNotMatch(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    /PRIVATE|2026-01-06/,
  );
  assert.deepEqual(issues, []);
  console.log(
    'Strava passed file checks, date conversion, privacy, year and sport changes, gallery and PNG.',
  );
} finally {
  await browser.close();
}
