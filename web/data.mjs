import {
  sportName,
  readUnit,
  normalizedDistance,
  profile,
  packProfile,
  unpackProfile,
  packSport,
  unpackSport,
} from './sports.mjs';
import Papa from 'papaparse';
const short = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const names = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const pad = (n) => String(n).padStart(2, '0');
const ms = 86400000;
const stamp = (t) => new Date(t).toISOString().slice(0, 10);
const dayNum = (d) => Number(d.slice(8));
const month = (d) => Number(d.slice(5, 7)) - 1;
const fmt = (d) => pad(dayNum(d)) + ' ' + short[month(d)];
const valid = (d) =>
  typeof d === 'string' &&
  /^(19|20)\d{2}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  stamp(d) === d;
const total = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
const median = (a) => {
  if (!a.length) return null;
  a.sort((a, b) => a - b);
  return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2;
};
const missing = (s) => !s || s === '--' || s === '—';
function number(s) {
  if (missing(s)) return 0;
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s)) return NaN;
  return Number(s.replaceAll(',', ''));
}
function duration(s) {
  if (!/^(?:\d+:)?\d+:\d\d(?:\.\d+)?$/.test(s)) return NaN;
  const digits = s.split(':').map(Number);
  return digits.slice(1).some((n) => n >= 60) ? NaN : digits.reduce((a, v) => a * 60 + v, 0);
}
export function readCSV(text) {
  let headerUnit = null;
  const parsed = Papa.parse(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => {
      const m = h.trim().match(/^Distance\s*[(\[]([a-z]+)[)\]]$/i);
      if (!m) return h.trim();
      headerUnit = readUnit(m[1]);
      return 'Distance';
    },
    transform: (v) => v.trim(),
    delimitersToGuess: [',', ';', '\t'],
  });
  if (!['Activity Type', 'Distance', 'Date', 'Time'].every((k) => parsed.meta.fields?.includes(k)))
    throw Error(
      'Choose the English Activities CSV from Garmin Connect. It needs Activity Type, Date, Distance and Time.',
    );
  if (parsed.errors.length || Object.keys(parsed.meta.renamedHeaders || {}).length)
    throw Error('This CSV has broken or duplicate columns. Please export it again from All Activities.');
  const seen = new Set(),
    rows = [];
  let duplicates = 0;
  for (const [i, r] of parsed.data.entries()) {
    const day = r.Date.split(/[ T]/)[0],
      seconds = duration(r.Time);
    const clean = (s) =>
      parsed.meta.delimiter === ';' && s?.includes(',') ? s.replaceAll('.', '').replace(',', '.') : s;
    const raw = r.Distance.replace(/[\u00a0\u202f]/g, ' ').replace(/(\d) (?=\d)/g, '$1');
    const tagged = raw.match(/^([0-9.,]+)\s*([A-Za-z]+\.?)$/);
    const km = number(clean(tagged ? tagged[1] : raw));
    const explicitUnit =
      readUnit(tagged?.[2]) || readUnit(r['Distance Unit'] || r['Distance Units']) || headerUnit;
    const optional = (s) => {
      const v = number(clean(s));
      return Number.isFinite(v) && v >= 0 && v <= 1e7 ? v : 0;
    };
    const climb = r['Total Ascent']?.match(/^([0-9.,]+)\s*(ft|m)?$/i);
    if (
      !valid(day) ||
      !r['Activity Type'] ||
      !(seconds >= 0 && seconds <= 31536000) ||
      !(km >= 0 && km <= 100000)
    )
      throw Error(
        'Check the date, time or distance on row ' +
          (i + 2) +
          '. Use the original Garmin export in English.',
      );
    const sport = r['Activity Type'].toLowerCase();
    const key = JSON.stringify(r);
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    const name = sportName(sport);
    const kind = name === 'Running' ? 'r' : name === 'Strength training' ? 's' : 'o';
    const swim = name === 'Swimming' ? (/open[ -]?water|ocean|lake/.test(sport) ? 'open' : 'pool') : null;
    const hr = number(r['Avg HR']);
    rows.push({
      day,
      km,
      explicitUnit,
      swim,
      name,
      kind,
      reps: Math.round(optional(r['Total Reps'])),
      sets: Math.round(optional(r['Total Sets'])),
      calories: Math.round(optional(r.Calories)),
      ascent: optional(climb?.[1]),
      climbUnit: climb?.[2]?.toLowerCase(),
      seconds,
      out: sport === 'running',
      hasHR: hr >= 40 && hr <= 230,
      title: sport === 'running' ? r.Title || '' : '',
    });
  }
  if (rows.length > 50000) throw Error('Choose an export with up to 50,000 workouts.');
  if (!rows.length) throw Error('There are no activities in this file. Try exporting All Activities.');
  rows.sort((a, b) => a.day.localeCompare(b.day));
  return { rows, duplicates };
}
export function periods(rows) {
  const years = [...new Set(rows.map((r) => r.day.slice(0, 4)))].reverse();
  return years.flatMap((y) => {
    const options = [];
    for (const span of [3, 2, 1]) {
      const yr = Array.from({ length: span }, (_, i) => String(+y - span + 1 + i));
      if (span === 1 || yr.every((yy) => years.includes(yy)))
        options.push({ year: +y, span, label: span === 1 ? y : yr[0] + ' – ' + y });
    }
    return options;
  });
}
export function defaultEnd(rows, year, now = new Date()) {
  const today = stamp(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  if (+today.slice(0, 4) !== year) return year + '-12-31';
  const yesterday = stamp(Date.parse(today) - ms);
  return rows.at(-1).day >= today || !yesterday.startsWith(year) ? today : yesterday;
}
export function summarize(rows, end, span, unit, swimUnits = {}) {
  if (!valid(end)) throw Error('Select a valid end date.');
  const year = +end.slice(0, 4),
    start = year - span + 1;
  const all = rows
    .filter((r) => +r.day.slice(0, 4) >= start && r.day <= end)
    .map((r) => ({
      ...normalizedDistance(r, unit, swimUnits),
      name: r.name || (r.kind === 'r' ? 'Running' : r.kind === 's' ? 'Strength training' : 'Other'),
      ascent: (r.ascent || 0) * ((r.climbUnit || (unit === 'mi' ? 'ft' : 'm')) === 'ft' ? 0.3048 : 1),
    }));
  const annual = [];
  let current, runs;
  for (let y = start; y <= year; y++) {
    current = all.filter((r) => r.day.startsWith(y) && r.day.slice(5) <= end.slice(5));
    runs = current.filter((r) => r.kind === 'r');
    if (!current.length)
      throw Error('That cutoff leaves a year without workouts. Choose a later date or a single year.');
    const km = total(runs, 'km');
    annual.push({
      start: y + '-01-01',
      workouts: current.length,
      trainingSeconds: total(current, 'seconds'),
      runs: runs.length,
      run_km: km,
      avg_km: runs.length ? km / runs.length : 0,
      max_km: runs.reduce((v, r) => Math.max(v, r.km), 0),
      long: runs.filter((r) => r.km >= 10).length,
      half: runs.filter((r) => r.km >= 21.0975).length,
      five_pace: median(
        runs
          .filter((r) => r.out && r.hasHR && r.km >= 4.95 && r.km < 5.25 && r.seconds)
          .map((r) => r.seconds / r.km),
      ),
    });
  }
  const { ranked, summary } = profile(current, month(end) + 1, fmt);
  const runningStory = span > 1 && ranked[0].name === 'Running' && annual.every((r) => r.run_km > 0);
  if (span > 1 && !runningStory)
    summary.years = annual.map((r) => [r.workouts, Math.round(r.trainingSeconds)]);
  const swimInfo = {};
  for (const r of current.filter((r) => r.swim)) {
    const item = (swimInfo[r.swim] ??= { km: 0, assumed: new Set() });
    item.km += r.km;
    if (!r.explicitUnit && r.km > 0) item.assumed.add(r.resolved);
  }
  const top = runs.reduce((v, r) => (!v || r.km > v.km ? r : v), null);
  const days = new Map();
  for (const r of current) {
    const idx = Math.round((Date.parse(r.day) - Date.UTC(year, 0, 1)) / ms);
    const date = days.get(idx) || {
      minutes: 0,
      day: dayNum(r.day),
      month: short[month(r.day)],
      sport: summary.leaders.some((x) => x.name === r.name) ? r.name : 'Other',
      count: 0,
    };
    date.minutes += r.seconds / 60;
    date.count++;
    days.set(idx, date);
  }
  let streak = [],
    daily = [],
    prev = -2;
  for (const [idx, d] of days) {
    if (idx !== prev + 1) streak = [];
    streak.push(d);
    prev = idx;
    if (streak.length > daily.length) daily = streak.slice();
  }
  const calendar = Array.from({ length: 1 + (Date.parse(end) - Date.UTC(year, 0, 1)) / ms }, (_, i) =>
    days.has(i) ? Math.round(days.get(i).minutes * 10) / 10 : null,
  );
  const months = names.slice(0, month(end) + 1).map((name, i) => {
    const items = runs.filter((r) => month(r.day) === i);
    return { label: short[i], name, count: items.length, km: total(items, 'km') };
  });
  const now = annual.at(-1);
  const d = {
    year,
    through: fmt(end) + ' ' + year,
    days: days.size,
    calendar,
    count: current.length,
    km: total(current, 'km'),
    distance: now.run_km,
    seconds: total(current, 'seconds'),
    daily,
    sports: ranked,
    profile: runningStory ? null : summary,
    months,
    top: top ? [{ day: fmt(top.day), km: top.km, seconds: top.seconds }] : [],
  };
  annual[0].partial = all[0].day !== annual[0].start;
  const outdoor = all.filter((r) => r.out);
  const history = !runningStory
    ? null
    : { annual, first: all[0].day, through: end, monthly: [{ outdoor: outdoor.length }] };
  return {
    d,
    history,
    locations: null,
    through: end,
    outdoor: outdoor.length,
    swimInfo,
    activityCards: true,
  };
}
// Rebuild every metric from the chosen rows. Never send excluded sports in links.
export function selectSports(rows, base, selected, unit, swimUnits) {
  const names = new Set(base.d.sports.map((s) => s.name));
  if (!selected.size || [...selected].some((name) => !names.has(name)))
    throw Error('Select at least one activity.');
  if (selected.size === names.size) return base;
  const subset = rows.filter((r) => selected.has(r.name));
  const requested = base.history?.annual.length || base.d.profile?.years?.length || 1;
  let span = requested;
  // A valid annual selection can be absent in a comparison year.
  const end = base.through;
  const years = new Set(
    subset.filter((r) => r.day.slice(5) <= end.slice(5)).map((r) => +r.day.slice(0, 4)),
  );
  if (Array.from({ length: span }, (_, i) => base.d.year - i).some((y) => !years.has(y))) span = 1;
  const recap = summarize(subset, end, span, unit, swimUnits);
  if (base.locations && selected.has('Running') && span === requested) recap.locations = base.locations;
  return recap;
}
export const normalize = (s) =>
  s
    .normalize('NFKD')
    .replace(/[^a-zA-Z]/g, '')
    .toLowerCase();
export function cityIndex(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const name = line.slice(2),
      country = line.slice(0, 2);
    if (!/^[a-zA-ZÀ-ÿ .'-]+$/.test(name) || !/^[a-zA-ZÀ-ÿ .'-]+$/.test(name.toUpperCase())) continue;
    map.set(normalize(name), { country, name });
  }
  return map;
}
export function places(rows, recap, index) {
  const start =
    recap.history?.annual[0].start || recap.d.year - (recap.d.profile?.years?.length || 1) + 1 + '-01-01';
  const found = new Map();
  for (const r of rows) {
    if (!r.out || r.day < start || r.day > recap.through) continue;
    const candidate = r.title.includes(' - ')
      ? r.title.split(' - ')[0]
      : r.title.match(/^(.+) Running$/i)?.[1];
    if (!candidate || !/^\p{L}[\p{L} .'-]{0,40}$/u.test(candidate)) continue;
    const key = normalize(candidate);
    const city = index.get(key) || index.get(key.replace(/gaon$/, 'gao'));
    if (!city) continue;
    found.set(city, (found.get(city) || 0) + 1);
  }
  return Array.from(found, ([city, runs]) => ({ ...city, runs })).sort(
    (a, b) => b.runs - a.runs || a.name.localeCompare(b.name),
  );
}
// The demo is synthetic and is never constructed from an imported file.
export function sample() {
  const rows = [];
  for (let i = 0; i < 142; i++) {
    const day = stamp(Date.UTC(2026, 0, 2 + Math.floor(i * 2.51)));
    const lift = i % 4 === 1,
      km = lift
        ? 0
        : i === 78
          ? 21.1
          : Math.round((4 + ((i * 17) % 51) / 10 + (i % 9 === 0 ? 4 : 0)) * 100) / 100;
    rows.push({
      day,
      name: lift ? 'Strength training' : 'Running',
      kind: lift ? 's' : 'r',
      out: !lift,
      seconds: lift ? 2830 : Math.round(km * 348),
      km,
      title: '',
      hasHR: true,
    });
  }
  return rows;
}

// The fragment is portable and unencrypted. Share only the visible summary,
// substituting a monthly ring for the private day-by-day training log.
export function pack({ d, history: h, locations, through, activityCards }, audio) {
  // v3 adds only the per-sport summaries that are missing from older stories.
  const extended = activityCards && (h || (d.profile && d.sports.length > 2));
  const run = d.sports.find((s) => s.name === 'Running'),
    lift = d.sports.find((s) => s.name === 'Strength training');
  const monthly = d.monthlyCounts || Array(12).fill(0);
  if (!d.monthlyCounts)
    d.calendar.forEach((v, i) => {
      if (v !== null) monthly[new Date(Date.UTC(d.year, 0, i + 1)).getUTCMonth()]++;
    });
  const streakKey = (sport) =>
    d.profile ? 1 + d.profile.leaders.findIndex((r) => r.name === sport) : sport[0];
  return [
    through,
    !!audio,
    d.days,
    d.count,
    +d.km.toFixed(3),
    Math.round(d.seconds),
    monthly,
    d.profile
      ? null
      : [run?.count || 0, +d.distance.toFixed(3), lift?.count || 0, Math.round(lift?.seconds || 0)],
    h || d.profile ? null : d.months.map((m) => [m.count, +m.km.toFixed(3)]),
    !h && !d.profile && d.top[0]
      ? [d.top[0].day, +d.top[0].km.toFixed(4), Math.round(d.top[0].seconds)]
      : null,
    !h && d.daily.length > 1 ? d.daily.map((t) => [t.day, t.month, streakKey(t.sport), t.count]) : [],
    h
      ? [
          h.first,
          ...h.annual.map((r) => [
            r.workouts,
            r.runs,
            +r.run_km.toFixed(4),
            +r.max_km.toFixed(4),
            r.long,
            r.half,
            r.five_pace,
          ]),
        ]
      : null,
    locations?.places.map((p) => [p.name, p.country, p.runs]) || [],
    ...(d.profile || extended ? [packProfile(d.profile)] : []),
    ...(extended ? [d.sports.slice(h ? 0 : 3).map(packSport)] : []),
  ];
}
function check(ok) {
  if (!ok) throw Error('Invalid recap link');
}
function num(v, max = 1e9) {
  check(Number.isFinite(v) && v >= 0 && v <= max);
  return v;
}
function int(v, max = 999999) {
  check(Number.isInteger(v));
  return num(v, max);
}
function list(v, max) {
  check(Array.isArray(v) && v.length <= max);
  return v;
}
export function unpack(value) {
  const [through, music, days, count, km, seconds, monthly, stats, months, top, streak, years, cities] =
    list(value, 15);
  check(valid(through) && typeof music === 'boolean');
  const year = +through.slice(0, 4);
  // The activity profile replaces the run-only fields used in the first link format.
  const extended = value.length === 15;
  const custom = value.length === 14 || (extended && !years);
  if (extended && years) check(value[13] === null);
  if (custom) check(!years && !months && !stats && !top);
  const [nr, dist, nl, time] = custom ? [0, 0, 0, 0] : list(stats, 4);
  const sports = [
    { name: 'Running', count: int(nr) },
    { name: 'Strength training', count: int(nl), seconds: num(time) },
  ].filter((s) => s.count);
  const d = {
    year,
    through: fmt(through) + ' ' + year,
    sports,
    count: int(count),
    days: int(days, 366),
    distance: num(dist),
    km: num(km),
    seconds: num(seconds),
    top: [],
    daily: [],
    calendar: [],
  };
  check(list(monthly, 12).length === 12 && days && count >= days);
  d.monthlyCounts = monthly;
  for (const n of monthly) d.calendar.push(...Array(30).fill(int(n, 31) ? n * 2 : null));
  d.months = (custom ? Array(month(through) + 1).fill([0, 0]) : years ? [[0, 0]] : list(months, 12)).map(
    ([count, km], i) => ({
      label: short[i],
      name: names[i],
      km: num(km),
      count: int(count),
    }),
  );
  check(d.months.length > 0);
  if (top) {
    const [day, km, seconds] = list(top, 3);
    check(typeof day === 'string' && /^\d\d [A-Za-z]{3}$/.test(day));
    d.top = [{ day, km: num(km), seconds: num(seconds) }];
  }
  if (!years && dist > 0) check(d.top[0]?.km > 0);
  if (!years && d.months.some((m) => m.km)) check(nr && d.top[0]?.km > 0);
  if (custom) {
    d.profile = unpackProfile(value[13], { check, num, int, list });
    d.sports = d.profile.leaders;
    check(d.profile.bins.length === d.months.length);
    const lead = d.sports[0];
    if (lead.name === 'Running') {
      d.distance = lead.km;
      d.top = [d.profile.best];
    }
  }
  if (extended) {
    const extra = list(value[14], 512).map((r) => unpackSport(r, { check, list, num, int }));
    d.sports = years ? extra : [...d.sports, ...extra];
    check(d.sports.length > 0 && new Set(d.sports.map((r) => r.name)).size === d.sports.length);
    check(total(d.sports, 'count') === d.count);
    if (custom) check(d.profile.sports === d.sports.length);
    else check(d.sports[0].name === 'Running' && d.sports[0].count === nr);
  }
  function streakSport(k) {
    if (!custom) return k === 'R' ? 'Running' : k === 'S' ? 'Strength training' : 'Other';
    return d.profile.leaders[int(k, d.profile.leaders.length) - 1]?.name || 'Other';
  }
  d.daily = list(streak, 366).map(([day, month, k, count]) => {
    check(short.includes(month));
    return {
      day: int(day, 31),
      month,
      sport: streakSport(k),
      count: int(count),
    };
  });
  let history = null;
  if (years) {
    const [first, ...series] = list(years, 4);
    check(valid(first) && series.length >= 2);
    const annual = series.map(([workouts, runs, km, max, long, half, pace], i) => {
      const start = year - series.length + i + 1 + '-01-01';
      check(int(workouts) > 0 && int(runs) > 0 && num(km) > 0 && num(max) > 0);
      return {
        start,
        workouts,
        runs,
        run_km: km,
        avg_km: km / runs,
        max_km: max,
        long: int(long),
        half: int(half),
        five_pace: pace === null ? null : num(pace, 1e8),
        partial: i === 0 && start !== first,
      };
    });
    history = { annual, first, through };
  }
  const matched = list(cities, 10).map(([name, country, runs]) => {
    check(
      typeof name === 'string' &&
        /^[a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ .'-]{0,30}$/.test(name) &&
        typeof country === 'string' &&
        /^[A-Z]{2}$/.test(country) &&
        int(runs) > 0,
    );
    return { name, country, runs };
  });
  const outdoor = total(matched, 'runs');
  if (history) history.monthly = [{ outdoor }];
  return {
    recap: {
      d,
      activityCards: extended,
      history,
      locations: matched.length ? { outdoor, through, places: matched } : null,
      through,
    },
    music,
  };
}
async function transform(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await r.read();
    if (done) break;
    size += value.length;
    if (size > 24000) {
      await r.cancel();
      throw Error('Recap is too large');
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
export async function encode(data) {
  const json = new TextEncoder().encode(JSON.stringify(data));
  if (json.length > 24000 || (data.length === 15 && data[14].length > 512))
    throw Error('Recap is too large');
  const bytes = await transform(json, new CompressionStream('deflate'));
  if (bytes.length > 10496) throw Error('Recap is too large');
  return (
    '#v' +
    (data.length - 12) +
    '.' +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '')
  );
}
export async function decode(hash) {
  check(/^#v[123]\./.test(hash) && hash.length < 14000);
  const bytes = Uint8Array.from(atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );
  const data = JSON.parse(
    new TextDecoder().decode(await transform(bytes, new DecompressionStream('deflate'))),
  );
  check(data.length === 12 + Number(hash[2]));
  return unpack(data);
}
