// Sport names come from the English Activity Type column, never the free-text Title.
const groups = [
  [/^(?:.* running|running|run|track run|trail run|treadmill run|ultra run)$/, 'Running'],
  [/\b(swim|swimming)\b/, 'Swimming'],
  [/\b(cycling|bike|biking|ride|ebike|mtb|cyclocross|spinning)\b/, 'Cycling'],
  [/^(strength|strength training|weight training|weightlifting)$/, 'Strength training'],
  [/\b(hike|hiking|trekking|backpacking)\b/, 'Hiking'],
  [/\b(walk|walking)\b/, 'Walking'],
  [/\browing\b/, 'Rowing'],
  [/\byoga\b/, 'Yoga'],
  [/\bpilates\b/, 'Pilates'],
  [/\bhiit\b/, 'HIIT'],
  [/^(multi sport|multisport)$/, 'Multisport'],
];
export function sportName(raw) {
  const key = raw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const match = groups.find(([re]) => re.test(key));
  if (match) return match[1];
  return /^[a-z][a-z0-9 &'/.]{0,31}$/.test(key) ? key.replace(/\b[a-z]/g, (x) => x.toUpperCase()) : 'Other';
}
const scale = { m: 0.001, yd: 0.0009144, km: 1, mi: 1.609344 };
const units = {
  m: 'm',
  meter: 'm',
  meters: 'm',
  metre: 'm',
  metres: 'm',
  yd: 'yd',
  yds: 'yd',
  yard: 'yd',
  yards: 'yd',
  km: 'km',
  kms: 'km',
  kilometer: 'km',
  kilometers: 'km',
  kilometre: 'km',
  kilometres: 'km',
  mi: 'mi',
  mile: 'mi',
  miles: 'mi',
};
export function readUnit(raw) {
  const key = raw?.trim().toLowerCase().replace(/\.$/, '');
  if (!key || key === '--') return null;
  if (!Object.hasOwn(units, key)) throw Error('Unknown distance unit. Use m, yd, km or mi.');
  return units[key];
}
export function normalizedDistance(row, unit, swimUnits = {}) {
  let resolved = row.explicitUnit;
  if (!resolved && row.swim) {
    const selected = swimUnits[row.swim];
    // Untagged short and long units can coexist in one export. Keep decimal
    // open-water distances intact and show all assumptions alongside the preview.
    const speedIfLongUnit = row.seconds > 0 ? (row.km * scale[unit] * 3600) / row.seconds : Infinity;
    const short = row.km >= 25 && speedIfLongUnit >= 12;
    resolved = selected && selected !== 'auto' ? selected : short ? (unit === 'mi' ? 'yd' : 'm') : unit;
  }
  resolved ||= unit;
  if (!Object.hasOwn(scale, resolved)) throw Error('Check the distance units.');
  return { ...row, km: row.km * scale[resolved], resolved };
}
const byFrequency = (a, b) =>
  b.count - a.count || b.seconds - a.seconds || a.name.localeCompare(b.name, 'en');
const dayMS = 86400000;
const isTimed = (name) =>
  /^(Strength training|Yoga|Pilates|HIIT|Badminton|Tennis|Table Tennis|Squash|Pickleball|Padel|Racquetball|Basketball|Volleyball|Boxing|Cardio|Breathwork|Meditation|Dance|Climbing|Bouldering|Elliptical|Stair Stepping|Martial Arts)$/i.test(
    name,
  );
function withMetric(sport) {
  const metric = sport.km > 0 && !isTimed(sport.name) ? 'km' : sport.seconds ? 'seconds' : 'count';
  return { ...sport, metric };
}
export function profile(current, months, fmt) {
  const sports = new Map(),
    weeks = new Set(),
    weekdays = Array(7).fill(0),
    seen = new Set();
  let calories = 0;
  for (const row of current) {
    const { name, seconds, km, day } = row;
    const rec = sports.get(name) || { name, count: 0, seconds: 0, km: 0 };
    rec.count++;
    rec.seconds += seconds;
    rec.km += km;
    sports.set(name, rec);
    const t = Date.parse(day);
    weeks.add(Math.floor((t / dayMS + 3) / 7));
    if (!seen.has(day)) weekdays[(new Date(t).getUTCDay() + 6) % 7]++;
    seen.add(day);
    calories += row.calories || 0;
  }
  const ranked = [...sports.values()].sort(byFrequency).map(withMetric);
  const lead = ranked[0];
  const metric = lead.metric;
  const bins = Array.from({ length: months }, () => [0, 0]);
  let best,
    ascent = 0,
    reps = 0,
    sets = 0,
    timedKm = 0,
    timedSeconds = 0;
  for (const r of current) {
    if (r.name !== lead.name) continue;
    if (r.name === 'Strength training') {
      reps += r.reps || 0;
      sets += r.sets || 0;
    }
    const bin = bins[Number(r.day.slice(5, 7)) - 1];
    bin[0]++;
    bin[1] += metric === 'count' ? 1 : r[metric];
    if (!best || (metric !== 'count' && r[metric] > best[metric])) best = r;
    ascent += r.ascent || 0;
    if (r.km > 0 && r.seconds > 0) {
      timedKm += r.km;
      timedSeconds += r.seconds;
    }
  }
  return {
    ranked,
    summary: {
      leaders: ranked.slice(0, 3),
      sports: ranked.length,
      metric,
      bins,
      best: { day: fmt(best.day), km: best.km, seconds: best.seconds },
      weeks: weeks.size,
      weekdays,
      calories,
      ascent,
      reps,
      sets,
      pace: timedKm ? timedSeconds / timedKm : 0,
    },
  };
}

// Only validated, aggregate highlights enter a shared story. No Garmin Titles,
// raw cells, GPS data, heart rate readings or individual workout records.
export function packSport(r) {
  return [r.name, r.count, +r.seconds.toFixed(6), +r.km.toFixed(6)];
}
export function unpackSport(r, { check, list, num, int }) {
  const [name, count, seconds, km] = list(r, 4);
  check(typeof name === 'string' && /^[A-Za-z][a-zA-Z0-9 &'/.-]{0,31}$/.test(name) && int(count) > 0);
  return withMetric({ name, count, seconds: num(seconds), km: num(km) });
}
export function packProfile(p) {
  if (!p) return null;
  const round = (x) => +x.toFixed(6);
  const name = p.leaders[0].name;
  const climb = ['Cycling', 'Hiking', 'Walking', 'Running'].includes(name) && p.ascent >= 1;
  const pace = !climb && ['Swimming', 'Cycling', 'Running'].includes(name) && p.pace;
  const calories = climb || pace || p.reps || p.sets ? 0 : p.calories;
  return [
    p.leaders.map(packSport),
    p.sports,
    p.metric,
    p.bins.map(([n, v]) => [n, round(v)]),
    [p.best.day, round(p.best.km), round(p.best.seconds)],
    p.weeks,
    p.weekdays,
    round(calories),
    climb ? round(p.ascent) : 0,
    p.reps,
    p.sets,
    pace ? round(p.pace) : 0,
    p.years || null,
  ];
}
export function unpackProfile(data, { check, num, int, list }) {
  const [leaders, sports, metric, bins, best, weeks, weekdays, calories, ascent, reps, sets, pace, years] =
    list(data, 13);
  check(['km', 'seconds', 'count'].includes(metric) && int(sports) > 0);
  check(list(leaders, 3).length === Math.min(sports, 3) && list(bins, 12).length > 0);
  check(list(weekdays, 7).length === 7);
  const [day, km, seconds] = list(best, 3);
  check(typeof day === 'string' && /^\d\d [A-Za-z]{3}$/.test(day));
  const p = {
    leaders: leaders.map((r) => unpackSport(r, { check, list, num, int })),
    sports,
    metric,
    bins: bins.map((r) => {
      const [n, v] = list(r, 2);
      return [int(n), num(v)];
    }),
    best: { day, km: num(km), seconds: num(seconds) },
    weeks: int(weeks, 54),
    weekdays: weekdays.map((n) => int(n, 54)),
    calories: num(calories),
    ascent: num(ascent),
    reps: int(reps, 1e9),
    sets: int(sets, 1e9),
    pace: num(pace, 1e12),
  };
  if (years) {
    check(list(years, 3).length >= 2);
    p.years = years.map((row) => {
      const [n, time] = list(row, 2);
      return [int(n), num(time)];
    });
  }
  check(p.bins.some((r) => r[1] > 0) && p.weeks && p.weekdays.some((n) => n));
  check(p.leaders[0].metric === metric && (metric === 'count' || p.best[metric] > 0));
  return p;
}
