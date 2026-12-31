import { BufferAttribute, BufferGeometry } from 'three';

/** A length as a part of the size of the sign plus metres, so that thicknesses stay the same on all of them. */
export type End = readonly [part: number, metres: number];
type Corner = readonly [End, End, number];
const between = (a: End, b: End, t: number): End => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Puts together what one instanced sign is made of: corners in `position` (parts) and `aOff` (metres), what they belong to in `aPart`. */
export class SignShape {
  private readonly pos: number[] = [];
  private readonly off: number[] = [];
  private readonly nor: number[] = [];
  private readonly part: number[] = [];
  private readonly idx: number[] = [];

  face(id: number, n: readonly [number, number, number], corners: readonly Corner[]): this {
    const first = this.pos.length / 3;
    for (const [x, y, z] of corners) { this.pos.push(x[0], y[0], 0); this.off.push(x[1], y[1], z); this.nor.push(...n); this.part.push(id); }
    this.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    return this;
  }
  /** `front` is what its front and back belong to, -1 leaves them out; `cuts` divides it from left to right, for signs that bend. */
  block(id: number, x0: End, x1: End, y0: End, y1: End, z0: number, z1: number, front = id, cuts = 1): this {
    for (let i = 0; i < cuts; i++) {
      const a = between(x0, x1, i / cuts), b = between(x0, x1, (i + 1) / cuts);
      if (front >= 0) this.face(front, [0, 0, 1], [[a, y0, z1], [b, y0, z1], [b, y1, z1], [a, y1, z1]]).face(front, [0, 0, -1], [[b, y0, z0], [a, y0, z0], [a, y1, z0], [b, y1, z0]]);
      this.face(id, [0, 1, 0], [[a, y1, z1], [b, y1, z1], [b, y1, z0], [a, y1, z0]]).face(id, [0, -1, 0], [[a, y0, z0], [b, y0, z0], [b, y0, z1], [a, y0, z1]]);
    }
    return this.face(id, [1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]).face(id, [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
  }
  /** Cable or rod, square, through points that lie in the plane of the sign. */
  cable(id: number, points: readonly Corner[], r: number): this {
    for (let i = 1; i < points.length; i++) for (const s of [-1, 1]) {
      const [[ax, ay, az], [bx, by, bz]] = [points[i - 1], points[i]], up = (y: End, k: number): End => [y[0], y[1] + k * r];
      this.face(id, [0, s * 0.5, 0.8], s > 0 ? [[ax, up(ay, -1), az], [bx, up(by, -1), bz], [bx, up(by, 1), bz], [ax, up(ay, 1), az]] : [[bx, up(by, -1), bz], [ax, up(ay, -1), az], [ax, up(ay, 1), az], [bx, up(by, 1), bz]]);
      this.face(id, [s, 0, 0], [[up(ax, -s), ay, az], [up(bx, -s), by, bz], [up(bx, s), by, bz], [up(ax, s), ay, az]]);
    }
    return this;
  }
  done(): BufferGeometry {
    const g = new BufferGeometry();
    for (const [name, a, n] of [['position', this.pos, 3], ['aOff', this.off, 3], ['normal', this.nor, 3], ['aPart', this.part, 1]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
    g.setIndex(this.idx);
    return g;
  }
}
