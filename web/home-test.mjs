// Test the deployed site or a local Worker with the public asset build.
// Follow the Travel link to a fixture. No tracker, account or export needed.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';

const site = new URL(process.env.SITE_URL || 'http://127.0.0.1:8787/');
const travel = 'https://travel.year-in-motion.workers.dev/';
const browser =
  process.env.ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  const errors = [],
    trips = [],
    assets = [];
  await context.route('**/*', (route) => {
    const r = route.request(),
      url = new URL(r.url());
    if (r.method() === 'GET' && url.origin === site.origin && !url.pathname.startsWith('/api/')) {
      assets.push(url.pathname);
      return route.continue();
    }
    if (r.isNavigationRequest() && url.href === travel && r.method() === 'GET') {
      trips.push([r.headers().referer, r.postData()]);
      return route.fulfill({ contentType: 'text/html', body: 'Travel' });
    }
    errors.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  const el = (s) => page.locator(s);
  const source = () => page.getByRole('link', { name: 'Source on GitHub', exact: true }).getAttribute('href');
  const repo = 'https://github.com/in-motion-labs/in-motion';
  await page.goto(site.href);
  assert.equal(await source(), repo);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await el('input[type=file]').count(), 0);
  assert.deepEqual(await el('.destination').evaluateAll((links) => links.map((l) => l.href.replace(/\.html$/, ''))), [
    site.origin + '/garmin',
    site.origin + '/strava',
    travel,
  ]);
  assert.equal(
    await el('.cover img').evaluateAll((images) => images.every((i) => i.complete && i.naturalWidth > 0)),
    true,
  );
  assert.ok(!assets.some((a) => /app\.js|video-|strava-worker|\.m4a|\.ttf/.test(a)));
  for (const width of [320, 390, 430, 760, 761, 800, 1024, 1280, 1540]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await page.evaluate(() => {
        const rects = [...document.querySelectorAll('.destination')].map((e) => e.getBoundingClientRect());
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          rects.every(
            (r, i) =>
              r.left >= 0 &&
              r.right <= innerWidth &&
              r.height >= 80 &&
              (!i || r.left >= rects[i - 1].right - 1 || r.top >= rects[i - 1].bottom - 1),
          ) &&
          [...document.querySelectorAll('.caption')].every((el) => el.scrollWidth <= el.clientWidth)
        );
      }),
      'Card layout at ' + width,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['how', 'privacy']) {
    await el('[data-dialog="' + id + '"]').click();
    await el('#' + id + '[open]').waitFor();
    await el('#' + id + ' .close').click();
  }
  await el('[data-recap=garmin]').click();
  assert.equal(await source(), repo + '#garmin-connect');
  await el('#choose:enabled').waitFor();
  await el('.switcher summary').click();
  await page.keyboard.press('Escape');
  assert.ok(await el('.switcher nav').isHidden());
  await el('.switcher summary').click();
  assert.equal(await el('.switcher a[href="' + travel + '"]').count(), 1);
  await el('.switcher a[href^="./strava"]').click();
  await el('#choose:enabled').waitFor();
  assert.equal(new URL(page.url()).pathname, '/strava');
  assert.equal(await source(), repo + '#strava');
  await el('.switcher summary').click();
  assert.equal(await el('.switcher a[href^="./garmin"]').count(), 1);
  assert.equal(await el('.switcher a[href="' + travel + '"]').count(), 1);
  await el('.switcher a[href="./"]').click();
  await el('[data-recap=travel]').click();
  await page.waitForURL(travel);
  assert.deepEqual(trips, [[undefined, null]]);
  for (const via of ['assistant', 'guide']) {
    await page.goto(site.href + '?via=' + via, { waitUntil: 'commit' });
    await page.waitForURL(site.origin + '/garmin?via=' + via);
    await el('#choose:enabled').waitFor();
  }
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(site.href);
  assert.equal(await plain.locator('.destination:visible').count(), 3);
  assert.deepEqual(errors, []);
  console.log(
    'Home passed layout, menu, help, privacy, both fitness links, Travel handoff, and legacy guides.',
  );
} finally {
  await browser.close();
}
