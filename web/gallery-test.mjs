// Use synthetic activities only. The gallery must work without network access or a video encoder.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { files, csv } from '../review/examples.mjs';

const home = new URL('/garmin', process.env.SITE_URL || 'http://127.0.0.1:8787/');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    reducedMotion: 'reduce',
    hasTouch: true,
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(18000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.VideoEncoder = undefined;
  });
  const el = (selector) => p.locator(selector);
  const click = (selector) => el(selector).click();
  const count = () => el('.pickCard[aria-pressed=true]').count();
  const labels = () => el('.enlarge span').allTextContents();
  const png = (data) => {
    const bytes = Buffer.from(data);
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 1080);
    assert.equal(bytes.readUInt32BE(20), 1920);
    assert.ok(bytes.length > 10000);
    return bytes;
  };
  async function download(selector) {
    const result = p.waitForEvent('download');
    await click(selector);
    const d = await result;
    return [d.suggestedFilename(), await readFile(await d.path())];
  }
  async function upload(text) {
    await el('#choose:enabled').waitFor();
    await el('#file').setInputFiles({
      name: 'Activities.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(text),
    });
    await el('#studio').waitFor();
  }
  await p.goto(home.href);
  await click('#demo');
  await el('#studio').waitFor();
  await el('#seek').evaluate((e) => {
    e.value = '12';
    e.dispatchEvent(new Event('input'));
  });
  await ctx.setOffline(true);
  await click('#openGallery');
  assert.equal(await el('#toggle').getAttribute('aria-label'), 'Play');
  const titles = await labels();
  assert.equal(titles.length, 8);
  assert.equal(await count(), 0);
  assert.ok(await el('#saveCards').isDisabled());
  await click('#currentFrame');
  assert.ok(await el('#pickPreview').isHidden());
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector('#screen').toDataURL() === document.querySelector('#fullCard').toDataURL(),
    ),
  );
  const [currentName, current] = await download('#saveCard');
  assert.match(currentName, /Current frame\.png$/);
  png(current);
  await p.keyboard.press('Escape');
  assert.ok(await el('#gallery').isVisible());

  await el('.pickCard').nth(2).click();
  const [name, single] = await download('#saveCards');
  assert.match(name, /03 - Running\.png$/);
  png(single);
  assert.ok(!current.equals(single));
  await el('.enlarge').first().click();
  await p.keyboard.press('ArrowLeft');
  assert.equal(await el('#cardTitle').innerText(), titles.at(-1));
  await click('#nextCard');
  await click('#pickPreview');
  assert.equal(await count(), 2);
  const [coverName, cover] = await download('#saveCard');
  await p.keyboard.press('Escape');
  const [archive, bytes] = await download('#saveCards');
  assert.match(archive, /\.zip$/);
  const subset = unzipSync(bytes);
  assert.deepEqual(Object.keys(subset), [coverName, name]);
  assert.ok(single.equals(subset[name]));
  assert.ok(cover.equals(subset[coverName]));
  await click('#gallery .close');
  await click('#openGallery');
  assert.equal(await count(), 2);
  await click('#allCards');
  assert.equal(await count(), titles.length);
  const [, all] = await download('#saveCards');
  const images = Object.values(unzipSync(all)).map(png);
  assert.equal(images.length, titles.length);
  for (const [i, img] of images.entries()) assert.ok(images.slice(0, i).every((prev) => !img.equals(prev)));
  await click('#allCards');
  assert.equal(await count(), 0);

  for (const [width, height] of [
    [320, 568],
    [375, 700],
    [680, 860],
    [720, 360],
    [801, 700],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    assert.ok(
      await p.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        const dialog = document.querySelector('#gallery');
        const text = document.createRange();
        text.selectNodeContents(document.querySelector('#galleryTitle'));
        return (
          dialog.scrollWidth <= dialog.clientWidth &&
          text.getBoundingClientRect().right + 3 <= box('currentFrame').left &&
          box('saveCards').bottom <= innerHeight &&
          box('cardGrid').height > 140
        );
      }),
      'Gallery layout at ' + width,
    );
  }
  await el('.enlarge').first().tap();
  const touch = await ctx.newCDPSession(p);
  for (const [type, x] of [
    ['touchStart', 300],
    ['touchMove', 105],
    ['touchEnd', 0],
  ]) {
    await touch.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 310 }] : [] });
  }
  await el('#cardTitle').getByText(titles[1], { exact: true }).waitFor();
  await click('#pickPreview');
  const [, touchCard] = await download('#saveCard');
  assert.ok(touchCard.equals(images[1]));
  await click('#lightbox .close');
  await click('#gallery .close');
  await click('#back');
  assert.equal(await el('#miniCards canvas, .pickCard').count(), 0);
  await upload(files.annual);
  await click('#openGallery');
  assert.equal(await count(), 0);
  await el('.pickCard').first().click();
  await click('#gallery .close');
  await click('#custom summary');
  await el('#period').selectOption('3');
  await click('#openGallery');
  assert.equal(await count(), 0);
  assert.ok((await labels()).includes('Yearly distance'));
  await click('#gallery .close');
  await click('#back');
  await upload(csv(['Hiking']));
  await click('#openGallery');
  assert.ok((await labels()).includes('Hiking'));
  await click('#allCards');
  await p.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      HTMLCanvasElement.prototype.toBlob = original;
      cb(null);
    };
  });
  await click('#saveCards');
  assert.match(await el('#selection').innerText(), /failed/);
  assert.ok(await el('#saveCards').isEnabled());
  await click('#gallery .close');
  await ctx.setOffline(false);
  await click('#share');
  await el('#url').waitFor();
  const target = await el('#url').inputValue();
  await p.goto('about:blank');
  await p.goto(target);
  await click('#openGallery');
  assert.ok((await labels()).includes('Hiking'));
  await el('.pickCard').nth(2).click();
  const [hike, photo] = await download('#saveCards');
  assert.match(hike, /Hiking\.png$/);
  png(photo);
  assert.deepEqual(errors, []);
  console.log(
    'Gallery passed: exact frame, PNGs, ZIP contents, desktop, swipe, offline, reset, comparisons, error recovery and shared recap.',
  );
} finally {
  await browser.close();
}
