// Use the same built site as the application smoke tests. No private exports,
// clipboard permissions, OS preferences or changes outside this browser context.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';

const base = process.env.SITE_URL || 'http://127.0.0.1:8787/';
const browser =
  process.env.ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const key = 'inMotion.theme';
try {
  const context = await browser.newContext({ colorScheme: 'dark', reducedMotion: 'reduce' });
  context.setDefaultTimeout(7000);
  const errors = [];
  context.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  const page = await context.newPage();
  const expectMode = async (p, actual, preference) => {
    await p.locator('html[data-theme="' + actual + '"] #themeToggle').waitFor();
    assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme), actual);
    assert.equal(await p.locator('#themeOptions input:checked').inputValue(), preference);
    assert.equal(
      await p.locator('meta[name="theme-color"]').getAttribute('content'),
      actual === 'dark' ? '#161521' : '#faf9f5',
    );
  };
  const choose = async (p, preference) => {
    await p.click('#themeToggle');
    await p
      .locator('#themeOptions label')
      .filter({ has: p.locator('input[value="' + preference + '"]') })
      .click();
    await p.locator('#themeOptions').waitFor({ state: 'hidden' });
  };
  await page.goto(base);
  await expectMode(page, 'dark', 'system');
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), key), null);
  await page.emulateMedia({ colorScheme: 'light' });
  await expectMode(page, 'light', 'system');
  const other = await context.newPage();
  await other.goto(new URL('/strava', base).href);
  await expectMode(other, 'dark', 'system');
  await choose(page, 'light');
  await expectMode(other, 'light', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expectMode(page, 'light', 'light');
  await other.click('#themeToggle');
  await other.keyboard.press('ArrowDown');
  await other.keyboard.press('Escape');
  await expectMode(other, 'dark', 'dark');
  assert.ok(await other.locator('#themeOptions').isHidden());
  assert.ok(await other.locator('#themeToggle').evaluate((el) => document.activeElement === el));
  await expectMode(page, 'dark', 'dark');

  for (const path of ['/', '/garmin', '/strava', '/assistant', '/strava-assistant', '/garmin-csv-export']) {
    await page.goto(new URL(path, base).href);
    await expectMode(page, 'dark', 'dark');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 801, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.click('#themeToggle');
      const fits = await page.evaluate(() => {
        const popover = document.getElementById('themeOptions').getBoundingClientRect();
        const children = Array.from(document.querySelector('header').children, (e) =>
          e.getBoundingClientRect(),
        );
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          popover.left >= 0 &&
          popover.right <= innerWidth &&
          children.every(
            (el, i) => el.left >= (children[i - 1]?.right || 0) && el.right <= innerWidth && el.height <= 48,
          )
        );
      });
      assert.ok(fits, path + ' header at ' + width + 'px');
      await page.mouse.click(1, 1);
      assert.ok(await page.locator('#themeOptions').isHidden());
    }
  }
  await choose(page, 'system');
  await expectMode(other, 'dark', 'system');
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), key), null);
  await other.click('#demo');
  await other.locator('#studio').waitFor();
  await other.click('#screen');
  const pixels = () => other.locator('#screen').evaluate((canvas) => canvas.toDataURL());
  const before = await pixels();
  await choose(other, 'light');
  await expectMode(other, 'light', 'light');
  assert.ok(before === (await pixels()), 'Theme should preserve the paused frame');
  await other.click('#openGallery');
  await other.locator('#gallery').waitFor();
  await other.click('#gallery .close');
  await other.click('#back');

  const restricted = await context.newPage();
  await restricted.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    }),
  );
  await restricted.goto(new URL('/assistant', base).href);
  await expectMode(restricted, 'dark', 'system');
  await choose(restricted, 'light');
  await expectMode(restricted, 'light', 'light');
  assert.deepEqual(errors, []);
  console.log(
    'Appearance passed system and manual modes, persistence, cross-tab sync, blocked storage, header layout and artwork.',
  );
} finally {
  await browser.close();
}
