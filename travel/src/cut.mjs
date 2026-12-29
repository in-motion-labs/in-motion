import { distance, months, pad } from './data.mjs';
const sum = (legs) => legs.reduce((n, l) => n + l.km, 0);
const ordinal = (year, day) => (Date.parse(year + '-' + day + 'T00:00Z') - Date.UTC(year, 0, 1)) / 86400000;
const same = (a, b) => distance(a.point, b.point) < 53;
const region =
  typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const country = (stop) => (stop.cc ? (region?.of(stop.cc) ?? stop.cc) : '');
const delta = (a, b) => ((b.point[1] - a.point[1] + 540) % 360) - 180;
function direction(a, b) {
  const dx = delta(a, b) * Math.cos(((a.point[0] + b.point[0]) * Math.PI) / 360),
    dy = b.point[0] - a.point[0];
  return Math.abs(dx) > Math.abs(dy)
    ? dx > 0
      ? 'Eastbound'
      : 'Westbound'
    : dy > 0
      ? 'Northbound'
      : 'Southbound';
}
const labels = {
  air: 'By air',
  road: 'By road',
  rail: 'By rail',
  ferry: 'By ferry',
  foot: 'On foot',
  bike: 'By bike',
  other: 'In transit',
};
const nouns = {
  air: 'flight',
  road: 'road trip',
  rail: 'rail journey',
  ferry: 'crossing',
  foot: 'walk',
  bike: 'ride',
  other: 'journey',
};

export function filmName(z) {
  if (Math.abs(1 - z.total / 40075) < 0.07) return ['ONE', 'LAP'];
  if (z.groups.some((g) => g.key === 'ferry')) return ['COAST', 'LINES'];
  if (z.total >= 40075) return ['FULL', 'CIRCLE'];
  return z.groups[0].key === 'air' ? ['SKY', 'LINES'] : ['ON', 'ROUTE'];
}

// An edit groups actual activities in their recorded order. Returning through
// the same station or airport is a new leg, even on a previously shown route.
export function editYear(z) {
  const selected = z.routes.slice(0, 3);
  const mandatory = new Set(selected.map((r) => r.index));
  const main = z.routes.reduce((a, b) => (!a || b.km > a.km ? b : a), null);
  if (main) mandatory.add(main.index);
  const legs = z.journeys.filter(
    (r) =>
      r.km >= 50 ||
      r.mode === 'air' ||
      r.mode === 'ferry' ||
      (r.mode === 'rail' && r.km >= 28) ||
      mandatory.has(r.index),
  );
  // A harbour crossing is often too short to span two named cities. Only use
  // these trimmed, rounded lines when the viewer has opted into city trails.
  for (const { city, lines } of z.cities || []) {
    for (const line of lines) {
      if (line.mode !== 'ferry' || line.km < 5 || line.trail.length < 3) continue;
      const trace = line.trail;
      const [a, b] = [trace[0], trace.at(-1)];
      if (distance(a, b) < 1) continue;
      const outbound = distance(a, city.point) < distance(b, city.point);
      const stop = (point, near) => ({ name: near ? city.name : 'Ferry', cc: city.cc, point });
      legs.push({
        ...line,
        trace,
        harbour: city,
        id: 'water-' + city.point.join(),
        from: stop(a, outbound),
        to: stop(b, !outbound),
      });
    }
  }
  legs.sort((a, b) => a.day.localeCompare(b.day));
  if (!main || legs.length < 6) return null;
  const groups = [];
  for (const r of legs) {
    const prev = groups.at(-1),
      last = prev?.legs.at(-1);
    const gap = last ? ordinal(z.year, r.day) - ordinal(z.year, last.day) : Infinity;
    const hero = r.index === main.index;
    const inbound =
      last && distance(prev.legs[0].from.point, r.to.point) < Math.min(53, 0.36 * (last.km + r.km));
    const paired = last && same(last.to, r.from) && gap <= (inbound ? 12 : 3);
    const local = !!r.harbour;
    const separate =
      local !== !!last?.harbour ||
      (local && (r.harbour !== last?.harbour || gap > 0)) ||
      (!inbound && last?.mode !== r.mode && (gap > 0 || prev?.legs.length >= 2 || last.km < 65)) ||
      (!inbound && last?.mode === 'air' && last.km > 2400 && r.mode !== 'air');
    const isolated = hero || prev?.hero || (last?.mode === 'ferry') !== (r.mode === 'ferry');
    const multi = gap <= 1 || inbound || (r.mode === 'rail' && last?.mode === 'rail');
    if (
      !isolated &&
      !separate &&
      paired &&
      multi &&
      prev.legs.length < 4 &&
      !prev.returned &&
      (!inbound || r.km < 2800)
    ) {
      prev.legs.push(r);
      prev.returned = inbound;
    } else groups.push({ type: 'trip', day: r.day, legs: [r], hero });
  }
  // Reserve slots for priority routes and for geographic and seasonal variety.
  const used = new Set(),
    seen = new Set();
  for (const [j, g] of groups.entries()) {
    const r = g.legs[0];
    const key = r.day.slice(0, 2);
    const fresh = !used.has(key);
    used.add(key);
    const first = g.legs.some((r) => !seen.has(r.id));
    g.legs.forEach((r) => seen.add(r.id));
    g.score =
      Number(g.legs.some((r) => mandatory.has(r.index))) * 1e6 +
      (j === 0 || j === groups.length - 1 ? 3000 : 0) +
      (g.legs.some((l) => l.mode === 'ferry') ? 2000 : 0) +
      (fresh ? 280 : 0) +
      (first ? 520 : 0) +
      Math.min(590, Math.sqrt(sum(g.legs)) * 8) +
      38 * g.legs.length +
      (new Set(g.legs.map((l) => l.mode)).size > 1 ? 470 : 0) +
      (g.legs.some((l) => l.km > 2400) ? 750 : 0) -
      (g.legs.every((l) => l.km < 78) && !g.legs.some((l) => l.mode === 'ferry') ? 510 : 0);
  }
  const chosen = new Set();
  const counts = new Map();
  // Give repeated commutes a little less screen time than new destinations.
  for (const g of [...groups].sort((a, b) => b.score - a.score)) {
    const key = g.legs[0].id;
    const n = counts.get(key) || 0;
    counts.set(key, n + 1);
    if (n > 0 && g.score < 3000) g.score -= n * 530;
  }
  for (const g of [...groups].sort((a, b) => b.score - a.score)) {
    if (chosen.size === 14 || (chosen.size >= 9 && g.score < 450)) break;
    chosen.add(g);
  }
  const cuts = groups.filter((g) => chosen.has(g));
  const featuredCities = z.cities ?? [];
  for (const city of featuredCities) {
    const stop = city.city;
    let where = cuts.findIndex((g) => g.legs?.some((r) => same(r.to, stop)));
    const startsHere = cuts[0].legs && same(cuts[0].legs[0].from, stop);
    if (startsHere) where = -1;
    else if (where < 0) continue;
    const after = cuts[where];
    const day = after?.legs.at(-1).day ?? '01-01';
    cuts.splice(where + 1, 0, { type: 'trails', city, day, name: stop.name + ' trails' });
  }
  const previous = new Set();
  const home = legs[0].from;
  let section = '',
    groupIndex = 0;
  for (const [i, g] of cuts.entries()) {
    const next = cuts[i + 1];
    if (g.type === 'trails') {
      g.title = g.city.city.name;
      const cityModes = [...new Set(g.city.lines.map((l) => l.mode))].map((k) => labels[k].toLowerCase());
      g.sub =
        cityModes.length > 1
          ? cityModes[0][0].toUpperCase() +
            cityModes[0].slice(1) +
            (cityModes.length === 2 ? ' and ' : ', ') +
            cityModes.slice(1).join(' and ')
          : 'Everyday journeys across the city';
      g.cue = 'City trails    /    Full year';
      g.region = country(g.city.city) || 'City trails';
      g.weight = 4;
    } else {
      const first = g.legs[0],
        last = g.legs.at(-1),
        via = g.legs.length > 1 ? first.to : null;
      let destination = g.returned
        ? g.legs.reduce((a, b) =>
            distance(first.from.point, a.to.point) > distance(first.from.point, b.to.point) ? a : b,
          ).to
        : last.to;
      if (
        g.returned &&
        distance(destination.point, last.from.point) < 25 &&
        (last.from.pop || 0) > (destination.pop || 0) * 3
      )
        destination = last.from;
      const mode = first.mode;
      const multi = new Set(g.legs.map((r) => r.mode)).size > 1;
      g.r = g.legs.find((r) => mandatory.has(r.index)) || first;
      g.name =
        g.legs.length === 1
          ? first.from.name + ' → ' + last.to.name
          : destination.name + (g.returned ? ' round trip' : ' via ' + via.name);
      g.km = sum(g.legs);
      g.title = destination.name;
      g.region = country(destination) || direction(first.from, destination);
      const regionName = g.region;
      const month = months[+g.day.slice(0, 2) - 1];
      g.cue = g.hero
        ? 'Longest leg'
        : !next
          ? 'Final ' + nouns[last.mode]
          : g.returned
            ? 'Round trip'
            : g.legs.length > 1
              ? multi
                ? 'Connections'
                : g.legs.length + ' legs'
              : month;
      if (g.hero) g.region = direction(first.from, destination);
      else if (!next || (same(destination, home) && i > cuts.length * 0.7)) g.region = 'The return';
      if (previous.has(destination.point.join()) && !g.returned && !g.hero && destination.name.length < 11)
        g.title = 'Back to ' + destination.name;
      if (g.returned) {
        g.sub = multi
          ? first.from.name +
            ' to ' +
            destination.name +
            ' ' +
            labels[mode].toLowerCase() +
            '. Back ' +
            labels[last.mode].toLowerCase() +
            '.'
          : 'From ' + first.from.name + ' and back ' + labels[mode].toLowerCase();
      } else if (via) {
        g.sub = first.from.name + ' to ' + last.to.name + ' via ' + via.name;
      } else {
        g.sub =
          first.from.name + ' to ' + destination.name + (g.hero ? '' : ' ' + labels[mode].toLowerCase());
        if (!g.hero && next && regionName !== g.region) g.cue = month;
      }
      previous.add(first.from.point.join());
      previous.add(destination.point.join());
      if (first.harbour) {
        g.name = first.harbour.name + ' ferry';
        g.title = first.harbour.name;
        g.cue = 'By ferry';
        g.sub = g.legs.length === 2 ? 'Out on the water and back' : 'Across the water';
      } else if (!g.hero && g.km > 4800 && mode === 'air') {
        g.title = direction(first.from, destination);
        g.region = g.title;
      }
      g.weight = g.hero
        ? 9.9
        : Math.min(
            6,
            2.75 +
              0.87 * (g.legs.length - 1) +
              (g.km > 4800 ? 3.25 : g.km > 2200 ? 1.15 : 0) +
              (g.legs[0].mode === 'ferry' ? 0.55 : 0),
          );
    }
    g.reverse = i % 2 === 1;
    if (section !== g.region) {
      section = g.region;
      groupIndex++;
    }
    g.section = pad(groupIndex) + '   /   ' + section;
  }
  // Position the longest take near the middle of the film when both sides fit.
  const anchor = cuts.findIndex((c) => c.hero);
  const marks = [
    [0, 7.8],
    [cuts.length, 75.25],
  ];
  if (anchor >= 5 && anchor <= 8 && cuts.length - anchor >= 6 && cuts.length - anchor <= 11)
    marks.splice(1, 0, [anchor, 32.8], [anchor + 1, 44]);
  for (let j = 1; j < marks.length; j++) {
    const [a, from] = marks[j - 1],
      [b, to] = marks[j];
    const factor = (to - from) / cuts.slice(a, b).reduce((v, s) => v + s.weight, 0);
    let wall = from;
    for (let i = a; i < b; i++) {
      const g = cuts[i];
      g.start = wall;
      wall = i === b - 1 ? to : Math.round((wall + factor * g.weight) * 20) / 20;
      g.end = wall;
      if (g.legs) {
        const lead = g.hero ? 0.235 : 0.04;
        const weights = g.legs.map((r) => 0.4 + Math.sqrt(r.km / g.km));
        const total = weights.reduce((a, b) => a + b, 0);
        // Allow the calendar to cross any intervening days before departure.
        const hold = Math.min(0.06, 0.16 / (g.end - g.start));
        const motion = 0.925 - lead - hold * (g.legs.length - 1);
        let time = lead;
        g.takes = g.legs.map((r, k) => {
          if (k) time += hold;
          const a = time;
          time += (weights[k] * motion) / total;
          return { r, a, b: time };
        });
      }
    }
  }
  return [
    { type: 'cover', name: 'Opening', start: 0, end: 7.8 },
    ...cuts,
    { type: 'end', name: 'The full year', start: 75.25, end: 84 },
  ];
}

export function yearClock(z) {
  const n = (Date.UTC(z.year + 1, 0, 1) - Date.UTC(z.year, 0, 1)) / 86400000;
  const dates = Array.from({ length: n }, (_, j) =>
    new Date(Date.UTC(z.year, 0, 1 + j)).toISOString().slice(5, 10),
  );
  let total = 0;
  const history = [0];
  const bars = dates.map((day) => {
    const km = z.days[day] || 0;
    total += km;
    history.push(total);
    return 3 + 31 * (Math.log1p(km) / 9) ** 1.9;
  });
  const active = Object.keys(z.days).sort();
  const first = Math.max(0, dates.indexOf(active[0])),
    last = Math.max(first, dates.indexOf(active.at(-1)));
  const parts = z.scenes.flatMap((s) =>
    (s.takes || []).map(({ r, a, b }) => ({
      day: Math.max(0, dates.indexOf(r.day)),
      km: r.km,
      a: s.start + (s.end - s.start) * a,
      b: s.start + (s.end - s.start) * b,
    })),
  );
  const totals = {},
    sofar = {};
  for (const p of parts) totals[p.day] = (totals[p.day] || 0) + p.km;
  const knots = [[7.8, first]];
  for (const p of parts) {
    const v = sofar[p.day] || 0;
    knots.push([p.a, p.day + v / totals[p.day]]);
    sofar[p.day] = v + p.km;
    knots.push([p.b, p.day + (0.999 * sofar[p.day]) / totals[p.day]]);
  }
  knots.push([75.25, last + 0.9999]);
  return { n, history, dates, first, last, bars, knots };
}
