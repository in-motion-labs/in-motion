// Synthetic records for the screen review. The builder accepts no user files.
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { cityIndex, places, pack, unpack, readCSV, summarize } from '../web/data.mjs';

const header = 'Activity Type,Date,Time,Distance,Avg HR,Title,Total Ascent,Total Reps,Total Sets,Calories';
const towns = [
  'Berlin',
  'Tokyo',
  'Barcelona',
  'Singapore',
  'London',
  'Paris',
  'Dublin',
  'Sydney',
  'Rome',
  'Madrid',
  'Boston',
  'Vienna',
];
const cityList = cityIndex(
  gunzipSync(readFileSync(new URL('../web/assets/cities.txt.gz', import.meta.url))).toString(),
);
const clock = (s) => new Date(1000 * Math.round(s)).toISOString().slice(11, 19);
export function csv(
  types,
  {
    years = 1,
    short = false,
    noHR = false,
    decline = false,
    slow = false,
    solo = false,
    flat = false,
    setsOnly = false,
    noCities = false,
    streak = 0,
  } = {},
) {
  const all = [header];
  for (let year = 2027 - years; year <= 2026; year++) {
    const gap = 2026 - year;
    const n = solo
      ? 1
      : Math.floor((decline ? [100, 132, 150] : [144, 116, 94])[gap] / types.length) * types.length;
    const spread = solo ? 1 : 346 / n;
    for (let i = 0; i < n; i++) {
      const name = types[i % types.length];
      const day = new Date(Date.UTC(year, 0, 2 + (i < streak ? i : Math.floor(i * spread))))
        .toISOString()
        .slice(0, 10);
      let km = 0,
        secs = 1800 + ((i * 313) % 2550),
        title = '',
        up = '',
        reps = '',
        sets = '',
        kcal = '';
      switch (name) {
        case 'Running':
          km = i === 0 && !short ? [21.12, 13.2, 8][gap] : i % 3 === 0 ? 5.01 : 4 + ((i * 13) % 55) / 10;
          if (short && i === 0) km = 9.8;
          title = noCities ? 'Morning run' : towns[i % towns.length] + ' Running';
          secs = km * (340 + (slow ? -20 : 24) * gap + (i % 13));
          break;
        case 'Strength Training':
          reps = setsOnly ? '' : 65 + (i % 70);
          sets = 8 + (i % 9);
          break;
        case 'Walking':
          km = (1 + ((i * 9) % 65) / 10).toFixed(1);
          secs = km * 724;
          break;
        case 'Hiking':
          km = 5 + (i % 10);
          secs = km * 979;
          up = 167 + i * 3;
          break;
        case 'Indoor Cycling':
        case 'Road Cycling':
          km = 13 + ((i * 13) % 57);
          secs = km * 145;
          up = flat ? '' : 105 + (i % 145);
          break;
        case 'Pool Swimming':
          km = 900 + ((i * 7) % 31) * 50;
          secs = km * 1.25;
          break;
        case 'Open Water Swimming':
          km = (1 + ((i * 7) % 23) / 10).toFixed(1);
          secs = km * 1280;
          break;
        case 'Rowing':
          km = 4.5 + (i % 10);
          secs = km * 293;
          break;
        case 'Tennis':
          kcal = 290 + (i % 120);
          break;
        case 'Other':
          secs = 0;
          break;
        case 'Trail Running':
          km = 5 + ((i * 5) % 81) / 10;
          secs = 0;
          break;
        case 'Swimming':
          km = '1500 m';
          secs = 1810;
          break;
      }
      all.push(
        [name, day + ' 07:00:00', clock(secs), km, noHR ? '--' : 146, title, up, reps, sets, kcal].join(
          ',',
        ),
      );
    }
  }
  return all.join('\n');
}
const run = [
  'Running',
  'Strength Training',
  'Running',
  'Walking',
  'Running',
  'Strength Training',
  'Running',
];
const swim = [
  'Pool Swimming',
  'Road Cycling',
  'Open Water Swimming',
  'Yoga',
  'Pool Swimming',
  'Indoor Cycling',
];
const bike = ['Road Cycling', 'Indoor Cycling', 'Walking'];
export const files = {
  annual: csv(run, { years: 3, streak: 9 }),
  swim: csv(swim, { years: 3, streak: 4 }),
  bike: csv(bike, { years: 2 }),
  timed: csv(['Strength Training']),
  noCities: csv(['Running'], { noCities: true }),
  pool: csv(['Pool Swimming']),
  open: csv(['Open Water Swimming']),
  explicit: csv(['Swimming']),
};
function make(text, span = 1, cities = 0, shared = false) {
  const { rows } = readCSV(text);
  const r = summarize(rows, '2026-12-27', span, 'km');
  if (cities) {
    const selected = places(rows, r, cityList).slice(0, cities);
    if (selected.length !== cities) throw Error('Missing sample cities');
    r.locations = { places: selected, outdoor: r.outdoor, through: r.through };
  }
  return shared ? unpack(pack(r, false)).recap : r;
}
export const stories = [
  ['Running, strength and walking', make(files.annual)],
  ['Swimming, cycling and yoga', make(files.swim)],
  ['Cycling with elevation', make(files.bike)],
  ['Cycling with speed', make(csv(['Road Cycling'], { flat: true }))],
  ['Strength with reps', make(files.timed)],
  ['Strength with sets only', make(csv(['Strength Training'], { setsOnly: true }))],
  ['Hiking', make(csv(['Hiking']))],
  ['Walking', make(csv(['Walking']))],
  ['Yoga and Pilates', make(csv(['Yoga', 'Yoga', 'Pilates']))],
  ['Tennis and calories', make(csv(['Tennis']))],
  ['Rowing', make(csv(['Rowing']))],
  ['Running pace', make(csv(['Running'], { streak: 6 }))],
  ['Swimming only', make(files.pool)],
  ['One recorded session', make(csv(['Yoga'], { solo: true }))],
  ['Counts only', make(csv(['Other']))],
  ['Distance without duration', make(csv(['Trail Running']))],
  ['Run titles with four cities', make(files.annual, 1, 4)],
  ['Run titles with ten cities', make(files.annual, 1, 10)],
  ['Running over three years', make(files.annual, 3, 7)],
  ['Running over two years', make(files.annual, 2)],
  ['Running without matching 5Ks', make(csv(['Running'], { years: 2, noHR: true }), 2)],
  [
    'Short runs and a slower 5K',
    make(csv(['Running'], { years: 2, short: true, decline: true, slow: true }), 2),
  ],
  ['10K milestone', make(csv(['Running'], { years: 3 }).replace('21.12,146', '12.6,146'), 3)],
  ['Two years across sports', make(files.bike, 2)],
  ['Three years across sports', make(files.swim, 3)],
  ['Shared recap', make(files.annual, 1, 0, true)],
  ['Shared running comparison', make(files.annual, 3, 0, true)],
].map(([name, recap]) => ({ name, recap }));
