// Check the preview's real audio output clock and signal without recording any music.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';

const home = new URL('/garmin', process.env.SITE_URL || 'http://127.0.0.1:8787/').href;
const engine = process.env.ENGINE === 'webkit' ? webkit : chromium;
const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.runs = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      const ctx = this.context;
      const run = { when, offset, duration, heard: 0, samples: 0 };
      window.runs.push(run);
      // Tap the source in parallel. Retain only timing and presence of a signal.
      const meter = this.connect(ctx.createAnalyser());
      const data = new Float32Array(meter.fftSize);
      const timer = setInterval(() => {
        meter.getFloatTimeDomainData(data);
        run.samples++;
        if (data.some((sample) => Math.abs(sample) > 0.001)) run.heard++;
      }, 50);
      this.addEventListener('ended', () => {
        clearInterval(timer);
        run.ended = true;
      });
      window.soundTime = () => offset + ctx.currentTime - when;
      return start.call(this, when, offset, duration);
    };
  });
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  let requests = 0;
  let fail = false;
  await p.route('**/*.m4a', async (route) => {
    requests++;
    await gate;
    if (fail) return route.fulfill({ status: 503, body: '' });
    return route.continue();
  });
  const el = (selector) => p.locator(selector);
  const toggle = () => el('#toggle').click();
  const position = async () => Number(await el('#seek').inputValue());
  const seek = (time) =>
    el('#seek').evaluate((slider, seconds) => {
      slider.value = seconds;
      slider.dispatchEvent(new Event('input'));
    }, time);
  const starts = () => p.evaluate(() => window.runs);
  const playing = async (n, offset) => {
    await p.waitForFunction((index) => window.runs[index]?.heard >= 3, n);
    const runs = await starts();
    assert.equal(runs.length, n + 1);
    assert.ok(Math.abs(runs[n].offset - offset) < 0.08, JSON.stringify(runs[n]));
    assert.ok(Math.abs(runs[n].duration + offset - 32) < 0.08);
    await p.waitForFunction(
      () => Math.abs(window.soundTime() - Number(document.getElementById('seek').value)) < 0.075,
    );
  };
  await p.goto(home);
  await el('#demo').click();
  await el('#studio').waitFor();
  const withMusic = await el('#music').isVisible();
  if (process.env.EXPECT_MUSIC != null) assert.equal(withMusic, process.env.EXPECT_MUSIC === '1');
  if (!withMusic) {
    release();
    await p.waitForFunction(() => document.getElementById('seek').valueAsNumber > 0.35);
    await toggle();
    assert.equal(requests, 0);
    assert.deepEqual(await starts(), []);
    console.log('Silent build played without loading a score.');
  } else {
    // Hold the entire response longer than the old correction threshold.
    await el('#time').filter({ hasText: 'Loading' }).waitFor();
    await p.waitForTimeout(550);
    assert.equal(await position(), 0);
    assert.equal(requests, 1);
    release();
    await playing(0, 0);
    // Simulate a frame stall while the audio device continues playing.
    await p.evaluate(() => {
      const until = performance.now() + 260;
      while (performance.now() < until) {}
    });
    await p.waitForFunction(() => document.getElementById('seek').valueAsNumber > 1.35);
    await playing(0, 0);
    await toggle();
    const paused = await position();
    await p.waitForTimeout(160);
    assert.equal(await position(), paused);
    const [first] = await starts();
    assert.ok(first.ended && first.heard >= first.samples * 0.8, JSON.stringify(first));
    await toggle();
    await playing(1, paused);
    await seek(17.42);
    await toggle();
    await playing(2, 17.42);
    await el('#music').uncheck();
    await p.waitForFunction(() => window.runs[2].ended);
    const silent = await position();
    await p.waitForFunction((t) => document.getElementById('seek').valueAsNumber > t + 0.15, silent);
    const from = await position();
    await el('#music').check();
    await p.waitForFunction(() => window.runs[3]?.heard > 1);
    assert.ok((await starts())[3].offset >= from - 0.01);
    await el('#openGallery').click();
    await p.waitForFunction(() => window.runs[3].ended);
    await el('#gallery .close').click();
    await seek(31.35);
    await toggle();
    await el('#toggle[aria-label="Play"]').waitFor();
    assert.equal(await position(), 32);
    await toggle();
    await playing(5, 0);
    assert.equal(requests, 1, 'Pause, scrub, music toggle and replay must reuse one decoded track.');
    await el('#back').click();

    // Failure should fall back once, with an explicit retry on the next play.
    fail = true;
    await el('#demo').click();
    await el('#notice').filter({ hasText: 'silently' }).waitFor();
    await p.waitForFunction(() => document.getElementById('seek').valueAsNumber > 0.25);
    await toggle();
    assert.equal(requests, 2);
    fail = false;
    const retryAt = await position();
    await toggle();
    await playing(6, retryAt);
    assert.ok(await el('#notice').isHidden());
    await el('#back').click();

    // A stale fetch must not start audio once the user leaves.
    let finish;
    const waiting = new Promise((resolve) => (finish = resolve));
    await p.route('**/*.m4a', async (route) => {
      await waiting;
      await route.continue().catch(() => {});
    });
    const requested = p.waitForRequest('**/*.m4a');
    await el('#demo').click();
    await requested;
    await el('#back').click();
    finish();
    await p.waitForTimeout(300);
    assert.equal((await starts()).length, 7);
    assert.ok(await el('#home').isVisible());
    console.log(
      engine.name(),
      'passed: delayed audio, signal, sync, pause, seek, music toggle, gallery, replay, retry and cancellation.',
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
