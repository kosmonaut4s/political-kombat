/**
 * The glass dome of the Reichstag in metres around its middle, +z to the west, heights as in the world. Norman Foster made it 40 m wide and 23.5 m high, with 24 ribs,
 * 17 rings of glass, a cone of 360 mirrors and two ramps that wind up in each other. The model, its light and what stands in the way all take their numbers from here.
 */
export const DOME = {
  y: 27.8, high: 23.4, r: 19.6, bend: 2.3, open: 0.962, ribs: 24, rows: 17, /** where the scales of glass begin, above the doors */ sill: 30.2, top: 51.2,
  /** the ramps: how often they go round, where they begin, how wide they are, and how much they climb up to the platform */
  turns: 2, start: Math.PI / 2 + 0.36, wide: 2, climb: 15.6, rail: 1.05, thick: 0.34,
  /** the platform with the round bench, and how far round the landings between it and the ramps go */
  deck: 8.8, bench: 3.1, cap: 2.3, landing: 0.62,
  /** the cone of mirrors: radius at its foot and its head, panes around and in height; the rail around the glass floor above the chamber */
  cone: [1.3, 8] as const, head: 42.6, panes: [12, 30] as const, ring: 6.9,
  /** half the width of the two doors, in the west and in the east; the balustrade outside */
  door: 1.5, out: 21.5,
} as const;

/** Radius of the glass at a height. */
export const domeAt = (y: number): number => DOME.r * Math.sqrt(Math.max(0, 1 - Math.max(0, ((y - DOME.y) / DOME.high) * DOME.open) ** DOME.bend));
/** Heights of the rings: all rows of glass are equally long along the curve. */
export const DOME_ROWS: readonly number[] = (() => {
  const n = 600, at = (i: number) => DOME.sill + ((DOME.top - DOME.sill) * i) / n, long = [0]; for (let i = 1; i <= n; i++) long.push(long[i - 1] + Math.hypot(at(i) - at(i - 1), domeAt(at(i)) - domeAt(at(i - 1))));
  return Array.from({ length: DOME.rows + 1 }, (_, k) => { const want = (long[n] * k) / DOME.rows; let i = 1; while (i < n && long[i] < want) i++; return at(i - 1 + (want - long[i - 1]) / (long[i] - long[i - 1])); });
})();
/** Radius of the mirrors at a height. */
export const coneAt = (y: number): number => DOME.cone[0] + (DOME.cone[1] - DOME.cone[0]) * Math.max(0, (y - DOME.y) / (DOME.head - DOME.y)) ** 1.45;
/** A place on the first or second ramp, `t` from 0 at the floor to 1 at the platform: its angle, its height and its two edges, with room for a head below the glass. */
export function rampAt(t: number, which: 0 | 1): { w: number; y: number; out: number; in: number } {
  const y = DOME.y + 0.08 + DOME.climb * t, out = Math.min(domeAt(y) - 1.2, domeAt(y + 2.1) - 0.55);
  return { w: DOME.start + which * Math.PI + t * DOME.turns * Math.PI * 2, y, out, in: out - DOME.wide };
}

/** What stands in the way, in the same metres: outline, foot and head. One can go in through both doors and up the ramps. */
export function domeBlocks(): { ring: [number, number][]; base: number; top: number }[] {
  const out: ReturnType<typeof domeBlocks> = [], p = (r: number, w: number): [number, number] => [r * Math.cos(w), r * Math.sin(w)], step = (Math.PI * 2) / DOME.ribs;
  const arc = (r0: number, r1: number, w0: number, w1: number, base: number, top: number) => { out.push({ ring: [p(r0, w0), p(r1, w0), p(r1, w1), p(r0, w1)], base, top }); };
  const disc = (r: number, base: number, top: number, n = 12) => { out.push({ ring: Array.from({ length: n }, (_, i) => p(r, ((i + 0.5) / n) * Math.PI * 2)), base, top }); };
  const { y, door, sill, deck, climb } = DOME, up = y + 0.08 + climb;
  for (let k = 0; k < DOME.ribs; k++) {
    const w = k * step, a = w - step / 2, b = w + step / 2, gate = k % 12 === 6;
    // the glass wall between the doors, the balustrade in front of it, and the shell above in steps of two rows
    if (!gate) { arc(19.2, 19.6, a, b, y - 0.4, sill); arc(DOME.out - 0.12, DOME.out + 0.12, a, b, y - 0.4, y + 1.15); } else for (const s of [-1, 1]) for (const r of [19.4, DOME.out]) { const q = door / r, e = step / 2; arc(r - 0.16, r + 0.16, s < 0 ? w - e : w + q, s < 0 ? w - q : w + e, y - 0.4, r < 20 ? sill : y + 1.15); }
    for (let i = 0; i < DOME.rows; i += 2) { const lo = DOME_ROWS[i], hi = DOME_ROWS[Math.min(DOME.rows, i + 2)]; arc(domeAt((lo + hi) / 2) - 0.15, domeAt(lo) + 0.2, a, b, lo, hi); }
  }
  for (const which of [0, 1] as const) for (let i = 0, n = 84; i < n; i++) {
    const q = rampAt(i / n, which), e = rampAt((i + 1) / n, which); arc(q.in, q.out, q.w, e.w, q.y - DOME.thick, e.y);
    if (i % 2 === 0) { const f = rampAt((i + 2) / n, which); arc(q.in - 0.04, q.in + 0.06, q.w, f.w, q.y - DOME.thick, f.y + DOME.rail); arc(q.out - 0.06, q.out + 0.04, q.w, f.w, q.y - DOME.thick, f.y + DOME.rail); }
  }
  disc(DOME.out + 0.2, y - 0.4, y + 0.04, 24); disc(deck, up - 0.4, up); disc(DOME.bench, up - 0.4, up + 0.46); disc(DOME.cap, up - 0.4, up + 1.25);
  for (const which of [0, 1] as const) { const q = rampAt(1, which), n = 4; for (let i = 0; i < n; i++) arc(deck - 0.7, q.out, q.w + (DOME.landing * i) / n, q.w + (DOME.landing * (i + 1)) / n, up - 0.4, up); arc(deck, q.out, q.w + DOME.landing, q.w + DOME.landing + 0.012, up - 0.4, up + DOME.rail); arc(q.out - 0.06, q.out + 0.06, q.w, q.w + DOME.landing, up - 0.4, up + DOME.rail); }
  // the rail around the platform is open where the ramps come in
  const free = Math.PI - DOME.landing, first = rampAt(1, 0).w + DOME.landing; for (const s of [0, Math.PI]) for (let i = 0; i < 6; i++) arc(deck - 0.12, deck, first + s + (free * i) / 6, first + s + (free * (i + 1)) / 6, up - 0.4, up + DOME.rail);
  for (let i = 0; i < 12; i++) arc(DOME.ring - 0.35, DOME.ring, (i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2, y - 0.4, y + 1.15);
  for (let i = 0; i < 5; i++) { const lo = y + ((DOME.head - y) * i) / 5, hi = y + ((DOME.head - y) * (i + 1)) / 5; disc(coneAt((lo + hi) / 2), lo - (i ? 0 : 0.4), hi); }
  return out;
}
