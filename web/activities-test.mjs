// End-to-end sport selection using only generated rows.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { decode } from './data.mjs';
import { readFile } from 'node:fs/promises';
import { BufferSource, Input, MP4 } from 'mediabunny';
const home = process.env.SITE_URL || 'http://127.0.0.1:8787/';
const csv =
  'Activity Type,Date,Time,Distance,Title,Total Ascent\n' +
  [
    'Running,2026-02-01,00:33:00,5,Berlin Running,30',
    'Running,2026-02-02,00:25:00,4,Berlin Running,5',
    'Running,2026-03-03,00:55:00,9,Private,90',
    'Strength Training,2026-01-01,00:50:00,0,Private,0',
    'Strength Training,2026-01-03,00:39:00,0,Private,0',
    'Hiking,2026-02-02,03:00:00,12,Private,800',
    'Pickleball,2026-03-05,00:30:00,0,Private,0',
    'Road Cycling,2026-04-01,01:00:00,25,Private,77',
    'Pool Swimming,2026-05-01,00:33:00,1500,Private,0',
    'Running,2025-02-02,00:25:00,4,Madrid Running,5',
  ].join('\n');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const el = (s) => page.locator(s);
  const click = (s) => el(s).click();
  const list = () => el('.enlarge span').allTextContents();
  const select = (name) => page.getByRole('button', { name: 'Select ' + name, exact: true }).click();
  const share = async () => {
    await click('#share');
    await el('#url').waitFor();
    const url = await el('#url').inputValue();
    await page.keyboard.press('Escape');
    return url;
  };
  await page.goto(home);
  await click('header [data-dialog=helpDialog]');
  assert.match(await el('#helpDialog').innerText(), /Video activities/);
  assert.ok(await el('#exportDialog').isHidden());
  await click('#showExport');
  assert.ok(await el('#helpDialog').isHidden());
  assert.match(await el('#exportDialog').innerText(), /Export CSV/);
  await page.keyboard.press('Escape');
  await click('.guide');
  assert.ok(await el('#exportDialog').isVisible());
  const activities = 'https://connect.garmin.com/app/activities';
  const action = el('#exportDialog .primary:visible');
  assert.equal(await action.getAttribute('id'), 'copyGarmin');
  assert.equal(await el('#exportDialog a[href*="connect.garmin.com"]:visible').count(), 0);
  assert.match(await el('#exportDialog').innerText(), /75% page zoom/);
  // Keep the user's clipboard untouched during both copy tests.
  await page.evaluate(() => {
    const clipboard = {
      async writeText(address) {
        window.copied = address;
      },
    };
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
  });
  await click('#copyGarmin');
  assert.equal(await page.evaluate(() => window.copied), activities);
  assert.match(await el('#garminCopyStatus').innerText(), /Copied/);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('Clipboard denied');
    };
  });
  await click('#copyGarmin');
  assert.match(await el('#garminCopyStatus').innerText(), /Press and hold/);
  assert.equal(await el('#manualAddress').innerText(), activities);
  assert.ok(await el('#manualAddress').isVisible());
  await page.keyboard.press('Escape');
  await click('.guide');
  assert.ok(await el('#manualAddress').isHidden());
  assert.match(await el('#garminCopyStatus').innerText(), /new tab/);
  await page.evaluate(() => delete navigator.clipboard);
  await page.setViewportSize({ width: 1280, height: 900 });
  assert.equal(await action.getAttribute('href'), activities);
  assert.ok(await el('#copyGarmin').isHidden());
  await page.setViewportSize({ width: 390, height: 844 });
  const guide = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  await guide.goto(new URL(await el('#exportDialog .supportLink').getAttribute('href'), home).href);
  const guideLink = guide.locator('article li a:visible');
  assert.equal(await guideLink.getAttribute('href'), activities);
  await guide.setViewportSize({ width: 390, height: 844 });
  assert.equal(await guideLink.count(), 0);
  assert.equal(await guide.locator('.garminAddress:visible').innerText(), activities);
  await guide.close();
  await page.keyboard.press('Escape');
  await el('#choose:enabled').waitFor();
  await el('#file').setInputFiles({
    name: 'Activities.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  const sports = ['Running', 'Strength training', 'Hiking', 'Cycling', 'Swimming', 'Pickleball'];
  await click('#editSports');
  assert.deepEqual(await list(), sports);
  assert.equal(await el('.pickCard[aria-pressed=true]').count(), 6);
  await click('#allCards');
  assert.ok(await el('#applySports').isDisabled());
  await select('Pickleball');
  await click('#gallery .close');
  await click('#editSports');
  assert.equal(await el('.pickCard[aria-pressed=true]').count(), 6);
  await click('#gallery .close');
  const all = await share();
  assert.deepEqual(
    (await decode(new URL(all).hash)).recap.d.sports.map((x) => x.name),
    sports,
  );
  await click('#custom summary');
  await click('#find');
  await el('#places input').first().check();
  await click('#custom summary');
  await click('#openGallery');
  await select('Swimming');
  await click('#videoMode');
  await click('#allCards');
  await select('Hiking');
  await click('#photoMode');
  assert.equal(await el('#selection').innerText(), '1 selected');
  await click('#videoMode');
  await click('#applySports');
  assert.match(await el('#stats').innerText(), /12.0 km/);
  assert.equal(await el('#leaders li').count(), 1);
  assert.ok(await el('#swims').isHidden());
  assert.equal(await el('#places input').count(), 0);
  const filtered = await share();
  assert.notEqual(filtered, all);
  const { recap } = await decode(new URL(filtered).hash);
  assert.equal(recap.d.count, 1);
  assert.equal(recap.d.profile.ascent, 800);
  assert.equal(recap.locations, null);
  assert.deepEqual(
    recap.d.sports.map((x) => x.name),
    ['Hiking'],
  );
  await click('#openGallery');
  for (const sport of sports) assert.ok((await list()).includes(sport));
  await select('Swimming');
  const file = page.waitForEvent('download');
  await click('#saveCards');
  assert.match((await file).suggestedFilename(), /Swimming.png$/);
  await click('#videoMode');
  await click('#allCards');
  await click('#applySports');
  assert.match(await el('#meta').innerText(), /9 activities/);
  await click('#custom summary');
  await el('#period').selectOption('2');
  await click('#editSports');
  assert.deepEqual(await list(), sports);
  await click('#allCards');
  await select('Hiking');
  await click('#applySports');
  assert.equal(await el('#period').inputValue(), '1');
  assert.match(await el('#notice').innerText(), /comparison/);
  await el('#unit').selectOption('mi');
  assert.match(await el('#stats').innerText(), /19.3 km/);
  assert.equal(await el('#leaders li').count(), 1);
  await page.goto('about:blank');
  await page.goto(filtered);
  await click('#openGallery');
  assert.ok(await el('#videoMode').isHidden());
  assert.ok((await list()).includes('Hiking'));
  assert.ok(!(await list()).includes('Swimming'));
  await page.goto('about:blank');
  await page.goto(all);
  await click('#openGallery');
  for (const name of sports) assert.ok((await list()).includes(name));
  await click('#gallery .close');
  assert.equal(await el('#seek').getAttribute('max'), '40');
  if (process.env.TEST_VIDEO === '1') {
    await click('#download');
    await el('#save').waitFor({ timeout: 150000 });
    const done = page.waitForEvent('download');
    await click('#save');
    const input = new Input({
      source: new BufferSource(await readFile(await (await done).path())),
      formats: [MP4],
    });
    try {
      assert.ok(Math.abs((await input.computeDuration()) - 40) < 0.05);
      assert.equal(
        (await input.getPrimaryAudioTrack())?.codec,
        (await el('#music').isChecked()) ? 'aac' : undefined,
      );
    } finally {
      input.dispose();
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    'Activity selection passed: default, cancel, downloads, filtering, units, comparison fallback, restore and shared playback.',
  );
} finally {
  await browser.close();
}
