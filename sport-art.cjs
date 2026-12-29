// Symbols for the existing animated cover, strength panel, and sports board.
// Each symbol fits the original shoe's 740 x 400 stage, centred on the origin.
module.exports = function sportArt({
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
}) {
  const tau = 2 * Math.PI;
  function bicycle(t) {
    for (const x of [-223, 223]) {
      dot(x, 66, 151, ink);
      dot(x, 66, 134, milk);
      dot(x, 66, 123, green);
      at(x, 66, t * 1.9, 1, () => {
        for (let i = 0; i < 10; i++)
          at(0, 0, (i * tau) / 10, 1, () =>
            curve(
              [
                [0, -120],
                [0, 0],
              ],
              grape,
              5,
            ),
          );
        dot(0, -128, 11, coral);
      });
    }
    const frame = [
      [-223, 66],
      [-100, -88],
      [142, -117],
      [-23, 66],
      [-223, 66],
    ];
    for (const [color, w] of [
      [ink, 41],
      [lime, 24],
    ]) {
      curve(frame, color, w);
      curve(
        [
          [-123, -146],
          [-23, 66],
        ],
        color,
        w,
      );
      curve(
        [
          [223, 66],
          [115, -175],
        ],
        color,
        w,
      );
    }
    curve(
      [
        [-180, -156],
        [-68, -156],
      ],
      ink,
      44,
    );
    curve(
      [
        [-177, -160],
        [-71, -160],
      ],
      milk,
      22,
    );
    const bars = [
      [111, -174],
      [198, -174],
      [258, -175, 260, -105, 198, -105],
    ];
    curve(bars, ink, 42);
    curve(bars, coral, 22);
    for (const x of [-223, 223, -23]) {
      dot(x, 66, 24, ink);
      dot(x, 66, 12, milk);
    }
    at(-23, 66, t * 3.5, 1, () => {
      curve(
        [
          [-54, 0],
          [54, 0],
        ],
        ink,
        17,
      );
      for (const x of [-54, 54]) dot(x, 0, 14, coral);
    });
  }
  function goggles(t) {
    const strap = [
      [-269, -22],
      [-444, -12, -378, -158, -232, -158],
      [251, -158],
      [398, -158, 441, -15, 273, -24],
    ];
    curve(strap, ink, 57);
    curve(strap, lime, 34);
    curve(
      [
        [-85, 6],
        [-27, -51, 27, -51, 85, 6],
      ],
      ink,
      53,
    );
    curve(
      [
        [-85, 6],
        [-27, -51, 27, -51, 85, 6],
      ],
      milk,
      26,
    );
    for (const side of [-1, 1])
      at(175 * side, 0, -side * 0.15, 1, () => {
        for (const [inset, col] of [
          [0, ink],
          [12, milk],
          [29, ink],
          [38, blue],
        ])
          rect(-150 + inset, -110 + inset, 300 - 2 * inset, 226 - 2 * inset, col, 99);
        for (const dx of [-53, -5])
          curve(
            [
              [dx - 26, 41],
              [dx + 35, -42],
            ],
            grape,
            22,
          );
        spark(63, -27, 28 + 5 * Math.cos(t * 3), milk, 0.1);
      });
    for (let j = 0; j < 2; j++) {
      const y = 155 + 48 * j + Math.sin(t * 3) * 7;
      const pts = [[-305, y]];
      for (let i = 0; i < 4; i++) {
        let x = -305 + 155 * i;
        pts.push([x + 32, y - 54, x + 118, y + 54, x + 155, y]);
      }
      curve(pts, ink, 34);
      curve(pts, j ? grape : lime, 16);
    }
  }
  function peaks(t) {
    dot(164, -93, 103, lime);
    dot(164, -93, 82, coral);
    shape('M-110 176 L135 -110 L354 176 Z', grape, ink, 13);
    shape('M-368 176 L-93 -199 L187 176 Z', milk, ink, 14);
    shape('M-368 176 L-185 -73 L-133 -32 L-81 -94 L-20 -46 L14 -56 L187 176 Z', lime, ink, 12);
    curve(
      [
        [-338, 183],
        [354, 183],
      ],
      ink,
      20,
    );
    for (const x of [214, 294])
      at(x, 93, 0, x === 214 ? 0.95 : 0.7, () => {
        rect(-11, 15, 22, 75, ink);
        shape('M0 -127 L-80 -14 L-43 -14 L-99 53 L99 53 L43 -14 L80 -14 Z', green, ink, 12);
      });
    spark(-245, -117, 45, milk, t * 0.4);
  }
  function racket(t) {
    at(20, 5, -0.48, 1, () => {
      const tang = [
        [-98, 96],
        [-195, 0],
        [-98, -96],
      ];
      curve(tang, ink, 37);
      curve(tang, lime, 17);
      curve(
        [
          [-336, 0],
          [-169, 0],
        ],
        ink,
        65,
      );
      curve(
        [
          [-336, 0],
          [-179, 0],
        ],
        milk,
        42,
      );
      for (let i = 0; i < 6; i++)
        curve(
          [
            [-319 + 23 * i, 18],
            [-311 + 23 * i, -17],
          ],
          grape,
          8,
        );
      dot(43, 0, 172, ink);
      dot(43, 0, 157, lime);
      dot(43, 0, 135, ink);
      for (let i = -112; i < 120; i += 28) {
        const h = Math.sqrt(130 ** 2 - i * i);
        curve(
          [
            [43 + i, -h],
            [43 + i, h],
          ],
          milk,
          5,
        );
        curve(
          [
            [43 - h, i],
            [43 + h, i],
          ],
          milk,
          5,
        );
      }
    });
    at(260, 80 + 45 * Math.cos(t * 4), t * 1.8, 1, () => {
      dot(0, 0, 76, ink);
      dot(0, 0, 64, lime);
      for (const k of [-1, 1])
        curve(
          [
            [-53, k * 30],
            [-15, 0, 15, 0, 53, k * 30],
          ],
          green,
          8,
        );
    });
  }
  function lotus(t) {
    for (const i of [0, -1, 1, -2, 2])
      at(0, 146, i * (0.62 + 0.04 * Math.cos(3 * t)), i === 0 ? 1 : 0.9, () => {
        shape('M0 0 Q-203 -134 0 -349 Q203 -134 0 0Z', [lime, milk, grape][Math.abs(i)], ink, 12);
        curve(
          [
            [0, -30],
            [0, -186],
          ],
          ink,
          10,
        );
      });
    curve(
      [
        [-277, 173],
        [277, 173],
      ],
      lime,
      17,
    );
  }
  return function icon(name, t, x, y, size, tilt = 0) {
    at(x, y, tilt, size, () => {
      if (name === 'Swimming') goggles(t);
      else if (name === 'Cycling') bicycle(t);
      else if (name === 'Hiking') peaks(t);
      else if (/tennis|badminton|padel|racquetball|squash|pickleball/i.test(name)) racket(t);
      else if (/yoga|pilates|meditation|breathwork/i.test(name)) lotus(t);
      else if (name === 'Strength training') dumbbell(0, 0, -0.09, 1, ink, lime);
      else if (['Running', 'Walking'].includes(name)) shoe(0, 0, -0.16, 1, lime, milk, green, grape);
      else {
        for (let i = 0; i < 4; i++) star(0, 0, 242 - i * 38, [ink, lime, ink, milk][i], t * 0.16, 12, 0.81);
        const beat = [
          [-331, 0],
          [-109, 0],
          [-61, -98],
          [16, 101],
          [85, -48],
          [119, 0],
          [331, 0],
        ];
        curve(beat, ink, 42);
        curve(beat, coral, 22);
      }
    });
  };
};
