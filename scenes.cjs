// One renderer for Node and the browser. All times are in frames at 30 fps.
// The host supplies Canvas, Path2D and the original parsed typefaces.
function createFilm({ c, Path2D, faces, d, history, locations, compact = false, adaptive = false, activityCards = false, archive = false }) {
  const source = archive ? 'IN MOTION' : 'GARMIN';
  const historyMode = Boolean(history),
    cityMode = Boolean(locations);
  const run = d.sports.find((s) => s.name === 'Running'),
    strength = d.sports.find((s) => s.name === 'Strength training');
  const bins = d.profile
    ? d.profile.bins.map(([count, value], i) => ({ ...d.months[i], count, value }))
    : d.months.map((m) => ({ ...m, value: m.km }));
  const peak = bins.reduce((a, b) => (a.value >= b.value ? a : b));
  const top = d.profile?.best || d.top[0],
    N = d.daily.length;
  const fps = 30;
  const green = '#052d27',
    milk = '#fff9e9',
    lime = '#dcff48',
    mint = '#49e6ac',
    coral = '#ff582e',
    pink = '#ffc0df',
    plum = '#471336',
    grape = '#b79bff',
    dark = '#17152e',
    blue = '#4634f5',
    ink = '#13191c';
  const PI = Math.PI,
    TAU = PI * 2,
    cos = Math.cos,
    sin = Math.sin;
  const pad = (v) => String(v).padStart(2, '0');
  const hm = (v) => Math.floor(Math.round(v / 60) / 60) + 'h ' + pad(Math.round(v / 60) % 60) + 'm';
  const clamp = (x) => Math.max(0, Math.min(1, x));
  function at(x, y, rotation, scale, fn) {
    if (scale < 0.00001) return;
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    c.scale(scale, scale);
    fn();
    c.restore();
  }
  function fill(color) {
    c.fillStyle = color;
    c.fill();
  }
  function line(color, w) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
  function rect(x, y, w, h, color, r = 0) {
    c.fillStyle = color;
    if (!r) {
      c.fillRect(x, y, w, h);
      return;
    }
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(w / 2, h / 2, r));
    c.fill();
  }
  function dot(x, y, r, color) {
    if (r <= 0) return;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    fill(color);
  }
  function curve(a, color, w) {
    c.beginPath();
    c.moveTo(...a[0]);
    for (const xy of a.slice(1)) xy.length === 2 ? c.lineTo(...xy) : c.bezierCurveTo(...xy);
    line(color, w);
  }
  function shape(svg, color, outline = null, w = 7) {
    const p = new Path2D(svg);
    if (color) {
      c.fillStyle = color;
      c.fill(p);
    }
    if (outline) {
      c.lineWidth = w;
      c.strokeStyle = outline;
      c.stroke(p);
    }
  }
  // Render each label as a single vector outline. The scale is uniform, including during reveals.
  const words = new Map();
  function outline(value, weight, tracking) {
    const key = JSON.stringify([String(value), weight, tracking]);
    if (!words.has(key)) {
      if ([...String(value)].some((ch) => !faces.get(weight).charToGlyphIndex(ch)))
        throw Error('Missing glyph in ' + value);
      const p = faces
        .get(weight)
        .getPath(String(value), 0, 0, 400, { kerning: true, letterSpacing: tracking });
      const { x1, y1, x2, y2 } = p.getBoundingBox();
      words.set(key, {
        path: new Path2D(p.toPathData(3)),
        w: x2 - x1,
        h: y2 - y1,
        x: (x2 + x1) / 2,
        y: (y2 + y1) / 2,
      });
    }
    return words.get(key);
  }
  let titleOpacity = 1;
  function type(value, x, y, maxWidth, maxHeight, col, weight = 900, tracking = -0.018) {
    const word = outline(value, weight, tracking);
    const scale = Math.min(maxWidth / word.w, maxHeight / word.h);
    if (!(scale > 0)) return;
    at(x, y, 0, scale, () => {
      c.globalAlpha *= titleOpacity;
      c.translate(-word.x, -word.y);
      c.fillStyle = col;
      c.fill(word.path);
    });
  }
  function label(value, x, y, width, height, col) {
    type(value, x, y, width, height, col, 700, 0.045);
  }
  function badge(x, y, width, height, txt, fg, bg, angle = 0) {
    at(x, y, angle, 1, () => {
      rect(-width / 2, -height / 2, width, height, bg, height / 2);
      type(txt, 0, 0, width - height * 0.82, height * 0.397, fg, 800, 0.005);
    });
  }
  // Ease with continuous velocity at both ends so a settled title remains fixed on its baseline.
  function ease(t, start = 0, span = 0.54) {
    const p = clamp((t - start) / span);
    return p * p * (3 - 2 * p);
  }
  function settle(t, start = 0, span = 0.6) {
    const p = clamp((t - start) / span);
    return 1 - (1 - p) ** 3 * (1 + 3 * p);
  }
  function lift(t, delay, fn, dy = 54) {
    const p = settle(t, delay, 0.57);
    if (!p) return;
    c.save();
    c.translate(0, dy * (1 - p));
    c.globalAlpha *= ease(t, delay, 0.29);
    fn();
    c.restore();
  }
  function pulse(t) {
    return (0.5 + 0.5 * cos(TAU * 2 * t)) ** 2;
  }
  function star(x, y, r, col, rotation = 0, n = 12, min = 0.61) {
    if (r <= 0) return;
    at(x, y, rotation, r, () => {
      c.beginPath();
      for (let j = 0; j < 2 * n; j++) {
        let a = (j * PI) / n,
          rad = j % 2 ? min : 1;
        c.lineTo(rad * cos(a), rad * sin(a));
      }
      c.closePath();
      fill(col);
    });
  }
  function spark(x, y, r, col, ang = 0) {
    at(x, y, ang, r / 100, () => shape('M0 -100 Q5 -7 100 0 Q5 7 0 100 Q-5 7 -100 0 Q-5 -7 0 -100', col));
  }
  function header(text, fg) {
    const w = Math.min(838, (outline(text, 700, 0.045).w / outline(text, 700, 0.045).h) * 35);
    at(540 - w / 2 - 49, 285, 0, 1, () => {
      for (let i = 0; i < 3; i++)
        at(i * 20 - 20, 8 - i * 4, 0.34, 1, () => rect(-6, -11 - i * 4, 12, 22 + i * 8, fg, 3));
    });
    label(text, 585, 285, w, 35, fg);
  }
  function shoe(x, y, angle, size, upper, sole, trim, accent) {
    at(x, y, angle, size, () => {
      c.translate(-370, -203);
      // Profile of a distance trainer. Layered toe, heel cap, eyelets and tread.
      shape(
        'M23 290 Q-2 223 29 102 Q36 76 74 82 L100 113 Q168 160 244 93 L260 40 Q266 16 292 30 L392 108 L524 193 Q550 216 664 231 Q733 242 732 288 L631 342 L112 344Z',
        upper,
        ink,
        12,
      );
      shape('M66 87 Q129 200 248 93 L285 118 Q187 231 88 159 Z', ink);
      shape('M28 141 Q39 114 70 139 L180 236 L131 320 L21 294 Q2 209 28 141Z', accent, ink, 8);
      shape('M22 201 Q63 178 140 260 L114 283 L24 259Z', trim, ink, 7);
      shape('M179 266 Q245 234 288 138 L366 160 Q259 291 211 299 L163 299Z', trim, ink, 8);
      shape('M283 259 L376 172 L414 202 L326 282 L269 282Z', trim, ink, 7);
      shape(
        'M374 153 Q457 190 493 227 Q527 252 604 251 L627 279 L473 303 L374 274 L442 219 Z',
        accent,
        ink,
        7,
      );
      shape('M249 102 L285 63 L512 196 L473 232 L328 150Z', trim, ink, 7);
      for (let i = 0; i < 5; i++) {
        const ax = 307 + i * 37,
          ay = 118 + i * 21;
        dot(ax, ay, 13, ink);
        curve(
          [
            [ax, ay],
            [ax + 27, ay - 43],
          ],
          ink,
          24,
        );
        curve(
          [
            [ax, ay],
            [ax + 27, ay - 43],
          ],
          sole,
          12,
        );
      }
      shape(
        'M46 288 Q193 258 338 291 Q477 317 624 272 Q710 238 731 267 Q748 287 728 313 Q603 402 320 361 L95 362 Q5 350 10 310 Q15 296 46 288Z',
        sole,
        ink,
        10,
      );
      shape('M25 332 L89 342 Q162 351 235 333 Q282 321 326 338 L266 354 L147 372 L47 361Z', accent, ink, 8);
      shape('M355 356 Q562 371 722 306 Q658 380 437 382 L339 374Z', ink);
      for (let i = 0; i < 8; i++)
        curve(
          [
            [102 + i * 71, 356 - (i > 5 ? (i - 5) * 8 : 0)],
            [96 + i * 71, 373 - (i > 5 ? (i - 5) * 8 : 0)],
          ],
          ink,
          12,
        );
      for (let i = 0; i < 4; i++) dot(558 + i * 19, 242 + i * 1.8, 4, ink);
      curve(
        [
          [125, 127],
          [69, 49],
          [43, 105],
        ],
        ink,
        13,
      );
      curve(
        [
          [299, 72],
          [199, -20, 195, 109, 298, 69],
          [358, -5, 420, 82, 300, 69],
        ],
        ink,
        12,
      );
      curve(
        [
          [298, 69],
          [372, 11, 393, 134, 461, 97],
        ],
        ink,
        10,
      );
    });
  }
  function dumbbell(x, y, ang, s, outer, inside) {
    at(x, y, ang, s, () => {
      rect(-380, -42, 760, 84, outer, 28);
      rect(-182, -23, 364, 46, inside, 12);
      for (let i = -5; i <= 5; i++)
        curve(
          [
            [i * 27 - 9, 23],
            [i * 27 + 9, -23],
          ],
          outer,
          6,
        );
      for (const v of [-1, 1]) {
        c.save();
        c.scale(v, 1);
        rect(147, -191, 118, 382, outer, 39);
        rect(261, -134, 80, 268, outer, 32);
        rect(172, -167, 65, 334, inside, 23);
        rect(280, -110, 37, 220, inside, 16);
        rect(184, -144, 13, 118, outer, 6);
        rect(186, 110, 40, 14, outer, 5);
        c.restore();
      }
    });
  }
  function stadium(x, y, r, flat, rot, lanes, gap, colors, width, t) {
    at(x, y, rot, 1, () => {
      for (let i = 0; i < lanes; i++) {
        const rad = r + gap * i;
        c.beginPath();
        c.roundRect(-flat - rad, -rad, 2 * (flat + rad), rad * 2, rad);
        line(colors[i % colors.length], width);
      }
      const rad = r + gap * Math.floor(lanes / 2),
        perimeter = flat * 4 + TAU * rad;
      function locator(v) {
        let l = (((v % 1) + 1) % 1) * perimeter;
        if (l < 2 * flat) return [-flat + l, -rad];
        l -= 2 * flat;
        if (l < PI * rad) return [flat + sin(l / rad) * rad, -cos(l / rad) * rad];
        l -= PI * rad;
        if (l < 2 * flat) return [flat - l, rad];
        l -= flat * 2;
        return [-flat - sin(l / rad) * rad, cos(l / rad) * rad];
      }
      for (let j = 0; j < 3; j++) {
        const color = [coral, milk, lime][j],
          v = t * 0.4 + 0.08 + j * 0.34;
        for (let k = 14; k >= 0; k--) dot(...locator(v - k * 0.003), 24 - k * 1.35, color);
        dot(...locator(v), 27, color);
      }
    });
  }

  // The annual CSV cut uses the same drawing primitives, motion and chapter lengths.
  const profile = d.profile,
    lead = profile?.leaders[0],
    second = profile?.leaders[1];
  const icon = require('./sport-art.cjs')({
    at,
    curve,
    dot,
    rect,
    shape,
    star,
    spark,
    shoe,
    dumbbell,
    ink,
    lime,
    milk,
    coral,
    green,
    grape,
    blue,
  });
  const swim = lead?.name === 'Swimming',
    timed = profile?.metric === 'seconds',
    countOnly = profile?.metric === 'count';
  const sport = (r) => (r.name === 'Strength training' ? 'STRENGTH' : r.name.toUpperCase());
  const nouns = { Running: 'RUN', Walking: 'WALK', Cycling: 'RIDE', Swimming: 'SWIM', Hiking: 'HIKE' };
  const noun = lead ? nouns[lead.name] || 'SESSION' : 'RUN';
  const sessions = (n) => noun + (n === 1 ? '' : 'S');
  const comma = (v) => Math.round(v).toLocaleString('en-US');
  const metres = (v) => comma(v * 1000);
  const clockPace = (s) => Math.floor(Math.round(s) / 60) + ':' + pad(Math.round(s) % 60);
  const minutes = (s) =>
    s < 60 ? Math.round(s) + ' SEC' : s < 3570 ? Math.round(s / 60) + ' MIN' : hm(s).toUpperCase();
  const amount = (v, short = false) =>
    timed
      ? minutes(v)
      : countOnly
        ? String(v)
        : swim
          ? metres(v) + (short ? ' M' : '')
          : v.toFixed(1) + (short ? ' KM' : '');
  const volumeCaption = countOnly
    ? profile.weeks === 1
      ? 'ACTIVE WEEK'
      : 'ACTIVE WEEKS'
    : timed
      ? 'TRAINING TIME'
      : swim
        ? 'METRES'
        : 'KILOMETRES';
  const volume = countOnly ? profile.weeks : lead && amount(lead[profile.metric]);
  function caption(r) {
    if (r.metric === 'km') return r.name === 'Swimming' ? metres(r.km) + ' M' : r.km.toFixed(1) + ' KM';
    return r.seconds ? minutes(r.seconds) : r.count + (r.count === 1 ? ' SESSION' : ' SESSIONS');
  }
  function highlight() {
    if (!profile) return null;
    const { ascent, reps, sets, pace, calories } = profile;
    if (lead.name === 'Strength training' && reps)
      return [
        comma(reps),
        'RECORDED REPS',
        sets ? comma(sets) + ' SETS' : lead.count + ' STRENGTH ' + sessions(lead.count),
      ];
    if (lead.name === 'Strength training' && sets)
      return [comma(sets), 'RECORDED SETS', minutes(lead.seconds) + ' IN THE GYM'];
    if (swim && pace) return [clockPace(pace / 10), 'PER 100 M', 'AVERAGE SWIM PACE'];
    if (ascent >= 1 && ['Cycling', 'Hiking', 'Walking', 'Running'].includes(lead.name))
      return [comma(ascent) + ' M', 'OF CLIMBING', sport(lead) + '   /   RECORDED ASCENT'];
    if (lead.name === 'Cycling' && pace)
      return [(3600 / pace).toFixed(1), 'KM PER HOUR', 'AVERAGE RIDING SPEED'];
    if (lead.name === 'Running' && pace) return [clockPace(pace), 'MIN PER KM', 'AVERAGE RUNNING PACE'];
    if (calories > 0) return [comma(calories), 'CALORIES', 'ALL SPORTS   /   RECORDED KCAL'];
    if (lead.count > 1 && lead.seconds > 0)
      return [minutes(lead.seconds / lead.count), 'PER SESSION', sport(lead) + '   /   AVERAGE TIME'];
    return null;
  }
  const fact = highlight();
  function special(t) {
    for (let i = 0; i < 2; i++)
      stadium(i ? 932 : 156, i ? 2090 : -252, 269, 345, -0.25, 6, 36, [mint, lime], 13, t * 0.5 + i);
    header('YEAR IN NUMBERS   /   ' + d.year, milk);
    lift(t, -0.22, () => type(fact[0], 540, 582, 875, 278, lime, 900, -0.025), 46);
    lift(t, 0.01, () => type(fact[1], 540, 825, 890, 112, milk, 900, -0.018));
    if (fact[1] === 'CALORIES') {
      star(540, 1170, 213, coral, t * 0.27, 15, 0.78);
      spark(540, 1170, 147, lime, -t * 0.27);
    } else icon(lead.name, t, 540, 1150 + 10 * sin(t * PI), 0.82, -0.11 + 0.04 * sin(t * PI));
    lift(t, 0.46, () => badge(540, 1522, 887, 124, fact[2], ink, mint, -0.035));
  }
  function leaderboard(t) {
    const compare = Boolean(profile.years);
    const rows = compare
      ? profile.years.map(([n, s], i) => [String(d.year - profile.years.length + i + 1), n, minutes(s)])
      : profile.leaders.map((r) => [sport(r), r.count, caption(r)]);
    for (let i = 0; i < 10; i++)
      curve(
        [
          [-52, -25 + i * 31],
          [300, -178 + i * 31, 693, -201 + i * 31, 1152, 12 + i * 31],
        ],
        grape,
        11,
      );
    header(
      compare
        ? 'ALL SPORTS   /   THROUGH ' + d.through.slice(0, 6).toUpperCase()
        : 'ALL SPORTS   /   BY SESSION COUNT',
      milk,
    );
    lift(t, -0.15, () =>
      type(compare ? 'MY PROGRESS' : 'TOP ACTIVITIES', 540, 534, 910, 150, lime, 900, -0.022),
    );
    rows.forEach(([name, n, val], i) => {
      const y = 826 + (3 - rows.length) * 123 + i * 246,
        x = 540 + 145 * (1 - settle(t, 0.13 * i, 0.78));
      lift(
        t,
        0.05 + 0.15 * i,
        () => {
          rect(x - 456, y - 105, 912, 210, [milk, grape, lime][i], 58);
          type(name, x - 173, y - 26, 458, 75, ink, 900, -0.02);
          label(val, x - 173, y + 57, 436, 37, ink);
          rect(x + 97, y - 68, 4, 136, ink, 2);
          type(n, x + 266, y - 20, 252, 100, ink, 900);
          label(n === 1 ? 'SESSION' : 'SESSIONS', x + 266, y + 61, 232, 27, ink);
        },
        26,
      );
    });
    spark(155, 1570, 60, lime, t * 0.54);
    spark(927, 1610, 38, milk, -t * 0.54);
    for (let i = 0; i < 8; i++)
      curve(
        [
          [-62, 1913 - i * 41],
          [305, 1603 - i * 41, 615, 2097 - i * 41, 1120, 1889 - i * 41],
        ],
        coral,
        19,
      );
  }
  function rhythm(t) {
    const peak = Math.max(...profile.weekdays);
    header('ALL SPORTS   /   ACTIVE WEEKS', milk);
    lift(t, -0.23, () => type(profile.weeks, 540, 601, 805, 325, lime, 900, -0.022));
    lift(t, -0.03, () => type(profile.weeks === 1 ? 'WEEK' : 'WEEKS', 540, 875, 784, 133, milk, 900));
    profile.weekdays.forEach((n, i) => {
      const x = 150 + i * 130,
        h = ((335 * n) / peak) * settle(t, 0.07 * i, 0.79);
      if (h > 0) rect(x - 46, 1364 - h, 92, h, n === peak ? lime : grape, 46);
      type('MTWTFSS'[i], x, 1425, 68, 43, milk, 800);
      if (n) lift(t, 0.29 + 0.08 * i, () => type(n, x, 1314 - h, 79, 37, milk, 800));
    });
    label('ACTIVE DAYS BY WEEKDAY', 540, 1581, 791, 38, grape);
    for (let j = 0; j < 7; j++)
      curve(
        [
          [-40, 1820 + j * 39],
          [260, 1675 + j * 39, 790, 2030 + j * 39, 1140, 1760 + j * 39],
        ],
        grape,
        14,
      );
    spark(173, 624, 64, coral, 0.5 * t);
    spark(873, 516, 54, milk, -0.5 * t);
  }
  function chapters() {
    const pages = placePages();
    const plan = [
      [intro, green, 'Cover'],
      [attendance, blue, 'Active days'],
      [primaryActivity, pink, lead.name, lead.name],
      [month, lime, 'Top month'],
    ];
    if (!countOnly) plan.push([distance, plum, 'Longest ' + noun.toLowerCase()]);
    plan.push(...pages);
    // Keep the usual highlights independent of how many additional sports are present.
    const board = profile.years || profile.leaders.length >= 3;
    if (board) plan.push([leaderboard, blue, profile.years ? 'My progress' : 'Top activities']);
    if (second) plan.push([secondaryActivity, grape, second.name, second.name]);
    const sportsEnd = plan.length;
    if (
      fact &&
      plan.length < 8 &&
      (!second ||
        lead.name === 'Strength training' ||
        swim ||
        lead.name === 'Hiking' ||
        lead.name === 'Cycling')
    )
      plan.push([special, green, 'Activity highlight']);
    if (plan.length < 9) plan.push(N > 1 ? [streak, dark, 'Longest streak'] : [rhythm, dark, 'Active weeks']);
    if (plan.length < 7 && N > 1) plan.push([rhythm, dark, 'Active weeks']);
    if (activityCards) plan.splice(sportsEnd, 0, ...activityPanels(d.sports.slice(2)));
    plan.push([final, green, 'Year in numbers']);
    return plan;
  }

  const period = profile?.years ? d.year - profile.years.length + 1 + '–' + d.year : null;
  function intro(t) {
    const p = settle(t, 0, 0.86);
    for (let j = 0; j < 10; j++) {
      const y = 163 + j * 38;
      curve(
        [
          [-130, y - 443],
          [250, y - 350, 670, y + 892 + 39 * sin(1.54 * t), 1190, y + 560 + 42 * sin(1.54 * t)],
        ],
        j % 3 === 0 ? mint : '#14725c',
        12,
      );
    }
    star(831, 918, 303 + 6 * pulse(t), coral, t * 0.18, 17, 0.8);
    star(831, 918, 199 + 6 * pulse(t), pink, -t * 0.22, 17, 0.83);
    rect(224, 239, 632, 85, green, 42);
    label(
      historyMode
        ? (adaptive && !archive ? 'GARMIN CSV' : source) + '    /    ' + timeline.period
        : source + '   /   YEAR IN REVIEW',
      540,
      282,
      584,
      32,
      milk,
    );
    type(
      historyMode ? timeline.hook : period || d.year,
      540,
      510,
      historyMode ? 904 : 890,
      292,
      milk,
      900,
      -0.034,
    );
    for (let j = 0; j < 3; j++) {
      const len = 242 + 48 * sin(t * PI + j * 0.58);
      curve(
        [
          [-46, 1048 - j * 52],
          [len, 992 - j * 52],
        ],
        lime,
        12,
      );
    }
    if (lead && lead.name !== 'Running')
      icon(
        lead.name,
        t,
        539 - 46 * (1 - p) + 13 * sin((PI * t) / 2),
        921 + 17 * sin(t * PI) - 24 * (1 - p),
        1.04,
        -0.08 + 0.046 * sin(t * PI),
      );
    else
      shoe(
        539 - 46 * (1 - p) + 13 * sin((PI * t) / 2),
        921 + 17 * sin(t * PI) - 24 * (1 - p),
        -0.25 + 0.046 * sin(t * PI),
        1.117,
        lime,
        milk,
        green,
        grape,
      );
    spark(168, 738, 65 + 6 * pulse(t), milk, 0.14 * t);
    spark(911, 1134, 46 + 5 * pulse(t), lime, 0.28 * t);
    type(
      historyMode || period
        ? (profile?.years || history.annual).length === 2
          ? 'TWO YEARS'
          : 'THREE YEARS'
        : 'MY YEAR',
      540,
      1294 + 15 * (1 - p),
      795,
      123,
      milk,
      800,
      -0.012,
    );
    type('IN MOTION', 540, 1456 + 22 * (1 - p), 897, 135, lime, 900, -0.02);
    for (let i = 0; i < 8; i++)
      curve(
        [
          [-120, 1830 + i * 38],
          [440, 1830 + i * 38, 910, 1510 + i * 38 + 28 * cos(t * 1.92), 1240, 1650 + i * 38],
        ],
        mint,
        13,
      );
  }
  function attendance(t) {
    for (let j = 0; j < 2; j++) {
      at(j ? 1030 : 50, j ? 1940 : -110, 0.132 * t, 1, () => {
        for (let i = 0; i < 24; i++) at(0, 0, (i * TAU) / 24, 1, () => rect(89, -14, 236, 28, grape, 14));
      });
    }
    header(
      d.monthlyCounts
        ? d.year + '   /   ACTIVE DAYS BY MONTH'
        : historyMode || period
          ? d.year + '   /   MY TRAINING LOG'
          : 'MY TRAINING LOG',
      milk,
    );
    const max = Math.max(1, ...d.calendar);
    const l = d.calendar.length;
    at(540, 887, 0, 1, () => {
      for (let i = 0; i < l; i++) {
        const m = d.calendar[i],
          a = (i * TAU) / l - PI / 2,
          f = settle(t, -0.17 + (0.77 * i) / l, 0.7);
        const r = 326,
          end = r + (m === null ? 15 : 30 + 136 * Math.sqrt(m / max)) * f;
        curve(
          [
            [r * cos(a), r * sin(a)],
            [end * cos(a), end * sin(a)],
          ],
          m === null ? grape : m >= 45 ? lime : milk,
          4,
        );
      }
      // The marker glides around the ring. The data spokes stay at their recorded lengths.
      const a = -PI / 2 + TAU * (0.46 * settle(t, -0.12, 1.84) + t * 0.125);
      spark(317 * cos(a), 317 * sin(a), 43 + 2 * pulse(t), coral, t * 0.44);
      lift(t, -0.25, () => type(d.days, 0, -51, 479, 236, lime, 900, -0.02), 46);
      lift(
        t,
        0.07,
        () => type(d.days === 1 ? 'ACTIVE DAY' : 'ACTIVE DAYS', 0, 137, 473, 55, milk, 800, 0.004),
        37,
      );
    });
    lift(
      t,
      0.57,
      () =>
        badge(
          540,
          1488,
          historyMode ? 864 : 682,
          136,
          historyMode && strength
            ? strength.count + (strength.count === 1 ? ' STRENGTH SESSION' : ' STRENGTH SESSIONS')
            : d.count + (d.count === 1 ? ' WORKOUT' : ' WORKOUTS'),
          dark,
          milk,
          -0.036,
        ),
      62,
    );
  }
  function primaryActivity(t) {
    for (let j = 0; j < 2; j++)
      stadium(
        j ? 856 : 243,
        j ? 2065 : lead && lead.name !== 'Running' ? -300 : -222,
        281,
        351,
        -0.32,
        7,
        29,
        [plum, coral],
        13,
        t * 0.59 + j,
      );
    const count = (lead || run).count;
    if (lead && lead.name !== 'Running') header('TOP ACTIVITY   /   ' + sport(lead), plum);
    lift(t, -0.27, () => type(count, 540, 546, 760, 396, plum, 900, -0.012), 60);
    lift(
      t,
      0.06,
      () =>
        badge(
          540,
          852,
          Math.max(342, sessions(count).length * 62),
          130,
          sessions(count),
          milk,
          blue,
          -0.05,
        ),
      40,
    );
    for (const x of [162, 918]) {
      const s = settle(t, 0.08, 0.47);
      star(x, 849, 82 * s, coral, t * 0.34, 10, 0.56);
      spark(x, 849, 39 * s, milk, t * 0.24);
    }
    // Reveal the final value directly, without reshaping digits between frames.
    lift(t, 0.38, () =>
      type(lead ? volume : d.distance.toFixed(1), 540, 1185, 888, 296, plum, 900, -0.023),
    );
    lift(t, 0.6, () => type(lead ? volumeCaption : 'KILOMETRES', 540, 1427, 766, 94, plum, 800, 0.002), 32);
  }
  function month(t) {
    for (let j = 0; j < 7; j++) {
      const y = -269 + j * 48 + 23 * sin(t * 1.7 + j * 0.2);
      curve(
        [
          [-100, y],
          [420, y + 281, 820, y - 197, 1180, y + 158],
        ],
        green,
        17,
      );
    }
    header(
      lead && lead.name !== 'Running' ? 'TOP MONTH   /   ' + sport(lead) : 'BIGGEST RUNNING MONTH',
      green,
    );
    lift(t, -0.22, () => type(peak.name.toUpperCase(), 540, 538, 815, 284, green, 900, -0.03));
    lift(
      t,
      0.24,
      () =>
        badge(
          540,
          803,
          786,
          130,
          (countOnly ? '' : amount(peak.value, true) + '    /    ') +
            peak.count +
            ' ' +
            sessions(peak.count),
          milk,
          green,
          -0.036,
        ),
      35,
    );
    const step = 896 / bins.length;
    bins.forEach((m, j) => {
      const f = settle(t, 0.095 + j * 0.043, 0.72);
      const h = ((409 * m.value) / peak.value) * f;
      const x = 92 + step * (j + 0.5),
        y = 1473 - h;
      if (h > 0) rect(x - step * 0.397, y, step * 0.794, h, m === peak ? blue : green, 38);
      type(m.label.slice(0, 1), x, 1531, 40, 31, green, 800, 0);
      if (m === peak) {
        const p = settle(t, 0.84, 0.45);
        star(x, y - 61, 63 * p, coral, 0.15 + t * 0.39, 11, 0.68);
        spark(x, y - 61, 34 * p, milk, t * 0.26);
      }
    });
    for (let i = 0; i < 6; i++)
      curve(
        [
          [-50, 1746 + i * 48],
          [380, 1907 + i * 48, 665, 1560 + i * 48 + sin(t * 1.67) * 48, 1210, 1813 + i * 48],
        ],
        green,
        19,
      );
  }
  function distance(t) {
    header('MY LONGEST ' + noun, milk);
    for (let j = 0; j < 12; j++) {
      const y = j * 37;
      curve(
        [
          [-50, 2120 - y],
          [65, 1770 - y, 231, 1820 - y, 340, 1310 - y],
          [435, 949 - y, 838, 1534 - y, 1198, 1142 - y + sin(PI * 0.55 * t) * 46],
        ],
        j === 5 ? lime : '#ac4068',
        j === 5 ? 29 : 13,
      );
    }
    lift(
      t,
      -0.26,
      () =>
        type(
          timed
            ? comma(top.seconds < 60 ? top.seconds : top.seconds / 60)
            : swim
              ? metres(top.km)
              : top.km.toFixed(2),
          540,
          534,
          886,
          316,
          milk,
          900,
          -0.027,
        ),
      48,
    );
    lift(
      t,
      0.04,
      () =>
        badge(
          806,
          751,
          216,
          108,
          timed ? (top.seconds < 60 ? 'SEC' : 'MIN') : swim ? 'M' : 'KM',
          plum,
          lime,
          0.054,
        ),
      28,
    );
    star(257, 1100, 288, coral, -t * 0.16, 15, 0.74);
    if (!profile || top.seconds) watch(t);
    else icon(lead.name, t, 540, 1100, 0.93, -0.08 + 0.046 * sin(t * PI));
    spark(875, 1235, 68 + pulse(t) * 6, lime, -t * 0.25);
    spark(955, 1108, 36 + pulse(t) * 3, milk, -t * 0.44);
    const detail =
      timed || (!top.seconds && lead)
        ? sport(lead)
        : swim
          ? clockPace(top.seconds / top.km / 10) + ' PER 100 M'
          : lead?.name === 'Cycling'
            ? ((3600 * top.km) / top.seconds).toFixed(1) + ' KM/H'
            : clockPace(top.seconds / top.km) + ' MIN/KM';
    lift(
      t,
      0.58,
      () => badge(540, 1506, 799, 126, top.day.toUpperCase() + '    /    ' + detail, plum, pink, -0.024),
      36,
    );
  }
  function watch(t) {
    const sec = Math.round(top.seconds);
    const clock = Math.floor(sec / 3600) + ':' + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60);
    const f = settle(t, -0.09, 0.81);
    at(540 + 90 * (1 - f), 1118 + 32 * (1 - f), 0.24 * (1 - f), 0.88 + 0.055 * f, () => {
      for (const a of [0, 0.74, -0.74]) {
        at(0, 0, a, 1, () => {
          rect(-32, -301, 64, 75, ink, 9);
          rect(-63, -324, 126, 54, ink, 13);
          rect(-53, -315, 106, 36, a ? grape : lime, 9);
        });
      }
      dot(0, 12, 273, ink);
      dot(0, 0, 265, ink);
      dot(0, 0, 254, grape);
      dot(0, 0, 223, ink);
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        at(0, 0, a, 1, () => rect(-3, -210, 6, i % 5 === 0 ? 27 : 12, i % 5 === 0 ? milk : '#847797', 4));
      }
      const a = ((TAU * (sec % 60)) / 60) * ease(t, 0.12, 1.88);
      c.beginPath();
      c.arc(0, 0, 237, -PI / 2, a - PI / 2);
      line(lime, 16);
      at(0, 0, a, 1, () => {
        curve(
          [
            [0, -183],
            [0, -209],
          ],
          coral,
          9,
        );
        dot(0, -194, 13, coral);
      });
      type(clock, 0, -9, 312, 72, milk, 800, 0);
      label('DURATION', 0, 77, 176, 23, grape);
    });
  }
  // Use the existing illustrated session template for every other activity.
  // The first two annual panels retain their original artwork.
  const activityColors = [
    [mint, '#22c997', '#73fac9'],
    ['#ffc18d', '#ff965e', '#ffd5af'],
    [pink, '#ef80c4', '#ffbdea'],
    ['#a5d7ff', '#76adff', '#c6e6ff'],
    [grape, '#a47ffc', '#ccbaff'],
  ];
  function activityPanels(sports) {
    return sports.map((record, i) => {
      const colors = activityColors[i % activityColors.length];
      function activity(t) {
        secondaryActivity(t, record, colors);
      }
      return [activity, colors[0], record.name, record.name];
    });
  }
  function secondaryActivity(t, other = second || strength, colors = activityColors[4]) {
    for (let j = 0; j < 7; j++) {
      at(540, 997, 0.02 * sin((t * PI) / 2) + 0.14, 1, () => {
        const w = 57 + j * 55;
        c.beginPath();
        c.roundRect(-w * 1.7, -w, w * 3.4, w * 2, w);
        line(colors[1 + (j % 2)], 17);
      });
    }
    const detail = other.metric === 'km' && other.seconds
      ? caption(other) + '   /   ' + minutes(other.seconds)
      : (other.metric ? caption(other) : hm(other.seconds).toUpperCase()) + ' IN TOTAL';
    header((historyMode || period ? d.year + '   /   ' : '') + detail, dark);
    lift(t, -0.27, () => type(other.count, 540, 535, 670, 352, dark, 900, -0.024));
    const phase = (1 - cos(t * PI)) / 2;
    const y = 1040 - 73 * phase;
    for (const v of [-1, 1])
      star(540 + v * 343, y - 45 * v, 162 + 5 * pulse(t), lime, v * t * 0.25, 12, 0.64);
    if (other.name !== 'Strength training')
      icon(other.name, t, 540, y, 0.895, -0.075 - 0.04 * phase);
    else dumbbell(540, y, -0.115 - 0.04 * phase, 0.994, dark, coral);
    spark(204, y - 34, 64 + 6 * pulse(t), milk, t * 0.17);
    spark(851, y - 110, 59 + 5 * pulse(t), milk, t * 0.19);
    lift(
      t,
      0.015,
      () => type(sport(other), 540, 1347, 873, 123, dark, 900, -0.009),
      42,
    );
    lift(
      t,
      0.14,
      () => type(other.count === 1 ? 'SESSION' : 'SESSIONS', 540, 1494, 875, 122, dark, 900, -0.009),
      42,
    );
  }
  function streak(t) {
    const a = d.daily[0],
      z = d.daily.at(-1);
    const span =
      a.month === z.month
        ? a.day + '–' + z.day + ' ' + a.month
        : a.day + ' ' + a.month + ' – ' + z.day + ' ' + z.month;
    for (let j = 0; j < 6; j++) {
      const y = j * 36 - 194;
      curve(
        [
          [-90, y + 70],
          [450, y - 180, 699, y + 300 + 34 * sin(t * PI * 0.6), 1200, y + 125],
        ],
        grape,
        16,
      );
    }
    header('LONGEST STREAK   /   ' + span.toUpperCase(), milk);
    lift(t, -0.25, () => type(N + ' DAYS', 540, 501, 830, 216, lime, 900, -0.02));
    lift(t, -0.06, () => type('IN A ROW', 540, 725, 867, 183, milk, 900, -0.018), 42);
    d.daily.slice(0, 10).forEach((day, i) => {
      const r = day.sport === 'Running',
        row = Math.floor(i / 5),
        rowSize = profile ? Math.min(5, N - row * 5) : 5,
        x = 540 + ((i % 5) - (rowSize - 1) / 2) * (profile && N <= 4 ? 222 : 174),
        y = profile && N <= 5 ? 1116 : 1008 + row * 215;
      lift(
        t,
        0.1 + i * 0.12,
        () =>
          at(x, y, 0, profile && N <= 4 ? 1.25 : 1, () => {
            rect(
              -79,
              -95,
              158,
              190,
              r || (lead?.name === day.sport && day.sport !== 'Strength training') ? lime : grape,
              79,
            );
            type(pad(day.day), 0, -47, 77, 36, dark, 800, 0);
            if (r) shoe(0, 23, -0.25, 0.164, milk, milk, green, coral);
            else if (day.sport === 'Strength training') dumbbell(0, 24, -0.38, 0.152, dark, milk);
            else if (profile && day.sport !== 'Other') icon(day.sport, t, 0, 24, 0.158, -0.07);
            else star(0, 24, 42, dark);
          }),
        52,
      );
    });
    const r = d.daily.filter((x) => x.sport === 'Running').length,
      l = d.daily.filter((x) => x.sport === 'Strength training').length;
    const singleSportDays = r + l === N && d.daily.every((x) => x.count === 1);
    const workouts = d.daily.reduce((n, x) => n + x.count, 0);
    const mix =
      singleSportDays && (!profile || (r && l))
        ? l +
          (profile && l === 1 ? ' STRENGTH SESSION' : ' STRENGTH SESSIONS') +
          '   +   ' +
          r +
          (profile && r === 1 ? ' RUN' : ' RUNS')
        : profile
          ? workouts + ' WORKOUTS IN ' + N + ' DAYS'
          : span.toUpperCase();
    lift(t, 1.2, () => badge(540, 1483, 908, 124, mix, dark, coral, -0.025), 42);
  }
  function final(t) {
    label(source + '    /    THROUGH ' + d.through.toUpperCase(), 540, 281, 787, 33, mint);
    lift(t, -0.25, () => type(d.year + ' IN', 540, 450, 847, 179, milk, 900, -0.025), 55);
    lift(t, -0.1, () => type('MOTION', 540, 652, 872, 164, lime, 900, -0.024), 47);
    stadium(540, 990, 94, 305, -0.082, 7, 15, [mint, lime], 8, 0.3 + t * 0.42);
    at(540, 990, -0.082, 1, () =>
      type(
        lead && (lead.name !== 'Running' || timed || countOnly)
          ? sport(lead) + '   /   ' + caption(lead)
          : run
            ? run.count + (run.count === 1 ? ' RUN   /   ' : ' RUNS   /   ') + d.distance.toFixed(1) + ' KM'
            : d.count + (d.count === 1 ? ' WORKOUT' : ' WORKOUTS'),
        0,
        0,
        680,
        55,
        milk,
        800,
        0.003,
      ),
    );
    const values = [
      [String(d.count), d.count === 1 ? 'WORKOUT' : 'WORKOUTS'],
      [String(d.days), d.days === 1 ? 'ACTIVE DAY' : 'ACTIVE DAYS'],
      profile && !d.km
        ? [String(profile.weeks), profile.weeks === 1 ? 'ACTIVE WEEK' : 'ACTIVE WEEKS']
        : swim && profile.sports === 1
          ? [metres(d.km), 'TOTAL METRES']
          : [d.km.toFixed(1), historyMode ? 'KM ALL SPORTS' : 'TOTAL KM'],
      profile && !d.seconds
        ? [String(profile.sports), profile.sports === 1 ? 'SPORT' : 'SPORTS']
        : [hm(d.seconds), 'TOTAL TIME'],
    ];
    values.forEach(([v, k], i) => {
      const x = 310 + (i % 2) * 460,
        y = 1300 + Math.floor(i / 2) * 184;
      lift(
        t,
        0.04 + i * 0.067,
        () => {
          type(v, x, y, 420, 94, milk, 800, -0.025);
          label(k, x, y + 92, 369, 31, mint);
        },
        43,
      );
    });
  }
  function placePages() {
    if (!locations) return [];
    const cityPeriod = historyMode
      ? history.annual[0].start.slice(0, 4) + '–' + d.year
      : period || String(d.year);
    return require('./places.cjs').chapters({
      summary: locations,
      adaptive,
      history: history || { through: locations.through, monthly: [{ outdoor: locations.outdoor }] },
      period: cityPeriod,
      c,
      at,
      curve,
      shape,
      dot,
      star,
      spark,
      rect,
      line,
      type,
      outline,
      header,
      label,
      settle,
      lift,
      pulse,
      green,
      milk,
      lime,
      mint,
      coral,
      grape,
      dark,
      blue,
    });
  }
  const timeline = historyMode
    ? require('./progress.cjs').design({
        d,
        compact,
        history,
        adaptive,
        placePages,
        outline,
        c,
        at,
        curve,
        shape,
        dot,
        star,
        spark,
        rect,
        line,
        type,
        header,
        label,
        badge,
        ease,
        settle,
        lift,
        pulse,
        shoe,
        stadium,
        intro,
        attendance,
        final,
        green,
        milk,
        lime,
        mint,
        coral,
        pink,
        plum,
        grape,
        dark,
        blue,
        ink,
      })
    : null;
  const annual = timeline
    ? []
    : profile
      ? chapters()
      : [
          [intro, green, 'Cover'],
          [attendance, blue, 'Active days'],
          ...(run ? [[primaryActivity, pink, lead?.name || 'Running']] : []),
          ...(run && peak.value > 0
            ? [
                [month, lime, 'Top month'],
                [distance, plum, 'Longest ' + noun.toLowerCase()],
              ]
            : []),
          ...placePages(),
          ...(strength ? [[secondaryActivity, grape, second?.name || 'Strength training']] : []),
          ...(N > 1 || !adaptive ? [[streak, dark, 'Longest streak']] : []),
          [final, green, 'Year in numbers'],
        ];
  const panels = timeline
    ? timeline.scenes.map((fn, i) => [fn, timeline.colors[i], timeline.titles[i]])
    : annual;
  if (timeline && activityCards) panels.splice(panels.length - 2, 0, ...activityPanels(d.sports));
  const schemes = panels.map((p) => p[1]);
  const scenes = panels.map((p) => p[0]);
  const length = 4 * scenes.length,
    frames = length * fps;

  function paint(i, t) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    rect(0, 0, 1080, 1920, schemes[i]);
    // Keep numbers in adjacent chapters from reading as one value during a wipe.
    titleOpacity =
      (i === 0 ? 1 : ease(t, -0.025, 0.23)) * (i === scenes.length - 1 ? 1 : 1 - ease(t, 3.76, 0.23));
    scenes[i](t);
    c.restore();
  }
  function draw(frame) {
    const time = Math.max(0, frame / fps);
    const i = Math.floor(time / 4),
      t = time - i * 4;
    // A single, eased wipe straddles the beat. Both scenes keep moving underneath it.
    const cut = Math.round(time / 4),
      dt = time - cut * 4;
    if (cut < 1 || cut >= scenes.length || Math.abs(dt) >= 0.32) {
      paint(i, t);
      return;
    }
    paint(cut - 1, 4 + dt);
    if (historyMode && cut % 3 === 2) {
      // A travelling arc covers the outgoing figures just ahead of the new chapter.
      const f = ease(dt, -0.32, 0.64),
        x = cut % 2 ? 1100 : -20,
        y = 1460;
      const r = f * 1990;
      dot(x, y, Math.max(0, r - 18), milk);
      c.save();
      c.beginPath();
      c.arc(x, y, Math.max(0, r - 68), 0, TAU);
      c.clip();
      paint(cut, dt);
      c.restore();
      return;
    }
    const p = ease(dt, -0.32, 0.64),
      edge = -310 + p * 1700,
      dir = cut % 2 === 0 ? -1 : 1;
    c.save();
    if (dir === -1) {
      c.translate(1080, 0);
      c.scale(-1, 1);
    }
    c.beginPath();
    c.moveTo(-400, 0);
    c.lineTo(edge + 220, 0);
    c.bezierCurveTo(edge - 300, 820, edge + 254, 960, edge - 220, 1920);
    c.lineTo(-400, 1920);
    c.closePath();
    c.clip();
    if (dir === -1) {
      c.translate(1080, 0);
      c.scale(-1, 1);
    }
    paint(cut, dt);
    c.restore();
    c.save();
    if (dir === -1) {
      c.translate(1080, 0);
      c.scale(-1, 1);
    }
    curve(
      [
        [edge + 220, 0],
        [edge - 300, 820, edge + 254, 960, edge - 220, 1920],
      ],
      milk,
      48,
    );
    c.restore();
  }

  return {
    draw,
    scenes,
    // Pick a settled moment well clear of the wipes at both ends of each chapter.
    cards: panels.map(([, , title, activity], i) => ({
      title,
      activity,
      frame: i * 4 * fps + Math.round(2.25 * fps),
    })),
    length,
    frames,
    timeline,
    period: timeline?.period || period || d.year,
    art: { shoe, star, spark, curve, type, stadium, dumbbell, icon },
  };
}
module.exports = { createFilm };
