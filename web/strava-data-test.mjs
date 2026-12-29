import assert from 'node:assert/strict';
import test from 'node:test';
import Papa from 'papaparse';
import { readStravaCSV, setCalendar } from './strava-data.mjs';
import { summarize, selectSports } from './data.mjs';

const header = [
  'Activity ID',
  'Activity Date',
  'Activity Name',
  'Activity Type',
  'Elapsed Time',
  'Distance',
  'Activity Private Note',
  'Elapsed Time',
  'Moving Time',
  'Distance',
  'Elevation Gain',
];
const row = (id, date, sport, time, moving, metres, display = metres / 1000) => [
  id,
  date,
  'PRIVATE,\n"Title"',
  sport,
  time,
  display,
  'PRIVATE note',
  time,
  moving,
  metres,
  21,
];
const csv = (...records) => '\uFEFF' + Papa.unparse([header, ...records]);
const simple = 'Activity ID,Activity Date,Activity Type,Elapsed Time,Distance';
const run = row('9007199254740992', 'Dec 31, 2025, 8:00:00 PM', 'Run', 1950, 1800, 5000);
const swim = row('9007199254740993', 'Jan 2, 2026, 8:00:00\u202fAM', 'Swim', 2000, 1800, 1500, '1,500');
const strength = row(4, '2 Jan 2026, 15:30:00', 'Weight Training', 1500, 0, 0);
const trail = row(5, 'Jan 3, 2026, 7:15:02 AM', 'TrailRun', 3600, 3300, 7996.875, '8');
const timeZone = 'Asia/Kolkata';

test('English archive with repeated columns, quoted multiline text, BOM and large IDs', () => {
  const input = csv(trail, strength, swim, run, swim);
  const { rows, duplicates, skipped, fallbacks, ambiguous, unknown } = readStravaCSV(input, {
    timeZone,
    unit: 'mi',
  });
  assert.deepEqual([duplicates, skipped, fallbacks, ambiguous, unknown], [1, 0, 1, 0, 0]);
  assert.deepEqual(
    rows.map((r) => r.line),
    [5, 3, 4, 2],
  );
  assert.deepEqual(
    rows.map((r) => r.day),
    ['2026-01-01', '2026-01-02', '2026-01-02', '2026-01-03'],
  );
  assert.deepEqual(
    rows.map((r) => r.seconds),
    [1800, 1500, 1800, 3300],
  );
  assert.doesNotMatch(JSON.stringify(rows), /900719925|PRIVATE|Title/);
  const recap = summarize(rows, '2026-12-31', 1, 'mi');
  assert.equal(recap.d.days, 3);
  assert.equal(recap.d.daily.length, 3);
  assert.equal(recap.d.distance, 12.996875);
  assert.equal(recap.d.profile.ascent, 42);
  const filtered = selectSports(rows, recap, new Set(['Swimming']), 'mi', { pool: 'yd' });
  assert.deepEqual([filtered.d.count, filtered.d.km, filtered.d.profile.pace], [1, 1.5, 1200]);
  assert.equal(readStravaCSV(input).rows[0].day, '2025-12-31');
  assert.equal(readStravaCSV(input).rows[0].line, 5);
});

test('local calendar conversion handles midnight, noon, daylight saving, and explicit offset', () => {
  const dates = [
    'Mar 8, 2026, 4:45:00 AM',
    'Mar 8, 2026, 12:00:00 PM',
    'Mar 9, 2026, 12:00:00 AM',
    '2026-03-09T04:15:00.000Z',
    '2026-03-09T05:15:00+02:00',
    '2024-02-29',
    '21 Sept 2026, 07:00:00',
    'September 21, 2026, 1:30:00 AM',
  ];
  const input = csv(...dates.map((s, i) => row(i + 1, s, 'Walk', 300, 280, 400)));
  const { rows } = readStravaCSV(input, { timeZone: 'America/New_York' });
  assert.deepEqual(
    rows.map((r) => r.day),
    [
      '2024-02-29',
      '2026-03-07',
      '2026-03-08',
      '2026-03-08',
      '2026-03-08',
      '2026-03-09',
      '2026-09-20',
      '2026-09-21',
    ],
  );
  assert.throws(() => readStravaCSV(input, { timeZone: 'nowhere' }), /time zone/);
});

test('changing the time zone needs no original file and preserves each review choice', () => {
  const { rows } = readStravaCSV(csv(run, swim));
  const line = rows[0].line;
  assert.equal(rows[0].clock, '20:00');
  setCalendar(rows, 'Asia/Kolkata');
  assert.deepEqual([rows[0].line, rows[0].day, rows[0].clock], [line, '2026-01-01', '01:30']);
  setCalendar(rows, 'UTC');
  assert.deepEqual([rows[0].line, rows[0].day, rows[0].clock], [line, '2025-12-31', '20:00']);
});

test('single Distance supports explicit units, numeric seconds and user-selected fallback', () => {
  const input = simple + '\n1,2026-01-01,Ride,1:01:00,2.5\n2,2026-01-02,Swim,30:00,1500 m';
  const result = readStravaCSV(input, { unit: 'mi' });
  assert.deepEqual([result.ambiguous, result.fallbacks, result.rows[0].seconds], [1, 2, 3660]);
  assert.deepEqual(
    result.rows.map((r) => r.explicitUnit),
    ['mi', 'm'],
  );
  assert.equal(summarize(result.rows, '2026-12-31', 1, 'km').d.km, 2.5 * 1.609344 + 1.5);
  const tagged = readStravaCSV(simple + ' (m)\n3,2026-01-01,Swim,1800,1000');
  assert.equal(tagged.ambiguous, 0);
  assert.equal(summarize(tagged.rows, '2026-12-31', 1, 'mi').d.km, 1);
  const missingRaw = readStravaCSV(csv(row(4, '2026-01-04', 'Run', 600, 590, '', '1.2')), { unit: 'mi' });
  assert.deepEqual([missingRaw.ambiguous, missingRaw.rows[0].explicitUnit], [1, 'mi']);
});

test('unitless swims can be reviewed in yards without affecting land or raw distances', () => {
  const result = readStravaCSV(
    csv(
      swim,
      row(1, '2026-01-03', 'Swim', 1000, 900, '', '1,000'),
      row(2, '2026-01-04', 'Walk', 1000, 900, '', '2'),
    ),
    { swimUnit: 'yd', unit: 'mi' },
  );
  assert.equal(result.ambiguous, 2);
  assert.deepEqual(
    result.rows.map((r) => r.ambiguous),
    [false, true, true],
  );
  assert.deepEqual(
    result.rows.map((r) => r.explicitUnit),
    ['m', 'yd', 'mi'],
  );
  assert.equal(summarize(result.rows, '2026-12-31', 1, 'km').d.km, 1.5 + 0.9144 + 2 * 1.609344);
});

test('timed sessions with GPS drift keep elapsed time', () => {
  const input = csv(
    ...['Yoga', 'Weight Training', 'Pilates'].map((s, i) => row(i + 1, '2026-01-01', s, 1500, 60, 20)),
  );
  const result = readStravaCSV(input);
  assert.deepEqual(
    result.rows.map((r) => r.seconds),
    [1500, 1500, 1500],
  );
  assert.equal(result.fallbacks, 3);
});

test('unknown types cannot leak custom text and assisted riding stays distinct', () => {
  const names = [
    'VirtualRide',
    'Mountain Bike Ride',
    'E-Mountain Bike Ride',
    'E-Bike Ride',
    'PRIVATE custom text',
  ];
  const input = csv(...names.map((s, i) => row(i + 1, '2026-01-01', s, 400, 450, 500)));
  const result = readStravaCSV(input);
  assert.deepEqual(
    result.rows.map((r) => r.name),
    ['Cycling', 'Cycling', 'E-bike', 'E-bike', 'Other'],
  );
  assert.equal(result.unknown, 1);
  assert.equal(result.fallbacks, 5);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
});

test('invalid dates, impossible distances and missing activity data cannot contaminate totals', () => {
  const input = csv(
    run,
    row(1, 'Feb 29, 2026, 01:30:00 AM', 'Run', 100, 90, 100),
    row(2, '2026-01-01T24:60:00Z', 'Run', 100, 90, 100),
    row(3, 'Jan 2, 2026, 13:30:00 PM', 'Run', 100, 90, 100),
    row(4, '2026-01-02', 'Walk', 100, 90, -1),
    row(5, '2026-01-02', 'Walk', 100, 90, 1e10),
    row(6, '2026-01-02', 'Walk', '99:99', 90, 100),
    row(7, '2026-01-02', '', 100, 90, 100),
  );
  const result = readStravaCSV(input);
  assert.deepEqual([result.rows.length, result.skipped], [1, 7]);
  assert.throws(() => readStravaCSV(csv(row(1, 'bad date', 'Run', 100, 90, 100))), /No usable/);
  assert.throws(() => readStravaCSV(csv(run, [...run.slice(0, 9), 999, 21])), /same ID/);
});

test('unsupported layouts, malformed input and over-limit files fail safely', () => {
  for (const input of [
    '',
    simple,
    'Activity Type,Date,Time,Distance\nRun,2026-01-01,01:00:00,10',
    simple + ',Distance,Distance\n1,2026-01-01,Run,300,1,1,1',
    simple + ',Activity ID\n1,2026-01-01,Run,300,1,1',
    simple + '\n1,2026-01-01,Run,300,1,PRIVATE',
    simple + '\n1,2026-01-01,Run,300,"PRIVATE',
  ]) {
    assert.throws(
      () => readStravaCSV(input),
      (e) => !e.message.includes('PRIVATE'),
    );
  }
  assert.throws(() => readStravaCSV('a'.repeat(12 * 1024 * 1024 + 1)), /12 MiB/);
  assert.throws(() => readStravaCSV(simple + '\n1,2026-01-01,Run,100,0.1'.repeat(50001)), /50,000/);
});
