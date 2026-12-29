// Standalone browser check. Intercept every request, including new tabs, and mock
// clipboard and share actions. No server, build, accounts or personal data needed.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = 'https://travel.test';
const guide = origin + '/assistant';
const providers = {
  ChatGPT: 'https://chatgpt.com/',
  Claude: 'https://claude.ai/new',
  Grok: 'https://grok.com/',
  Gemini: 'https://gemini.google.com/app',
  Perplexity: 'https://www.perplexity.ai/',
  Copilot: 'https://copilot.microsoft.com/',
};
const files = new Map([
  ['/assistant', 'assistant.html'],
  ...['assistant.js', 'assistant.css', 'style.css', 'theme.js', 'theme.css', 'icon.svg'].map((file) => [
    '/' + file,
    file,
  ]),
  ['/sans.woff2', 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'],
  ['/italic.woff2', 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-italic.woff2'],
]);
const external = [],
  errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
async function open(javaScriptEnabled) {
  const page = await browser.newPage({ javaScriptEnabled, serviceWorkers: 'block' });
  page.setDefaultTimeout(4500);
  page.on('pageerror', (err) => errors.push(err.message));
  await page.context().route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== origin) {
      external.push([req.url(), req.method(), req.headers().referer, req.postData()]);
      return route.fulfill({ contentType: 'text/html', body: '<title>Local provider fixture</title>' });
    }
    const path = files.get(url.pathname);
    if (path && req.method() === 'GET') return route.fulfill({ path });
    errors.push('Unexpected request ' + req.url());
    return route.abort();
  });
  await page.addInitScript(() => {
    window.calls = [];
    Object.defineProperties(navigator, {
      clipboard: { value: { writeText: async (text) => window.calls.push(text) } },
      canShare: { value: () => !location.search.includes('unsupported') },
      share: { value: async (data) => window.calls.push(data), configurable: true },
    });
  });
  await page.goto(guide + '?via=private-test#private-test');
  return page;
}
try {
  const plain = await open(false);
  assert.equal(await plain.getAttribute('header .brand', 'href'), 'https://my.year-in-motion.workers.dev/');
  assert.equal(await plain.getAttribute('header .plain', 'href'), './');
  assert.equal(await plain.locator('a[href="./llms.txt"]').count(), 1);
  assert.match(await plain.innerText('article'), /Settings\.json or EncryptedBackups\.txt/);
  assert.equal(await plain.locator('a[href^="https://support.google.com/maps/"]').count(), 2);
  assert.deepEqual(await plain.locator('.agentLinks a').allTextContents(), Object.keys(providers));
  assert.deepEqual(
    await plain.locator('.agentLinks a').evaluateAll((links) => links.map((a) => a.href)),
    Object.values(providers),
  );
  assert.equal(await plain.locator('input[type=file]').count(), 0);
  assert.match(await plain.innerText('#assistantPrompt'), /Timeline JSON.*out of chat/);
  await plain.close();

  const page = await open(true);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 600, 768, 801, 1240]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow at ' + width,
    );
  }
  const message = await page.innerText('#assistantPrompt');
  assert.doesNotMatch(message, /private-test|[?#]/);
  assert.deepEqual(message.match(/https:\/\/\S+/g), [
    'https://github.com/in-motion-labs/in-motion/tree/main/travel',
  ]);
  await page.click('#copyPrompt');
  await page.click('#sharePrompt');
  assert.deepEqual(await page.evaluate(() => window.calls), [message, { text: message }]);
  assert.deepEqual(external, []);

  for (const [name, href] of Object.entries(providers)) {
    const draft = ['ChatGPT', 'Claude', 'Grok'].includes(name);
    const expected = new URL(href);
    if (name === 'ChatGPT') expected.searchParams.set('disable_auto_send', '1');
    if (draft) expected.searchParams.set('q', message);
    const link = page.getByRole('link', { name, exact: true });
    assert.equal(await link.locator('small').innerText(), draft ? 'Open draft' : 'Copy & open');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
    await tab.waitForLoadState();
    assert.equal(await tab.evaluate(() => window.opener), null);
    assert.deepEqual(external.at(-1), [expected.href, 'GET', undefined, null]);
    assert.equal(await page.getAttribute('#agentStatus a', 'href'), expected.href);
    await tab.close();
  }
  assert.deepEqual(await page.evaluate(() => window.calls.slice(2)), [message, message, message]);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('Denied');
    };
    Object.defineProperty(navigator, 'share', {
      value: async () => {
        throw new DOMException('Cancelled', 'AbortError');
      },
    });
    document.addEventListener('click', (e) => {
      if (!e.isTrusted && e.target.closest('#agentStatus a')) e.preventDefault();
    });
  });
  await page.click('#sharePrompt');
  assert.doesNotMatch(await page.innerText('#promptStatus'), /sent|shared|copied/i);
  await page.getByRole('link', { name: 'Gemini', exact: true }).click();
  assert.equal(await page.evaluate(() => getSelection().toString()), message);
  assert.match(await page.innerText('#agentStatus'), /manually.*Open Gemini/);
  await page.getByRole('link', { name: 'Claude', exact: true }).click();
  assert.equal(await page.getAttribute('#agentStatus a', 'href'), external[1][0]);
  assert.equal(external.length, 6);
  await page.goto(guide + '?unsupported');
  assert.equal(await page.isVisible('#sharePrompt'), false);
  assert.equal(await page.isVisible('#copyPrompt'), true);
  assert.deepEqual(errors, []);
  console.log('Travel assistant guide passed all local checks.');
} finally {
  await browser.close();
}
