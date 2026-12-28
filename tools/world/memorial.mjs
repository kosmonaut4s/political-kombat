/**
 * The stelae of the memorial to the murdered Jews of Europe. About half of them have no height in the data but a round three metres, and some have
 * that of a tree above them. In reality they begin at the height of an ankle and grow up to 4.7 m towards the middle, where the ground sinks.
 */
const HIGHEST = 4.7, /** at the edge, and with every metre from it */ EDGE = 0.45, GROW = 0.15, /** metres around one that are looked at, and how far it may be from what they agree on */ ROUND = 6, OFF = 0.45;

/** Outline around all of them. */
function hull(points) {
  const p = points.toSorted((a, b) => a.x - b.x || a.z - b.z), turn = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x), half = (l) => { const o = []; for (const q of l) { while (o.length > 1 && turn(o.at(-2), o.at(-1), q) <= 0) o.pop(); o.push(q); } return o.slice(0, -1); };
  return [...half(p), ...half(p.toReversed())];
}

/** Gives each a height and puts its foot into the ground. `ground` is the height there. */
export function stelae(list, ground) {
  const edge = hull(list), all = list.map((b) => {
    const ys = b.parts.flatMap((p) => p.Roof.flatMap((g) => g[0].map((q) => q[1]))), low = Math.min(...b.parts.flatMap((p) => p.Ground.flatMap((g) => g[0].map((q) => q[1])))), top = Math.max(...ys), floor = ground(b.x, b.z);
    const d = Math.min(...edge.map((a, i) => { const c = edge[(i + 1) % edge.length]; return Math.abs((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / Math.hypot(c.x - a.x, c.z - a.z); })), most = Math.min(HIGHEST, EDGE + GROW * d);
    return { b, low, top, floor, most, measured: Math.abs(top - low - 3) > 0.006 && top - floor < most * 1.1 && top - floor > 0.1 };
  });
  for (const s of all) {
    let sum = 0, weight = 0;
    for (const o of all) { const d = (o.b.x - s.b.x) ** 2 + (o.b.z - s.b.z) ** 2; if (o.measured && d < 9 * ROUND * ROUND) { const w = Math.exp(-d / (ROUND * ROUND)); sum += w * o.top; weight += w; } }
    const swell = sum / weight, own = s.measured && Math.abs(s.top - swell) < OFF, high = s.floor + Math.max(0.2, Math.min(s.most, (own ? s.top : swell) - s.floor)), foot = s.floor - 0.6;
    for (const p of s.b.parts) for (const g of [...p.Wall, ...p.Roof, ...p.Ground]) for (const r of g) for (const q of r) q[1] = foot + ((q[1] - s.low) / (s.top - s.low)) * (high - foot);
  }
}
