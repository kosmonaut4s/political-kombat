import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments, Vector3 } from 'three';

export type Colour = readonly [r: number, g: number, b: number];

const a = new Vector3(), b = new Vector3(), u = new Vector3(), v = new Vector3(), w = new Vector3();
const PARTS = 10, SIN = Array.from({ length: PARTS + 1 }, (_, i) => Math.sin((i / PARTS) * Math.PI * 2)), COS = Array.from({ length: PARTS + 1 }, (_, i) => Math.cos((i / PARTS) * Math.PI * 2));

/** Coloured lines that are drawn anew for every picture, on top of everything else: for views that show how the game works inside. */
export class Lines {
  readonly mesh: LineSegments;
  private pos: Float32Array;
  private col: Float32Array;
  private most: number;
  private n = 0;

  constructor(most: number) {
    this.most = most; this.pos = new Float32Array(most * 6); this.col = new Float32Array(most * 6);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('color', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    this.mesh = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
  }

  begin(): void { this.n = 0; }
  line(from: Vector3, to: Vector3, c: Colour): void {
    if (this.n >= this.most) return;
    const o = this.n++ * 6;
    from.toArray(this.pos, o); to.toArray(this.pos, o + 3);
    this.col.set(c, o); this.col.set(c, o + 3);
  }
  /** Upright rectangle at the depth `z`. */
  box(x0: number, y0: number, x1: number, y1: number, z: number, c: Colour): void {
    this.line(a.set(x0, y0, z), b.set(x1, y0, z), c); this.line(a.set(x1, y0, z), b.set(x1, y1, z), c);
    this.line(a.set(x1, y1, z), b.set(x0, y1, z), c); this.line(a.set(x0, y1, z), b.set(x0, y0, z), c);
  }
  cross(p: Vector3, r: number, c: Colour): void {
    this.line(a.copy(p).setX(p.x - r), b.copy(p).setX(p.x + r), c); this.line(a.copy(p).setY(p.y - r), b.copy(p).setY(p.y + r), c); this.line(a.copy(p).setZ(p.z - r), b.copy(p).setZ(p.z + r), c);
  }
  /** Small octahedron. */
  knot(p: Vector3, r: number, c: Colour): void {
    for (let i = 0; i < 4; i++) {
      const s = i & 1 ? 1 : -1, t = i & 2 ? 1 : -1;
      this.line(a.copy(p).setX(p.x + s * r), b.copy(p).setY(p.y + t * r), c); this.line(a.copy(p).setX(p.x + s * r), b.copy(p).setZ(p.z + t * r), c); this.line(a.copy(p).setY(p.y + s * r), b.copy(p).setZ(p.z + t * r), c);
    }
  }
  /** Circle of the radius `r` around `p`, square to `along`. */
  circle(p: Vector3, along: Vector3, r: number, c: Colour): void { this.across(along); this.round(p, r, c); }
  /** Outline of a tapered tube with round ends. */
  tube(from: Vector3, to: Vector3, ra: number, rb: number, c: Colour): void {
    w.copy(to).sub(from);
    if (w.lengthSq() < 1e-8) w.set(0, 1, 0);
    this.across(w);
    this.round(from, ra, c); this.round(to, rb, c);
    for (let i = 0; i < 4; i++) { const x = i === 0 ? 1 : i === 1 ? -1 : 0, y = i === 2 ? 1 : i === 3 ? -1 : 0; this.line(a.copy(from).addScaledVector(u, x * ra).addScaledVector(v, y * ra), b.copy(to).addScaledVector(u, x * rb).addScaledVector(v, y * rb), c); }
  }
  end(): void {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n * 2);
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as LineBasicMaterial).dispose(); }

  /** Two directions square to `along` in `u` and `v`. */
  private across(along: Vector3): void {
    v.copy(along).normalize();
    u.set(Math.abs(v.y) > 0.9 ? 1 : 0, Math.abs(v.y) > 0.9 ? 0 : 1, 0).cross(v).normalize();
    v.cross(u);
  }
  private round(p: Vector3, r: number, c: Colour): void {
    for (let i = 0; i < PARTS; i++) this.line(a.copy(p).addScaledVector(u, COS[i] * r).addScaledVector(v, SIN[i] * r), b.copy(p).addScaledVector(u, COS[i + 1] * r).addScaledVector(v, SIN[i + 1] * r), c);
  }
}
