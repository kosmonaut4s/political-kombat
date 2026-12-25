import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { WorldStyle } from './moves';

const TAU = 2 * Math.PI;
const ink = 0x07394c, bronze = 0x986032, teal = 0x1e939c, jade = 0x43d8ca, mint = 0xa3fff1, gold = 0xffc056, light = 0xffedab;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Collects many small shapes into one. Shading is baked into the colours, so the gate looks the same in every arena. */
class Batch {
  private v: number[] = []; private c: number[] = []; private i: number[] = [];
  private color = new Color();
  point(x: number, y: number, z: number, tint: number, value = 1): number {
    this.v.push(x, y, z); this.color.setHex(tint).multiplyScalar(value); this.c.push(this.color.r, this.color.g, this.color.b);
    return this.v.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, d, b, c, d); }
  stamp(shape: BufferGeometry, tint: number, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0) {
    const { position: p, normal: n } = shape.attributes, from = this.v.length / 3, s = Math.sin(turn), c = Math.cos(turn);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * w, v = p.getY(i) * h, shade = 0.24 + 0.76 * Math.max(0, n.getZ(i)) + 0.42 * n.getY(i) - 0.18 * n.getX(i);
      this.point(x + u * c - v * s, y + u * s + v * c, z + p.getZ(i) * d, tint, Math.max(0.14, shade));
    }
    for (const i of shape.index!.array) this.i.push(from + i);
  }
  finish(): BufferGeometry {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(this.v, 3)); g.setAttribute('color', new Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}

/** Feet, fluted shafts, entablature with quadriga, and light. Built once for all gates. */
function build(style: WorldStyle | undefined): BufferGeometry[] {
  const feet = new Batch(), shafts = new Batch(), roof = new Batch(), glow = new Batch(), cube = new BoxGeometry(), drum = new CylinderGeometry(1, 1, 1, 32), rim = new RingGeometry(0.8, 1, 32);
  const block = (part: Batch, tint: number, x: number, y: number, w: number, h: number, d: number, z = 0, turn = 0) => part.stamp(cube, tint, x, y, z, w, h, d, turn);
  const band = (part: Batch, tint: number, x: number, y: number, r: number, h: number) => part.stamp(drum, tint, x, y, 0, r, h, r);
  const halo = (x: number, y: number, rx: number, ry: number, tint: number) => {
    const n = 24;
    for (let k = 0; k <= 5; k++) for (let j = 0; j <= n; j++) { const r = k / 5, a = (TAU * j) / n, i = glow.point(x + rx * r * Math.cos(a), y + ry * r * Math.sin(a), 0.342, tint, (1 - r) ** 5); if (k && j) glow.quad(i - n - 2, i - 1, i, i - n - 1); }
  };
  const xs = [-2.12, -1.33, -0.54, 0.54, 1.33, 2.12];
  for (const x of xs) {
    block(feet, ink, x, 0.033, 0.43, 0.066, 0.48); block(feet, gold, x, 0.073, 0.424, 0.014, 0.47); block(feet, teal, x, 0.097, 0.376, 0.034, 0.42); band(feet, jade, x, 0.128, 0.18, 0.028); band(feet, light, x, 0.151, 0.155, 0.018);
    // twenty flutes in every shaft, with a bright edge and a dark groove
    const sides = 60;
    for (let j = 0; j <= sides; j++) {
      const a = (TAU * j) / sides, u = Math.sin(a), v = Math.cos(a), groove = j % 3 === 1, r = groove ? 0.12 : 0.14, tint = groove ? ink : j % 3 ? teal : jade, key = 0.52 + 0.38 * Math.max(0, v - u) + 0.48 * u * u;
      const i = shafts.point(x + u * r, 0, v * r, tint, key * 0.6); shafts.point(x + u * r * 0.93, 1.32, v * r * 0.93, tint, key);
      if (j) shafts.quad(i - 2, i, i + 1, i - 1);
    }
    for (const side of [-1, 1]) block(shafts, gold, x + side * 0.136, 0.66, 0.011, 1.32, 0.016, 0.021, side * 0.007);
    band(roof, gold, x, 0.011, 0.144, 0.022); band(roof, ink, x, 0.04, 0.14, 0.036); band(roof, jade, x, 0.075, 0.166, 0.034); band(roof, light, x, 0.101, 0.19, 0.018); block(roof, teal, x, 0.13, 0.406, 0.04, 0.425); block(roof, gold, x, 0.16, 0.426, 0.02, 0.45);
    halo(x, 0.123, 0.28, 0.12, 0x39ffdd); halo(x, 0.17, 0.177, 0.41, 0x26e8de);
  }
  // entablature: architrave, gilded triglyphs, diamonds and dentils
  const step = (tint: number, y: number, w: number, h: number, d: number) => block(roof, tint, 0, y, w, h, d);
  step(ink, 0.207, 4.57, 0.074, 0.42); step(mint, 0.253, 4.63, 0.018, 0.446); step(teal, 0.283, 4.55, 0.042, 0.426); step(gold, 0.314, 4.64, 0.02, 0.48); step(ink, 0.395, 4.54, 0.142, 0.42);
  const bays = xs.flatMap((x, i) => (i ? [(x + xs[i - 1]) * 0.5, x] : [x]));
  for (const [i, x] of bays.entries()) {
    block(roof, teal, x, 0.395, 0.132, 0.142, 0.038, 0.227); for (const n of [-1, 0, 1]) block(roof, n ? mint : gold, x + n * 0.044, 0.395, 0.017, 0.12, 0.018, 0.253);
    if (i) { const mid = (x + bays[i - 1]) * 0.5; block(roof, gold, mid, 0.395, 0.068, 0.068, 0.02, 0.225, Math.PI / 4); block(roof, bronze, mid, 0.395, 0.035, 0.035, 0.02, 0.242, Math.PI / 4); }
  }
  step(jade, 0.476, 4.6, 0.02, 0.49); step(ink, 0.507, 4.66, 0.042, 0.5);
  for (let j = -21; j <= 21; j++) block(roof, gold, j * 0.108, 0.508, 0.059, 0.04, 0.044, 0.263);
  step(gold, 0.542, 4.8, 0.028, 0.604); step(teal, 0.576, 4.74, 0.04, 0.56); step(mint, 0.604, 4.8, 0.016, 0.6); step(ink, 0.636, 4.49, 0.048, 0.424); step(gold, 0.665, 4.54, 0.01, 0.46);
  // attic with three enamelled bands
  step(teal, 0.727, 2.08, 0.114, 0.414);
  for (const side of [-1, 1]) { block(roof, ink, side * 0.9, 0.722, 0.236, 0.2, 0.478); block(roof, gold, side * 0.9, 0.722, 0.092, 0.092, 0.019, 0.25, Math.PI / 4); block(roof, mint, side * 0.9, 0.722, 0.047, 0.047, 0.019, 0.263, Math.PI / 4); }
  for (const [i, tint] of (style === 'stage' ? [0x1d6fe0, 0x3f9bff, 0xffcc18] : [0x080b15, 0xff2433, 0xffcc18]).entries()) block(roof, tint, 0, 0.77 - i * 0.048, 1.54, 0.048, 0.045, 0.237);
  step(gold, 0.807, 1.63, 0.026, 0.55); step(ink, 0.844, 1.29, 0.048, 0.47); step(mint, 0.877, 1.35, 0.018, 0.508);
  // an abstract quadriga: four spoked sun wheels on one axle
  step(bronze, 0.975, 1.008, 0.026, 0.05);
  for (const x of [-0.417, -0.15, 0.15, 0.417]) {
    const inner = Math.abs(x) < 0.2, y = inner ? 1.006 : 0.989, r = inner ? 0.126 : 0.109;
    for (let j = 0; j < 4; j++) block(roof, jade, x, y, r * 1.82, 0.014, 0.024, 0.048, (j * TAU) / 8);
    roof.stamp(rim, gold, x, y, 0.071, r, r, 1); block(roof, light, x, y, 0.044, 0.044, 0.024, 0.079, Math.PI / 4);
    for (const side of [-1, 1]) block(roof, mint, x + side * 0.062, 0.92, 0.015, 0.091, 0.02, 0.025, side * 0.6);
  }
  block(roof, gold, 0, 1.002, 0.025, 0.235, 0.044, 0.094); block(roof, light, 0, 1.103, 0.091, 0.091, 0.045, 0.109, Math.PI / 4); block(roof, jade, 0, 1.103, 0.047, 0.047, 0.045, 0.134, Math.PI / 4);
  halo(0, 1, 0.76, 0.17, gold); halo(0, 0.548, 2.4, 0.106, gold);
  for (const g of [cube, drum, rim]) g.dispose();
  return [feet.finish(), shafts.finish(), roof.finish(), glow.finish()];
}

/** Gate with six columns that grows out of the ground behind the fighters. */
export class UnityGate {
  readonly group = new Group();
  shown = false;
  private stone = new MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, side: DoubleSide });
  private shine = new MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, depthWrite: false, blending: AdditiveBlending });
  private parts: Mesh[] = [];
  readonly style: WorldStyle | undefined;
  constructor(style?: WorldStyle) {
    this.group.visible = false; this.style = style; this.stone.color.setScalar(1.5); this.shine.color.setScalar(1.6);
    for (const [i, g] of build(style).entries()) { const m = new Mesh(g, i === 3 ? this.shine : this.stone); m.frustumCulled = false; m.renderOrder = i === 3 ? 16 : 15; this.parts.push(m); this.group.add(m); }
  }
  show(x: number, z: number, scale: number, progress: number, alpha: number, t: number) {
    const p = clamp(progress), a = clamp(alpha), [base, columns, roof, glow] = this.parts;
    this.shown = this.group.visible = a > 0.004; this.group.position.set(x, 0, z - 1.1); this.group.scale.setScalar(scale);
    // the columns lift the entablature, which keeps its own shape
    base.scale.y = Math.max(0.001, clamp(p * 6)); columns.position.y = 0.16 * base.scale.y; columns.scale.y = Math.max(0.001, 1 - (1 - p) ** 2);
    roof.position.y = glow.position.y = columns.position.y + 1.32 * columns.scale.y; roof.scale.y = glow.scale.y = Math.max(0.001, 1 - (1 - clamp(p * 1.85)) ** 3);
    this.stone.opacity = a; this.shine.opacity = a * (0.35 + 0.09 * Math.sin(t * 5.4) + 0.2 * (1 - p));
  }
  hide() { this.shown = this.group.visible = false; }
  dispose() { for (const m of this.parts) m.geometry.dispose(); this.stone.dispose(); this.shine.dispose(); }
}
