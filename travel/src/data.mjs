import { trailIndex } from './trails.mjs';
export const modes = {
  air: ['Flights', '#c2ff57'],
  rail: ['Rail', '#53dfff'],
  road: ['Road', '#ffaa68'],
  foot: ['On foot', '#ff8ec2'],
  bike: ['Cycling', '#b9a2ff'],
  ferry: ['Ferry', '#47f2c7'],
  other: ['Other', '#c1ccde'],
};
const families = {
  air: ['flying', 'inairplane', 'inflight'],
  rail: ['intrain', 'insubway', 'inmetro', 'inrailvehicle', 'intram', 'train', 'subway', 'tram'],
  road: [
    'inpassengervehicle',
    'invehicle',
    'inbus',
    'incar',
    'driving',
    'motorcycling',
    'inmotorvehicle',
    'inmotorcycle',
    'bybus',
    'intaxi',
  ],
  foot: ['walking', 'running', 'onfoot', 'hiking', 'jogging'],
  bike: ['cycling', 'biking', 'onbicycle', 'inbicycle'],
  ferry: ['inferry', 'inboat', 'sailing', 'inship'],
};
const aliases = new Map(Object.entries(families).flatMap(([k, types]) => types.map((x) => [x, k])));
export const family = (x) =>
  aliases.get(
    String(x)
      .toLowerCase()
      .replace(/[^a-z]/g, ''),
  ) || 'other';
export const months =
  'January February March April May June July August September October November December'.split(' ');
export const amount = (n, unit) => n * (unit === 'mi' ? 0.621371192237334 : 1);
export const fmt = (n, unit = 'km') =>
  amount(n, unit).toLocaleString('en-US', { maximumFractionDigits: amount(n, unit) < 10 ? 2 : 0 });
export const pad = (n) => String(n).padStart(2, '0');
export function coord(c) {
  const s = c?.latLng ?? c;
  let pair;
  if (typeof s === 'string') {
    const m = /^\s*(?:geo:)?\s*([+-]?\d+(?:\.\d+)?)°?\s*,\s*([+-]?\d+(?:\.\d+)?)°?\s*$/i.exec(s);
    if (m) pair = [Number(m[1]), Number(m[2])];
  } else if (Number.isFinite(s?.latitudeE7) && Number.isFinite(s?.longitudeE7))
    pair = [s.latitudeE7 / 1e7, s.longitudeE7 / 1e7];
  return pair && Math.abs(pair[0]) <= 90 && Math.abs(pair[1]) <= 180 ? pair : null;
}
const rad = Math.PI / 180;
export function distance([a, b], [c, d]) {
  const h =
    Math.sin(((a - c) * rad) / 2) ** 2 +
    Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(((b - d) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(h, 1)));
}
// Look up nearby city centres in a local degree grid. Favour a large metro
// near an airport. Do not invent labels for unmatched or remote endpoints.
export function gazetteer(rows) {
  const cells = new Map();
  for (const [name, cc, lat, lon, pop] of rows) {
    const k = Math.floor(lat) * 360 + Math.floor(lon) + 180;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push({ name, cc, point: [lat, lon], pop });
  }
  return (p, air) => {
    if (!p) return null;
    const [lat, lon] = p,
      width = Math.min(180, Math.ceil(0.65 / Math.max(0.001, Math.cos(lat * rad))));
    let best = null,
      score = Infinity;
    for (let y = Math.floor(lat) - 1; y <= Math.floor(lat) + 1; y++)
      for (let x = Math.floor(lon) - width; x <= Math.floor(lon) + width; x++) {
        for (const c of cells.get(360 * y + ((x + 540) % 360)) || []) {
          const d = distance(p, c.point);
          if (d > (air ? 65 : 36)) continue;
          const rank = (d + (air ? 16 : 4)) / Math.pow(Math.max(c.pop, 10000) / 100000, air ? 0.48 : 0.31);
          if (rank < score) {
            best = c;
            score = rank;
          }
        }
      }
    return best;
  };
}
function dayOf(s, start) {
  const offset = s.startTimeTimezoneUtcOffsetMinutes;
  if (Number.isInteger(offset) && Math.abs(offset) <= 14 * 60) {
    return new Date(Date.parse(start) + offset * 60000).toISOString().slice(5, 10);
  }
  return start.slice(5, 10);
}
export function parseTimeline(raw, locate = () => null) {
  const source = Array.isArray(raw) ? raw : (raw?.semanticSegments ?? raw?.timelineObjects);
  if (!Array.isArray(source))
    throw Error(
      'Choose a Timeline export with activity segments. Raw location points and backup files cannot be used.',
    );
  const samplePath = trailIndex(source, coord, distance);
  const rows = [];
  let skipped = 0;
  for (const s of source) {
    const a = s?.activity ?? s?.activitySegment;
    if (!a) continue;
    const start = s.startTime ?? a.duration?.startTimestamp;
    const meters = a.distanceMeters ?? a.distance;
    if (
      typeof start !== 'string' ||
      !/^\d{4}-\d\d-\d\dT/.test(start) ||
      !Number.isFinite(Date.parse(start)) ||
      !['number', 'string'].includes(typeof meters) ||
      String(meters).trim() === '' ||
      !Number.isFinite(+meters) ||
      +meters < 0 ||
      +meters > 1e9
    ) {
      skipped++;
      continue;
    }
    const mode = family(a.topCandidate?.type ?? a.activityType),
      km = Number(meters) / 1000;
    const rawMode = String(a.topCandidate?.type ?? a.activityType ?? '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    const row = {
      travelType: aliases.has(rawMode) ? rawMode : mode,
      year: +start.slice(0, 4),
      day: dayOf(s, start),
      mode,
      km,
    };
    if (km >= 2 && mode !== 'air') {
      const path = samplePath(start, s.endTime, coord(a.start), coord(a.end));
      if (path) row.trail = path;
    }
    if (km >= 20) {
      const from = locate(coord(a.start ?? a.startLocation), mode === 'air'),
        to = locate(coord(a.end ?? a.endLocation), mode === 'air');
      if (from && to && distance(from.point, to.point) >= 18) {
        row.from = from;
        row.to = to;
      }
    }
    rows.push(row);
  }
  if (!rows.length)
    throw Error(
      'No travel distances found. Choose a Google Maps Timeline JSON file with recorded activities.',
    );
  return { rows, skipped };
}
export function summarize(rows, year, selected, hide = false, exclude = new Set(), featured = new Set()) {
  const all = rows.filter((r) => r.year === year && (!selected || selected.has(r.mode)));
  if (!all.length) return null;
  let longest = 0;
  const weekdays = Array(7).fill(0);
  const byMode = {},
    days = {},
    monthly = new Array(12).fill(0);
  let total = 0;
  for (const r of all) {
    longest = Math.max(longest, r.km);
    weekdays[new Date(year + '-' + r.day + 'T00:00:00Z').getUTCDay()] += r.km;
    total += r.km;
    const m = Number(r.day.slice(0, 2)) - 1;
    monthly[m] += r.km;
    days[r.day] = (days[r.day] || 0) + r.km;
    const group = (byMode[r.mode] ??= { key: r.mode, km: 0, count: 0 });
    group.km += r.km;
    group.count++;
  }
  const journeys = [];
  const seen = new Set(),
    choices = [];
  if (!hide)
    for (const [index, r] of all.entries()) {
      if (!r.from || !r.to) continue;
      const id = [r.from.point.join(), r.to.point.join()].sort().join('|');
      const { trail, ...meta } = r;
      journeys.push({ ...meta, index, id });
    }
  journeys.sort((a, b) => a.day.localeCompare(b.day));
  for (const leg of [...journeys].sort((a, b) => b.km - a.km)) {
    if (seen.has(leg.id)) continue;
    seen.add(leg.id);
    choices.push(leg);
  }
  const eligible = choices.filter((r) => !exclude.has(r.id));
  const routes = [
    ...eligible.filter((r) => featured.has(r.id)),
    ...eligible.filter((r) => !featured.has(r.id)),
  ];
  const peak = monthly.indexOf(Math.max(...monthly));
  const groups = Object.values(byMode).sort((a, b) => b.km - a.km);
  const busiest = Object.entries(days).sort((a, b) => b[1] - a[1])[0];
  return {
    year,
    total,
    count: all.length,
    longest,
    weekdays,
    groups,
    days,
    monthly,
    peak,
    busiest,
    choices,
    types: [...new Set(all.map((r) => r.travelType || r.mode))],
    journeys: journeys.filter((r) => !exclude.has(r.id)),
    routes,
  };
}
export function sample() {
  const stops = {
    London: [51.51, -0.13],
    Lisbon: [38.72, -9.14],
    Paris: [48.86, 2.35],
    Rome: [41.9, 12.5],
    Dubai: [25.2, 55.27],
    Bangkok: [13.75, 100.5],
    Tokyo: [35.68, 139.69],
    Osaka: [34.69, 135.5],
    Kyoto: [35, 135.77],
    'Cape Town': [-33.93, 18.42],
    Athens: [37.98, 23.73],
    Rhodes: [36.44, 28.23],
  };
  const legs = [
    ['01-15', 'air', 9695, 'London', 'Tokyo'],
    ['01-20', 'rail', 513, 'Tokyo', 'Kyoto'],
    ['02-02', 'rail', 49, 'Kyoto', 'Osaka'],
    ['02-10', 'air', 4180, 'Osaka', 'Bangkok'],
    ['03-08', 'air', 4904, 'Bangkok', 'Dubai'],
    ['03-17', 'air', 7651, 'Dubai', 'Cape Town'],
    ['04-19', 'air', 9690, 'Cape Town', 'London'],
    ['06-02', 'rail', 454, 'London', 'Paris'],
    ['06-14', 'rail', 1421, 'Paris', 'Rome'],
    ['07-20', 'air', 1051, 'Rome', 'Athens'],
    ['07-29', 'ferry', 460, 'Athens', 'Rhodes'],
    ['08-25', 'air', 2790, 'Rhodes', 'London'],
    ['10-17', 'air', 1598, 'London', 'Lisbon'],
    ['11-19', 'road', 1741, 'Lisbon', 'Paris'],
    ['12-10', 'rail', 454, 'Paris', 'London'],
  ];
  const rows = [];
  for (const year of [2026, 2025]) {
    for (const [day, mode, km, a, b] of legs.slice(year === 2026 ? 0 : 7))
      rows.push({
        day,
        year,
        mode,
        km,
        from: { name: a, point: stops[a] },
        to: { name: b, point: stops[b] },
      });
    for (let i = 0; i < (year === 2026 ? 308 : 259); i++) {
      const d = new Date(Date.UTC(year, 0, 1 + i));
      for (let j = 0; j < 2; j++)
        rows.push({
          year,
          day: d.toISOString().slice(5, 10),
          mode: j ? (i % 4 ? 'road' : 'bike') : 'foot',
          ...(i < 53
            ? {
                trail: Array.from({ length: 15 }, (_, k) => [
                  51.51 + 0.009 * (Math.floor(Math.sin(i * 0.91) * 6) + Math.floor(k / 4) - 2),
                  -0.13 +
                    0.012 * (Math.floor(Math.cos(i * 0.87) * 7) + Math.round(Math.sin(k * 0.35 + i) * 4)),
                ]),
              }
            : {}),
          km: (j ? 8 : 1.9) * (1.3 + Math.sin(i * 2.4 + j)),
        });
    }
  }
  return { rows, skipped: 0 };
}
