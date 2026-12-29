import { editYear } from './cut.mjs';
import { distance, months, modes, pad } from './data.mjs';

export function localTrails(rows, z, selected) {
  const cities = new Map();
  for (const r of z.routes)
    for (const c of [r.from, r.to]) {
      const key = c.point.join();
      if (!cities.has(key)) cities.set(key, { city: c, lines: [], km: 0 });
    }
  for (const r of rows) {
    if (r.year !== z.year || r.from || !r.trail || r.km > 65 || !selected.has(r.mode)) continue;
    const centre = r.trail[r.trail.length >> 1];
    let best,
      dist = 24;
    for (const item of cities.values()) {
      const d = distance(centre, item.city.point);
      if (d < dist) {
        best = item;
        dist = d;
      }
    }
    if (!best || best.lines.length >= 230) continue;
    const path = r.trail.filter((p) => distance(p, best.city.point) < 32);
    if (path.length > 2) {
      best.lines.push({ ...r, trail: path });
      best.km += r.km;
    }
  }
  return [...cities.values()]
    .filter((c) => c.lines.length > 2)
    .sort((a, b) => b.lines.length - a.lines.length)
    .slice(0, 2);
}

export const filmDuration = 84;
export function sequence(z) {
  const movie = editYear(z);
  if (movie) return movie;
  const entries = [];
  function add(type, name, span, options = {}) {
    const start = entries.at(-1)?.end || 0;
    entries.push({ type, name, start, end: start + span, ...options });
  }
  add('cover', 'Opening', 7.8);
  add('days', 'Days in motion', 4.2);
  // Preserve the same first three picks as the reel. Fill the remaining
  // slots with other modes, then different months, then the longest trips.
  const cities = z.cities || [];
  const slots = z.routes.length + cities.length > 8 ? 12 : z.routes.length + cities.length > 5 ? 8 : 6;
  const picked = new Set(z.routes.slice(0, 3));
  for (const key of ['ferry', 'rail', 'road', 'bike', 'foot', 'other', 'air']) {
    const r = z.routes.find((r) => r.mode === key);
    if (r) picked.add(r);
  }
  for (let i = 1; i <= 12; i++) {
    const r = z.routes.find((r) => +r.day.slice(0, 2) === i);
    if (r) picked.add(r);
  }
  for (const r of z.routes) picked.add(r);
  const ferry = z.groups.find((g) => g.key === 'ferry' && !z.routes.some((r) => r.mode === 'ferry'));
  const cuts = [...picked]
    .slice(0, slots - cities.length - Number(!!ferry))
    .map((r) => ({ type: 'trip', name: r.from.name + ' → ' + r.to.name, r, day: r.day }));
  for (const city of cities) {
    const first = city.lines.map((l) => l.day).sort()[0];
    cuts.push({ type: 'trails', city, day: first, name: city.city.name + ' trails' });
  }
  cuts.sort((a, b) => a.day.localeCompare(b.day));
  if (ferry) cuts.push({ type: 'mode', name: 'Ferry', group: ferry });
  const extra = [
    { type: 'pulse', name: 'Distance over time' },
    ...z.groups
      .filter((g) => g !== ferry)
      .slice(0, 3)
      .map((group) => ({ type: 'mode', name: modes[group.key][0], group })),
    { type: 'seasons', name: 'By quarter' },
    { type: 'week', name: 'Days of the week' },
    { type: 'mean', name: 'Per active day' },
    { type: 'longest', name: 'Longest activity' },
  ];
  while (cuts.length < slots) cuts.push(extra.shift());
  for (const [i, shot] of cuts.entries()) {
    const r = shot.r;
    if (r || shot.city) {
      shot.section = pad(i + 1) + '   /   ' + (r ? modes[r.mode][0] : 'City trails');
      shot.cue = r ? dateName(r.day) : 'Full year';
      shot.title = r ? r.to.name : shot.city.city.name;
      shot.sub = r ? r.from.name + ' to ' + r.to.name : 'Everyday journeys across the city';
      if (r)
        Object.assign(shot, {
          km: r.km,
          hero: r === z.routes[0],
          legs: [r],
          takes: [{ r, a: r === z.routes[0] ? 0.215 : 0.05, b: 0.925 }],
        });
    }
    add(shot.type, shot.name, 48 / slots, shot);
  }
  add('record', 'Biggest day', 4);
  add('months', 'Biggest month', 6);
  add('modes', 'By transport', 5.25);
  add('end', 'The full year', 8.75);
  return entries;
}
export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + pad(Math.floor(seconds % 60));
}
export const dateName = (day) => months[Number(day.slice(0, 2)) - 1].slice(0, 3) + ' ' + Number(day.slice(3));
