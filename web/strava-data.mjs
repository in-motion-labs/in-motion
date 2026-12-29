import Papa from 'papaparse';
import { readUnit } from './sports.mjs';

// Only these labels can reach the gallery. A title, gear name or unfamiliar
// value in Activity Type must never become text printed on a card.
const sports = new Map();
const timed = new Set([
  'Strength training',
  'Workout',
  'Yoga',
  'Pilates',
  'HIIT',
  'CrossFit',
  'Badminton',
  'Tennis',
  'Table Tennis',
  'Squash',
  'Racquetball',
  'Pickleball',
  'Padel',
  'Basketball',
  'Volleyball',
  'Boxing',
  'Meditation',
  'Dance',
  'Climbing',
  'Bouldering',
  'Elliptical',
  'Stair Stepping',
]);
const sportKey = (s) => s.toLowerCase().replace(/[\s_-]+/g, '');
for (const [label, ...aliases] of [
  ['Running', 'Run', 'Trail Run', 'Virtual Run', 'Treadmill Run', 'Track Run'],
  ['Cycling', 'Ride', 'Gravel Ride', 'Mountain Bike Ride', 'Virtual Ride', 'Indoor Ride', 'Bike'],
  ['E-bike', 'E-Bike Ride', 'E-Mountain Bike Ride', 'Electric Bike Ride'],
  ['Walking', 'Walk'],
  ['Hiking', 'Hike', 'Trekking'],
  ['Rucking', 'Ruck'],
  ['Swimming', 'Swim', 'Pool Swim', 'Open Water Swim'],
  ['Strength training', 'Weight Training', 'Weightlifting', 'Strength'],
  ['HIIT', 'High Intensity Interval Training'],
  ['CrossFit'],
  ['Workout'],
  ['Yoga'],
  ['Pilates'],
  ['Elliptical'],
  ['Stair Stepping', 'Stair Stepper'],
  ['Dance'],
  ['Boxing'],
  ['Meditation'],
  ['Rowing', 'Row', 'Virtual Row'],
  ['Kayaking'],
  ['Canoeing', 'Canoe'],
  ['Sailing', 'Sail'],
  ['Stand up paddling', 'Paddleboarding'],
  ['Surfing', 'Surf'],
  ['Windsurfing', 'Windsurf'],
  ['Kitesurfing', 'Kitesurf'],
  ['Water skiing'],
  ['Dragon boat'],
  ['Climbing', 'Rock Climbing'],
  ['Bouldering'],
  ['Wheelchair'],
  ['Handcycling', 'Handcycle'],
  ['Golf'],
  ['Soccer', 'Football'],
  ['Basketball'],
  ['Volleyball'],
  ['Baseball'],
  ['Rugby'],
  ['Tennis'],
  ['Table Tennis'],
  ['Pickleball'],
  ['Badminton'],
  ['Squash'],
  ['Racquetball'],
  ['Padel'],
  ['Alpine skiing', 'Alpine Ski'],
  ['Backcountry skiing', 'Backcountry Ski'],
  ['Nordic skiing', 'Nordic Ski', 'Cross Country Ski'],
  ['Roller skiing', 'Roller Ski'],
  ['Snowboarding', 'Snowboard'],
  ['Snowshoeing', 'Snowshoe'],
  ['Skateboarding', 'Skateboard'],
  ['Ice skating', 'Ice Skate'],
  ['Inline skating', 'Inline Skate'],
  ['Velomobile'],
  ['Multisport', 'Triathlon'],
]) {
  for (const alias of [label, ...aliases]) sports.set(sportKey(alias), label);
}

const months = new Map([['sept', 8]]);
for (const [
  index,
  month,
] of 'january february march april may june july august september october november december'
  .split(' ')
  .entries()) {
  months.set(month, index);
  months.set(month.slice(0, 3), index);
}
const layoutError = 'Choose the original English activities.csv from your Strava account export.';
const damaged =
  'This CSV has broken columns or quotes. Extract activities.csv again from the original archive.';
const maxBytes = 12 * 1024 * 1024;

// Strava's English export contains UTC wall times without an offset. Parse
// explicitly so neither browser locale nor machine time zone changes them.
function startTime(input) {
  const text = input.replace(/[\u00a0\u202f ]+/g, ' ');
  const english = text.match(
    /^(?:([a-z]{3,9}) (\d{1,2}),?|(\d{1,2}) ([a-z]{3,9})) (\d{4}),? (\d{1,2}:\d\d(?::\d\d)?(?: ?[ap]m)?)$/i,
  );
  const iso =
    !english &&
    text.match(/^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(?:Z|([+-])(\d\d):?(\d\d))?)?$/);
  if (!english && !iso) return null;
  const year = Number(english ? english[5] : iso[1]);
  const month = english ? months.get((english[1] || english[4]).toLowerCase()) : Number(iso[2]) - 1;
  const day = Number(english ? english[2] || english[3] : iso[3]);
  const time = (english ? english[6] : iso[4]) || '00:00';
  const period = time.slice(-2).toLowerCase();
  let [hour, minute, second = 0] = time
    .replace(/ ?[ap]m$/i, '')
    .split(':')
    .map(Number);
  if (period === 'am' || period === 'pm') {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (period === 'pm' ? 12 : 0);
  }
  if (year < 1900 || year > 2099 || hour > 23 || minute > 59 || second >= 60) return null;
  const utc = new Date(Date.UTC(year, month, day, hour, minute, second));
  if (utc.getUTCMonth() !== month || utc.getUTCDate() !== day) return null;
  if (iso && !iso[4]) return input; // A date alone has no instant to convert.
  if (iso && iso[5]) {
    const hours = Number(iso[6]),
      minutes = Number(iso[7]);
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes)) return null;
    utc.setUTCMinutes(utc.getUTCMinutes() - (iso[5] === '-' ? -1 : 1) * (hours * 60 + minutes));
  }
  return utc.getTime();
}

// Recalculate dates from normalized instants only. No CSV, activity IDs or
// private text are needed after the first pass. Date-only rows never shift.
export function setCalendar(rows, timeZone) {
  let calendar;
  try {
    calendar = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    throw Error('Choose a valid time zone.');
  }
  for (const row of rows) {
    if (typeof row.start === 'string') {
      row.day = row.start;
      row.clock = '';
    } else {
      const parts = {};
      for (const { type, value } of calendar.formatToParts(row.start)) parts[type] = value;
      if (!/^(19|20)\d\d$/.test(parts.year)) throw Error('Choose a time zone with dates from 1900 to 2099.');
      row.day = [parts.year, parts.month, parts.day].join('-');
      row.clock = parts.hour + ':' + parts.minute;
    }
  }
  rows.sort((a, b) => a.day.localeCompare(b.day) || a.line - b.line);
  return rows;
}

function decimal(value) {
  return /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(value) ? Number(value.replaceAll(',', '')) : NaN;
}
function duration(value) {
  if (!value.includes(':')) return decimal(value);
  if (!/^(?:\d+:)?\d+:[0-5]\d(?:\.\d+)?$/.test(value)) return NaN;
  const parts = value.split(':').map(Number);
  return parts.slice(1).every((n) => n < 60) ? parts.reduce((s, n) => s * 60 + n, 0) : NaN;
}
function columns(header) {
  const names = header.map((v) => v.trim().toLowerCase());
  const find = (name, required = false) => {
    const index = names.indexOf(name);
    if ((required && index < 0) || names.lastIndexOf(name) !== index) throw Error(layoutError);
    return index;
  };
  const id = find('activity id', true);
  const date = find('activity date', true);
  const sport = find('activity type', true);
  const moving = find('moving time');
  const units = [find('distance unit'), find('distance units')].filter((i) => i >= 0);
  if (units.length > 1) throw Error(layoutError);
  const elapsed = [],
    distance = [];
  let elevation;
  for (const [index, name] of names.entries()) {
    if (name === 'elapsed time') elapsed.push(index);
    const match = name.match(/^distance(?:\s*[(\[]([a-z]+)[)\]])?$/);
    if (match) distance.push({ index, unit: readUnit(match[1]) });
    if (/^distance[._]\d+$/.test(name)) throw Error(layoutError);
    const climb = name.match(/^elevation gain(?:\s*[(\[](m|ft)[)\]])?$/);
    if (climb) elevation = { index, unit: climb[1] };
  }
  if (!elapsed.length || elapsed.length > 2 || !distance.length || distance.length > 2)
    throw Error(layoutError);
  // The first Distance is the display value. The second belongs to the
  // raw metrics block with Moving Time or a repeated Elapsed Time.
  const [display, raw] = distance;
  if (raw && !raw.unit) {
    if (
      raw.index !== moving + 1 &&
      !(elapsed.length === 2 && display.index < elapsed[1] && elapsed[1] < raw.index)
    )
      throw Error(layoutError);
    raw.unit = 'm';
  }
  return { id, date, sport, moving, unit: units[0], elapsed, display, raw, elevation, width: names.length };
}

function readDistance(value, columnUnit, fallback) {
  const pair = value.match(/^([\d.,]+)\s*([a-z]+\.?)?$/i);
  if (!pair) return null;
  const km = decimal(pair[1]);
  const tag = readUnit(pair[2]);
  if (tag && columnUnit && tag !== columnUnit) return null;
  const explicitUnit = tag || columnUnit || fallback;
  const limit = { km: 100000, mi: 100000, m: 1e8, yd: 1e8 };
  if (!(km >= 0 && km <= limit[explicitUnit])) return null;
  return { km, explicitUnit, ambiguous: !tag && !columnUnit && km > 0 };
}

export function readStravaCSV(text, { timeZone = 'UTC', unit = 'km', swimUnit = unit } = {}) {
  if (typeof text !== 'string' || !text.trim()) throw Error(layoutError);
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)
    throw Error('Choose an activities.csv of 12 MiB or less.');
  if (![unit, swimUnit].every((u) => ['m', 'yd', 'km', 'mi'].includes(u)))
    throw Error('Check the distance unit.');
  const seen = new Map();
  const result = { rows: [], duplicates: 0, skipped: 0, fallbacks: 0, ambiguous: 0, unknown: 0 };
  let header,
    line = 0,
    records = 0;
  // Reading arrays avoids automatic renaming of repeated labels. Process one
  // record at a time and never retain titles, notes, file paths or GPS data.
  Papa.parse(text, {
    header: false,
    delimiter: ',',
    step({ data, errors }) {
      line++;
      if (errors.length) throw Error(damaged);
      if (data.length === 1 && !data[0].trim()) return;
      if (!header) {
        if (data.length > 256) throw Error(layoutError);
        header = columns(data);
        return;
      }
      if (++records > 50000) throw Error('Choose an export with up to 50,000 workouts.');
      if (data.length !== header.width) throw Error(damaged);
      const { id, date, sport, moving, elapsed, display, raw, elevation } = header;
      const get = (i) => data[i]?.trim() || '';
      const activity = get(id);
      if (!/^\d{1,32}$/.test(activity) || !get(sport)) {
        result.skipped++;
        return;
      }
      // Keep IDs as strings. Comparing only the fields used by the recap also
      // avoids copying unrelated personal data into the duplicate index.
      const key = JSON.stringify(
        [date, sport, ...elapsed, moving, display.index, raw?.index, header.unit, elevation?.index].map(get),
      );
      if (seen.has(activity)) {
        if (seen.get(activity) !== key)
          throw Error('Two activities with the same ID disagree. Use a fresh Strava export.');
        result.duplicates++;
        return;
      }
      seen.set(activity, key);
      const start = startTime(get(date));
      const elapsedSeconds = duration(get(elapsed.at(-1)) || get(elapsed[0]));
      const movingSeconds = duration(get(moving));
      const rawValue = raw && get(raw.index);
      const value = get(display.index);
      const name = sports.get(sportKey(get(sport))) || 'Other';
      const fallback = name === 'Swimming' ? swimUnit : unit;
      const distance = rawValue
        ? readDistance(rawValue, raw.unit, fallback)
        : readDistance(value || '0', display.unit || readUnit(get(header.unit)), fallback);
      if (start === null || !distance || !(elapsedSeconds >= 0 && elapsedSeconds <= 31536000)) {
        result.skipped++;
        return;
      }
      const { km, explicitUnit, ambiguous } = distance;
      const useMoving = km > 0 && !timed.has(name) && movingSeconds > 0 && movingSeconds <= elapsedSeconds;
      const seconds = useMoving ? movingSeconds : elapsedSeconds;
      if (!seconds && !km) {
        result.skipped++;
        return;
      }
      if (!useMoving && seconds > 0) result.fallbacks++;
      if (ambiguous) result.ambiguous++;
      if (name === 'Other') result.unknown++;
      const ascent = elevation && (raw || elevation.unit) ? decimal(get(elevation.index)) : 0;
      result.rows.push({
        start,
        line,
        name,
        km,
        explicitUnit,
        ambiguous,
        seconds,
        kind: name === 'Running' ? 'r' : name === 'Strength training' ? 's' : 'o',
        ascent: ascent >= 0 && ascent <= 1e7 ? ascent : 0,
        climbUnit: elevation?.unit || 'm',
        swim: null,
        out: false,
        hasHR: false,
        title: '',
        reps: 0,
        sets: 0,
        calories: 0,
      });
    },
  });
  if (!header) throw Error(layoutError);
  if (!result.rows.length)
    throw Error('No usable activities found. Check dates, times and distances in the English Strava export.');
  setCalendar(result.rows, timeZone);
  return result;
}
