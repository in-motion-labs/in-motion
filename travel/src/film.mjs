import { ease, arc, clamp, pin, project, stars, greatCircle } from './globe.mjs';
import { modes, months, fmt, pad } from './data.mjs';
export const length = 42;
const lime = '#c2ff57',
  white = '#f9fbff',
  pale = '#b1c2d7',
  dim = '#273343';
const col = (r) => modes[r.mode][1];
let sky;
export function chapters(z) {
  const list = [{ type: 'cover', name: 'Opening' }];
  const fillers = [
    { type: 'days', name: 'Days in motion' },
    { type: 'record', name: 'Biggest day' },
    { type: 'mode', name: 'Top transport' },
  ];
  for (let i = 0; i < 3; i++) {
    const r = z.routes[i];
    list.push(r ? { type: 'trip', name: r.from.name + ' → ' + r.to.name, r } : fillers.shift());
  }
  return list.concat([
    { type: 'months', name: 'Biggest month' },
    { type: 'modes', name: 'By transport' },
    { type: 'end', name: 'The full year' },
  ]);
}
export function draw(canvas, planet, z, unit, seconds) {
  const c = canvas.getContext('2d', { alpha: false }),
    s = canvas.width / 1080;
  const i = Math.min(6, Math.floor(seconds / 6)),
    t = seconds - 6 * i,
    scene = chapters(z)[i],
    { type, r } = scene;
  const groups = z.groups,
    days = Object.keys(z.days).length,
    colour = r ? col(r) : lime;
  const count = ease(t / 2.8),
    reveal = ease(t / 0.52);
  c.save();
  c.scale(s, s);
  c.fillStyle = '#050913';
  c.fillRect(0, 0, 1080, 1920);
  sky ??= stars(1240, 1920, 5100);
  c.drawImage(sky, -t * 4, 0);
  function text(str, x, y, size, fill = white, font = 'Display', limit = 918, align = 'left', spacing = 0) {
    c.save();
    c.translate(x, y);
    c.font =
      (font === 'Display' ? '700 ' : font === 'Sans' ? '650 ' : '500 ') + size + 'px ' + font + ',sans-serif';
    c.letterSpacing = spacing + 'px';
    c.textAlign = align;
    if (font === 'Display') c.transform(1, 0, -0.095, 1, 0, 0);
    c.fillStyle = fill;
    c.fillText(String(str), 0, 0, limit);
    c.restore();
  }
  const tag = (str, y, color = pale, x = 82, align = 'left') =>
    text(str.toUpperCase(), x, y, 31, color, 'Mono', 915, align, 2.6);
  function bar(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function shade(y0, y1, alpha = 1) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#05091300');
    g.addColorStop(1, 'rgba(5,9,19,' + alpha + ')');
    bar(0, y0 < y1 ? y0 : 0, 1080, y0 < y1 ? 1920 - y0 : y0, g);
  }
  function number(n, y, sub, color = lime) {
    const word = fmt(n * count, unit);
    text(word, 67, y, 214, white, 'Display', 742);
    c.font = '700 214px Display';
    text(unit.toUpperCase(), 90 + Math.min(742, c.measureText(word).width), y, 85, color, 'Display', 170);
    tag(sub, y + 81, pale);
  }
  function calendar(y, progress = 1) {
    const N = (Date.UTC(z.year + 1, 0, 1) - Date.UTC(z.year, 0, 1)) / 86400000;
    const peak = Math.max(0.01, z.busiest[1]);
    for (let j = 0; j < N; j++) {
      const date = new Date(Date.UTC(z.year, 0, 1 + j)),
        v = z.days[pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate())] || 0;
      const h = 5 + 94 * Math.pow(v / peak, 0.29) * ease((progress * 1.14 - j / N) / 0.14);
      bar(82 + (j * 916) / N, y - h, 1.8, h, j / N > progress ? dim : v ? lime : '#60778d');
    }
  }
  function overview(x, y, radius, amount) {
    const a = z.routes[0];
    const [lat, base] = a ? greatCircle(a.from.point, a.to.point)(0.5) : [25, 35];
    const move = planet.fast ? t - 3 : 0;
    const cam = { x, y, r: radius * (1 + move * 0.016), lat: lat * 0.83, lon: base + move * 5 };
    planet.draw(c, cam);
    for (const [j, route] of z.routes.slice(0, 18).reverse().entries()) {
      const k = clamp(amount * 1.45 - 0.024 * j);
      if (k <= 0) continue;
      arc(
        c,
        cam,
        route.from.point,
        route.to.point,
        k,
        col(route),
        3.7,
        j === Math.min(z.routes.length, 18) - 1 ? 56 : 0,
        route.mode === 'air',
        0.85,
      );
      for (const p of [route.from, route.to]) pin(c, cam, p, 0, 0, 17, col(route));
    }
  }
  if (type === 'cover' || type === 'end') {
    const cover = type === 'cover';
    overview(540, cover ? 888 : 717, cover ? 505 : 484, cover ? 0.25 + 0.75 * ease(t / 4.9) : 1);
    shade(1160, 1440);
    shade(625, 260, 0.67);
    if (cover) {
      text(z.year, 64, 448, 299, white);
      tag('MY TRAVEL RECAP', 516, lime);
      number(z.total, 1550, 'TOTAL DISTANCE');
      calendar(1750, clamp(t / 3.5));
    } else {
      tag('DISTANCE IN ' + z.year, 1240, lime);
      number(z.total, 1451, fmt(z.count) + ' ACTIVITIES   /   ' + days + ' DAYS');
      calendar(1694, clamp(t / 2));
      tag('TRAVEL.YEAR-IN-MOTION.WORKERS.DEV', 1790, pale);
    }
  } else if (type === 'trip') {
    const a = r.from.point,
      b = r.to.point,
      traj = greatCircle(a, b);
    const [lat, lon] = traj(0.5);
    const unitCam = { x: 0, y: 0, lat, lon, r: 1 };
    const [dx, dy] = project(unitCam, a);
    const radius = Math.max(407, Math.min(4600, 340 / Math.max(0.03, Math.abs(dx), Math.abs(dy))));
    const cam = { x: 540, y: 934, r: radius * (1 + (planet.fast ? 0.027 * (t - 3) : 0)), lat, lon };
    planet.draw(c, cam);
    shade(800, 265, 0.94);
    shade(1160, 1540, 0.96);
    const u = ease((t - 0.33) / 4.0);
    arc(c, cam, a, b, u, colour, 6, 70, r.mode === 'air');
    for (const [j, stop] of [r.from, r.to].entries()) {
      const [x, y] = project(cam, stop.point);
      if (Math.hypot(dx, dy) * radius < 58) {
        if (!j) pin(c, cam, { point: traj(0.5) }, 0, 0, 45, colour, (t * 0.8) % 1);
        continue;
      }
      pin(c, cam, stop, 0, 0, 38, colour, (t * 1.2 + j * 0.5) % 1);
      text(j ? '02' : '01', x, y + (y < 935 ? -49 : 78), 32, white, 'Mono', 95, 'center', 2);
    }
    tag('ROUTE ' + pad(i) + '    /    ' + modes[r.mode][0], 264, colour);
    c.save();
    c.translate(0, (1 - ease(t / 0.66)) * 75);
    c.globalAlpha = ease(t / 0.54);
    text(r.from.name.toUpperCase(), 72, 397, 132, white);
    text(r.to.name.toUpperCase(), 70, 552, 176, colour);
    c.restore();
    number(
      r.km,
      1570,
      months[+r.day.slice(0, 2) - 1] + ' ' + Number(r.day.slice(-2)) + '   /   ' + z.year,
      colour,
    );
    bar(82, 1750, 916, 5, dim);
    bar(82, 1750, 916 * u, 5, colour);
  } else if (type === 'months' || type === 'modes') {
    const monthly = type === 'months';
    overview(720, 315, 660, 1);
    shade(160, 900, 0.94);
    tag(monthly ? 'DISTANCE BY MONTH' : 'DISTANCE BY MODE', 465);
    text(monthly ? 'BIGGEST' : 'HOW I', 69, 655, 188);
    text(monthly ? 'MONTH' : 'MOVED', 69, 842, 212, lime);
    if (monthly) {
      tag(months[z.peak] + '   /   ' + fmt(z.monthly[z.peak] * count, unit) + ' ' + unit, 995, white);
      z.monthly.forEach((v, j) => {
        const h = 555 * (v / Math.max(0.01, z.monthly[z.peak])) * ease((t - j * 0.115) / 1.35);
        const x = 82 + j * 77;
        bar(x, 1610 - h, 56, Math.max(4, h), j === z.peak ? lime : '#7296b5');
        text(
          months[j].slice(0, 3).toUpperCase(),
          x + 28,
          1683,
          29,
          j === z.peak ? lime : white,
          'Mono',
          70,
          'center',
        );
      });
    } else {
      groups.forEach(({ key, km }, j) => {
        const [name, color] = modes[key],
          h = Math.min(164, 810 / groups.length),
          y = 990 + j * h;
        const f = ease((t - j * 0.18) / 1.2);
        text(name, 82, y, 46, white, 'Sans', 430);
        text(fmt(km * f, unit) + ' ' + unit, 994, y, 40, color, 'Mono', 450, 'right');
        bar(82, y + 28, 916, 10, dim);
        bar(82, y + 28, (916 * f * km) / Math.max(0.001, groups[0].km), 10, color);
      });
    }
  } else {
    overview(575, 567, 612, 0.52 + count * 0.48);
    shade(600, 1220);
    const [date, km] = z.busiest;
    if (type === 'days') {
      tag('DAYS IN MOTION', 1144, lime);
      text(Math.round(days * count), 63, 1459, 359);
      tag(fmt(z.count) + ' RECORDED ACTIVITIES', 1558);
      calendar(1740, clamp(t / 3));
    } else if (type === 'record') {
      tag('BIGGEST DAY', 1043, lime);
      text(months[Number(date.slice(0, 2)) - 1].toUpperCase() + ' ' + Number(date.slice(-2)), 72, 1249, 195);
      number(km, 1542, 'DISTANCE IN ONE DAY');
    } else {
      const m = groups[0];
      tag('TOP TRANSPORT', 1043, modes[m.key][1]);
      text(modes[m.key][0].toUpperCase(), 72, 1249, 195);
      number(m.km, 1542, fmt(m.count) + ' ACTIVITIES', modes[m.key][1]);
    }
  }
  // Shared film marks and a short shutter between chapters.
  c.save();
  c.transform(1, 0, -0.41, 1, 99, 99);
  for (let j = 0; j < 3; j++) bar(j * 19, 0, 12, 39, colour);
  c.restore();
  tag('IN MOTION', 131, white, 169);
  tag(z.year + '  /  ' + pad(i + 1), 131, white, 996, 'right');
  if (i > 0 && reveal < 1) {
    bar(0, 0, 1080, (1 - ease(t / 0.36)) * 1920, '#060b14');
    bar(0, (1 - ease(t / 0.36)) * 1920, 1080, 8, colour);
  }
  if (seconds > 41.42) bar(0, 0, 1080, 1920, 'rgba(4,8,15,' + ease((seconds - 41.42) / 0.58) + ')');
  c.restore();
}
