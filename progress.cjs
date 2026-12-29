// Three-year variant of the offline Story. Only aggregate values enter the animation.
const { PI, sin, cos, round, abs } = Math,
  tau = 2 * PI;
const year = (r) => r.start.slice(0, 4);
const pace = (s) => Math.floor(round(s) / 60) + ':' + String(round(s) % 60).padStart(2, '0');
const day = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();
function selectData(history, recap, compact = false) {
  const years = history.annual.slice(-3),
    [first, prior, now] = years;
  if (
    years.length !== 3 ||
    Number(year(now)) !== Number(recap.year) ||
    now.workouts !== recap.count ||
    Math.abs(now.run_km - recap.distance) > 0.001 ||
    day(history.through) + ' ' + year(now) !== recap.through.toUpperCase()
  )
    throw Error('Use a three-year history and recap from the same import date.');
  const comparison = history.pairs.find((p) => p.label === year(prior) + ' → ' + year(now))?.standard;
  const quarter = history.quarter.slice(-3);
  const recovery = history.links.find((row) => row.key === 'hrv');
  if (
    (!compact && (!comparison?.n || !recovery || quarter.length !== 3 || quarter.some((q) => !q.vo2))) ||
    years.some((y) => !y.five_pace || !y.max_km || !y.runs) ||
    !now.half ||
    prior.partial
  )
    throw Error(
      compact
        ? 'The short edition requires a complete prior year to date, 5 km runs in each year and at least one half marathon this year.'
        : 'The full edition also needs three fourth quarters, HRV bands and matched runs. Try --short to omit these scenes.',
    );
  return { years, first, prior, now, quarter, recovery, comparison };
}
// Extend the local 120 bpm score in four-second phrases. The last cadence stays intact.
function editScore(compact = false, added = 0) {
  if (compact && !added) return null;
  const parts = compact
    ? [[0, 32]]
    : [
        [0, 16],
        [0, 4],
        [24, 28],
        [8, 32],
      ];
  if (added) {
    if (![1, 2].includes(added)) throw Error('Unsupported number of location scenes');
    parts[0][0] = 12 - added * 4;
    parts.unshift([0, 12]);
  }
  const n = parts.length;
  const filters = ['[1:a]asplit=' + n + parts.map((_, i) => '[p' + i + ']').join('')];
  parts.forEach(([a, b], i) => {
    const end = i === n - 1 ? b : b + 0.012;
    filters.push('[p' + i + ']atrim=start=' + a + ':end=' + end + ',asetpts=PTS-STARTPTS[a' + i + ']');
  });
  for (let i = 1; i < n; i++) {
    const left = i === 1 ? '[a0]' : '[m' + (i - 1) + ']';
    filters.push(
      left + '[a' + i + ']acrossfade=d=0.012:c1=tri:c2=tri' + (i === n - 1 ? '[score]' : '[m' + i + ']'),
    );
  }
  return filters.join(';');
}
function design({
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
}) {
  const { years, first, prior, now, quarter, recovery, comparison } = adaptive
    ? {
        years: history.annual,
        first: history.annual[0],
        prior: history.annual.at(-2),
        now: history.annual.at(-1),
      }
    : selectData(history, d, compact);
  const period = year(first) + '–' + year(now),
    pair = year(prior) + '–' + year(now);
  const hook = round(first.max_km) + 'K TO ' + round(now.max_km) + 'K';
  const dateNote = 'THROUGH ' + day(history.through) + ' EACH YEAR';
  // Shared geometry keeps years in the same order, with a single emphasis colour per panel.
  function edges(t, color, alt = color, side = 0) {
    for (const s of side ? [side] : [-1, 1])
      at(540, 960, s === 1 ? PI : 0, 1, () => {
        for (let i = 0; i < 7; i++) {
          const y = -1165 + i * 43;
          curve(
            [
              [-720, y + 85],
              [-173, y + 344 + 30 * sin(1.8 * t), 182, y - 169, 690, y + 78 + 32 * sin(t * 2.1)],
            ],
            i % 3 ? color : alt,
            16,
          );
        }
      });
  }
  function arrow(x, y, w, color, stroke = 14) {
    const h = w * 0.24;
    curve(
      [
        [x - w / 2, y],
        [x + w / 2, y],
      ],
      color,
      stroke,
    );
    curve(
      [
        [x + w / 2 - h, y - h],
        [x + w / 2, y],
        [x + w / 2 - h, y + h],
      ],
      color,
      stroke,
    );
  }
  function burst(x, y, s, t, fg, bg) {
    star(x, y, s * (1 + 0.045 * pulse(t)), bg, t * 0.4, 12, 0.64);
    spark(x, y, s * 0.53, fg, -t * 0.18);
  }
  function longRuns(t) {
    edges(t, '#ad456c', coral);
    header('MY LONGEST RUN EACH YEAR', milk);
    const max = Math.max(...years.map((r) => r.max_km));
    years.forEach((r, i) => {
      const y = 576 + 390 * i + (years.length === 2 ? 165 : 0),
        col = [pink, grape, lime][i];
      const advance = settle(t, -0.18 + 0.28 * i, 1.13);
      const width = (780 * r.max_km) / max,
        x = 121 + width * advance;
      lift(
        t,
        -0.17 + 0.26 * i,
        () => {
          badge(218, y - 85, 249, 103, year(r), plum, col, -0.035);
          type(r.max_km.toFixed(2) + ' KM', 683, y - 83, 594, 109, milk, 900, -0.016);
        },
        40,
      );
      for (let j = -1; j <= 1; j++) {
        rect(110, y + 89 + j * 26, 856, 12, '#833754', 6);
        rect(110, y + 89 + j * 26, Math.max(0.2, x - 102), 12, col, 6);
      }
      at(x, y + 55 - 6 * sin(t * PI + i), -0.21 + 0.055 * sin(PI * t + i), 0.336, () => {
        shoe(0, 0, 0, 1, col, milk, plum, coral);
      });
      if (i === 2) spark(x + 56, y - 6, 30 * ease(t, 1.27, 0.44), milk, 0.68 * t);
    });
    label(dateNote, 540, 1575, 830, 35, pink);
  }
  function mileage(t) {
    edges(t, green, green);
    header('RUNNING    /    THROUGH ' + day(history.through), green);
    lift(t, -0.28, () => type('KILOMETRES', 540, 474, 894, 134, green, 900, -0.029));
    const max = Math.max(...years.map((r) => r.run_km));
    years.forEach((r, i) => {
      const x = years.length === 2 ? 338 + i * 404 : 228 + i * 312,
        h = ((583 * r.run_km) / max) * settle(t, 0.17 * i - 0.09, 0.98);
      const y = 1344 - h,
        col = [green, green, blue][i];
      if (h > 0.1) {
        rect(x - 124, y, 248, h, col, 45);
        c.save();
        c.beginPath();
        c.roundRect(x - 124, y, 248, h, Math.min(45, h / 2));
        c.clip();
        for (let j = 0; j < 13; j++) {
          const a = 1367 - j * 54 - ((t * 54) % 54);
          curve(
            [
              [x - 180, a + 55],
              [x - 71, a - 90, x + 92, a + 63, x + 159, a - 84],
            ],
            i === 2 ? '#7868ff' : '#127763',
            15,
          );
        }
        c.restore();
      }
      lift(t, 0.15 * i, () => type(r.run_km.toFixed(1), x, y - 78, 273, 95, green, 900, -0.028), 23);
      type(year(r), x, 1417, 199, 57, green, 800);
    });
    const note = first.partial
      ? year(first) + (adaptive ? ' FIRST WORKOUT ' : ' TRACKING BEGAN ') + day(history.first)
      : dateNote;
    lift(t, 0.6, () => badge(540, 1551, 899, 98, note, milk, green), 23);
    // Keep both accents above the title. Every chart column can be the tallest,
    // and its number travels through the plot before settling above the bar.
    burst(100, 357, 41 * settle(t, 0.05, 0.66), t, milk, coral);
    spark(980, 357, 40 * settle(t, 0.36, 0.55), blue, -t * 0.29);
  }
  function ring(x, y, r, portion, t, tint, base, accent, width = 29) {
    dot(x, y, r + width / 2, base);
    const a = -PI / 2 + tau * portion;
    c.beginPath();
    c.arc(x, y, r, -PI / 2, a);
    line(tint, width);
    dot(x + r * cos(a), y + r * sin(a), width * 0.68 + pulse(t) * 2, accent);
  }
  function switchUp(t) {
    const delta = now.workouts - prior.workouts;
    const gain = (now.run_km / prior.run_km - 1) * 100;
    const headline =
      delta === 1 ? 'ONE MORE' : abs(delta) + (delta > 0 ? ' MORE' : delta < 0 ? ' FEWER' : ' EXTRA');
    edges(t, grape, blue);
    header(pair + '    /    ALL SPORTS', milk);
    lift(t, -0.18, () => type(headline, 540, 461, 841, 148, lime, 900, -0.022));
    lift(t, -0.07, () =>
      type(abs(delta) === 1 ? 'WORKOUT' : 'WORKOUTS', 540, 625, 855, 149, milk, 900, -0.02),
    );
    const high = Math.max(prior.workouts, now.workouts);
    [prior, now].forEach((r, i) => {
      const x = 299 + i * 482,
        y = 990,
        col = i ? lime : grape;
      ring(
        x,
        y,
        184,
        ((0.93 * r.workouts) / high) * settle(t, 0.09 + i * 0.22, 1.04),
        t,
        col,
        '#37315b',
        coral,
      );
      dot(x, y, 151, dark);
      lift(
        t,
        0.12 + i * 0.14,
        () => {
          type(r.workouts, x, y - 19, 235, 95, milk);
          label(year(r), x, y + 77, 193, 36, col);
        },
        32,
      );
    });
    arrow(540, 990, 49, milk, 10);
    lift(
      t,
      0.59,
      () => type((gain >= 0 ? '+' : '') + round(gain) + '%', 540, 1376, 785, 218, lime, 900, -0.02),
      62,
    );
    lift(t, 0.81, () => type('RUNNING DISTANCE', 540, 1559, 873, 72, milk, 800, 0), 29);
  }
  function more(t) {
    for (let j = 0; j < 2; j++)
      stadium(j ? 795 : 285, j ? 2130 : -277, 257, 364, -0.29, 7, 30, [plum, coral], 13, 0.59 * t + j);
    header(pair + '    /    RUNNING', plum);
    function pairLine(y, values, caption, delay) {
      lift(t, delay, () => type(caption, 540, y, 870, 65, plum, 800, 0.004), 32);
      values.forEach((v, j) => {
        lift(
          t,
          delay + 0.09 + j * 0.22,
          () => type(v, 279 + 522 * j, y + 164, 374, 181, j ? blue : plum, 900, -0.029),
          49,
        );
      });
      lift(t, delay + 0.17, () => arrow(540 + 6 * sin(PI * t), y + 164, 93, plum, 18), 22);
    }
    pairLine(425, [prior.runs, now.runs], 'RUNS', -0.14);
    const x = 541 - 256 * (1 - settle(t, -0.2, 1.05)) + 21 * sin(t * PI * 0.5),
      y = 964 + 14 * sin(PI * t);
    for (let j = 0; j < 4; j++)
      curve(
        [
          [-60, y + 112 + j * 29],
          [x - 300 - j * 33, y + 68 + j * 29],
        ],
        j % 2 ? plum : coral,
        13,
      );
    star(784, 948, 189, coral, t * 0.29, 13, 0.74);
    shoe(x, y, -0.24 + 0.05 * sin(t * PI), 0.91, milk, lime, plum, grape);
    spark(198, 823, 60 + 2 * pulse(t), blue, 0.4 * t);
    spark(915, 1027, 47 + pulse(t) * 4, milk, 0.3 * t);
    pairLine(1290, [prior.avg_km.toFixed(1), now.avg_km.toFixed(1)], 'KM PER RUN', 0.43);
  }
  function medal(x, y, rotation, size, t, base, trim) {
    at(x, y, rotation, size, () => {
      for (const sign of [-1, 1]) {
        at(0, 0, sign * 0.38, 1, () => {
          rect(-51, -485, 102, 466, ink, 9);
          rect(-42, -475, 84, 444, trim, 7);
          for (const j of [-1, 1]) rect(23 * j - 5, -474, 10, 441, base, 5);
          for (let j = 0; j < 4; j++) rect(-32, -411 + j * 70, 64, 8, ink, 3);
        });
      }
      rect(-60, -203, 120, 63, ink, 15);
      rect(-45, -191, 90, 33, base, 7);
      dot(0, 13, 171, ink);
      dot(0, 0, 170, ink);
      dot(0, 0, 157, base);
      dot(0, 0, 136, ink);
      dot(0, 0, 127, base);
      for (let j = 0; j < 40; j++) dot(147 * cos((j * tau) / 40), 147 * sin((j * tau) / 40), 4, ink);
      star(0, -81, 30, ink, 0.32 + sin(t) * 0.13, 5, 0.45);
      type(now.half ? '21.1' : '10', 0, 0, 207, 81, ink, 900, -0.033);
      label('KM', 0, 73, 95, 31, ink);
      spark(113, -93, 56 + 6 * pulse(t), milk, t * 0.37);
    });
  }
  function milestones(t) {
    edges(t, '#8863e3', dark);
    header(year(now) + '   /   MY LONG RUNS', dark);
    lift(t, -0.2, () =>
      type(now.long + (now.long === 1 ? ' RUN' : ' RUNS'), 540, 484, 867, 176, dark, 900, -0.022),
    );
    lift(t, -0.04, () => type('OF 10 KM OR MORE', 540, 677, 886, 82, dark, 800, -0.01));
    for (const side of [-1, 1]) {
      const p = settle(t, 0.04 + (side + 1) * 0.15, 0.78);
      medal(
        540 + side * 290,
        1107 - 173 * (1 - p),
        side * -0.19 + (1 - p) * side * 0.31 + 0.039 * sin(PI * t),
        p * 0.777,
        t,
        pink,
        coral,
      );
    }
    const p = settle(t, 0.57, 0.74);
    medal(540, 1206 - 129 * (1 - p), 0.057 * sin(PI * t) + 0.36 * (1 - p), 0.956 * p, t, lime, blue);
    for (const x of [90, 990]) spark(x, 1270 + 13 * sin(PI * t), 55 + 7 * pulse(t), milk, t * 0.43);
    lift(
      t,
      0.76,
      () =>
        badge(
          540,
          1522,
          896,
          133,
          now.half
            ? now.half + (now.half === 1 ? ' WAS' : ' WERE') + ' 21.1 KM OR LONGER'
            : now.max_km.toFixed(2) + ' KM AT MY LONGEST',
          milk,
          dark,
          -0.032,
        ),
      60,
    );
  }
  function splits(t) {
    for (let i = 0; i < 2; i++)
      stadium(i ? 888 : 208, i ? 2133 : -265, 270, 416, -0.22, 7, 26, [pink, coral], 14, t * 0.41 + i);
    header('MEDIAN OUTDOOR 5K PACE', milk);
    const diff = round(first.five_pace - now.five_pace);
    lift(t, -0.19, () => type(abs(diff) + ' SEC', 540, 540, 851, 238, lime, 900, -0.024));
    lift(t, -0.01, () =>
      type(
        (diff > 0 ? 'FASTER' : diff < 0 ? 'SLOWER' : 'CHANGE') + ' PER KM',
        540,
        749,
        870,
        86,
        milk,
        800,
        -0.005,
      ),
    );
    years.forEach((r, i) => {
      const y = 963 + i * 224 + (years.length === 2 ? 109 : 0);
      lift(
        t,
        0.14 + 0.22 * i,
        () => {
          const tint = [pink, grape, lime][i];
          rect(101, y - 87, 878, 174, tint, 88);
          at(197, y, -0.1, 1, () => {
            rect(-12, -75, 24, 20, plum, 5);
            rect(-26, -79, 52, 15, plum, 3);
            dot(0, 0, 62, plum);
            dot(0, 0, 51, milk);
            for (let j = 0; j < 12; j++)
              dot(42 * sin((j * PI) / 6), 42 * cos((j * PI) / 6), j % 3 ? 2.7 : 4, plum);
            const a = (((round(r.five_pace) % 60) * tau) / 60) * settle(t, 0.17 + 0.22 * i, 1.17);
            curve(
              [
                [0, 0],
                [34 * sin(a), -34 * cos(a)],
              ],
              coral,
              8,
            );
            dot(0, 0, 8, plum);
          });
          type(year(r), 403, y, 220, 65, plum, 800);
          type(pace(r.five_pace), 764, y - 1, 308, 108, plum, 900, -0.018);
        },
        64,
      );
    });
    lift(t, 0.87, () => label('MIN / KM    •    RUNS NEAR 5 KM', 540, 1574, 844, 35, pink), 25);
  }
  function heart(t) {
    edges(t, '#174d48', mint);
    header(pair + '    /    OUTDOOR RUNS', milk);
    const faster = comparison.change < 0;
    lift(t, -0.22, () => type(round(abs(comparison.change)) + ' SEC', 540, 506, 863, 216, lime, 900, -0.02));
    lift(t, -0.02, () =>
      type((faster ? 'FASTER' : 'SLOWER') + ' PER KM', 540, 712, 892, 85, milk, 800, -0.008),
    );
    for (let i = -2; i <= 2; i++) {
      const y = 1000 + i * 54;
      curve(
        [
          [-30, y],
          [212, y - 100 * sin(PI * t), 771, y + 97 * sin(PI * t), 1134, y],
        ],
        mint,
        14,
      );
    }
    star(755, 971, 168, grape, t * 0.29, 13, 0.74);
    at(541, 1009, -0.1 + 0.034 * sin(t * PI), 0.97 + 0.068 * pulse(t), () => {
      shape(
        'M 0 208 C-40 185 -251 47 -251 -73 C-251 -230 -77 -257 0 -132 C77 -257 251 -230 251 -73 C251 47 40 185 0 208 Z',
        coral,
        ink,
        14,
      );
      curve(
        [
          [-187, -88],
          [-184, -124, -159, -152, -126, -150],
        ],
        pink,
        23,
      );
      curve(
        [
          [-155, -1],
          [-75, -1],
          [-37, -71],
          [8, 55],
          [55, -25],
          [78, 0],
          [154, 0],
        ],
        ink,
        33,
      );
      curve(
        [
          [-155, -1],
          [-75, -1],
          [-37, -71],
          [8, 55],
          [55, -25],
          [78, 0],
          [154, 0],
        ],
        milk,
        16,
      );
    });
    spark(217, 908, 59 + 5 * pulse(t), lime, t * 0.33);
    spark(824, 1159, 46 + 4 * pulse(t), milk, -t * 0.25);
    lift(t, 0.4, () => type('AT A SIMILAR', 540, 1310, 740, 70, mint, 800));
    lift(t, 0.51, () => type('HEART RATE', 540, 1424, 864, 103, milk, 900));
    lift(
      t,
      0.75,
      () => label('MEDIAN   /   ' + comparison.n + ' MATCHED PAIRS OF RUNS', 540, 1565, 872, 34, mint),
      25,
    );
  }
  function oxygen(t) {
    edges(t, dark, grape);
    header('GARMIN   /   FITNESS ESTIMATE', dark);
    lift(t, -0.2, () => {
      type('VO', 262, 508, 321, 156, dark, 900, -0.035);
      type('2', 456, 571, 72, 81, dark);
      type('MAX', 759, 509, 442, 165, dark, 900, -0.035);
    });
    const low = Math.min(...quarter.map((q) => q.vo2)),
      high = Math.max(...quarter.map((q) => q.vo2));
    const points = quarter.map((q, i) => [211 + 311 * i, 1285 - (389 * (q.vo2 - low)) / (high - low || 1)]);
    for (let j = 0; j < 3; j++) {
      const [x, y] = points[j];
      const p = settle(t, -0.06 + j * 0.48, 0.62);
      if (j) {
        const [px, py] = points[j - 1];
        c.save();
        c.beginPath();
        c.rect(px - 12, 670, (x - px + 25) * p, 870);
        c.clip();
        for (let k = 0; k < 6; k++)
          curve(
            [
              [px, py + 23 * k],
              [px + 140, py + 23 * k, x - 137, y + 23 * k, x, y + 23 * k],
            ],
            k === 0 ? blue : '#a67ace',
            k === 0 ? 25 : 10,
          );
        c.restore();
      }
    }
    quarter.forEach((r, i) => {
      const [x, y] = points[i],
        delay = i * 0.49;
      const p = settle(t, delay - 0.07, 0.57);
      if (i === 2) star(x, y, 78 * p, lime, -t * 0.31, 12, 0.69);
      dot(x, y, 41 * p, dark);
      dot(x, y, 22 * p, milk);
      lift(
        t,
        delay - 0.08,
        () => {
          type((Math.round((r.vo2 + 1e-8) * 10) / 10).toFixed(1), x, y - 135, 258, 96, dark, 900, -0.03);
          badge(x, y + 150, 220, 91, year(r), milk, dark, -0.032);
        },
        42,
      );
    });
    lift(t, 0.81, () => label('MEDIAN FROM 1 OCT TO ' + day(history.through), 540, 1578, 868, 36, dark), 20);
    spark(196, 792, 68 + 6 * pulse(t), blue, t * 0.4);
    spark(293, 737, 34 + 2 * pulse(t), coral, t * 0.4);
  }
  function recoveryDays(t) {
    edges(t, '#403e76', grape);
    header(period + '   /   RECOVERY', milk);
    lift(t, -0.18, () => type('DAYS I', 540, 446, 633, 145, grape, 900, -0.024));
    lift(t, -0.09, () => type('WORKED OUT', 540, 621, 889, 121, milk, 900, -0.02));
    // Crescent and stars drift between the two measured groups.
    at(540, 866 + 9 * sin(t * PI * 0.5), -0.31 + 0.1 * sin(t * 1.5), 1, () => {
      dot(0, 0, 103, lime);
      dot(43, -29, 91, dark);
      spark(54, 0, 42 + 6 * pulse(t), milk, t * 0.31);
    });
    for (let i = 0; i < 4; i++) {
      const x = [134, 301, 760, 941][i];
      spark(
        x,
        849 + (i % 2) * 77,
        33 + (i % 2) * 17 + 5 * sin(t * PI + i),
        i % 2 ? pink : grape,
        t * 0.24 + i,
      );
    }
    [recovery.a, recovery.b].forEach((g, i) => {
      const x = 291 + i * 498,
        y = 1216,
        f = g.trained / g.n;
      ring(x, y, 185, f * settle(t, 0.18 + i * 0.34, 1.16), t, i ? mint : grape, '#353254', milk, 35);
      dot(x, y, 157, dark);
      lift(t, 0.16 + 0.2 * i, () => type(round(f * 100) + '%', x, y, 274, 113, milk, 900, -0.031), 30);
      lift(
        t,
        0.4 + 0.16 * i,
        () =>
          type(
            i ? recovery.hi + ' MS OR MORE' : recovery.lo + ' MS OR LESS',
            x,
            1493,
            407,
            41,
            i ? mint : grape,
            800,
            -0.009,
          ),
        27,
      );
    });
    lift(t, 0.84, () => label('BY OVERNIGHT HRV', 540, 1581, 750, 36, milk), 24);
  }
  const panels = [
    [intro, green, 'Cover'],
    [longRuns, plum, 'Longest runs'],
    [mileage, lime, 'Yearly distance'],
    [switchUp, dark, 'Workout totals'],
    [more, pink, 'Running progress'],
    [milestones, grape, 'Long runs'],
    [splits, plum, '5K pace'],
    [heart, green, 'Heart rate'],
    [oxygen, pink, 'Fitness estimate'],
    [recoveryDays, dark, 'Recovery'],
    [attendance, blue, 'Active days'],
    [final, green, 'Year in numbers'],
  ];
  const list = adaptive
    ? [
        0,
        1,
        2,
        3,
        ...(now.long ? [5] : [4]),
        ...(years.every((r) => r.five_pace) ? [6] : now.long ? [4] : []),
        10,
        11,
      ].map((i) => panels[i])
    : compact
      ? [0, 1, 2, 3, 5, 6, 10, 11].map((i) => panels[i])
      : panels;
  const pages = placePages();
  list.splice(3, 0, ...pages);
  return {
    period,
    hook,
    scenes: list.map((p) => p[0]),
    titles: list.map((p) => p[2]),
    colors: list.map((p) => p[1]),
    mix: adaptive ? null : editScore(compact, pages.length),
  };
}
module.exports = { design, selectData, editScore };
