import { drawCinema } from './cinema.mjs';
import { arc, pin, project, ease, clamp, stars, greatCircle } from './globe.mjs';
import { fmt, modes, months, pad } from './data.mjs';
import { clock, dateName, filmDuration } from './sequence.mjs';
let coast = [],
  sky;
export async function loadCoast() {
  const bytes = new DataView(await (await fetch('./coast.bin')).arrayBuffer());
  const list = [];
  for (let i = 0; i < bytes.byteLength;) {
    const n = bytes.getInt32(i, true);
    let x = bytes.getInt32(i + 4, true),
      y = bytes.getInt32(i + 8, true);
    i += 12;
    const points = [[x / 1000, y / 1000]];
    for (let j = 1; j < n; j++) {
      x += bytes.getInt16(i, true);
      y += bytes.getInt16(i + 2, true);
      i += 4;
      points.push([x / 1000, y / 1000]);
    }
    const a = points.map((p) => p[0]),
      b = points.map((p) => p[1]);
    list.push({ points, s: Math.min(...a), n: Math.max(...a), w: Math.min(...b), e: Math.max(...b) });
  }
  coast = list;
}
const ink = '#050913',
  lime = '#c2ff57',
  pale = '#adbed3',
  white = '#f8fbff';
const dayKey = (y, i) => new Date(Date.UTC(y, 0, 1 + i)).toISOString().slice(5, 10);
function grid(c, cam, overlay = 0) {
  if (!overlay) {
    const g = c.createRadialGradient(cam.x, cam.y, 0, cam.x, cam.y, 930);
    g.addColorStop(0, '#102d46');
    g.addColorStop(1, ink);
    c.fillStyle = g;
    c.fillRect(0, 0, 1920, 1080);
    c.lineWidth = 1;
    c.strokeStyle = '#99cbff17';
    c.beginPath();
    for (let i = -20; i < 20; i++) {
      const x = cam.x + i * 68,
        y = cam.y + i * 68;
      c.moveTo(x, 0);
      c.lineTo(x, 1080);
      c.moveTo(0, y);
      c.lineTo(1920, y);
      c.fillStyle = '#acd0ff40';
      for (let j = -8; j < 9; j++) c.fillRect(x - 1, cam.y + 68 * j - 1, 2, 2);
    }
    c.stroke();
  }
  const a = 54000 / cam.r,
    b = 110000 / (cam.r * Math.max(0.04, Math.cos((cam.lat * Math.PI) / 180)));
  c.beginPath();
  for (const seg of coast) {
    if (
      seg.n < cam.lat - a ||
      seg.s > cam.lat + a ||
      [0, 360, -360].every((k) => seg.e + k < cam.lon - b || seg.w + k > cam.lon + b)
    )
      continue;
    for (let j = 0; j < seg.points.length; j++) {
      const [x, y] = project(cam, seg.points[j]);
      if (!j) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
  }
  c.strokeStyle = overlay ? 'rgba(54,132,174,' + 0.54 * overlay + ')' : '#65a3cb';
  c.lineWidth = 1.4;
  c.stroke();
}
export function drawFull(canvas, planet, z, unit, seconds) {
  const c = canvas.getContext('2d', { alpha: false }),
    scale = canvas.width / 1920;
  const scenes = z.scenes;
  const i = scenes.findLastIndex((x) => x.start <= seconds);
  const shot = scenes[i],
    { type, start, end, group } = shot;
  if (shot.type === 'cover' || shot.type === 'end' || shot.takes || shot.type === 'trails')
    return drawCinema(canvas, planet, z, unit, seconds, shot, grid);
  const t = seconds - start,
    d = end - start,
    k = clamp(t / d),
    intro = ease(t / 0.62),
    reveal = ease(k / 0.65);
  const accent = modes[group?.key]?.[1] || lime;
  const focus = z.routes[0],
    days = Object.keys(z.days).length;
  const [lat, lon] = focus ? greatCircle(focus.from.point, focus.to.point)(0.5) : [23, 38];
  c.save();
  c.scale(scale, scale);
  c.fillStyle = ink;
  c.fillRect(0, 0, 1920, 1080);
  sky ??= stars(2160, 1080, 5400);
  c.drawImage(sky, -seconds * 2, 0);
  function word(str, x, y, size, color = white, font = 'Display', width = 720, align = 'left', tracking = 0) {
    c.save();
    c.translate(x, y);
    c.font =
      (font === 'Display' ? 700 : font === 'Sans' ? 600 : 500) + ' ' + size + 'px ' + font + ', sans-serif';
    c.textAlign = align;
    c.letterSpacing = tracking + 'px';
    c.fillStyle = color;
    if (font === 'Display') c.transform(1, 0, -0.095, 1, 0, 0);
    c.fillText(String(str), 0, 0, width);
    c.restore();
  }
  function mono(str, x, y, color = pale, width = 720, align = 'left', size = 24) {
    word(str.toUpperCase(), x, y, size, color, 'Mono', width, align, 2);
  }
  function line(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function distanceText(v) {
    return fmt(v, unit) + ' ' + unit;
  }
  function headline(title, main, sub, description, detail) {
    c.save();
    c.globalAlpha = intro;
    c.translate(-48 * (1 - intro), 0);
    mono(title, 106, 326, accent, 678);
    word(main, 94, 485, 164, white, 'Display', 702);
    word(sub, 94, 640, 158, accent, 'Display', 695);
    word(description, 106, 715, 36, white, 'Sans', 692);
    if (detail) mono(detail, 107, 774, pale, 676, 'left', 22);
    c.restore();
  }
  function overview() {
    const phase = planet.fast ? k - 0.5 : 0;
    const cam = {
      x: 1340,
      y: 523,
      r: 413 + (planet.fast ? 65 * (1 - ease(k * 2.6)) + 18 * k : 0),
      lat: lat * 0.79,
      lon: lon + phase * 19,
    };
    planet.draw(c, cam);
    const routes = z.routes.slice(0, 26);
    for (let j = routes.length - 1; j >= 0; j--) {
      const leg = routes[j],
        color = modes[leg.mode][1];
      const f = ease((k * 1.64 - (0.62 * j) / routes.length) / 0.86);
      if (!f) continue;
      arc(
        c,
        cam,
        leg.from.point,
        leg.to.point,
        f,
        color,
        2.8,
        j === 0 && f < 1 ? 45 : 0,
        leg.mode === 'air',
        j < 4 ? 0.98 : 0.68,
      );
      pin(c, cam, leg.from, 0, 0, 13, color);
      if (f > 0.91) pin(c, cam, leg.to, 0, 0, 13, color);
    }
  }
  function calendar(y, progress, until) {
    const N = (Date.UTC(z.year + 1, 0, 1) - Date.UTC(z.year, 0, 1)) / 86400000;
    let cursor = 0;
    for (let j = 0; j < N; j++) {
      const key = dayKey(z.year, j),
        v = z.days[key] || 0;
      const x = 106 + (1708 * j) / N;
      const h = 5 + 69 * Math.pow(v / Math.max(0.01, z.busiest[1]), 0.34);
      if (+key.slice(3) === 1)
        mono(months[+key.slice(0, 2) - 1].slice(0, 3), x, y + 36, pale, 68, 'left', 17);
      const active = until ? key <= until : j / N <= progress;
      if (active) cursor = x;
      line(x, y - h, 2.7, h, active ? (v ? accent : '#53667c') : '#28384f');
    }
    line(cursor, y - 89, 3, 95, white);
  }
  function bars(labels, values, hot) {
    const max = Math.max(0.01, ...values),
      step = 864 / labels.length;
    values.forEach((v, j) => {
      const f = ease((k - (0.27 * j) / values.length) / 0.5);
      const h = (439 * v * f) / max,
        x = 907 + j * step;
      line(x, 768 - h, step * 0.7, Math.max(3, h), j === hot ? lime : '#6399bb');
      mono(labels[j], x + step * 0.35, 809, j === hot ? white : pale, step * 0.87, 'center', 20);
      if (v > 0)
        word(
          fmt(v, unit),
          x + step * 0.35,
          751 - h,
          21,
          j === hot ? lime : white,
          'Mono',
          step * 0.86,
          'center',
        );
    });
  }
  if (['months', 'week', 'seasons', 'modes', 'pulse'].includes(type)) {
    if (type === 'modes') {
      headline(
        'Distance by transport',
        'HOW I',
        'MOVED',
        distanceText(z.total * reveal),
        z.count + ' recorded activities',
      );
      const step = Math.min(119, 686 / z.groups.length);
      z.groups.forEach(({ key, km, count }, j) => {
        const color = modes[key][1],
          y = 548 - ((z.groups.length - 1) * step) / 2 + j * step;
        const f = ease((k - (0.25 * j) / z.groups.length) / 0.51);
        word(modes[key][0], 901, y, 35, white, 'Sans', 255);
        mono(fmt(count) + ' legs', 1228, y, pale, 202, 'center', 20);
        word(distanceText(km * f), 1780, y, 34, color, 'Mono', 355, 'right');
        line(901, y + 20, 879, 9, '#192d42');
        line(901, y + 20, (879 * f * km) / Math.max(0.001, z.groups[0].km), 9, color);
      });
    } else if (type === 'pulse') {
      headline(
        'Cumulative distance',
        'THE YEAR',
        'SO FAR',
        distanceText(z.total * reveal),
        days + ' days in motion',
      );
      const dates = Object.keys(z.days).sort();
      let sum = 0;
      c.beginPath();
      c.moveTo(907, 755);
      for (let j = 0; j < dates.length && j < Math.ceil(reveal * dates.length); j++) {
        sum += z.days[dates[j]];
        c.lineTo(907 + (856 * (j + 1)) / dates.length, 755 - (458 * sum) / Math.max(0.01, z.total));
      }
      c.strokeStyle = accent;
      c.lineWidth = 6;
      c.stroke();
      mono('Recorded days', 907, 809);
    } else {
      const week = type === 'week',
        season = type === 'seasons';
      const labels = week
        ? 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')
        : season
          ? ['Q1', 'Q2', 'Q3', 'Q4']
          : months.map((m) => m.slice(0, 3));
      const values = week
        ? z.weekdays
        : season
          ? [0, 3, 6, 9].map((m) => z.monthly.slice(m, m + 3).reduce((a, b) => a + b))
          : z.monthly;
      const peak = values.indexOf(Math.max(...values));
      const title = week ? 'Weekday' : season ? 'Quarter' : 'Month';
      const name = week
        ? 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')[peak]
        : season
          ? labels[peak]
          : months[peak];
      headline(
        'Distance by ' + title,
        'BIGGEST',
        title.toUpperCase(),
        name + '   /   ' + distanceText(values[peak] * reveal),
        'Across ' + z.year,
      );
      bars(labels, values, peak);
    }
  } else {
    overview();
    if (type === 'days')
      headline(
        'The calendar',
        Math.round(days * reveal),
        'DAYS',
        fmt(z.count) + ' recorded activities',
        z.groups.length + ' transport groups',
      );
    if (type === 'record')
      headline(
        'Biggest day',
        dateName(z.busiest[0]).toUpperCase(),
        String(z.year),
        distanceText(z.busiest[1] * reveal),
        'Recorded in one day',
      );
    if (type === 'mean')
      headline(
        'Per active day',
        'DAILY',
        'AVERAGE',
        distanceText((z.total * reveal) / days),
        days + ' days in motion',
      );
    if (type === 'longest')
      headline(
        'Personal record',
        'LONGEST',
        'ACTIVITY',
        distanceText(z.longest * reveal),
        'Single recorded segment',
      );
    if (group)
      headline(
        'By transport',
        modes[group.key][0].toUpperCase(),
        fmt(group.count) + ' LEGS',
        distanceText(group.km * reveal),
        Math.round((100 * group.km) / Math.max(0.001, z.total)) + '% of total distance',
      );
  }
  calendar(976, reveal, shot.day || (type === 'record' ? z.busiest[0] : null));
  c.save();
  c.transform(1, 0, -0.43, 1, 114, 72);
  for (let j = 0; j < 3; j++) line(j * 16, 0, 10, 30, accent);
  c.restore();
  mono('In Motion    /    Travel', 174, 98, white, 550, 'left', 23);
  mono(
    pad(i + 1) + '  /  ' + pad(scenes.length) + '     ' + clock(seconds),
    1814,
    98,
    white,
    410,
    'right',
    22,
  );
  if (k < 0.046 && i > 0) {
    const u = ease(k / 0.046);
    line(0, 0, 1920, 1080, 'rgba(5,9,19,' + (1 - u) * 0.93 + ')');
    line(0, 0, 1920 * u, 5, accent);
  }
  if (seconds > filmDuration - 1)
    line(0, 0, 1920, 1080, 'rgba(5,9,19,' + ease(seconds - filmDuration + 1) + ')');
  c.restore();
}
