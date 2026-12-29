import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteFiles } from '../discovery.mjs';
import {
  coord,
  distance,
  family,
  gazetteer,
  parseTimeline,
  sample,
  summarize,
  amount,
} from '../src/data.mjs';
const lookup = gazetteer(JSON.parse(readFileSync('media/cities.txt')));
test('Travel pages work under a local subdirectory and use only an explicit origin for previews', async () => {
  const local = await siteFiles();
  assert.deepEqual([...local.keys()], ['index.html', 'assistant.html', 'llms.txt']);
  assert.match(local.get('index.html'), /href="\.\/assistant\.html"/);
  assert.match(local.get('assistant.html'), /href="\.\/llms\.txt"/);
  assert.match(local.get('llms.txt'), /\(\.\/assistant\.html\)/);
  assert.match(local.get('llms.txt'), /Timeline files.*out of chat/);
  const origin = 'https://example.org';
  for (const site of ['https://user@example.org', 'http://example.org', origin + '/path', origin + '?q=1'])
    await assert.rejects(siteFiles(site));
  const hosted = await siteFiles(origin + '/');
  for (const [file, path] of [['index.html', '/'], ['assistant.html', '/assistant.html']]) {
    const page = local.get(file);
    assert.doesNotMatch(page, /rel="canonical"|property="og:url"|travel\.year-in-motion\.workers\.dev/);
    assert.match(page, /<title>Google Maps Timeline [^<]+<\/title>/);
    assert.match(page, /property="og:title"/);
    const html = hosted.get(file);
    assert.ok(html.includes('rel="canonical" href="' + origin + path + '"'));
    assert.ok(html.includes('property="og:url" content="' + origin + path + '"'));
    assert.ok(html.includes('property="og:image" content="' + origin + '/travel.jpg"'));
    assert.ok(hosted.get('llms.txt').includes('](' + origin + path + ')'));
  }
  const schema = (pages) => JSON.parse(pages.get('index.html').match(
    /<script type="application\/ld\+json">([^<]+)<\/script>/,
  )[1]);
  assert.equal(schema(local).isAccessibleForFree, true);
  assert.equal(schema(local).url, undefined);
  assert.equal(schema(hosted).url, origin + '/');
  assert.equal(schema(hosted).image, origin + '/travel.jpg');
});

test('Android reads only distances, uses local days and discards precise points', () => {
  const seg = {
    startTime: '2025-12-14T23:30:00Z',
    startTimeTimezoneUtcOffsetMinutes: 90,
    activity: {
      distanceMeters: 876543,
      topCandidate: { type: 'IN_TRAIN' },
      start: { latLng: '51.513579°, -0.12345°' },
      end: { latLng: '48.856°, 2.352°' },
    },
  };
  const { rows, skipped } = parseTimeline(
    {
      semanticSegments: [
        seg,
        { visit: {} },
        { timelinePath: [{}] },
        { ...seg, activity: { distanceMeters: -10 } },
        { ...seg, activity: { distanceMeters: null } },
      ],
    },
    lookup,
  );
  assert.equal(rows.length, 1);
  assert.equal(skipped, 2);
  assert.equal(rows[0].day, '12-15');
  assert.equal(rows[0].km, 876.543);
  assert.equal(rows[0].mode, 'rail');
  assert.equal(rows[0].from.name, 'London');
  assert.equal(rows[0].to.name, 'Paris');
  assert(!JSON.stringify(rows).includes('51.513579'));
});
test('iOS activity arrays, alternate names, unknown modes and incomplete locations', () => {
  const { rows } = parseTimeline([
    {
      startTime: '2026-01-02T12:00:00-07:00',
      activity: { start: 'geo:40,-120', distance: '1288', topCandidate: { type: 'inPassengerVehicle' } },
    },
  ]);
  assert.equal(rows[0].km, 1.288);
  assert.equal(rows[0].mode, 'road');
  assert.equal(rows[0].day, '01-02');
  assert.equal(family('inFerry'), 'ferry');
  assert.equal(family('unclassified'), 'other');
  assert.deepEqual(coord('geo:-34.6,151.4'), [-34.6, 151.4]);
  assert.equal(coord('geo:34.6,181'), null);
  assert(distance([33, -179.8], [33, 179.8]) < 40);
  assert.throws(() => parseTimeline({ locations: [] }), /Timeline/);
  assert.throws(() => parseTimeline([{ visit: {} }]), /No travel/);
});
test('old semantic exports, recorded zero distances and empty selections', () => {
  const { rows } = parseTimeline({
    timelineObjects: [
      {
        activitySegment: {
          activityType: 'WALKING',
          distance: 0,
          duration: { startTimestamp: '2024-02-29T01:00:00Z' },
        },
      },
    ],
  });
  assert.equal(summarize(rows, 2024).total, 0);
  assert.equal(summarize(rows, 2024, new Set()), null);
  assert.deepEqual(coord({ latitudeE7: 10234567, longitudeE7: -71000000 }), [1.0234567, -7.1]);
});
test('summary, filters, reciprocal highlights and geography-free stories', () => {
  const { rows } = sample(),
    z = summarize(rows, 2026),
    a = summarize(rows, 2026, new Set(['air']));
  assert.equal(a.count, 8);
  assert(a.total < z.total);
  assert.equal(z.routes.length, 14);
  assert(Math.abs(z.monthly.reduce((a, b) => a + b) - z.total) < 0.0001);
  assert.equal(summarize(rows, 2026, null, false, new Set([z.routes[0].id])).routes.length, 13);
  const anonymous = summarize(rows, 2026, null, true);
  assert.equal(anonymous.total, z.total);
  assert(!JSON.stringify(anonymous).includes('London'));
  assert(Math.abs(amount(1.609344, 'mi') - 1) < 0.00001);
});

import { sequence, clock } from '../src/sequence.mjs';
import { trailIndex } from '../src/trails.mjs';
test('full film fills 84 seconds for city, sparse and anonymous recaps', () => {
  const { rows } = sample();
  for (const summary of [
    summarize(rows, 2026),
    summarize(rows, 2026, null, true),
    summarize(rows, 2026, new Set(['foot'])),
    summarize(rows, 2026, new Set(['ferry']), true),
  ]) {
    const film = sequence(summary);
    assert.equal(film.at(-1).end, 84);
    assert.equal(clock(film.at(-1).end), '1:24');
    assert(film.every((scene, i) => i === 0 || film[i - 1].end === scene.start));
    const legs = film.filter((s) => s.r);
    assert.deepEqual(
      legs.map((s) => s.day),
      legs.map((s) => s.day).sort(),
    );
    for (const pick of summary.routes.slice(0, 3)) assert(legs.some((s) => s.r.id === pick.id));
    if (!summary.routes.length) assert.equal(legs.length, 0);
  }
});
test('optional trail sampling discards both endpoints and rounds interior samples', () => {
  const time = (n) => '2024-01-01T00:00:0' + n + 'Z';
  const lookup = trailIndex(
    [
      {
        timelinePath: Array.from({ length: 9 }, (_, n) => ({
          time: time(n),
          point: 'geo:0,' + (n * 0.01 + 0.001),
        })),
      },
    ],
    coord,
    distance,
  );
  const trace = lookup(time(0), time(8), [0, 0], [0, 0.07]);
  assert.deepEqual(trace, [
    [0, 0.01],
    [0, 0.02],
    [0, 0.03],
    [0, 0.04],
    [0, 0.05],
    [0, 0.06],
  ]);
});
import { filmName, yearClock } from '../src/cut.mjs';
test('the edit retains a return leg, dates, exclusions and highlighted routes', () => {
  const stops = Array.from({ length: 10 }, (_, i) => ({
    point: [33 + i, i * 3],
    name: 'Station ' + i,
    cc: 'ES',
  }));
  const leg = (day, from, to, km, mode = 'rail') => ({
    year: 2024,
    day,
    from: stops[from],
    to: stops[to],
    km,
    mode,
  });
  const rows = [
    leg('01-02', 0, 1, 307),
    leg('01-02', 1, 0, 341, 'road'),
    ...Array.from({ length: 8 }, (_, i) =>
      leg('0' + (i + 2) + '-09', i + 1, i + 2, i === 4 ? 1010 : 429, i === 4 ? 'air' : 'rail'),
    ),
  ];
  const data = summarize(rows, 2024);
  const hidden = data.routes[2].id;
  const z = summarize(rows, 2024, null, false, new Set([hidden]), new Set([data.routes.at(-1).id]));
  z.scenes = sequence(z);
  const parts = z.scenes.flatMap((s) => s.legs || []);
  const first = z.scenes[1];
  assert(first.returned);
  assert.deepEqual(
    first.legs.map((l) => l.mode),
    ['rail', 'road'],
  );
  assert.equal(first.km, 648);
  assert(z.scenes.some((s) => s.hero && s.km === 1010));
  assert(!parts.some((l) => l.id === hidden));
  for (const r of z.routes.slice(0, 3)) assert(parts.some((l) => l.index === r.index));
  const { knots, history, n } = yearClock(z);
  assert.equal(n, 366);
  assert.equal(history.at(-1), data.total);
  for (let j = 1; j < knots.length; j++) {
    assert(knots[j][0] > knots[j - 1][0]);
    assert(knots[j][1] >= knots[j - 1][1]);
  }
  const anon = summarize(rows, 2024, null, true);
  assert.equal(anon.journeys.length, 0);
  assert(!JSON.stringify(sequence(anon)).includes('Station'));
});
test('titles depend on distance and modes, and ferry detail requires enabled trails', () => {
  const { rows } = sample();
  const z = summarize(rows, 2026);
  assert.deepEqual(filmName({ ...z, total: 40072 }), ['ONE', 'LAP']);
  assert.deepEqual(filmName({ ...z, total: 800, groups: [{ key: 'ferry' }] }), ['COAST', 'LINES']);
  assert(!sequence(z).some((s) => s.legs?.some((l) => l.harbour)));
  const city = z.journeys[0].from;
  const trail = [0.01, 0.04, 0.07].map((d) => [city.point[0] + d, city.point[1]]);
  const l = { day: '03-08', year: 2026, mode: 'ferry', km: 9, trail };
  z.cities = [{ city, lines: [l, { ...l, trail: [...trail].reverse() }] }];
  const ferry = sequence(z).find((s) => s.legs?.some((r) => r.harbour));
  assert.equal(ferry.legs.length, 2);
  assert.equal(ferry.km, 18);
  assert.deepEqual(ferry.legs[0].trace, trail);
});
