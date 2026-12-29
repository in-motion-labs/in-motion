// Local city chapters. Input is a reviewed list of place names and counts, with no per-run data.
const { PI, sin, cos } = Math;
const tau = 2 * PI;

function validate(summary, history) {
  const { outdoor, through, places } = summary;
  const total = history.monthly.reduce((count, r) => count + r.outdoor, 0);
  if (through !== history.through || outdoor !== total)
    throw Error('Location summary does not match the workout snapshot.');
  if (!Array.isArray(places) || !places.length || places.length > 10)
    throw Error('Provide one to ten verified places.');
  const names = new Set();
  for (const { name, country, runs } of places) {
    if (
      typeof name !== 'string' ||
      typeof country !== 'string' ||
      !/^[\p{Letter}][\p{Letter}' .-]{0,30}$/u.test(name) ||
      !/^[A-Z]{2}$/.test(country) ||
      !Number.isInteger(runs) ||
      runs <= 0 ||
      names.has(country + name.toUpperCase())
    )
      throw Error('Invalid city name, country code or run count.');
    names.add(country + name.toUpperCase());
  }
  const located = places.reduce((count, row) => count + row.runs, 0);
  if (located > total) throw Error('More city records than outdoor runs.');
  const countries = [...new Set(places.map((p) => p.country))].map((cc) =>
    new Intl.DisplayNames('en', { type: 'region' }).of(cc),
  );
  return { places, located, countries };
}

function chapters({
  summary,
  adaptive,
  history,
  period,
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
}) {
  const { places, located, countries } = validate(summary, history);
  const peach = '#ffb583',
    dusk = '#ef6d51';
  const size = places.length > 5 ? Math.ceil(places.length / 2) : places.length;

  function ribbon(t, fg, accent) {
    for (let i = 0; i < 7; i++) {
      let j = i * 36;
      curve(
        [
          [-140, -192 + j],
          [180, 40 + j + 37 * sin(t * 1.6), 615, -190 + j, 1240, 51 + j],
        ],
        i === 3 ? accent : fg,
        13,
      );
      curve(
        [
          [-130, 1659 + j],
          [432, 1874 + j, 744, 1579 + j + 27 * sin(t * 1.8), 1190, 1796 + j],
        ],
        i === 3 ? accent : fg,
        14,
      );
    }
  }

  function skyline(t) {
    const horizon = 921;
    // A graphic skyline with two parallax layers. It does not encode positions.
    c.save();
    c.beginPath();
    c.rect(0, 0, 1080, horizon);
    c.clip();
    const sun = 787 + 80 * (1 - settle(t, -0.18, 1.14));
    dot(526, sun, 198, lime);
    c.save();
    c.beginPath();
    c.arc(526, sun, 199, 0, tau);
    c.clip();
    for (let j = 0; j < 5; j++) rect(300, sun + 6 + j * 28, 480, 6 + 2 * j, peach);
    c.restore();
    for (let layer = 0; layer < 2; layer++) {
      let x = -185 - (layer ? 32 : 12) * t;
      for (let j = 0; j < 25; j++) {
        const width = [66, 99, 82, 56, 74, 64, 88][j % 7],
          height = [121, 192, 98, 139, 186, 78, 148, 124, 193, 91, 111][(j + 4 * layer) % 11];
        const h = (height + (layer ? 0 : 64)) * (0.67 + 0.33 * settle(t, -0.24 + j * 0.022, 0.65));
        const fg = layer ? dark : dusk;
        rect(x, horizon - h, width + 2, h, fg, 2);
        if (j % 3 === 1) {
          rect(x + width * 0.21, horizon - h - 20, width * 0.57, 32, fg, 3);
          rect(x + width * 0.5 - 3, horizon - h - 51, 6, 44, fg);
          if (layer) dot(x + width * 0.5, horizon - h - 51, 5, milk);
        }
        if (layer)
          for (let row = 0; row < 3; row++)
            for (let col = 0; col < 3; col++) {
              if (h < 38 + row * 24 || (row + col + j) % 3 === 0) continue;
              rect(
                x + 11 + (col * (width - 28)) / 2,
                horizon - h + 15 + row * 24,
                8,
                12,
                (j + row) % 3 ? grape : milk,
                2,
              );
            }
        x += width;
      }
    }
    c.restore();
    rect(0, horizon - 10, 1080, 39, dark);
    for (let j = 0; j < 14; j++) rect(91 * j - ((t * 195) % 91), horizon + 4, 48, 6, lime, 3);
    const f = settle(t, -0.01, 0.73);
    at(540, 687 + (1 - f) * -66 + 8 * sin(PI * t), 0.09 * sin(1.7 * t), 0.88 * f, () => {
      shape(
        'M0 169 C-17 141 -120 44 -120 -23 A120 120 0 1 1 120 -23 C120 44 17 141 0 169Z',
        blue,
        dark,
        12,
      );
      dot(0, -24, 65, dark);
      dot(0, -24, 54, milk);
      star(0, -24, 39, coral, t * 0.51, 9, 0.63);
    });
    spark(278, 644, 50 + 6 * pulse(t), milk, t * 0.43);
    spark(740, 595, 34 + 5 * pulse(t), dark, -t * 0.52);
  }
  function world(t) {
    // Rotating meridians and an orbiting paper plane.
    const phase = t * 0.99 - 0.59;
    at(540, 750 + 7 * sin(t * PI * 0.5), -0.19, 1, () => {
      const r = 182;
      const orbit = (a) => [382 * cos(a), 105 * sin(a)];
      function arc(a, b) {
        c.beginPath();
        c.ellipse(0, 0, 382, 105, 0, a, b);
        line(milk, 8);
      }
      function plane() {
        at(...orbit(phase), Math.atan2(105 * cos(phase), -382 * sin(phase)), 0.89, () => {
          shape('M117 0 L-70 -62 L-41 -8 L-65 56Z', milk, dark, 9);
          shape('M117 0 L-41 -8 L-43 41Z', lime, dark, 8);
          shape('M-43 41 L-9 26 L-30 16Z', coral, dark, 6);
        });
      }
      arc(PI, tau);
      if (sin(phase) < 0) plane();
      dot(0, 0, r + 10, dark);
      dot(0, 0, r, lime);
      c.save();
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.clip();
      for (let i = 0; i < 8; i++) {
        const a = ((i * PI) / 8 + (t + 1) * 0.41) % PI;
        const width = r * cos(a);
        c.beginPath();
        c.moveTo(0, -r);
        for (let k = 1; k <= 56; k++) {
          const p = (PI * k) / 56;
          c.lineTo(width * sin(p), -r * cos(p));
        }
        line(green, 6);
      }
      for (let i = -2; i <= 2; i++) {
        const y = i * r * 0.33;
        curve(
          [
            [-r - 2, y],
            [0, y + 18, 0, y + 18, r + 2, y],
          ],
          green,
          6,
        );
      }
      c.restore();
      arc(0, PI);
      if (sin(phase) >= 0) plane();
    });
    spark(210, 595, 38 + pulse(t) * 4, milk, -t * 0.21);
    spark(899, 862, 44 + pulse(t) * 5, coral, 0.2 * t);
  }
  function board(t, items, second) {
    const step = items.length === 5 ? 109 : 135,
      h = step - 14;
    const x0 = 78,
      w = 924;
    items.forEach(({ name, country, runs }, i) => {
      const y = 1269 + (i - (items.length - 1) / 2) * step;
      const bg = second ? milk : dark,
        fg = second ? dark : milk;
      const tag = second ? blue : lime;
      lift(
        t,
        0.03 + 0.137 * i,
        () => {
          rect(x0, y - h / 2, w, h, bg, h / 2);
          dot(144, y, h * 0.364, tag);
          type(country, 144, y, 56, 30, second ? milk : dark, 900, 0);
          const word = name.toUpperCase(),
            bounds = outline(word, 800, -0.015);
          const width = Math.min(507, (bounds.w / bounds.h) * (h * 0.464));
          type(word, 216 + width / 2, y, width, h * 0.464, fg, 800, -0.015);
          rect(748, y - h * 0.264, 3, h * 0.528, second ? grape : '#767191');
          type(runs + (runs === 1 ? ' RUN' : ' RUNS'), 866, y, 186, 38, second ? blue : lime, 800, 0.002);
        },
        35,
      );
    });
  }
  function firstPage(t) {
    ribbon(t, dark, blue);
    header((adaptive ? 'FROM RUN TITLES   /   ' : 'WHERE I RAN    /    ') + period, dark);
    lift(t, -0.19, () =>
      type(
        places.length + (places.length === 1 ? ' PLACE' : ' PLACES'),
        540,
        445,
        870,
        165,
        dark,
        900,
        -0.027,
      ),
    );
    skyline(t);
    board(t, places.slice(0, size), false);
    lift(
      t,
      0.46,
      () =>
        label(
          located + (adaptive ? ' RUNS WITH PLACES IN THEIR TITLES' : ' OUTDOOR RUNS WITH LOCATION DATA'),
          540,
          1594,
          881,
          32,
          dark,
        ),
      20,
    );
  }
  // Measure the footer once using the same glyphs and tracking as the drawing.
  // Some country names are longer than an entire row of short names.
  let footer;
  function countryFooter() {
    const names = countries.map((name) => name.toUpperCase());
    const line = (items) => items.join(' / ');
    const fit = (text) => {
      const { w, h } = outline(text, 800, 0);
      return (904 * h) / w;
    };
    if (fit(line(names)) >= 30) return [line(names)];
    let best = 25,
      result;
    for (let i = 1; i < names.length; i++) {
      const pair = [line(names.slice(0, i)), line(names.slice(i))];
      const height = Math.min(...pair.map(fit));
      if (height >= best) {
        best = height;
        result = pair;
      }
    }
    return result || [line([...new Set(places.map((place) => place.country))])];
  }
  function nextPage(t) {
    ribbon(t, milk, lime);
    header((adaptive ? 'FROM RUN TITLES   /   ' : 'WHERE I RAN    /    ') + period, dark);
    lift(t, -0.2, () =>
      type(
        countries.length + (countries.length === 1 ? ' COUNTRY' : ' COUNTRIES'),
        540,
        435,
        882,
        143,
        dark,
        900,
        -0.025,
      ),
    );
    world(t);
    board(t, places.slice(size), true);
    footer ??= countryFooter();
    lift(
      t,
      0.46,
      () => {
        footer.forEach((text, i) => {
          type(text, 540, footer.length === 1 ? 1594 : 1570 + 44 * i, 904, 32, dark, 800, 0);
        });
      },
      20,
    );
  }
  const pages = [[firstPage, peach, 'Running cities']];
  if (places.length > size) pages.push([nextPage, mint, 'Countries']);
  return pages;
}
module.exports = { chapters, validate };
