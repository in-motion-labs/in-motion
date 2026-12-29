import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const strava = process.argv.includes('--strava');
const base = process.env.SITE_URL || 'http://127.0.0.1:8787/';
const home = new URL(strava ? '/strava' : '/garmin', base).href;
const providers = {
  ChatGPT: 'https://chatgpt.com/',
  Claude: 'https://claude.ai/new',
  Grok: 'https://grok.com/',
  Gemini: 'https://gemini.google.com/app',
  Perplexity: 'https://www.perplexity.ai/',
  Copilot: 'https://copilot.microsoft.com/',
};
const drafts = new Set(['ChatGPT', 'Claude', 'Grok']);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(home);
  const link = plain.getByRole('link', { name: 'Use with an assistant' });
  const guide = new URL(strava ? '/strava-assistant' : '/assistant', base);
  assert.equal(await link.evaluate((a) => a.href.replace(/\.html$/, '')), guide.href);
  await link.click();
  await plain.waitForURL(guide.href);
  assert.equal(await plain.locator('header .logo').evaluate((a) => a.href), new URL('/', base).href);
  assert.equal(await plain.locator('header .plain').evaluate((a) => a.href.replace(/\.html\?/, '?')), home + '?via=assistant');
  for (const href of await plain.locator('a[href*="via=assistant"]').evaluateAll((a) => a.map((l) => l.href))) {
    assert.equal(href.replace(/\.html\?/, '?'), home + '?via=assistant');
  }
  assert.match(await plain.innerText('article'), strava ? /Request download/ : /Export CSV/);
  assert.match(await plain.innerText('#assistantPrompt'), strava ? /activities\.csv/ : /All Activities/);
  if (strava) {
    assert.equal(guide.pathname, '/strava-assistant');
    assert.doesNotMatch(await plain.innerText('body'), /Garmin/i);
    assert.match(await plain.innerText('article'), /private workouts/);
    assert.match(await plain.innerText('#assistantPrompt'), /out of chat/);
    assert.equal(await plain.locator('meta[name="robots"]').getAttribute('content'), 'noindex');
  }
  assert.equal(await plain.locator('input[type="file"]').count(), 0);
  assert.deepEqual(await plain.locator('.agentLinks a').allTextContents(), Object.keys(providers));
  assert.deepEqual(
    await plain.locator('.agentLinks a').evaluateAll((links) => links.map((a) => a.href)),
    Object.values(providers),
  );
  const reference = plain.getByRole('link', { name: 'Plain-text guide for assistants' });
  assert.equal(await reference.count(), 1);
  await reference.click();
  assert.equal(new URL(plain.url()).pathname, strava ? '/strava-guide.txt' : '/llms.txt');
  if (strava) assert.match(await plain.innerText('body'), /activities\.csv/);
  assert.match(await plain.innerText('body'), /Play sample/);
  await plain.close();

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  const external = [];
  // Intercept the first request of each new tab as well as any unexpected third-party requests.
  await page.context().route('**/*', (route) => {
    const r = route.request();
    if (new URL(r.url()).origin === new URL(home).origin) return route.continue();
    external.push([r.url(), r.method(), r.headers().referer, r.postData()]);
    return route.fulfill({ contentType: 'text/html', body: '<title>Assistant fixture</title>' });
  });
  // Keep the OS clipboard and native share sheet untouched on local and live tests.
  await page.addInitScript(() => {
    window.calls = [];
    Object.defineProperties(navigator, {
      clipboard: { value: { writeText: async (text) => window.calls.push(text) } },
      canShare: { value: () => !location.search.includes('unsupported') },
      share: { value: async (data) => window.calls.push(data), configurable: true },
    });
  });
  const open = async (url) => {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
  };
  const view = async (width) => {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'width ' + width);
  };
  await open(home);
  await page.waitForSelector('#choose:enabled');
  for (const width of [320, 390, 801, 1280]) {
    await view(width);
  }
  requests.length = 0;
  await open(guide.href + '?via=private-test#s.private-test');
  for (const width of [320, 390, 768, 801, 1280]) {
    await view(width);
  }
  await page.click('#copyPrompt');
  const message = await page.innerText('#assistantPrompt');
  const canonical = await page.evaluate(() => document.querySelector('link[rel="canonical"]')?.href);
  assert.deepEqual(message.match(/https:\/\/\S+/g) || [], canonical ? [canonical] : []);
  assert.doesNotMatch(message, /private-test|[?#]/);
  await view(390);
  await page.click('#sharePrompt');
  assert.deepEqual(await page.evaluate(() => window.calls), [message, { text: message }]);
  assert.deepEqual(external, []);
  let copies = 0;
  for (const [i, [name, url]] of Object.entries(providers).entries()) {
    await view(i % 2 ? 390 : 1280);
    const link = page.getByRole('link', { name, exact: true });
    assert.equal(await link.getAttribute('href'), url);
    assert.equal(await link.locator('small').innerText(), drafts.has(name) ? 'Open draft' : 'Copy & open');
    const opened = page.context().waitForEvent('page', { timeout: 5000 });
    await link.click();
    const tab = await opened;
    await tab.waitForLoadState();
    assert.equal(await tab.evaluate(() => window.opener === null), true);
    const target = new URL(tab.url());
    assert.equal(target.origin + target.pathname, url);
    assert.equal(target.hash, '');
    assert.doesNotMatch(target.href, /private-test/);
    if (drafts.has(name)) {
      const expected = name === 'ChatGPT' ? { disable_auto_send: '1', q: message } : { q: message };
      assert.equal(target.searchParams.size, Object.keys(expected).length);
      assert.deepEqual(Object.fromEntries(target.searchParams), expected);
      assert.match(await page.innerText('#agentStatus'), /Copy message/);
    } else {
      assert.equal(target.search, '');
      assert.equal(await page.evaluate(() => window.calls.at(-1)), message);
      copies++;
    }
    await tab.close();
    assert.deepEqual(external[i], [target.href, 'GET', undefined, null]);
    assert.equal(await page.locator('#agentStatus a').getAttribute('href'), target.href);
    assert.equal(await page.evaluate(() => window.calls.length), 2 + copies);
  }
  // A blocked pop-up still leaves an ordinary link, with no second clipboard write.
  await page.evaluate(() => {
    document.addEventListener('click', (e) => {
      if (!e.isTrusted && e.target.closest('#agentStatus a')) e.preventDefault();
    });
  });
  await page.click('.agentLinks a:first-child');
  await page.getByRole('link', { name: 'Open ChatGPT' }).waitFor();
  assert.equal(external.length, Object.keys(providers).length);
  const fallback = page.context().waitForEvent('page', { timeout: 5000 });
  await page.click('#agentStatus a');
  await (await fallback).close();
  assert.deepEqual(external.at(-1), external[0]);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('denied');
    };
    Object.defineProperty(navigator, 'share', {
      value: async () => {
        throw new DOMException('cancelled', 'AbortError');
      },
    });
  });
  await page.click('#sharePrompt');
  assert.doesNotMatch(await page.innerText('#promptStatus'), /sent|shared|copied/i);
  await page.click('#copyPrompt');
  assert.equal(await page.evaluate(() => getSelection().toString()), message);
  assert.match(await page.innerText('#promptStatus'), /selected/);
  await page.getByRole('link', { name: 'Gemini', exact: true }).click();
  assert.match(await page.innerText('#agentStatus'), /manually.*Open Gemini/);
  assert.equal(await page.evaluate(() => getSelection().toString()), message);
  assert.equal(external.length, Object.keys(providers).length + 1);
  // Drafts still work with clipboard access denied.
  await page.getByRole('link', { name: 'Claude', exact: true }).click();
  assert.equal(await page.locator('#agentStatus a').getAttribute('href'), external[1][0]);
  assert.doesNotMatch(await page.innerText('#agentStatus'), /manually/);
  await open(guide.href + '?unsupported');
  assert.equal(await page.isVisible('#sharePrompt'), false);
  assert.equal(await page.isVisible('#copyPrompt'), true);
  assert.ok(!requests.some((path) => path.startsWith('/api/') || path.endsWith('/app.js')));
  await page.click('header .plain');
  await page.waitForSelector('#choose:enabled');
  assert.equal(new URL(page.url()).pathname, strava ? '/strava' : '/garmin');
  assert.equal(new URL(page.url()).search, '?via=assistant');
  assert.deepEqual(errors, []);
  console.log('Assistant guide passed. Static instructions, responsive views, draft links, copy, share, fallbacks and app links.');
} finally {
  await browser.close();
}
