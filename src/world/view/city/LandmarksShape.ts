import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';

/** What a part is made of. The shader in LandmarksLook.ts knows the same numbers. */
export const LOOK = { stone: 0, shaft: 1, relief: 2, copper: 3, roof: 4, lamp: 5, line: 6, gold: 7, white: 8, pale: 9, green: 10 } as const;
export type Look = keyof typeof LOOK;
const LOOKS = Object.keys(LOOK) as Look[];
/** Somebody of stone: a model of her own (LandmarksFigures.ts) that stands at this place of the house. */
export interface Somebody { who: 'muse' | 'faith' | 'seated'; at: Matrix4; look: Look; power: number }
type P3 = readonly [number, number, number];
/** One ring of a body: its middle, half its width (to the side) and half its height (upright to the way it goes). */
export type Ring = readonly [x: number, y: number, z: number, wide: number, high: number];

const v = new Vector3(), a = new Vector3(), b = new Vector3(), way = new Vector3(), side = new Vector3(), up = new Vector3();

/**
 * A model that is put together from curved sheets and boxes, all of it one geometry for one draw call. Everything goes straight into typed arrays.
 * Every corner knows what it is made of and which floodlight it gets: from which height on, how far up that reaches and how strong it is.
 */
export class Shape {
  count = 0;
  private size = 4096;
  private pos = new Float32Array(this.size * 3);
  private nor = new Float32Array(this.size * 3);
  private uv = new Float32Array(this.size * 2);
  private look = new Float32Array(this.size * 4);
  private idx = new Uint32Array(this.size * 6);
  private corners = 0;
  private now: [number, number, number, number] = [0, 0, 1, 0];
  private readonly people: (Somebody & { from: number })[] = [];

  /** What comes next is made of this and lit like this. */
  as(look: Look, foot = 0, far = 1, power = 0): this { this.now = [LOOK[look], foot, far, power]; return this; }

  private room(corners: number, index: number) {
    if (this.count + corners > this.size) {
      while (this.count + corners > this.size) this.size *= 2;
      const more = (old: Float32Array, n: number) => { const l = new Float32Array(this.size * n); l.set(old); return l; };
      this.pos = more(this.pos, 3); this.nor = more(this.nor, 3); this.uv = more(this.uv, 2); this.look = more(this.look, 4);
    }
    if (this.corners + index > this.idx.length) { const l = new Uint32Array(Math.max(this.idx.length * 2, this.corners + index)); l.set(this.idx); this.idx = l; }
  }
  private put(x: number, y: number, z: number, s: number, t: number) { const i = this.count++; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.uv[i * 2] = s; this.uv[i * 2 + 1] = t; this.look.set(this.now, i * 4); }
  private face(i: number, j: number, k: number) { this.idx[this.corners++] = i; this.idx[this.corners++] = j; this.idx[this.corners++] = k; }

  /**
   * A curved sheet of `nu` by `nv` squares; `f` writes the place and the metres along the sheet for a corner. Its outside is where the way up (v)
   * crossed with the way along (u) points to. Two equal rows make a sharp edge. `round` joins the last column with the first.
   */
  sheet(nu: number, nv: number, round: boolean, f: (i: number, j: number, o: { x: number; y: number; z: number; s: number; t: number }) => void): this {
    const first = this.count, n = nu + 1, o = { x: 0, y: 0, z: 0, s: 0, t: 0 }, { pos, nor } = (this.room(n * (nv + 1), nu * nv * 6), this);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(i, j, o); this.put(o.x, o.y, o.z, o.s, o.t); }
    const at = (i: number, j: number, to: Vector3) => to.fromArray(pos, (first + j * n + i) * 3);
    for (let j = 0, k = first; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
      const left = i > 0 ? i - 1 : round ? nu - 1 : 0, right = i < nu ? i + 1 : round ? 1 : nu;
      at(i, Math.min(nv, j + 1), v).sub(at(i, Math.max(0, j - 1), b)); at(right, j, a).sub(at(left, j, b));
      v.cross(a).normalize().toArray(nor, k * 3);
    }
    // between two equal rows there is nothing to draw
    const same = (p: number, q: number) => Math.abs(pos[p * 3] - pos[q * 3]) + Math.abs(pos[p * 3 + 1] - pos[q * 3 + 1]) + Math.abs(pos[p * 3 + 2] - pos[q * 3 + 2]) < 1e-5;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = first + j * n + i; if (!same(p, p + n) && !same(p, p + 1) && !same(p + n, p + 1)) this.face(p, p + n, p + 1); if (!same(p + 1, p + n + 1) && !same(p + n, p + n + 1) && !same(p + 1, p + n)) this.face(p + 1, p + n, p + n + 1); }
    return this;
  }

  /** Turned on a lathe: radius and height from the bottom to the top. `cut` takes away from the radius, by angle and row; less light gets in there. */
  lathe(rows: readonly (readonly [r: number, y: number])[], seg: number, x = 0, z = 0, cut?: (i: number, j: number) => number): this {
    const power = this.now[3];
    this.sheet(seg, rows.length - 1, true, (i, j, o) => {
      const w = (i / seg) * Math.PI * 2, deep = cut ? cut(i, j) : 0, r = Math.max(rows[j][0], 1e-3) * (1 - deep);
      this.now[3] = power * (1 - 5.5 * deep);
      o.x = x + Math.cos(w) * r; o.y = rows[j][1]; o.z = z + Math.sin(w) * r; o.s = w * rows[0][0]; o.t = rows[j][1];
    });
    this.now[3] = power;
    return this;
  }

  /** A body through rings along a way, closed at both ends: limbs, necks, tails, feathers. */
  body(rings: readonly Ring[], seg: number): this {
    const last = rings.length - 1;
    return this.sheet(seg, last + 2, true, (i, j, o) => {
      const k = Math.min(last, Math.max(0, j - 1)), end = j === 0 || j === last + 2 ? 1e-3 : 1, r = rings[k], p = rings[Math.max(0, k - 1)], q = rings[Math.min(last, k + 1)];
      way.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      // "to the side" is as near to x as it can be, or to z for what itself goes along x
      side.set(1, 0, 0); if (Math.abs(way.x) > 0.8) side.set(0, 0, 1);
      side.addScaledVector(way, -side.dot(way)).normalize(); up.crossVectors(way, side);
      const w = (-i / seg) * Math.PI * 2, c = Math.cos(w) * r[3] * end, h = Math.sin(w) * r[4] * end;
      o.x = r[0] + side.x * c + up.x * h; o.y = r[1] + side.y * c + up.y * h; o.z = r[2] + side.z * c + up.z * h; o.s = -w; o.t = k;
    });
  }

  /** Between two corners. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]).quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]).quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    return this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]).quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  /** Round something in the middle: half its width and depth. */
  slab(w: number, d: number, y0: number, y1: number, x = 0, z = 0): this { return this.box(x - w, y0, z - d, x + w, y1, z + d); }

  /** Four corners against the clock, seen from outside. */
  quad(p: P3, q: P3, r: P3, s: P3): this {
    this.room(4, 6);
    const i = this.count, l = (m: P3, n: P3) => Math.hypot(n[0] - m[0], n[1] - m[1], n[2] - m[2]);
    v.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(a.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]));
    if (v.lengthSq() < 1e-12) v.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]).cross(a.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]));
    v.normalize();
    // stones are laid in courses, so what is upright is measured from the ground and along the wall
    const flat = Math.abs(v.y) > 0.5, along = (m: P3) => (flat || Math.abs(v.z) >= Math.abs(v.x) ? m[0] : m[2]), high = (m: P3) => (flat ? m[2] : m[1]);
    for (const m of [p, q, r, s]) { v.toArray(this.nor, this.count * 3); this.put(m[0], m[1], m[2], along(m), high(m)); }
    // windows count their panes from their own corner, lines their metres from one end
    if (this.now[0] === LOOK.lamp) [p, q, r, s].forEach((m, k) => { this.uv[(i + k) * 2] = Math.abs(along(m) - along(p)); this.uv[(i + k) * 2 + 1] = Math.abs(high(m) - high(p)); });
    if (this.now[0] === LOOK.line) { const n = l(p, q) > l(q, r) ? [0, 1, 1, 0] : [0, 0, 1, 1]; for (let k = 0; k < 4; k++) { this.uv[(i + k) * 2] = n[k] * Math.max(l(p, q), l(q, r)); this.uv[(i + k) * 2 + 1] = 0; } }
    this.face(i, i + 1, i + 2); this.face(i, i + 2, i + 3);
    return this;
  }

  /** A roof with a gable at each end: half its width along x, its length along z. */
  gable(w: number, y0: number, y1: number, z0: number, z1: number, x = 0): this {
    const l = x - w, r = x + w;
    this.quad([l, y0, z1], [r, y0, z1], [x, y1, z1], [x, y1, z1]).quad([r, y0, z0], [l, y0, z0], [x, y1, z0], [x, y1, z0]);
    return this.quad([r, y0, z1], [r, y0, z0], [x, y1, z0], [x, y1, z1]).quad([l, y0, z0], [l, y0, z1], [x, y1, z1], [x, y1, z0]);
  }

  /** Somebody of stone here, who looks to +z and is `high` metres tall. She goes wherever the corners around her go, so she gets one that nobody sees. */
  somebody(who: Somebody['who'], high: number): this { this.room(1, 0); this.people.push({ who, at: new Matrix4().makeScale(high, high, high), look: LOOKS[this.now[0]], power: this.now[3], from: this.count }); this.put(0, 0, 0, 0, 0); return this; }

  /** Moves everything since `from`. */
  move(from: number, m: Matrix4): this {
    for (let i = from; i < this.count; i++) { v.fromArray(this.pos, i * 3).applyMatrix4(m).toArray(this.pos, i * 3); v.fromArray(this.nor, i * 3).transformDirection(m).toArray(this.nor, i * 3); }
    for (const p of this.people) if (p.from >= from) p.at.premultiply(m);
    return this;
  }
  /** Folds the squares since `from`, which reach from -1 to 1, into one place: a shader spreads them again towards the eye. */
  spot(from: number, x: number, y: number, z: number): this {
    for (let i = from; i < this.count; i++) { this.uv[i * 2] = this.pos[i * 3] / 2 + 0.5; this.uv[i * 2 + 1] = this.pos[i * 3 + 1] / 2 + 0.5; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; }
    return this;
  }
  /** The same model once more somewhere else, only shifted. `mark` is what mark() gave before it. */
  again([from, corner]: readonly [number, number], [to, end]: readonly [number, number], dx: number, dy: number, dz: number): this {
    this.room(to - from, end - corner);
    const { pos, nor, uv, look, idx } = this, by = this.count - from;
    pos.copyWithin(this.count * 3, from * 3, to * 3); nor.copyWithin(this.count * 3, from * 3, to * 3); uv.copyWithin(this.count * 2, from * 2, to * 2); look.copyWithin(this.count * 4, from * 4, to * 4);
    for (let i = this.count, n = i + to - from; i < n; i++) { pos[i * 3] += dx; pos[i * 3 + 1] += dy; pos[i * 3 + 2] += dz; }
    for (let i = corner; i < end; i++) idx[this.corners++] = idx[i] + by;
    this.count += to - from;
    return this;
  }
  mark(): readonly [number, number] { return [this.count, this.corners]; }

  done(): BufferGeometry {
    const g = new BufferGeometry(), n = this.count, idx = this.idx.subarray(0, this.corners);
    g.setAttribute('position', new BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new BufferAttribute(this.nor.slice(0, n * 3), 3)); g.setAttribute('uv', new BufferAttribute(this.uv.slice(0, n * 2), 2)); g.setAttribute('aLook', new BufferAttribute(this.look.slice(0, n * 4), 4));
    g.setIndex(new BufferAttribute(n > 65535 ? idx.slice() : Uint16Array.from(idx), 1));
    g.computeBoundingSphere(); g.userData.people = this.people;
    return g;
  }
}
