// End-to-end test with a synthetic recap and a real local Worker by default.
// Setting SITE_URL to a deployed instance creates one expiring synthetic link.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { files } from '../review/examples.mjs';
import { lifetime } from './short.mjs';

const home = new URL('/garmin', process.env.SITE_URL || 'http://127.0.0.1:8787/');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const log = [],
    errors = [];
  async function page() {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(35000);
    p.on('pageerror', (error) => errors.push(error.message));
    p.on('request', (r) => {
      const u = new URL(r.url());
      if (u.origin !== home.origin || u.search || u.hash) errors.push('unexpected request');
      if (r.method() !== 'GET' || u.pathname.startsWith('/api/')) log.push(r);
    });
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.copied = text;
          },
        },
      });
      Object.defineProperty(navigator, 'share', {
        value: async ({ url }) => {
          window.sent = url;
        },
      });
    });
    return p;
  }
  const p = await page();
  await p.goto(home.href);
  await p.waitForSelector('#choose:enabled');
  await p.setInputFiles('#file', {
    name: 'Activities.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(files.swim),
  });
  await p.click('#custom summary');
  await p.selectOption('#period', '3');
  for (const width of [320, 390, 801, 1360]) {
    await p.setViewportSize({ width, height: 844 });
    const controls = await p.locator('select:visible').evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el),
          box = el.getBoundingClientRect();
        return (
          style.appearance === 'none' &&
          style.backgroundImage !== 'none' &&
          parseFloat(style.paddingRight) >= 36 &&
          box.left >= 0 &&
          box.right <= innerWidth
        );
      }),
    );
    assert.equal(controls.length, 5);
    assert(controls.every(Boolean));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const stats = await p.innerText('#stats');
  await p.click('#share');
  await p.waitForSelector('#url');
  const full = await p.inputValue('#url');
  assert(full.startsWith(home.href + '#v3.'));
  assert.equal(log.length, 0, 'A full link should not write anything');
  const reply = p.waitForResponse((r) => r.request().method() === 'POST');
  await p.click('#shorten');
  const res = await reply;
  assert.equal(res.status(), 201);
  assert(Math.abs(+res.headers()['x-recap-expires'] - Date.now() - lifetime) < 120000);
  await p.waitForFunction(() => document.querySelector('#linkType').innerText === 'Short link');
  const tiny = await p.inputValue('#url');
  const hash = new URL(tiny).hash;
  assert.match(hash, /^#s\.[\w-]{22}$/);
  assert(tiny.length < full.length);
  assert.equal(log.length, 1);
  const post = log[0];
  assert.match(new URL(post.url()).pathname, /^\/api\/recaps\/[\w-]{43}$/);
  assert.equal(post.headers()['content-type'], 'application/octet-stream');
  const body = post.postDataBuffer();
  assert.equal(body.length, new URL(full).hash.length + 28);
  assert(!post.url().includes(hash.slice(3)) && !body.includes(hash.slice(3)) && !body.includes('#v3.'));
  await p.click('#copy');
  assert.equal(await p.evaluate(() => window.copied), tiny);
  await p.click('#send');
  assert.equal(await p.evaluate(() => window.sent), tiny);
  await p.click('#shorten');
  assert.equal(await p.inputValue('#url'), full);
  await p.click('#shorten');
  assert.equal(await p.inputValue('#url'), tiny);
  await p.keyboard.press('Escape');
  await p.click('#share');
  await p.waitForSelector('#url');
  assert.equal(await p.inputValue('#url'), tiny);
  assert.equal(log.length, 1);

  const recipient = await page();
  await recipient.goto(tiny);
  await recipient.waitForSelector('#studio');
  assert.equal(await recipient.innerText('#stats'), stats);
  assert.equal(log.length, 2);
  assert.equal(log[1].url(), post.url());
  assert.equal(log[1].method(), 'GET');
  assert.match((await log[1].response()).headers()['cache-control'], /no-store/);
  await recipient.click('#share');
  await recipient.waitForSelector('#url');
  assert.equal(await recipient.inputValue('#url'), tiny);
  await recipient.close();

  // The old root link should read the very same record, without another write.
  const oldRecipient = await page();
  await oldRecipient.goto(home.origin + '/' + hash, { waitUntil: 'commit' });
  await oldRecipient.waitForSelector('#studio');
  assert.equal(oldRecipient.url(), tiny);
  assert.equal(await oldRecipient.innerText('#stats'), stats);
  assert.equal(log.length, 3);
  assert.equal(log[2].method(), 'GET');
  assert.equal(log[2].url(), post.url());
  await oldRecipient.close();

  await p.keyboard.press('Escape');
  await p.selectOption('#period', '1');
  await p.click('#share');
  await p.waitForSelector('#url');
  const changed = await p.inputValue('#url');
  assert(changed !== full && changed.startsWith(home.href + '#v3.'));
  // Simulate failures without spending extra storage or changing real records.
  for (const status of [429, 503]) {
    await p.route('**/api/recaps/*', (r) => r.fulfill({ status }), { times: 1 });
    await p.click('#shorten');
    await p.waitForSelector('#linkError');
    assert.equal(await p.inputValue('#url'), changed);
    await p.click('#copy');
    assert.equal(await p.evaluate(() => window.copied), changed);
  }
  const expired = await page();
  await expired.route('**/api/recaps/*', (r) => r.fulfill({ status: 404 }));
  await expired.goto(tiny);
  await expired.locator('#notice').filter({ hasText: 'expired' }).waitFor();
  await expired.waitForSelector('#choose:enabled');
  assert.deepEqual(errors, []);
  console.log(
    'Verified 5 pickers, opt-in sharing, copy, native handoff, reuse, separate recipient, expiry and fallback.',
  );
  console.log('Full URL', full.length, 'characters. Short URL', tiny.length, 'characters.');
} finally {
  await browser.close();
}
