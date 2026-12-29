import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { scoreSections, scoreURL } from './soundtrack.mjs';
import { fitStory } from './timing.mjs';
import assert from 'node:assert/strict';
import { shorten, expand, lifetime } from './short.mjs';
import {
  readCSV,
  periods,
  defaultEnd,
  summarize,
  places,
  cityIndex,
  sample,
  pack,
  encode,
  decode,
  unpack,
} from './data.mjs';
const header = 'Activity Type,Date,Time,Distance,Avg HR,Title\n';
const activities =
  header +
  [
    'Running,2024-01-03 10:20:39,00:27:35.5,5.01,156,"Leeds - A, B"',
    'Running,2025-01-03 08:15:00,00:27:10,5.01,156,Leeds Running',
    'Running,2025-06-18 04:10:00,01:22:28,14.02,148,Private note',
    'Strength Training,2026-01-01 14:05:04,00:30:00,0,114,Strength',
    'Treadmill Running,2026-01-02 06:30:00,00:31:00,5,--,Indoor',
    'Running,2026-01-02 12:30:00,00:25:00,5.00,141,Run',
    'Running,2026-01-03 06:30:00,02:01:34,21.10,161,Leeds Running',
    'Running,2026-01-03 06:30:00,02:01:34,21.10,161,Leeds Running',
  ].join('\r\n');
const { rows, duplicates } = readCSV('\uFEFF' + activities);
test('Garmin English CSV handles BOM, fractional duration, quoted titles and duplicates', () => {
  assert.equal(rows.length, 7);
  assert.equal(duplicates, 1);
  assert.equal(rows[0].seconds, 1655.5);
  assert.equal(readCSV('Activity Type;Date;Time;Distance\nRunning;2026-01-01;15:34;4,33').rows[0].km, 4.33);
  assert.equal(readCSV(header + 'Hiking,2026-01-01,05:00:00,"1,001.11",120,x').rows[0].km, 1001.11);
});
test('matched cutoffs, outdoor 5K pace and calendar count each day once', () => {
  const { d, history } = summarize(rows, '2026-01-03', 3, 'km');
  assert.deepEqual(
    history.annual.map((x) => x.workouts),
    [1, 1, 4],
  );
  assert.equal(history.annual[2].half, 1);
  assert.equal(history.annual[2].five_pace, 300);
  assert.equal(d.distance, 31.1);
  assert.equal(d.days, 3);
  assert.equal(d.daily.length, 3);
  assert.deepEqual(d.calendar, [30, 56, 121.6]);
  assert.equal(periods(rows)[0].span, 3);
  assert.equal(defaultEnd(rows, 2026, new Date(2026, 0, 6)), '2026-01-05');
});
test('single-year, miles, and strength-only recaps', () => {
  const { d } = summarize(rows, '2026-01-02', 1, 'mi');
  assert.equal(d.distance, 16.09344);
  const lifts = rows.filter((x) => x.kind === 's');
  assert.equal(periods(lifts).length, 1);
  assert.equal(summarize(lifts, '2026-12-31', 1, 'km').d.top.length, 0);
});
test('privacy and portability of shared summaries', async () => {
  for (const span of [1, 2, 3]) {
    const recap = summarize(rows, '2026-01-03', span, 'km');
    const packed = pack(recap, false);
    assert.doesNotMatch(JSON.stringify(packed), /Leeds|Private|title|calendar|hasHR/);
    const link = await encode(packed);
    assert.ok(link.length < 1100);
    const shared = await decode(link);
    assert.equal(shared.music, false);
    assert.equal(shared.recap.d.days, 3);
    assert.equal(shared.recap.d.distance, 31.1);
    assert.deepEqual(pack(shared.recap, false), packed);
  }
});
test('places have to be explicitly included', async () => {
  const recap = summarize(rows, '2026-01-03', 3, 'km');
  const selected = places(rows, recap, cityIndex('GBLeeds'));
  assert.deepEqual(selected, [{ country: 'GB', name: 'Leeds', runs: 3 }]);
  recap.locations = { places: selected };
  assert.deepEqual((await decode(await encode(pack(recap, true)))).recap.locations.places, selected);
});
test('reject invalid and oversized input', async () => {
  for (const bad of [
    'x',
    header,
    header + 'Running,2026-02-30,00:15:00,5.00,129,Example',
    header + 'Running,2026-01-01,00:75:00,5.00,129,Example',
  ]) {
    assert.throws(() => readCSV(bad));
  }
  await assert.rejects(decode('#v1.' + 'a'.repeat(15000)));
  await assert.rejects(decode('#garbage'));
  assert.throws(() => unpack([]));
  const tampered = pack(summarize(sample(), '2026-12-31', 1, 'km'), false);
  tampered[12] = [['<script>', 'XX', 1]];
  assert.throws(() => unpack(tampered));
});

const fixture = (lines, unit = 'km', swims = {}, span = 1) =>
  summarize(
    readCSV(
      'Activity Type,Date,Time,Distance,Distance Unit,Total Reps,Total Sets,Total Ascent,Calories\n' +
        lines.map((row) => [...row, ...Array(9 - row.length).fill('')].join(',')).join('\n'),
    ).rows,
    '2026-12-31',
    span,
    unit,
    swims,
  );
const close = (v, expected) => assert(Math.abs(v - expected) < 1e-8, v + ' != ' + expected);
test('mixed swim units are normalized once in rankings, totals, pace, and links', async () => {
  const rows = [
    ['Pool Swimming', '2026-01-01', '30:00', '"1,500"'],
    ['Open Water Swimming', '2026-02-02', '40:00', '2.0'],
    ['Lap Swimming', '2026-02-03', '20:00', '1000 m'],
    ['Running', '2026-01-01', '30:00', '5'],
    ['Road Cycling', '2026-01-03', '01:10:00', '25'],
  ];
  const recap = fixture(rows),
    { d, swimInfo } = recap;
  assert.equal(d.profile.leaders[0].name, 'Swimming');
  close(d.km, 34.5);
  close(d.distance, 5);
  close(d.profile.pace, 1200);
  close(d.profile.leaders[0].km, 4.5);
  assert.deepEqual(d.profile.best, { day: '02 Feb', seconds: 2400, km: 2 });
  assert.deepEqual(d.profile.bins.slice(0, 2), [
    [1, 1.5],
    [2, 3],
  ]);
  assert.deepEqual([...swimInfo.pool.assumed], ['m']);
  assert.deepEqual([...swimInfo.open.assumed], ['km']);
  const corrected = fixture(rows, 'km', { pool: 'yd', open: 'mi' });
  close(corrected.swimInfo.pool.km, 1.3716 + 1);
  close(corrected.swimInfo.open.km, 3.218688);
  close(corrected.d.km, 30 + 1.3716 + 1 + 3.218688);
  const hash = await encode(pack(corrected, true));
  assert.match(hash, /^#v3\./);
  const decoded = await decode(hash);
  close(decoded.recap.d.profile.leaders[0].km, 5.590288);
  assert.equal(decoded.recap.swimInfo, undefined);
  assert.deepEqual(pack(decoded.recap, true), pack(corrected, true));
});
test('yards, units in columns and headers, and long swims', () => {
  const rows = [
    ['Pool Swim', '2026-04-01', '25:00', '1000'],
    ['Swimming', '2026-04-03', '01:30:00', '2', 'km'],
    ['Open Water Swim', '2026-04-04', '00:42:00', '1'],
    ['Cycling', '2026-04-04', '00:45:00', '10'],
  ];
  close(fixture(rows, 'mi').d.km, 0.9144 + 2 + 11 * 1.609344);
  close(fixture(rows, 'mi', { pool: 'm', open: 'm' }).d.km, 1 + 2 + 0.001 + 10 * 1.609344);
  close(fixture([['Swimming', '2026-01-01', '10:00:00', '25']]).d.km, 25);
  const headered = readCSV(
    'Activity Type,Date,Time,Distance (yd)\nPool Swimming,2026-01-01,25:00,1000\nSwimming,2026-02-03,35:00,1500m',
  );
  close(summarize(headered.rows, '2026-12-31', 1, 'km', { pool: 'km' }).d.km, 2.4144);
  assert.throws(() => fixture([['Swimming', '2026-01-01', '25:00', '25ft']]));
});
test('group cycling variants, rank by count then duration, use only lead sport ascent and distance', () => {
  const { d } = fixture([
    ['Mountain Biking', '2026-01-01', '10:00', 2, '', 0, 0, '100 ft', 120],
    ['Indoor Cycling', '2026-02-01', '01:00:00', 18, '', 0, 0, '35 m', 320],
    ['Yoga', '2026-01-02', '25:00', 0],
    ['Yoga', '2026-01-03', '30:00', 0],
    ['Hiking', '2026-03-01', '04:30:00', 30, '', 0, 0, 1000, 550],
    ['Tennis', '2026-01-01', '01:00:00', 0],
  ]);
  assert.deepEqual(
    d.profile.leaders.map((s) => s.name),
    ['Cycling', 'Yoga', 'Hiking'],
  );
  assert.equal(d.profile.sports, 4);
  assert.equal(d.profile.best.km, 18);
  assert.equal(d.profile.calories, 990);
  close(d.profile.ascent, 65.48);
  assert.equal(
    d.profile.weekdays.reduce((a, b) => a + b),
    5,
  );
});
test('strength and timed activities use training time, with count-only fallback', () => {
  const { d } = fixture([
    ['Strength Training', '2026-01-01', '48:00', 0, '', 125, 12],
    ['Strength', '2026-02-01', '42:00', 0, '', 117, 10],
    ['Tennis', '2026-01-01', '2:00:00', 0, '', 100, 4],
  ]);
  assert.equal(d.profile.metric, 'seconds');
  assert.equal(d.profile.best.seconds, 2880);
  assert.equal(d.profile.reps, 242);
  assert.equal(d.profile.sets, 22);
  assert.deepEqual(d.profile.bins[1], [1, 2520]);
  for (const name of ['Tennis', 'HIIT', 'Yoga', 'Pilates', 'Badminton'])
    assert.equal(fixture([[name, '2026-01-02', '30:00', 1]]).d.profile.metric, 'seconds');
  const x = fixture([['Other', '2026-01-02', '00:00', 0]]);
  assert.equal(x.d.profile.metric, 'count');
  assert.deepEqual(x.d.profile.bins[0], [1, 1]);
});
test('non-running comparisons, legacy links and validated activity names', async () => {
  const x = fixture(
    [
      ['Walking', '2025-01-02', '50:00', 4],
      ['Hiking', '2026-01-01', '03:00:00', 10],
    ],
    'km',
    {},
    2,
  );
  assert.deepEqual(x.d.profile.years, [
    [1, 3000],
    [1, 10800],
  ]);
  assert.deepEqual(unpack(pack(x, true)).recap.d.profile.years, x.d.profile.years);
  const original = summarize(sample(), '2026-12-31', 1, 'km');
  original.d.profile = null;
  const legacy = pack(original, false);
  const hash = await encode(legacy);
  assert.match(hash, /^#v1\./);
  assert.equal((await decode(hash)).recap.d.count, 142);
  await assert.rejects(decode(hash.replace('#v1.', '#v2.')));
  const tampered = pack(x, false);
  tampered[13][0][0][0] = '<bad>';
  assert.throws(() => unpack(tampered));
});

test('short links support all summary formats without sending the key or the source fragment', async (t) => {
  const records = new Map();
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    const expires = Date.now() + lifetime;
    if (options.method === 'POST') records.set(path, options.body);
    return new Response(options.method === 'POST' ? null : records.get(path), {
      status: options.method === 'POST' ? 201 : 200,
      headers: { 'X-Recap-Expires': String(expires) },
    });
  });
  for (const version of [3, 2, 1]) {
    const annual =
      version === 3
        ? fixture(
            ['Yoga', 'Hiking', 'Swimming', 'Tennis'].map((name, i) => [
              name,
              '2026-02-0' + (i + 1),
              '00:30:00',
              1,
            ]),
          )
        : summarize(sample(), '2026-12-31', 1, 'km');
    if (version === 1) annual.d.profile = null;
    const full = await encode(pack(annual, true));
    assert(full.startsWith('#v' + version + '.'));
    const a = await shorten(full),
      b = await shorten(full);
    assert.notEqual(a.hash, b.hash);
    assert.equal((await expand(a.hash)).full, full);
    for (const [path, bytes] of records) {
      assert(!path.includes(a.hash.slice(3)));
      assert(!Buffer.from(bytes).includes(full));
    }
  }
  assert.equal(records.size, 6);
  await assert.rejects(expand('#s.bad'));
  await assert.rejects(shorten('https://example.org'));
});

test('anonymous counters deduplicate actions and honor privacy settings', async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('metrics.mjs', import.meta.url))],
    format: 'iife',
    globalName: 'counters',
    define: { __METRICS__: 'true' },
    write: false,
  });
  const flags = new Map(),
    sent = [],
    toggle = {},
    navigator = {};
  const browser = {
    document: { getElementById: () => toggle },
    localStorage: {
      getItem: (key) => flags.get(key),
      setItem: (key, value) => flags.set(key, value),
      removeItem: (key) => flags.delete(key),
    },
    navigator,
    fetch: async (path, options) => sent.push([path, options]),
  };
  runInNewContext(outputFiles[0].text, browser);
  const { initMetrics, count } = browser.counters;
  initMetrics();
  for (const event of ['sample', 'import', 'copy', 'send_link', 'copy']) count(event);
  initMetrics('not-a-category');
  count('import');
  initMetrics('guide');
  count('import');
  initMetrics('recap'); // A query parameter cannot impersonate a decoded link.
  count('open_short');
  count('import');
  initMetrics('club');
  navigator.globalPrivacyControl = true;
  count('import');
  count('play');
  navigator.globalPrivacyControl = false;
  navigator.doNotTrack = '1';
  count('png');
  navigator.doNotTrack = '0';
  toggle.checked = false;
  toggle.onchange();
  initMetrics();
  count('play');
  assert.equal(flags.has('inMotion.counted'), false);
  assert.deepEqual(
    sent.map(([, request]) => request.body),
    [
      'visit:2',
      'sample:2,tried:2',
      'import:2,tried:0',
      'copy:2,shared:2',
      'send_link:2,shared:0',
      'copy:0,shared:0',
      'visit:0',
      'import:0,tried:0',
      'visit:0,from_guide:2',
      'import:0,csv_guide:2,tried:0',
      'visit:0',
      'open_short:2,from_recap:2',
      'import:0,csv_recap:2,tried:0',
      'visit:0,from_club:2',
    ],
  );
  for (const [path, request] of sent) {
    assert.equal(path, '/api/count');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.referrerPolicy, 'no-referrer');
  }
});

test('sport cards survive sharing and legacy profiles keep the original leaders', async () => {
  const r = fixture(
    ['Running', 'Hiking', 'Yoga', 'Tennis', 'Walking', 'Swimming'].map((name, i) => [
      name,
      '2026-02-0' + (i + 1),
      '00:30:00',
      1,
    ]),
  );
  const data = pack(r, true);
  assert.equal(data.length, 15);
  assert.equal(data[14].length, 3);
  const shared = await decode(await encode(data));
  assert.deepEqual(shared.recap.d.sports, r.d.sports);
  assert.deepEqual(pack(shared.recap, true), data);
  const old = await decode(await encode(data.slice(0, 14)));
  assert.equal(old.recap.d.sports.length, 3);
  assert.equal(old.recap.activityCards, false);
  const malformed = structuredClone(data);
  malformed[14][0][0] = '<bad>';
  assert.throws(() => unpack(malformed));
  malformed[14][0] = data[13][0][0];
  assert.throws(() => unpack(malformed));
});
test('long stories keep all sports, stable posters and matching audio sections', () => {
  for (const n of [8, 10, 11, 13, 20, 21, 30, 52]) {
    const cards = Array.from({ length: n }, (_, i) => ({ frame: i * 120 + 68 }));
    const story = fitStory({ length: 4 * n, frames: n * 120, cards, draw: (t) => t });
    assert.ok(story.length >= n * 2 && story.length <= n * 4);
    assert.equal(story.frames, story.length * 30);
    story.cards.forEach((card, i) => assert.ok(Math.abs(story.draw(card.frame) - cards[i].frame) < 1e-6));
    const parts = scoreSections(story.length);
    assert.equal(
      parts.reduce((sum, [start, length]) => {
        assert.ok(start + length <= 40);
        return sum + length;
      }, 0),
      story.length,
    );
    if (n > 10) assert.equal(scoreURL(story.length), 'score-40.m4a');
  }
});

test('portable builds link both local studios and the separate Travel site', async () => {
  const { siteFiles } = await import('./discovery.mjs');
  const pages = await siteFiles();
  const travel = 'https://travel.year-in-motion.workers.dev/';
  const landing = pages.get('index.html');
  assert.deepEqual(
    [...landing.matchAll(/data-recap="([^"]+)" href="([^"]+)"/g)].map((m) => m.slice(1)),
    [['garmin', './garmin.html'], ['strava', './strava.html'], ['travel', travel]],
  );
  assert.doesNotMatch(landing, /type="file"|app\.js|noindex/);
  assert.match(landing, /data-garmin="\.\/garmin\.html"/);
  for (const [file, source] of pages) {
    assert.doesNotMatch(source.replaceAll(travel, ''), /rel="canonical"|workers\.dev/);
    if (file.endsWith('.html')) {
      assert.match(source, /<script src="\.\/theme.js"><\/script>[\s\S]*<\/head>/);
      assert.match(source, /href="\.\/theme.css"/);
    }
  }
  for (const name of ['garmin', 'strava']) {
    const page = pages.get(name + '.html');
    assert.ok(page.includes('href="' + travel + '" rel="noreferrer"'));
    assert.match(page, /<details class="switcher">/);
  }
  const strava = pages.get('strava.html');
  assert.match(strava, /data-source="strava"/);
  assert.match(strava, /id="reviewList"/);
  assert.match(strava, /href="\.\/strava-assistant.html"/);
  assert.match(strava, /https:\/\/www.strava.com\/athlete\/download_my_account/);
  assert.doesNotMatch(strava, /shareDialog|id="share"|data-export-guide/);
  assert.match(pages.get('strava-assistant.html'), /href="\.\/strava.html\?via=assistant"/);
  assert.doesNotMatch(pages.get('garmin.html'), /source:|reviewList|strava-worker/);
  assert.match(pages.get('garmin.html'), /href="\.\/garmin-csv-export.html"/);
  assert.match(pages.get('garmin.html'), /href="\.\/assistant.html"/);
  assert.match(pages.get('llms.txt'), /\(\.\/garmin.html\)/);
  assert.match(pages.get('strava-guide.txt'), /\(\.\/strava.html\)/);
});

test('search metadata uses the configured host and keeps Strava beta out of the sitemap', async () => {
  const { siteFiles } = await import('./discovery.mjs');
  const origin = 'https://example.org';
  for (const site of ['https://user@example.org', 'http://example.org', origin + '/foo', origin + '?x=1'])
    await assert.rejects(siteFiles(site));
  const site = await siteFiles(origin);
  assert.match(site.get('strava.html'), /name="robots" content="noindex"/);
  const guide = site.get('strava-assistant.html');
  assert.match(guide, /name="robots" content="noindex"/);
  assert.match(guide, /href="\.\/strava\?via=assistant"/);
  assert.match(guide, /href="\.\/strava-guide.txt"/);
  assert.doesNotMatch(guide, /garmin|llms\.txt/i);
  assert.match(site.get('strava-guide.txt'), /activities\.csv/);
  assert.match(site.get('assistant.html'), /Follow the public guide at https:\/\/example.org\/assistant/);
  assert.match(site.get('assistant.html'), /href="\.\/garmin\?via=assistant"/);
  assert.match(site.get('garmin-csv-export.html'), /href="\.\/assistant"/);
  assert.doesNotMatch(site.get('assistant.html'), /app\.js|type="file"|workers\.dev/);
  assert.deepEqual(
    [...site.get('sitemap.xml').matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1]),
    [origin + '/', origin + '/garmin', origin + '/garmin-csv-export', origin + '/assistant'],
  );
  assert.ok(site.get('robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml'));
  for (const [name, path] of [
    ['index.html', '/'],
    ['garmin.html', '/garmin'],
    ['garmin-csv-export.html', '/garmin-csv-export'],
    ['assistant.html', '/assistant'],
  ]) {
    const html = site.get(name);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(data.url, origin + path);
    assert.equal(data.image, origin + (path === '/' ? '/recaps.jpg' : '/in-motion.jpg'));
    assert.ok(html.includes('rel="canonical" href="' + data.url + '"'));
    assert.ok(html.includes('rel="describedby" type="text/plain" href="./llms.txt"'));
    assert.ok(site.get('llms.txt').includes('](' + data.url + ')'));
    assert.ok(html.includes('property="og:image" content="' + data.image + '"'));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
  }
});
