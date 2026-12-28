/**
 * The survey also measured heaps of earth, building pits and the stairs of stations. This takes them away: what lies between the streets is
 * brought to about their height, and streets run on above low banks as the bridges they are.
 */
import { Raster } from './picture.mjs';

/** Metres: side of a square, reach of a plane and how far a street may be off it, what may be above or below the streets beside them and how much more with every metre away from them or into a park. */
const SIDE = 5, REACH = 45, OFF = 0.15, FREE = 0.3, FURTHER = 0.008, PARK = 0.35;
/** Water has low banks: nothing is filled up to this distance, and with every metre further less may be missing. */
const BANK = 34, SLOPE = 0.5;
/** Real things that are not level, as x and z from and to: the way down into the tunnel, the drive of the Reichstag, the terrace of the Soviet memorial, the field of stelae, the Gate. */
const KEEP = [[-590, 725, -525, 850], [-265, -15, -225, 105], [-545, 190, -405, 325], [-112, 480, 72, 652], [-140, 240, -20, 350]], FIELD = KEEP[3];
export const kept = (x, z) => KEEP.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);

/** `height` for every metre of `whole` is changed where nothing speaks against it. `street` is 2 on roads and 1 on what belongs to those who walk; the other masks are parks, water and houses, which stand at the height of the street and not at that of the bank. */
export function level(whole, height, street, park, water, house) {
  // in a park it is the paths that say how high the ground is
  const road = street.map((v) => (v === 2 ? 1 : 0)), known = street.map((v, k) => (v === 2 || (v && park[k]) ? 1 : 0));
  const { w, h } = whole, net = new Raster(whole.x, whole.z, Math.floor(w / SIDE), Math.floor(h / SIDE), SIDE), n = net.w * net.h, toWater = whole.nearest(water).d, own = new Float64Array(n).fill(NaN);
  for (let j = 0; j < net.h; j++) for (let i = 0; i < net.w; i++) {
    const l = []; for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) { const k = (j * SIDE + b) * w + i * SIDE + a; if (known[k] && !water[k]) l.push(height[k]); }
    if (l.length > 5) own[j * net.w + i] = l.sort((a, b) => a - b)[l.length >> 1];
  }
  const near = (k) => { const x = (k % net.w) * SIDE + 2, z = Math.floor(k / net.w) * SIDE + 2; return Math.sqrt(toWater[z * w + x]); };
  /** What most of the streets around a square agree on: a plane through them that forgets whoever is far off it. */
  const plane = (use) => {
    const out = new Float64Array(n).fill(NaN), r = REACH / SIDE;
    for (let j = 0; j < net.h; j++) for (let i = 0; i < net.w; i++) {
      if (!use(j * net.w + i)) continue;
      const p = []; for (let b = Math.max(-r, -j); b <= Math.min(r, net.h - 1 - j); b++) for (let a = Math.max(-r, -i); a <= Math.min(r, net.w - 1 - i); a++) if (a * a + b * b <= r * r && use((j + b) * net.w + i + a)) p.push([a, b, own[(j + b) * net.w + i + a], 1]);
      let c = 0;
      for (let turn = 0; turn < 12; turn++) {
        let s = 0, sa = 0, sb = 0, sh = 0, aa = 3, ab = 0, bb = 3, ah = 0, bh = 0; for (const [a, b, y, t] of p) { s += t; sa += t * a; sb += t * b; sh += t * y; aa += t * a * a; ab += t * a * b; bb += t * b * b; ah += t * a * y; bh += t * b * y; }
        const A = aa - (sa * sa) / s, B = ab - (sa * sb) / s, C = bb - (sb * sb) / s, u = ah - (sa * sh) / s, v = bh - (sb * sh) / s, det = A * C - B * B, da = (u * C - v * B) / det, db = (v * A - u * B) / det; c = (sh - da * sa - db * sb) / s;
        for (const q of p) q[3] = 1 / (1 + ((q[2] - c - da * q[0] - db * q[1]) / OFF) ** 2) ** 2;
      }
      out[j * net.w + i] = c;
    }
    return out;
  };
  /** Between the streets the height goes on evenly from one to the next. */
  const spread = (some) => {
    const fix = Uint8Array.from(some, (v) => (Number.isNaN(v) ? 0 : 1)), { from } = net.nearest(fix, true), o = Float64Array.from(from, (k) => some[k]);
    for (let turn = 0; turn < 900; turn++) for (let j = 0; j < net.h; j++) for (let i = 0; i < net.w; i++) { const k = j * net.w + i; if (fix[k]) continue; let s = 0, c = 0; if (i) { s += o[k - 1]; c++; } if (i + 1 < net.w) { s += o[k + 1]; c++; } if (j) { s += o[k - net.w]; c++; } if (j + 1 < net.h) { s += o[k + net.w]; c++; } o[k] += (s / c - o[k]) * 1.85; }
    return o;
  };
  // a road that lies on the low bank of the river has a bridge above it in reality: first without all that is near water, then with what agrees
  const far = spread(plane((k) => own[k] === own[k] && near(k) > 28)), even = spread(plane((k) => own[k] === own[k] && (near(k) > 28 || (own[k] > far[k] - 1 && own[k] < far[k] + 2.5))));
  const at = (i, j) => { const x = Math.max(0, Math.min(net.w - 1.001, (i + 0.5) / SIDE - 0.5)), z = Math.max(0, Math.min(net.h - 1.001, (j + 0.5) / SIDE - 0.5)), a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, k = b * net.w + a; return (even[k] * (1 - u) + even[k + 1] * u) * (1 - v) + (even[k + net.w] * (1 - u) + even[k + net.w + 1] * u) * v; };
  const toRoad = whole.nearest(road).d, intoPark = whole.nearest(park.map((v, k) => (v && !street[k] ? 0 : 1))).d;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    if (water[k] || kept(whole.x + i, whole.z + j)) continue;
    const y = at(i, j), off = Math.sqrt(toRoad[k]), more = FREE + FURTHER * Math.min(off, 60) + PARK * Math.sqrt(intoPark[k]), less = more + (off < 8 || house[k] ? 0 : SLOPE * Math.max(0, BANK - Math.sqrt(toWater[k])));
    height[k] = Math.max(y - less, Math.min(y + more, height[k]));
  }
  // among the stelae the ground was measured in strips, and with it the stairs down to the exhibition: what lies eight metres around a place decides
  const was = height.slice();
  for (let z = FIELD[1]; z < FIELD[3]; z++) for (let x = FIELD[0]; x < FIELD[2]; x++) { const l = []; for (let b = -8; b <= 8; b += 2) for (let a = -8; a <= 8; a += 2) if (a * a + b * b <= 64) l.push(whole.at(was, x + a, z + b)); height[(z - whole.z) * w + x - whole.x] = l.sort((a, b) => a - b)[l.length >> 1]; }
}

/** Metres: how far the ground may be from the foot of a house right at its wall, how much more with every metre away from it and with every metre nearer than KERB to a road, and how far that reaches. */
const STEP = 0.25, RISE = 0.05, KERB = 4, APRON = 12;
/** Beside each house the ground comes up or down to its foot, which is the mean of the ground around it. `houses` are the outlines of each; roads stay as they are. */
export function doorsteps(whole, height, houses, street, water) {
  const which = new Int32Array(whole.w * whole.h), foot = houses.map((polygons, i) => { whole.fill(which, polygons, i + 1); const l = polygons.flatMap((p) => p[0]); return l.reduce((s, [x, z]) => s + whole.at(height, x, z), 0) / l.length; });
  const { d, from } = whole.nearest(which, true), toWater = whole.nearest(water).d, toRoad = whole.nearest(street.map((v) => (v === 2 ? 1 : 0))).d;
  for (let k = 0; k < height.length; k++) {
    if (street[k] === 2 || d[k] > APRON * APRON || toWater[k] < BANK * BANK || kept(whole.x + (k % whole.w), whole.z + Math.floor(k / whole.w))) continue;
    const y = foot[which[from[k]] - 1], more = STEP + RISE * Math.sqrt(d[k]) + 0.15 * Math.max(0, KERB - Math.sqrt(toRoad[k])); height[k] = Math.max(y - more, Math.min(y + more, height[k]));
  }
}
