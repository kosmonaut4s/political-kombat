import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three';
import type { P3 } from '../skills/kit';
import { tr } from '@/i18n';

/** The two large props of the effect lab: the Basic Law, which opens, and the ballot box with a lid and a real slot. */
const PI = Math.PI, unit = (x: number) => Math.max(0, Math.min(1, x));
const brass = 0xe79432, gleam = 0xffec99, shadow = 0x743816, steel = 0x143765, dark = 0x07152c, ice = 0xaffbff;
/** How much brighter than paper white they are, because the picture is exposed afterwards. */
const SHINE = 1.45;

type Ink = CanvasRenderingContext2D;
type Fill = string | CanvasGradient;
type V3 = readonly [number, number, number];
type Tint = number | readonly number[];
interface Sheet { tiles: number[][]; material: MeshBasicMaterial; white: number[] }

/** Every rigid part has one material and one mesh. The last strip of the picture is white, for edges that are shaded by their colour alone. */
function atlas(w: number, h: number, sharp: number, painters: ((c: Ink, w: number, h: number) => void)[]): Sheet {
  const el = document.createElement('canvas'), W = painters.length * (w + 8), H = h + 40; el.width = Math.round(W * sharp); el.height = Math.round(H * sharp);
  const c = el.getContext('2d')!; c.scale(sharp, sharp); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const tiles = painters.map((paint, i) => {
    const x = i * (w + 8) + 4; c.save(); c.translate(x, 4); c.beginPath(); c.rect(0, 0, w, h); c.clip(); paint(c, w, h); c.restore();
    return [(x + 1) / W, 1 - (h + 3) / H, (w - 2) / W, (h - 2) / H];
  });
  const map = new CanvasTexture(el); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return { tiles, material: new MeshBasicMaterial({ map, vertexColors: true, transparent: true, fog: false, side: DoubleSide }), white: [0.5, 16 / H, 0, 0] };
}

class Batch {
  private xyz: number[] = []; private rgb: number[] = []; private uv: number[] = []; private index: number[] = [];
  private color = new Color();
  private sheet: Sheet;
  constructor(sheet: Sheet) { this.sheet = sheet; }
  face(a: V3, b: V3, c: V3, d: V3, tint: Tint, tile = -1, u0 = 0, u1 = 1) {
    const n = this.xyz.length / 3, [x, y, w, h] = this.sheet.tiles[tile] ?? this.sheet.white;
    this.xyz.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) { this.color.setHex(typeof tint === 'number' ? tint : tint[j]); this.rgb.push(this.color.r, this.color.g, this.color.b); }
    this.uv.push(x + w * u0, y, x + w * u1, y, x + w * u1, y + h, x + w * u0, y + h); this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** Outline of a box with cut corners. */
  ring(x: number, y: number, z: number, w: number, d: number, r: number): V3[] {
    const l = x - w / 2, b = z - d / 2, a = x + w / 2, f = z + d / 2;
    return [[l + r, y, f], [a - r, y, f], [a, y, f - r], [a, y, b + r], [a - r, y, b], [l + r, y, b], [l, y, b + r], [l, y, f - r]];
  }
  wall(low: V3[], high: V3[], tint: Tint, inside = false) {
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, c = typeof tint === 'number' ? tint : tint[i]; if (inside) this.face(low[j], low[i], high[i], high[j], c); else this.face(low[i], low[j], high[j], high[i], c); }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, r = 0, bevel = 0) {
    const lo = y - h / 2, hi = y + h / 2, gold = tint === brass; let b = this.ring(x, lo + bevel, z, w, d, r), t = this.ring(x, hi - bevel, z, w, d, r);
    this.wall(b, t, gold ? [brass, gleam, 0xc27324, brass, shadow, brass, 0xbc6725, gleam] : tint);
    if (bevel) { const edge = (v: number) => this.ring(x, v, z, w - 2 * bevel, d - 2 * bevel, Math.max(0, r - bevel * 0.5)), l = edge(lo), u = edge(hi); this.wall(l, b, gold ? shadow : dark); this.wall(t, u, gold ? gleam : 0x487cac); b = l; t = u; }
    for (let i = 1; i <= 5; i += 2) { this.face(t[0], t[i], t[i + 1], t[i + 2], gold ? 0xffc956 : tint); this.face(b[0], b[i + 2], b[i + 1], b[i], gold ? shadow : tint); }
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry(); for (const [key, values, size] of [['position', this.xyz, 3], ['color', this.rgb, 3], ['uv', this.uv, 2]] as const) g.setAttribute(key, new Float32BufferAttribute(values, size));
    g.setIndex(this.index); return g;
  }
}

// ---------------------------------------------------------------- pens
function gradient(c: Ink, x: number, y: number, u: number, v: number, ...stops: string[]): CanvasGradient { const g = c.createLinearGradient(x, y, u, v); for (const [i, s] of stops.entries()) g.addColorStop(i / (stops.length - 1), s); return g; }
const foil = (c: Ink) => gradient(c, 0, 60, 710, 820, '#a9581c', '#ffe993', '#fffbd2', '#d98f28', '#ffdf74', '#fffad2', '#e28d26');
function rule(c: Ink, color: Fill, width: number, ...pts: number[]) { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = color; c.lineWidth = width; c.stroke(); }
function dot(c: Ink, x: number, y: number, r: number, fill: Fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 2 * PI); c.fill(); }
function frame(c: Ink, x: number, y: number, w: number, h: number, r: number, color: Fill, weight: number, fill?: Fill) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } c.lineWidth = weight; c.strokeStyle = color; c.stroke(); }
function type(c: Ink, text: string, x: number, y: number, px: number, width: number, ink: Fill, face = 'Georgia, "Times New Roman", serif') { c.font = `bold ${px}px ${face}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink; c.fillText(tr(text), x, y, width); }
function star(c: Ink, x: number, y: number, size: number, fill: Fill, points = 4) { c.beginPath(); for (let i = 0; i < points * 2; i++) { const r = i % 2 ? size * 0.32 : size, a = (PI * i) / points; c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } c.closePath(); c.fillStyle = fill; c.fill(); }
function tooling(c: Ink, ink: Fill, accent: string) {
  frame(c, 36, 36, 696, 828, 8, ink, 8); frame(c, 51, 51, 666, 798, 6, ink, 3);
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    c.save(); c.translate(i === 1 ? 52 : 716, j === 1 ? 52 : 848); c.scale(i, j);
    rule(c, ink, 7, 0, 138, 24, 114, 24, 69, 69, 24, 114, 24, 138, 0); rule(c, ink, 5, 0, 188, 88, 100, 100, 88, 188, 0);
    star(c, 43, 43, 44, ink); star(c, 43, 43, 14, accent); star(c, 94, 94, 21, ink); dot(c, 25, 90, 6, ink); dot(c, 90, 25, 6, ink); c.restore();
  }
  for (const y of [50, 850]) { star(c, 384, y, 29, ink); star(c, 384, y, 11, accent); }
}
/** Gilt scales in front of a sun, with sprigs of laurel. No coat of arms. */
function balance(c: Ink, x: number, y: number, scale: number, ink: Fill, field: string) {
  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineCap = 'round';
  for (let i = 0; i < 72; i++) { c.rotate(PI / 36); rule(c, ink, i % 3 ? 2 : 5, 0, 164, 0, i % 3 ? 174 : 187); }
  dot(c, 0, 0, 154, ink); dot(c, 0, 0, 146, field); rule(c, ink, 17, 0, -74, 0, 85); rule(c, ink, 13, -46, 89, 46, 89); rule(c, ink, 11, -95, -49, 0, -66, 95, -49);
  star(c, 0, -93, 34, ink); dot(c, 0, -62, 16, ink); dot(c, 0, -62, 7, field);
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1); rule(c, ink, 5, 31, 24, 77, -52, 123, 24); c.beginPath(); c.arc(77, 13, 48, (0.18 * PI) / 2, PI - (0.18 * PI) / 2); c.fillStyle = ink; c.fill();
    for (let i = 0; i < 12; i++) { const a = 0.18 + i * 0.145; c.save(); c.translate(210 * Math.sin(a), 210 * Math.cos(a)); c.rotate(-a); c.beginPath(); c.ellipse(0, 0, 24, 8, -0.62, 0, 2 * PI); c.fillStyle = ink; c.fill(); c.restore(); }
    c.restore();
  }
  star(c, 0, 202, 24, ink); c.restore();
}
function cover(c: Ink, w: number, h: number) {
  const gold = foil(c); c.fillStyle = gold; c.fillRect(0, 0, w, h); frame(c, 22, 22, 724, 856, 10, '#7e3716', 6, gradient(c, 0, 0, 480, 890, '#3c0b22', '#901e30', '#59091b', '#2a0719'));
  c.save(); c.globalAlpha = 0.18; for (let i = -850; i < 800; i += 29) { rule(c, '#f88652', 1, i, 0, i + 900, 900); rule(c, '#f88652', 1, i, 900, i + 900, 0); } c.restore();
  tooling(c, gold, '#811621'); c.shadowColor = '#11010b'; c.shadowOffsetY = 5; c.shadowBlur = 5; balance(c, 384, 299, 0.94, gold, '#350e20');
  frame(c, 46, 533, 676, 151, 9, gold, 9, '#0a1832'); rule(c, gold, 2, 65, 552, 703, 552); rule(c, gold, 2, 65, 665, 703, 665); type(c, 'GRUNDGESETZ', 384, 615, 91, 620, '#ffe890'); type(c, 'ART. 1', 384, 758, 65, 324, gold);
  for (const x of [193, 575]) { rule(c, gold, 4, x - 48, 754, x + 48, 754); star(c, x, 754, 17, gold); }
}
const page = (left: boolean) => (c: Ink, w: number, h: number) => {
  const red = '#841827', ink = '#30122a'; c.fillStyle = gradient(c, left ? w : 0, 0, left ? 0 : w, 0, '#b26525', '#ffe2a0', '#fff5ce', '#fffbe2', '#ffefba', '#fbcb75'); c.fillRect(0, 0, w, h);
  c.fillStyle = gradient(c, 0, 0, 0, h, '#b24f2238', '#fff0', '#fff0', '#fff0', '#a8561e38'); c.fillRect(0, 0, w, h); tooling(c, '#ae6417', red);
  if (left) {
    type(c, 'GRUNDGESETZ', 384, 178, 64, 458, red); balance(c, 384, 392, 0.8, '#b46a13', '#fff2ba'); frame(c, 65, 597, 638, 138, 9, '#c98017', 8, red); type(c, 'ARTIKEL 1', 384, 673, 107, 588, '#fff4be');
    for (const [i, k] of ['#141524', '#d5202c', '#ffbf0a'].entries()) { c.fillStyle = k; c.fillRect(289, 767 + i * 12, 190, 12); }
    return;
  }
  star(c, 384, 149, 62, '#bd7516', 8); star(c, 384, 149, 32, red); rule(c, '#cf8e2b', 5, 152, 223, 616, 223);
  type(c, 'DIE WÜRDE', 384, 304, 107, 586, red); type(c, 'DES MENSCHEN', 384, 434, 100, 595, ink); type(c, 'IST', 384, 550, 83, 194, ink); for (const x of [218, 550]) rule(c, '#b66e1a', 5, x - 51, 545, x + 51, 545); type(c, 'UNANTASTBAR.', 384, 663, 100, 607, red);
  rule(c, '#cf8e2b', 5, 152, 733, 616, 733); for (const x of [310, 384, 458]) star(c, x, 789, x === 384 ? 38 : 17, '#be7719');
};
function ballot(c: Ink, w: number, h: number) {
  c.fillStyle = gradient(c, 0, 0, 160, h, '#050f25', '#194579', '#0a2a58', '#071833'); c.fillRect(0, 0, w, h); for (let i = 4; i < h; i += 4) rule(c, '#8bc6ff12', 1, 0, i, w, i);
  const gold = gradient(c, 0, 0, w, h, '#bd7224', '#fff5b1', '#d69232', '#fff3a4', '#b56819'); frame(c, 14, 15, w - 28, h - 30, 22, '#051129', 11); frame(c, 14, 15, w - 28, h - 30, 22, '#528dcc', 3);
  c.save(); c.translate(0, 380); c.rotate(-0.065); for (const [i, color] of ['#ffd77e', '#060714', '#ef1930', '#ffc411', '#fff1a8'].entries()) { c.fillStyle = color; c.fillRect(-50, [-4, 0, 43, 86, 129][i], w + 100, i === 0 || i === 4 ? 4 : 43); }
  c.fillStyle = gradient(c, 0, 0, w, 40, '#fff0', '#fff2', '#fff0', '#09112749'); c.fillRect(-50, 0, w + 100, 129); c.restore();
  // a marked slip that drops into the slot
  c.save(); c.translate(320, 119); c.rotate(-0.24); c.shadowColor = '#4ddfff'; c.shadowBlur = 24; frame(c, -67, -70, 134, 136, 8, '#edffff', 4, '#e8ffff'); c.shadowBlur = 0; c.lineJoin = 'round'; c.lineCap = 'round'; rule(c, '#0a376d', 21, -37, -1, -10, 28, 42, -28); c.restore();
  frame(c, 199, 165, 242, 29, 10, gold, 5, '#040f25'); rule(c, '#9efbff', 6, 224, 179, 416, 179);
  for (const side of [-1, 1]) { const from = 320 + side * 130; for (let j = 0; j < 3; j++) rule(c, j === 1 ? '#8beafe' : '#4584bb', j === 1 ? 5 : 3, from, 97 + 15 * j, from + side * (92 - j * 17), 97 + 15 * j); }
  c.shadowColor = '#020917'; c.shadowBlur = 9; c.shadowOffsetY = 6; type(c, 'WAHLURNE', 320, 275, 99, 558, '#f4fcff', 'Arial, sans-serif');
}
function flank(c: Ink, w: number, h: number) {
  c.fillStyle = gradient(c, 0, 0, w, h, '#163050', '#0c2244', '#041125', '#122d50'); c.fillRect(0, 0, w, h); frame(c, 24, 24, w - 48, h - 48, 32, '#315074', 7); frame(c, 106, 158, 428, 174, 20, '#4776a1', 9, '#030d20'); frame(c, 123, 180, 394, 51, 10, '#051127', 6, foil(c));
  for (let j = 0; j < 4; j++) rule(c, '#4375a0', 5, 196, 373 + 14 * j, 444, 373 + 14 * j);
}

// ---------------------------------------------------------------- shapes
/** One half of the book: board, half of the spine, and a block of leaves with a gilt edge. */
function folio(sheet: Sheet, left: boolean): BufferGeometry {
  const b = new Batch(sheet), s = left ? 1 : -1, gold = 0xffd362, vellum = 0xffeb9b, at = (x: number, y: number, z: number): V3 => [x, y, z * s];
  const panel = (x0: number, x1: number, h: number, z0: number, z1: number, out: number, col: Tint, tile = -1, u0 = 0, u1 = 1) => { const p = at(x0, -h, z0), q = at(x1, -h, z1), r = at(x1, h, z1), t = at(x0, h, z0); if (s * out > 0) b.face(p, q, r, t, col, tile, u0, u1); else b.face(q, p, t, r, col, tile, 1 - u1, 1 - u0); };
  for (const k of [-1, 1]) { b.box(1.043, k * 0.585, s * 0.125, 0.043, 0.174, 0.061, brass, 0.009, 0.006); b.box(0.985, k * 0.654, s * 0.125, 0.159, 0.037, 0.061, brass, 0.009, 0.005); }
  panel(0.024, 1.056, 0.665, 0.146, 0.146, 1, 0xffffff, left ? 0 : -1); b.box(0.53, 0, 0.121 * s, 1.06, 1.34, 0.047, 0x671329, 0.009);
  const spine = (y: number, h: number, r: number, band: boolean) => {
    for (let i = 0; i < 10; i++) {
      const from = (PI * i) / 20, to = (PI * (i + 1)) / 20, pt = (t: number, v: number) => at(-r * Math.sin(t), y + (v * h) / 2, r * Math.cos(t)), u = left ? from : to, v = left ? to : from;
      const col = band ? [shadow, brass, brass, gold, gleam, gold, brass, brass, shadow, shadow][i] : [0x430b16, 0x731129, 0x9d2940, 0xab3344, 0x9e283d, 0x8f2432, 0x661026, 0x500f20, 0x380815, 0x1d0814][i];
      b.face(pt(v, -1), pt(u, -1), pt(u, 1), pt(v, 1), col);
      if (!band) for (const j of [-1, 1]) { const mid = at(0, y + (j * h) / 2, 0); b.face(mid, pt(j > 0 ? v : u, j), pt(j > 0 ? u : v, j), mid, gold); }
    }
  };
  for (const y of [-0.624, -0.442, 0.442, 0.624]) spine(y, 0.048, 0.154, true);
  spine(0, 1.339, 0.145, false); b.box(0.019, 0, 0.132 * s, 0.028, 1.328, 0.04, brass, 0.005);
  // the leaves rise in a flat arch at the gutter and roll down to the edge
  const high = (x: number) => 0.002 + 0.026 * Math.exp(-((x - 0.015) ** 2) / 0.004) + 0.009 * x ** 4;
  panel(-0.018, 0, 0.634, 0.042, high(0), -1, 0x984519);
  for (let i = 0; i < 24; i++) {
    const u = i / 24, v = (i + 1) / 24, x = u * 1.025, y = v * 1.025; panel(x, y, 0.634, high(u), high(v), -1, 0xffffff, left ? 1 : 2, u, v);
    for (const j of [-1, 1]) { const y0 = j * 0.634, p = at(x, y0, high(u)), q = at(y, y0, high(v)), r = at(y, y0, 0.098), t = at(x, y0, 0.098), col = j > 0 ? vellum : brass; if (j * s > 0) b.face(t, r, q, p, col); else b.face(p, q, r, t, col); }
  }
  for (let i = 0; i < 12; i++) {
    const z = (0.011 + i * 0.0073) * s, p: V3 = [1.025, -0.634, z], q: V3 = [1.025, 0.634, z], r: V3 = [1.025, 0.634, z + 0.0073 * s], t: V3 = [1.025, -0.634, z + 0.0073 * s], col = [gold, brass, vellum, gold, 0xd59436, vellum][i % 6];
    if (left) b.face(p, q, r, t, col); else b.face(t, r, q, p, col);
    if (i > 2) for (const j of [-1, 1]) b.box(0.52, j * 0.6345, z, 1.006, 0.001, 0.0016, i % 3 === 0 ? brass : gold);
  }
  return b.geometry();
}
/** Walls with a real cavity and a lit rim on the inside. */
function body(sheet: Sheet): BufferGeometry {
  const b = new Batch(sheet), outer = b.ring(0, 0.356, 0, 1.17, 0.773, 0.064), inner = b.ring(0, 0.356, 0, 1.028, 0.652, 0.04), upper = b.ring(0, 0.307, 0, 1.028, 0.652, 0.04), lower = b.ring(0, -0.39, 0, 1.028, 0.652, 0.04), base = b.ring(0, -0.43, 0, 1.17, 0.773, 0.064);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; b.face(outer[i], outer[j], inner[j], inner[i], i % 2 === 0 ? gleam : brass); b.face(base[i], base[j], outer[j], outer[i], i % 2 === 0 ? 0xffffff : steel, i % 2 === 0 ? (i === 0 ? 0 : 1) : -1); }
  b.wall(upper, inner, 0x56c7ec, true); b.wall(lower, upper, 0x092345, true); b.box(0, -0.436, 0, 1.19, 0.124, 0.795, steel, 0.075, 0.016); b.box(0, -0.437, 0, 1.202, 0.038, 0.807, brass, 0.072, 0.007);
  const low = b.ring(0, 0.315, 0, 1.193, 0.8, 0.064), top = b.ring(0, 0.348, 0, 1.193, 0.8, 0.064);
  b.wall(low, top, [brass, gleam, 0xc27324, brass, shadow, brass, 0xbc6725, gleam]); b.wall(top, outer, gleam); b.box(0, 0.299, 0.392, 1.052, 0.027, 0.017, 0x2facf5, 0.006); b.box(0, 0.3, 0.403, 0.99, 0.012, 0.005, ice);
  for (const side of [-1, 1]) {
    const x = 0.548 * side; b.box(x, -0.039, 0, 0.075, 0.759, 0.774, steel, 0.03, 0.009);
    for (const k of [-1, 1]) {
      const z = 0.351 * k; b.box(x, -0.05, z, 0.097, 0.765, 0.102, brass, 0.024, 0.008); b.box(x, -0.05, z + k * 0.052, 0.063, 0.557, 0.008, shadow); b.box(x, -0.05, z + k * 0.058, 0.041, 0.511, 0.009, steel); b.box(x, -0.05, z + k * 0.064, 0.014, 0.466, 0.003, ice);
      for (const r of [-1, 1]) { const y = -0.05 + r * 0.34; b.box(x, y, z, 0.12, 0.108, 0.11, brass, 0.019, 0.01); b.box(x, y, z + 0.056 * k, 0.046, 0.046, 0.015, shadow, 0.004, 0.006); b.box(x, y, z + 0.064 * k, 0.028, 0.028, 0.005, gleam); }
    }
    b.box(side * 0.34, 0.357, -0.391, 0.201, 0.069, 0.064, brass, 0.015, 0.01);
  }
  return b.geometry();
}
/** Four rails leave a slot that can be seen from both sides while the lid swings up. Measured from the hinge at the back. */
function lid(sheet: Sheet): BufferGeometry {
  const b = new Batch(sheet);
  for (const k of [-1, 1]) {
    b.box(0, 0.071, 0.4 + k * 0.228, 1.22, 0.126, 0.364, steel, 0.036, 0.014); b.box(0.467 * k, 0.071, 0.4, 0.286, 0.126, 0.094, steel, 0.008, 0.008); b.box(0, 0.066, 0.4 + k * 0.396, 1.17, 0.033, 0.033, brass, 0.013, 0.006); b.box(0, 0.073, 0.4 + k * 0.414, 1.036, 0.011, 0.004, gleam);
    for (const j of [-1, 1]) {
      const y = j > 0 ? 0.137 : 0.003; b.box(0, y, 0.4 + k * 0.063, 0.767, 0.016, 0.038, brass, 0.008, 0.004); b.box(0.346 * k, y, 0.4, 0.043, 0.017, 0.1, brass, 0.007, 0.003); b.box(0, y, 0.4 + k * 0.093, 0.868, 0.01, 0.01, ice); b.box(0, y, 0.4 + k * 0.305, 1.026, 0.01, 0.017, brass); b.box(0.514 * k, y, 0.4, 0.017, 0.01, 0.61, brass);
      for (let i = -2; i <= 2; i++) b.box(i * 0.071, y, 0.4 + k * 0.195, 0.045, 0.009, 0.013, i === 0 ? ice : 0x4b90be);
      b.box(0.537 * j, 0.068, 0.4 + k * 0.349, 0.14, 0.144, 0.116, brass, 0.028, 0.012);
    }
  }
  return b.geometry();
}

// ---------------------------------------------------------------- the things themselves
class Thing {
  readonly group = new Group();
  shown = false;
  protected parts: Mesh[] = [];
  private material: MeshBasicMaterial;
  constructor(geometries: BufferGeometry[], material: MeshBasicMaterial) {
    this.material = material; this.group.visible = false;
    for (const g of geometries) { const m = new Mesh(g, material); m.frustumCulled = false; m.renderOrder = 17; this.parts.push(m); this.group.add(m); }
  }
  protected place(at: P3, scale: number, alpha: number, t: number) {
    this.shown = this.group.visible = scale > 0.001 && alpha > 0.004; this.group.position.set(at.x, at.y, at.z); this.group.scale.setScalar(Math.max(scale, 0.001));
    this.material.opacity = unit(alpha); this.material.color.setScalar(SHINE * (1.035 + 0.035 * Math.sin(t * 4)));
  }
  hide() { this.shown = this.group.visible = false; }
  dispose() { for (const m of this.parts) m.geometry.dispose(); this.material.map?.dispose(); this.material.dispose(); }
}
export class Book extends Thing {
  constructor(sharp: number) { const s = atlas(768, 900, sharp, [cover, page(true), page(false)]); super([folio(s, true), folio(s, false)], s.material); }
  /** `open`: 0 closed, 1 both boards laid back. */
  show(at: P3, scale: number, open: number, alpha: number, t: number) {
    this.place(at, scale, alpha, t);
    const [front, rear] = this.parts, p = unit(open), a = -(PI - 0.37) * p, b = -0.37 * p, sx = 1 - 0.107 * p, tip = 1.06 * sx;
    this.group.rotation.set(-0.16, -0.16 * (1 - p), 0); front.rotation.y = a; rear.rotation.y = b; front.scale.x = rear.scale.x = sx;
    // the middle of the two boards stays at the given place while they turn
    const maxX = tip * Math.cos(b) - 0.145 * Math.sin(b), minX = Math.min(-0.145, tip * Math.cos(a) + 0.145 * Math.sin(a)), maxZ = Math.max(0.145, -tip * Math.sin(a) + 0.145 * Math.cos(a), -tip * Math.sin(b));
    front.position.set(-(maxX + minX) / 2, 0, -(maxZ - 0.145) / 2); rear.position.copy(front.position);
  }
}
export class Urn extends Thing {
  constructor(sharp: number) { const s = atlas(640, 512, sharp, [ballot, flank]); super([body(s), lid(s)], s.material); this.parts[1].position.set(0, 0.352, -0.4); }
  show(at: P3, scale: number, open: number, alpha: number, t: number) { this.place(at, scale, alpha, t); this.group.rotation.y = -0.19; this.parts[1].rotation.x = -unit(open) * 1.96; }
}
