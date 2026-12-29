// The feature follows the desktop film's 1920 × 1080 virtual camera, timing
// and print sizes. Preview and both landscape encoders use this same path.
import { project, clamp, ease, greatCircle, stars } from './globe.mjs';
import { distance, fmt, months, amount } from './data.mjs';
import { filmName } from './cut.mjs';
const WHITE = '#f5f8f6',
  LIME = '#daff56',
  SKY = '#5dedff',
  DIM = '#b8cfde',
  BLACK = '#020712';
const colors = {
  air: LIME,
  rail: SKY,
  road: '#ff774a',
  foot: '#ff88bf',
  bike: '#a291ff',
  ferry: '#42ffd2',
  other: DIM,
};
const legend = {
  air: 'Flight',
  rail: 'Rail',
  road: 'Road',
  foot: 'On foot',
  bike: 'Bike',
  ferry: 'Ferry',
  other: 'Other',
};
const pi = Math.PI,
  mix = (x, y, f) => x + (y - x) * f,
  rad = pi / 180;
const fade = (t, a, b, f = 0.35) => ease((t - a) / f) * ease((b - t) / f);
const point = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f)];
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
let starField;
function alpha(color, a) {
  return (
    color +
    Math.round(255 * clamp(a))
      .toString(16)
      .padStart(2, '0')
  );
}
function poly(points, closed = false) {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  if (closed) path.closePath();
  return path;
}
function stroke(c, p, col, w = 1, a = 1, dash = 0) {
  if (a <= 0.001) return;
  c.strokeStyle = alpha(col, a);
  c.lineWidth = w;
  if (dash) c.setLineDash([dash, dash * 1.25]);
  c.stroke(p);
  if (dash) c.setLineDash([]);
}
function bar(c, x, y, w, h, color, a = 1) {
  c.fillStyle = alpha(color, a);
  c.fillRect(x, y, w, h);
}
function dot(c, [x, y], r, col, a = 1, w = 0) {
  if (r <= 0 || a <= 0.002) return;
  c.beginPath();
  c.arc(x, y, r, 0, pi * 2);
  if (w) {
    c.strokeStyle = alpha(col, a);
    c.lineWidth = w;
    c.stroke();
  } else {
    c.fillStyle = alpha(col, a);
    c.fill();
  }
}
function glow(c, [x, y], r, col, a) {
  if (a <= 0.005) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [f, v] of [
    [0, 1],
    [0.18, 0.36],
    [0.48, 0.095],
    [1, 0],
  ])
    g.addColorStop(f, alpha(col, v * a));
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
function text(
  c,
  str,
  x,
  y,
  size,
  col = WHITE,
  a = 1,
  font = 'Mono',
  tracking = 0,
  align = 'left',
  limit = 1640,
  shadow = false,
) {
  if (a <= 0.002) return 0;
  c.save();
  c.font = { Mono: 500, Display: 700, Sans: 625 }[font] + ' ' + size + 'px ' + font + ', sans-serif';
  c.textAlign = align;
  c.letterSpacing = tracking + 'px';
  c.globalAlpha *= clamp(a);
  if (shadow) {
    c.strokeStyle = '#01050bc9';
    c.lineWidth = size > 80 ? 4 : 3;
    c.strokeText(str, x, y, limit);
  }
  c.fillStyle = col;
  c.fillText(str, x, y, limit);
  const w = Math.min(limit, c.measureText(str).width);
  c.restore();
  return w;
}
function mark(c, title, stamp, a) {
  c.save();
  c.translate(119, 91);
  c.rotate(-31 * rad);
  dot(c, [0, 0], 17, WHITE, a, 2.6);
  c.beginPath();
  c.ellipse(0, 0, 31, 8, 0, 0, pi * 2);
  c.lineWidth = 2.5;
  c.strokeStyle = alpha(LIME, a);
  c.stroke();
  dot(c, [28, 3], 4, LIME, a);
  c.restore();
  text(c, title.toUpperCase(), 171, 99, 23, WHITE, a, 'Mono', 3, 'left', 1030, true);
  text(c, stamp.toUpperCase(), 1822, 99, 23, WHITE, a, 'Mono', 2, 'right', 510, true);
}
function cap(c, title, cue, sub, col, t, span, hero = false) {
  const a = fade(t, hero ? span * 0.155 : 0, span, 0.27);
  const y = 852 + 32 * (1 - ease((t - (hero ? span * 0.155 : 0)) / 0.47));
  const size = hero ? 145 : 126;
  bar(c, 100, y - size * 0.7 - 46, 40, 4, col, a);
  text(c, cue.toUpperCase(), 158, y - size * 0.7 - 36, 24, col, a, 'Mono', 2, 'left', 735, true);
  text(c, title.toUpperCase(), 97, y, size, WHITE, a, 'Display', 0, 'left', 780, true);
  text(c, sub, 101, y + 55, 31, WHITE, a, 'Sans', 0.25, 'left', 1050, true);
}
function key(c, items, a) {
  let x = 100;
  for (const mode of new Set(items)) {
    stroke(
      c,
      poly([
        [x, 164],
        [x + 33, 164],
      ]),
      colors[mode] || DIM,
      4,
      a,
      mode === 'gap' ? 5 : 0,
    );
    x +=
      45 +
      text(
        c,
        mode === 'gap' ? 'GAPS' : legend[mode].toUpperCase(),
        x + 45,
        171,
        21,
        WHITE,
        a,
        'Mono',
        1,
        'left',
        150,
        true,
      ) +
      32;
  }
}
function orbit(c, cam, t, a) {
  c.save();
  c.translate(cam.x, cam.y);
  c.rotate((-24 - 0.5 * t) * rad);
  for (let i = 0; i < 2; i++) {
    const col = i ? SKY : LIME;
    const at = (v) => [Math.cos(v) * cam.r * (i ? 1.29 : 1.39), Math.sin(v) * cam.r * (i ? 0.317 : 0.268)];
    const visible = (p) => p[1] >= 0 || Math.hypot(...p) > cam.r;
    const path = new Path2D();
    let drawing = false;
    for (let j = 0; j <= 400; j++) {
      const p = at((j * pi) / 200);
      if (visible(p)) {
        if (drawing) path.lineTo(...p);
        else path.moveTo(...p);
      }
      drawing = visible(p);
    }
    stroke(c, path, col, i ? 1 : 1.7, (i ? 0.25 : 0.67) * a);
    const angle = 2 * pi * ((-0.065 + 0.1 * t) * (1 - i * 0.37) + i * 0.41),
      p = at(angle);
    if (visible(p)) {
      glow(c, p, 74, col, 0.66 * a);
      dot(c, p, 6, col, a);
      dot(c, p, 3, WHITE, a);
      for (let j = 0; j < 28; j++) {
        const b = at(angle - 0.023 * j - 0.024);
        if (visible(b)) stroke(c, poly([at(angle - 0.023 * j), b]), col, 3, (1 - j / 28) * a);
      }
    }
  }
  c.restore();
}
function starsBehind(c, t) {
  bar(c, 0, 0, 1920, 1080, BLACK);
  starField ??= stars(2230, 1190, 9900);
  c.drawImage(starField, -2.94 * t, -0.28 * t);
}
function vignette(c, left = 0.5, bottom = 0.48) {
  for (const [x, y, w, h, col] of [
    [0, 0, 1090, 0, left],
    [0, 1080, 0, -416, bottom],
  ]) {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, alpha('#000209', col));
    g.addColorStop(1, '#00020900');
    c.fillStyle = g;
    c.fillRect(0, 0, 1920, 1080);
  }
}
function sun(c, cam) {
  const x = cam.x + 0.454 * cam.r,
    y = cam.y - 0.891 * cam.r;
  if (y < -410 || x > 2320) return;
  c.save();
  c.translate(x, y);
  glow(c, [0, 0], 460, '#ffd892', 0.49);
  glow(c, [0, 0], 219, '#fff4d9', 0.88);
  glow(c, [0, 0], 94, WHITE, 1);
  c.scale(1, 0.009);
  glow(c, [0, 0], 685, '#fff0c2', 0.69);
  c.restore();
}
const plane = poly(
  [
    [30, 0],
    [27, -2.7],
    [23, -3.7],
    [8, -4],
    [0, -12],
    [0, -15],
    [-3, -15],
    [-10, -24],
    [-16, -24],
    [-8, -4],
    [-21, -3],
    [-26, -9],
    [-30, -9],
    [-28, 0],
    [-30, 9],
    [-26, 9],
    [-21, 3],
    [-8, 4],
    [-16, 24],
    [-10, 24],
    [-3, 15],
    [0, 15],
    [0, 12],
    [8, 4],
    [23, 3.7],
    [27, 2.7],
  ],
  true,
);
const hull = poly(
  [
    [26, 0],
    [16, 8],
    [9, 10],
    [-22, 10],
    [-22, -10],
    [9, -10],
    [16, -8],
  ],
  true,
);
function vehicle(c, p, prev, mode) {
  c.save();
  c.translate(...p);
  c.rotate(Math.atan2(p[1] - prev[1], p[0] - prev[0]));
  const icon = mode === 'air' ? plane : hull;
  stroke(c, icon, BLACK, 4, 0.94);
  c.fillStyle = WHITE;
  c.fill(icon);
  if (mode === 'ferry') {
    bar(c, -14, -6, 18, 12, BLACK);
    bar(c, -9, -5, 10, 10, colors.ferry);
    for (const sign of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const x = -23 - i * 11;
        stroke(
          c,
          poly([
            [x, sign * (9 + 4 * i)],
            [x - 10, sign * (13 + 4 * i)],
          ]),
          WHITE,
          2,
          0.8 - i * 0.13,
        );
      }
  }
  c.restore();
}
function flight(cam, a, b, bow) {
  const path = greatCircle(a, b),
    lift = (distance(a, b) / 6371) * 0.095 * Math.abs(bow);
  const p = project(cam, a),
    q = project(cam, b);
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    // Camera roll can reverse screen-space x on a north–south flight.
    curve = ((b[1] - a[1] + 540) % 360 > 180 ? -1 : 1) * bow * 0.14;
  return Array.from({ length: 111 }, (_, j) => {
    const f = j / 110,
      h = Math.sin(pi * f);
    const [x, y] = project(cam, path(f));
    return [x + (x - cam.x) * lift * h - dy * curve * h, y + (y - cam.y) * lift * h + dx * curve * h];
  });
}
// Reveal by travelled screen distance so unevenly spaced points move smoothly.
function trace(c, q, u, mode, a = 1, active = true, width = 4.2, gaps = null) {
  if (u <= 0 || a < 0.005 || q.length < 2) return;
  const col = colors[mode],
    steps = [0];
  for (let j = 1; j < q.length; j++) steps.push(steps.at(-1) + len(q[j - 1], q[j]));
  const target = steps.at(-1) * clamp(u);
  if (active && u < 1) stroke(c, poly(q), col, 1.65, 0.44 * a, 4);
  const path = new Path2D(),
    gap = new Path2D();
  let head = q[0],
    tangent = head;
  for (let j = 1; j < q.length; j++) {
    const f = clamp((target - steps[j - 1]) / Math.max(0.001, steps[j] - steps[j - 1]));
    if (f === 0) break;
    head = point(q[j - 1], q[j], f);
    tangent = q[Math.max(0, j - (mode === 'air' ? 5 : 1))];
    const curve = gaps?.[j] ? gap : path;
    if (j === 1 || !!gaps?.[j] !== !!gaps?.[j - 1]) curve.moveTo(q[j - 1][0], q[j - 1][1]);
    curve.lineTo(...head);
    if (f < 1) break;
  }
  stroke(c, path, BLACK, width + 3.5, a * 0.73);
  for (const [m, v] of [
    [5, 0.062],
    [2.9, 0.12],
    [1.6, 0.27],
    [1, 1],
  ])
    stroke(c, path, col, width * m, v * a);
  stroke(c, path, WHITE, width * 0.33, a * 0.45);
  if (gaps) {
    stroke(c, gap, BLACK, width + 2, 0.72 * a, 9);
    stroke(c, gap, col, width, a, 9);
  }
  if (!active) return;
  glow(c, head, u < 1 ? 95 : 60, col, 0.56 * a);
  if (u < 1) {
    dot(c, head, 10, col, 0.95 * a);
    dot(c, head, 5, WHITE, a);
    if (mode === 'air' || mode === 'ferry') vehicle(c, head, tangent, mode);
  }
}
function clock(c, z, sec, unit, section) {
  const { dates, history, n, bars, knots } = z.clock;
  const idx = Math.max(
    0,
    knots.findLastIndex(([t]) => t <= sec),
  );
  const [a, i] = knots[idx],
    [b, j] = knots[idx + 1] || [a + 1, i];
  const day = mix(i, j, ease((sec - a) / (b - a))),
    now = Math.floor(day);
  const total = mix(history[now], history[now + 1], day - now);
  const date = dates[now];
  const month = +date.slice(0, 2) - 1;
  const f = fade(sec, 7.8, 75.25, 0.4);
  mark(c, section, date.slice(3) + ' ' + months[month].slice(0, 3) + '   /   ' + z.year, f);
  text(c, fmt(Math.round(amount(total, unit))), 1747, 898, 72, WHITE, f, 'Display', 0, 'right', 440, true);
  text(c, unit.toUpperCase(), 1821, 896, 31, LIME, f, 'Mono', 1.5, 'right', 68, true);
  text(c, 'CUMULATIVE', 1821, 931, 19, DIM, f, 'Mono', 2.6, 'right', 295, true);
  const step = 1720 / n;
  for (let y = 0; y < n; y++) {
    const x = 100 + y * step,
      h = bars[y];
    bar(c, x, 996 - h, 2.7, h, y < day ? LIME : WHITE, (y < day ? 0.95 : 0.31) * f);
    if (dates[y].endsWith('-01')) {
      const m = +dates[y].slice(0, 2) - 1;
      text(
        c,
        months[m].slice(0, 3).toUpperCase(),
        x,
        1023,
        17,
        m === month ? LIME : DIM,
        f * (month === m ? 1 : 0.78),
        'Mono',
        2,
      );
    }
  }
  bar(c, 100 + day * step - 1, 951, 2.8, 50, WHITE, f);
}
function bookend(c, planet, z, unit, sec, opening) {
  const focus = z.journeys.reduce((a, b) => (!a || b.km > a.km ? b : a), null);
  const [latitude, longitude] = focus ? greatCircle(focus.from.point, focus.to.point)(0.5) : [24, 25];
  const t = opening ? sec : sec - 75.25;
  const q = 1 - ease(t / 2.7),
    into = opening ? ease((t - 6.94) / 1.06) : 0;
  const cam = {
    cinema: true,
    x: opening ? 1336 + 98 * q - 270 * into : 1337 - 270 * q,
    y: opening ? 544 + 104 * q + 37 * into : 540 + 20 * q,
    r: opening ? 443 + 109 * q + 238 * into : 416 + 330 * q,
    lat: latitude * 0.86 - 4 * q,
    lon: longitude + (opening ? 18 - 4.1 * t + 28 * into : 9 - 2.1 * t + 18 * q),
    roll: opening ? -15 + 1.8 * t : -6 + 1.1 * (t - 2.8),
  };
  if (!planet.fast) {
    cam.lat = latitude * 0.86;
    cam.lon = longitude;
  }
  planet.draw(c, cam);
  sun(c, cam);
  const flights = z.routes.filter((r) => r.mode === 'air');
  const routes = (flights.length >= 4 ? flights : z.routes).slice(0, 10);
  for (const [j, r] of routes.entries()) {
    const k = ease((t - 0.12 - j * 0.36) / (opening ? 1.6 : 1.12));
    if (!k || project(cam, r.from.point)[2] < 0 || project(cam, r.to.point)[2] < 0) continue;
    const col = colors[r.mode];
    trace(
      c,
      flight(cam, r.from.point, r.to.point, (j % 3 === 1 ? -1 : 1) * 1.17),
      k,
      r.mode,
      0.93,
      false,
      2.7,
    );
    for (const city of k >= 0.98 ? [r.from, r.to] : [r.from]) {
      const p = project(cam, city.point);
      glow(c, p, 32, col, 0.27);
      dot(c, p, 4, col);
      dot(c, p, 2, WHITE);
    }
  }
  orbit(c, cam, t, ease(t / 0.75) * (opening ? 0.93 : 0.72 * ease((t - 1.5) / 1.2)));
  vignette(c, 0.42, 0.14);
  const title = filmName(z),
    joined = title.join(title[1] === 'LINES' ? '' : ' ');
  const dateText = (i) => {
    const d = z.clock.dates[i];
    return d.slice(-2) + ' ' + months[+d.slice(0, 2) - 1].slice(0, 3);
  };
  const stamp = dateText(z.clock.first) + '    –    ' + dateText(z.clock.last);
  if (opening) {
    const a = fade(t, 0.08, 7.34, 0.71),
      aa = fade(t, 0.61, 7.34, 0.66);
    mark(c, z.year + '    /    TRAVEL FILM', stamp, a);
    const size =
      joined === 'ONE LAP' ? 258 : joined === 'COASTLINES' ? 178 : joined === 'FULL CIRCLE' ? 171 : 206;
    c.save();
    c.translate(90 * ease((t - 0.25) / 1.3), 0);
    c.transform(1, 0, -0.09, 1, 0, 0);
    const width = text(c, title[0], 45, 587, size, WHITE, a, 'Display', -3);
    text(
      c,
      title[1],
      45 + width + (title[1] === 'LINES' ? 1 : 32) + 62 * (1 - aa),
      587,
      size,
      LIME,
      aa,
      'Display',
      -3,
    );
    c.restore();
    const tag = fade(t, 1.3, 7.5, 0.64);
    bar(c, 105, 663, 81 * tag, 4, LIME, a);
    text(c, 'A YEAR IN MOTION', 216, 674, 31, WHITE, tag, 'Mono', 5);
    const w = text(c, z.types.length + ' TRAVEL MODES', 100, 988, 21, DIM, tag, 'Mono', 2);
    z.groups.forEach((g, i) => bar(c, 123 + w + i * 28, 975, 21, 5, colors[g.key], tag));
  } else {
    const a = ease((t - 0.5) / 0.68);
    mark(c, z.year + '    /    ' + joined, stamp, a);
    bar(c, 100, 263, 40, 4, LIME, a);
    text(c, 'TOTAL DISTANCE', 158, 273, 24, LIME, a, 'Mono', 2);
    const value = Math.round(amount(z.total, unit) * ease((t - 0.05) / 2.45));
    const width = text(c, fmt(value), 92, 465, 214, WHITE, a, 'Display', -2, 'left', 610);
    text(c, unit.toUpperCase(), 115 + width, 465, 70, LIME, a, 'Display');
    const compare =
      z.total >= 4007.5
        ? (z.total / 40075).toFixed(2) + '× around Earth at the equator'
        : Object.keys(z.days).length + ' days in motion';
    text(c, compare, 100, 536, 40, LIME, ease((t - 2.5) / 0.56), 'Sans', 0, 'left', 694);
    z.groups.forEach((g, j) => {
      const q = ease(((t - 1.9) / 2.55 - (0.46 * j) / z.groups.length) * 3.2);
      const y = 639 + Math.min(56, 300 / z.groups.length) * j + (1 - q) * 17;
      const color = colors[g.key];
      bar(c, 104, y - 17, 10, 10, color, q);
      text(c, (g.key === 'foot' ? 'On foot' : g.key).toUpperCase(), 131, y, 23, color, q, 'Mono', 1.3);
      text(c, fmt(g.count) + ' ' + (g.count === 1 ? 'activity' : 'activities'), 284, y, 25, WHITE, q, 'Sans');
      text(
        c,
        amount(g.km, unit).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) +
          ' ' +
          unit,
        741,
        y,
        24,
        WHITE,
        q,
        'Mono',
        0,
        'right',
      );
    });
    text(
      c,
      'Google Maps Timeline estimates    /    Earth imagery by NASA    /    Natural Earth',
      104,
      1002,
      18,
      DIM,
      a,
    );
    bar(c, 0, 0, 1920, 1080, BLACK, ease((t - 7.6) / 1.14));
  }
}
function annotate(c, pt, name, col, alphaValue, sec, taken) {
  const [x, y, z] = pt;
  if (z < 0 || x < 40 || x > 1880 || y < 50 || y > 929 || alphaValue < 0.002) return;
  const a = alphaValue;
  glow(c, pt, 46, col, 0.6 * a);
  dot(c, pt, 12, BLACK, a);
  dot(c, pt, 11, col, a, 2.5);
  dot(c, pt, 5.4, WHITE, a);
  const q = sec % 1;
  dot(c, pt, 15 + 56 * q, col, a * (1 - q) ** 1.8, 2.6);
  const label = name.toUpperCase();
  if (taken.some((p) => p.name === label)) return;
  c.save();
  c.font = '625 29px Sans';
  const width = Math.min(314, c.measureText(label).width + label.length * 1.1);
  c.restore();
  const options = [];
  for (const side of [-1, 1])
    for (const dy of [-36, 36, -72, 72]) {
      const dx = (Math.abs(dy) + 38) * side;
      const left = x + dx + side * 21 - (side < 0 ? width : 0),
        right = left + width,
        ty = y + dy;
      if (ty < 118 || ty > 911 || left < 62 || right > 1858 || (ty > 675 && (left < 795 || right > 1515)))
        continue;
      if (ty < 194 && (left < 620 || right > 1480)) continue;
      const overlap = taken.some(
        (p) => left < p.right + 16 && right > p.left - 16 && Math.abs(ty - p.y) < 40,
      );
      const score = (overlap ? 4000 : 0) + Math.abs(dy) + (Math.sign(x - 1180) === side ? 0 : 18);
      options.push({ left, right, y: ty, dx, side, score, name: label });
    }
  options.sort((a, b) => a.score - b.score);
  const opt = options[0];
  if (!opt || opt.score > 3000) return;
  taken.push(opt);
  const { dx, side } = opt;
  const path = poly([
    [x + side * 12, y],
    [x + side * 38, y],
    [x + dx, opt.y],
    [x + dx + side * 12, opt.y],
  ]);
  stroke(c, path, BLACK, 4, 0.86 * a);
  stroke(c, path, col, 1.6, a);
  text(
    c,
    label,
    x + dx + side * 21,
    opt.y + 10,
    29,
    WHITE,
    a,
    'Sans',
    1.1,
    side > 0 ? 'left' : 'right',
    314,
    true,
  );
}
function scope(c, x, y, r, u) {
  for (let j = 0; j < 3; j++) dot(c, [x, y], (152 + j * 132) * (1 + 0.06 * u), DIM, 0.17, 1.4);
  const ticks = new Path2D();
  for (let j = 0; j < 120; j++) {
    const angle = (pi * j) / 60 - u * 0.16,
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    const outer = r + (j % 5 === 0 ? 11 : 5);
    ticks.moveTo(x + r * dx, y + r * dy);
    ticks.lineTo(x + outer * dx, y + outer * dy);
  }
  stroke(c, ticks, DIM, 1.7, 0.46);
}
function cityShot(c, shot, u, t) {
  const { city, lines } = shot.city;
  const cx = 1230,
    cy = 498;
  const g = c.createRadialGradient(cx, cy, 10, cx, cy, 876);
  g.addColorStop(0, '#082039');
  g.addColorStop(1, BLACK);
  c.fillStyle = g;
  c.fillRect(0, 0, 1920, 1080);
  c.drawImage(starField, -t, 0);
  const grid = new Path2D();
  for (let j = -16; j < 16; j++) {
    const x = cx + j * 78,
      y = cy + j * 78;
    grid.moveTo(x, 0);
    grid.lineTo(x, 1080);
    grid.moveTo(0, y);
    grid.lineTo(1920, y);
    for (let i = -7; i < 8; i++) bar(c, x - 1, cy + i * 78 - 1, 2, 2, DIM, 0.25);
  }
  stroke(c, grid, '#224268', 0.9, 0.34);
  scope(c, cx, cy, 435, u);
  c.save();
  c.translate(cx, cy);
  c.rotate((-12 + u * 20) * rad);
  const radius = (shot.radius ??= cityRadius(city, lines));
  const scale = (432 / radius) * (1.14 - 0.21 * u);
  c.scale(scale, scale * (0.79 + 0.18 * u));
  const n = lines.length,
    index = (0.1 + 0.97 * (1 - (1 - u) ** 1.55)) * n;
  for (let j = 0; j < Math.min(n, index); j++) {
    const r = lines[j],
      col = colors[r.mode];
    const hot = Math.max(0, 1 - (index - j) / (n * 0.115)) ** 2;
    const path = (r.geometry ??= localGeometry(city, r.trail, radius));
    const width = (2.45 + hot * 3.7) / scale;
    stroke(c, path.p, col, width * 3.4, 0.117 + 0.14 * hot);
    stroke(c, path.p, col, width, 0.78 + 0.22 * hot);
    if (hot > 0.02 && path.head.length) {
      const pt = path.head[Math.floor((1 - hot) * (path.head.length - 1))];
      glow(c, pt, (20 + hot * 23) / scale, col, 0.56 * hot);
      dot(c, pt, (1.8 + hot * 2.2) / scale, WHITE, 0.95 * hot);
    }
  }
  c.restore();
  vignette(c, 0.64, 0.42);
}
function localPoint(city, p) {
  return [(p[1] - city.point[1]) * 111.2 * Math.cos(city.point[0] * rad), (city.point[0] - p[0]) * 111.2];
}
function cityRadius(city, lines) {
  const range = lines
    .flatMap((r) => r.trail.map((p) => Math.hypot(...localPoint(city, p))))
    .sort((a, b) => a - b);
  return Math.max(5, Math.min(25, range[Math.floor(range.length * 0.91)] || 14));
}
function localGeometry(city, path, radius) {
  const p = new Path2D(),
    head = [];
  let previous = null;
  for (const pt of path) {
    const q = localPoint(city, pt);
    if (Math.hypot(...q) > radius) {
      previous = null;
      continue;
    }
    if (!previous || len(previous, q) > 5.5) p.moveTo(...q);
    else {
      p.lineTo(...q);
      head.push(q);
    }
    previous = q;
  }
  return { p, head };
}
function mapCamera(shot, z, u, fast) {
  const legs = shot.legs,
    hero = shot.hero;
  const a = legs[0].from.point;
  const pts = legs.flatMap((r) => [r.from.point, ...(r.trace || z.paths?.get(r.index) || []), r.to.point]);
  let far = 0,
    p = a,
    b = a;
  for (const m of legs.flatMap((l) => [l.from.point, l.to.point]))
    for (const n of legs.flatMap((l) => [l.from.point, l.to.point])) {
      const d = distance(m, n);
      if (d > far) {
        p = m;
        b = n;
        far = d;
      }
    }
  if (hero) {
    p = a;
    b = legs[0].to.point;
  }
  const mid = greatCircle(p, b)(0.5);
  const sweep = shot.reverse ? -1 : 1;
  const roll = fast ? (hero ? -10 + 15 * ease(u) : (-6 + 11 * u) * sweep) : 0;
  const base = { x: 0, y: 0, r: 1, lat: mid[0], lon: mid[1], roll };
  let extent = 0.001;
  for (const pt of pts) {
    const [x, y] = project(base, pt);
    extent = Math.max(extent, Math.abs(x) / 1.61, Math.abs(y));
  }
  // Centre the group in the open part of the composition, accounting for the
  // caption at the lower left. Use a logarithmic crane for the longest leg.
  let fit = Math.min(163000, 353 / extent);
  if (far > 5200) fit = Math.max(Math.min(823, fit * 1.22), Math.min(1070, fit * 1.035));
  if (legs[0].harbour) fit = Math.min(285000, 435 / extent);
  const cam = { ...base, chart: far < 67, cinema: true, x: far > 5200 ? 1030 : 1110, y: 489, r: fit };
  if (!fast) return cam;
  if (hero && far > 550) {
    const raise = ease(u / 0.26),
      arrive = ease((u - 0.76) / 0.24),
      slide = ease((u - 0.23) / 0.56);
    const focus = greatCircle(p, b)(raise * (0.455 + 0.09 * slide + 0.25 * arrive));
    cam.lat = focus[0];
    cam.lon = focus[1];
    cam.r =
      fit * Math.pow(Math.max(1, Math.min(14, 11800 / fit)), 1 - raise) * (1 + 0.07 * slide + 0.8 * arrive);
    cam.x += 80 * (1 - raise) - 29 * slide;
    cam.y += 38 * (1 - raise);
  } else {
    const travel = greatCircle(legs[0].from.point, legs.at(-1).to.point);
    const offset = travel(0.43 + 0.14 * ease(u)),
      centre = travel(0.5);
    cam.lat = Math.min(89, Math.max(-89, cam.lat + offset[0] - centre[0]));
    cam.lon += offset[1] - centre[1];
    cam.r *= 0.942 + 0.154 * (sweep === 1 ? u : 1 - u);
    cam.x += 44 * (u - 0.5);
    cam.y += 33 * (0.5 - u);
  }
  return cam;
}
function mapShot(c, planet, z, shot, u, sec, coast) {
  const cam = mapCamera(shot, z, u, planet.fast);
  if (shot.legs[0].harbour || cam.chart || (!planet.fast && cam.r > 3100)) coast(c, cam);
  else {
    planet.draw(c, cam);
    sun(c, cam);
    if (cam.r > 1850) coast(c, cam, ease((cam.r - 1850) / 4800));
  }
  vignette(c, cam.r < 1800 ? 0.45 : 0.73, 0.51);
  const pins = new Map();
  for (const [idx, { r, a, b }] of shot.takes.entries()) {
    const raw = clamp((u - a) / (b - a)),
      k = 0.33 * raw + 0.67 * ease(raw);
    const first = r.from.point,
      last = r.to.point;
    const path = r.trace || z.paths?.get(r.index);
    const active = u > a;
    const remain = 1 - 0.36 * ease((u - b - 0.025) * 12);
    const col = colors[r.mode];
    if (active) {
      if (r.mode === 'air') {
        const bow = (idx % 2 === 1 && shot.returned ? -1 : 1) * (shot.hero ? 1.1 : 1.27);
        trace(c, flight(cam, first, last, bow), k, 'air', remain);
      } else {
        const ll = r.trace || [first, ...(path || []), last];
        const projected = ll.map((pt) => project(cam, pt));
        const gaps = ll.map((pt, i) => i > 0 && distance(pt, ll[i - 1]) > 55);
        trace(c, projected, k, r.mode, remain, true, 4.3, gaps);
      }
    }
    const pin = (stop, f) => {
      if (f < 0.003) return;
      const key = stop.point.join();
      const xy = project(cam, stop.point);
      pins.set(key, { xy, col, name: stop.name, a: f });
    };
    pin(r.from, ease((u - a + 0.062) / 0.065));
    if (k > 0.14) pin(r.to, ease((k - 0.14) / 0.23));
  }
  const taken = [];
  for (const p of [...pins.values()].reverse()) {
    if (taken.some((q) => len(q.xy || [Infinity, Infinity], p.xy) < 29)) continue;
    const n = taken.length;
    annotate(c, p.xy, p.name, p.col, p.a, sec, taken);
    if (taken.length > n) taken.at(-1).xy = p.xy;
  }
}
export function drawCinema(canvas, planet, z, unit, sec, shot, coast) {
  const c = canvas.getContext('2d', { alpha: false }),
    scale = canvas.width / 1920;
  c.save();
  c.scale(scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  starsBehind(c, sec);
  if (shot.type === 'cover' || shot.type === 'end') bookend(c, planet, z, unit, sec, shot.type === 'cover');
  else {
    const t = sec - shot.start,
      span = shot.end - shot.start,
      u = clamp(t / span);
    let color,
      cue = shot.cue;
    if (shot.type === 'trails') {
      cityShot(c, shot, u, t);
      const items = [...new Set(shot.city.lines.map((l) => l.mode))];
      color = colors[items[0]];
      key(c, items, fade(t, 0, span, 0.2));
    } else {
      mapShot(c, planet, z, shot, u, sec, coast);
      color = colors[shot.legs[0].mode];
      cue += '    /    ' + fmt(shot.km, unit) + ' ' + unit;
      const items = [...new Set(shot.legs.map((r) => r.mode))];
      if (items.some((m) => m !== 'air')) {
        if (
          shot.legs.some((r) => {
            if (r.mode === 'air') return false;
            const ll = r.trace || [r.from.point, ...(z.paths?.get(r.index) || []), r.to.point];
            return ll.some((pt, i) => i && distance(pt, ll[i - 1]) > 55);
          })
        )
          items.push('gap');
        key(c, items, fade(t, 0, span, 0.22));
      }
    }
    cap(c, shot.title, cue, shot.sub, color, t, span, shot.hero);
    clock(c, z, sec, unit, shot.section);
    const strength = shot.hero || shot.type === 'trails' ? 0.13 : 0.067;
    bar(c, 0, 0, 1920, 1080, '#b8e7fc', strength * (1 - clamp(t / 0.34)) ** 4);
  }
  c.restore();
}
