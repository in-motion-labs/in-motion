// Only bounded, rounded interior samples leave the file reader. Drop both ends
// and any return to either endpoint. Samples never contribute to distance.
export function trailIndex(source, parse, distance) {
  const samples = [];
  for (const s of source) {
    if (!Array.isArray(s?.timelinePath)) continue;
    for (const p of s.timelinePath) {
      if (typeof p?.time !== 'string') continue;
      const time = Date.parse(p.time),
        point = parse(p.point);
      if (Number.isFinite(time) && point) samples.push([time, point]);
    }
  }
  samples.sort((a, b) => a[0] - b[0]);
  function left(t) {
    let a = 0,
      b = samples.length;
    while (a < b) {
      const mid = (a + b) >> 1;
      if (samples[mid][0] < t) a = mid + 1;
      else b = mid;
    }
    return a;
  }
  return (start, end, a, b) => {
    if (!samples.length || !a || !b || !Number.isFinite(Date.parse(end))) return;
    const begin = left(Date.parse(start)) + 1,
      finish = left(Date.parse(end)) - 1;
    const path = [];
    for (let j = begin; j < finish; j += Math.max(1, Math.ceil((finish - begin) / 140))) {
      const pt = samples[j][1].map((v) => Math.round(v * 200) / 200);
      if (distance(pt, a) < 0.85 || distance(pt, b) < 0.85) continue;
      if (!path.length || path.at(-1)[0] !== pt[0] || path.at(-1)[1] !== pt[1]) path.push(pt);
    }
    return path.length >= 3 ? path : undefined;
  };
}
