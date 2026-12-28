/** Solid objects that are thrown, dropped from above or slid over the ground. */
import {
  BoxGeometry, type BufferGeometry, CircleGeometry, Color, CylinderGeometry, IcosahedronGeometry, LatheGeometry, MeshPhysicalMaterial, MeshStandardMaterial, OctahedronGeometry, RingGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import {
  cached, drawn, ellipse, embossed, extrude, glow, group, grunge, hole, label, type Maker, matte, merge, mesh, metal, paint, part, place, plank, poly, rbox, reseed, rnd, roundRect, sheet, solid, surf, surface, tint, tube, type Vec3,
} from './kit';
import { getLanguage } from '@/i18n';

const TAU = Math.PI * 2, H = Math.PI / 2;
const lathe = (pts: [number, number][], seg = 24) => new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), seg);
/** The same decal on the front (+z) and on the back (-z). */
const bothSides = (g: BufferGeometry, z: number): BufferGeometry[] => [place(g.clone(), { p: [0, 0, z] }), place(g, { p: [0, 0, -z], r: [0, Math.PI, 0] })];
const STEEL = { metal: 1, rough: 0.34 }, POLISHED = { metal: 1, rough: 0.17 };

/** Bar chart board. From the front the curve rises; turned around (rotation.y = PI) the same company crashes. */
export const chart = (): Maker => {
  const heights = [0.17, 0.28, 0.23, 0.42, 0.58], floor = -0.385;
  const steps: [number, number][] = [[-0.41, -0.17], [-0.2, 0.06], [-0.04, -0.05], [0.15, 0.2], [0.27, 0.29]];
  /** thick line with an arrow head at its last point */
  const arrow = (pts: [number, number][]) => {
    const t = 0.036, upper: [number, number][] = [], lower: [number, number][] = [], n = pts.length - 1;
    pts.forEach(([x, y], i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, k = i === 0 || i === n ? 1 : 1.18;
      upper.push([x + nx * t * k, y + ny * t * k]); lower.push([x - nx * t * k, y - ny * t * k]);
    });
    const e = pts[n], q = pts[n - 1], l = Math.hypot(e[0] - q[0], e[1] - q[1]), ux = (e[0] - q[0]) / l, uy = (e[1] - q[1]) / l, s = 0.105;
    return poly([...lower, [e[0] + uy * s, e[1] - ux * s], [e[0] + ux * 0.19, e[1] + uy * 0.19], [e[0] - uy * s, e[1] + ux * s], ...upper.reverse()]);
  };
  const LIT = { rough: 0.25, glow: 0.35, accent: 1 }, ARROW = { rough: 0.3, glow: 1.5, accent: 0.75 };
  const board: BufferGeometry[] = [
    part(place(rbox(0.94, 0.86, 0.03, 0.01), { p: [0, 0.02, 0] }), '#0d131c', { rough: 0.4 }, '#1c2635'),
    part(place(rbox(1, 0.075, 0.36, 0.02, 2), { p: [0, -0.425, 0] }), '#20262f', { metal: 0.8, rough: 0.4 }),
    ...[-0.475, 0.475].map((x) => part(place(rbox(0.032, 0.88, 0.055, 0.01), { p: [x, 0.02, 0] }), '#c3ccd8', STEEL)),
    part(place(rbox(0.98, 0.032, 0.055, 0.01), { p: [0, 0.455, 0] }), '#c3ccd8', STEEL),
    ...[1, -1].flatMap((z) => [-0.2, -0.03, 0.14, 0.31].map((y) => part(place(new BoxGeometry(0.92, 0.006, 0.006), { p: [0, y, z * 0.016] }), '#5d6f88', { rough: 0.5, glow: 0.4 }))),
    ...heights.map((h, i) => part(place(rbox(0.125, h, 0.13, 0.014), { p: [-0.36 + i * 0.18, floor + h / 2, 0.082] }), '#6f6f6f', LIT, '#ffffff')),
    ...heights.map((h, i) => part(place(place(plank(0.125, h, 0.05, 0.01), { r: [0, Math.PI, 0] }), { p: [-0.36 + i * 0.18, floor + h / 2, -0.04] }), '#6f6f6f', LIT, '#ffffff')),
    part(place(extrude(arrow(steps), 0.05, 0.014), { p: [0, 0, 0.185] }), '#ffffff', ARROW),
    // seen from behind this one starts at the top left and dives to the bottom right
    part(place(extrude(arrow([[0.4, 0.33], [0.2, 0.11], [0.05, 0.2], [-0.14, -0.06], [-0.24, -0.16]]), 0.05, 0.014), { p: [0, 0, -0.1] }), '#ffffff', ARROW),
  ];
  const all = merge(board);
  return (accent) => ({ object: group(mesh(all, solid('chart', accent, '0.8 + 0.5 * pow( max( 0.0, 0.5 + 0.5 * sin( vGlow.x * 7.0 - uT * 6.0 ) ), 3.0 )'))) });
};

/** Burgundy booklet with an invented compass emblem. */
export const passport = (): Maker => {
  const W = 0.7, D = 0.1;
  const leather = merge([
    ...[1, -1].map((z) => tint(place(extrude(roundRect(W, 1, 0.045), 0.02, 0.006, { curve: 5 }), { p: [0, 0, z * (D / 2 - 0.01)] }), '#5e0f1f')),
    tint(place(new CylinderGeometry(D / 2, D / 2, 0.985, 10, 1, false, Math.PI, Math.PI), { p: [-W / 2 + 0.012, 0, 0] }), '#520c1a'),
  ]);
  const pages = merge(Array.from({ length: 6 }, (_, i) => tint(place(new BoxGeometry(W - 0.035 - (i % 2) * 0.008, 0.965 - (i % 3) * 0.006, 0.0095), { p: [0.006, 0, -0.031 + i * 0.0124] }), i % 2 ? '#efe8d8' : '#cfc3ab')));
  const serif = 'Georgia, "Times New Roman", "DejaVu Serif", serif';
  const gold = sheet('pass', W, 1, [716, 1024], (c, w, h) => {
    c.strokeStyle = c.fillStyle = '#f0bd45'; c.lineWidth = 7;
    c.strokeRect(40, 40, w - 80, h - 80); c.lineWidth = 2.5; c.strokeRect(54, 54, w - 108, h - 108);
    label(c, 'REISEPASS', w / 2, h * 0.83, w - 170, 118, { font: serif, spacing: 8 });
    label(c, 'DIPLOMATISCH', w / 2, h * 0.135, w - 230, 58, { font: serif, spacing: 6 });
    c.translate(w / 2, h * 0.47);
    c.lineWidth = 8; for (const r of [190, 172]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
    c.lineWidth = 3.5; for (const k of [0.33, 0.7]) { c.beginPath(); c.ellipse(0, 0, 172 * k, 172, 0, 0, 7); c.stroke(); }
    for (const y of [-95, 0, 95]) { const x = Math.sqrt(172 * 172 - y * y); c.beginPath(); c.moveTo(-x, y); c.lineTo(x, y); c.stroke(); }
    for (let i = 0; i < 8; i++) { c.save(); c.rotate((i * Math.PI) / 4); const r = i % 2 ? 100 : 158; c.beginPath(); c.moveTo(0, -r); c.lineTo(20, -20); c.lineTo(0, 0); c.lineTo(-20, -20); c.closePath(); c.fill(); c.restore(); }
    for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) { const a = H + sx * (0.35 + i * 0.24); c.save(); c.translate(Math.cos(a) * 232, Math.sin(a) * 232); c.rotate(a + (sx > 0 ? 0.5 : -0.5) + H); c.beginPath(); c.ellipse(0, 0, 11, 30, 0, 0, 7); c.fill(); c.restore(); }
  }, { metal: true, rough: 0.3, emissive: 0.5 });
  const print = merge(bothSides(gold.geo, D / 2 + 0.001));
  return () => ({
    object: group(
      mesh(leather, cached('leather', () => new MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, normalScale: new Vector2(0.5, 0.5),
        normalMap: embossed('leather', 256, 256, (c, w, h) => { reseed(8); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { c.strokeStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(rnd() * w, rnd() * h, 2 + rnd() * 5, 0, 7); c.stroke(); } }, 1.1, [3, 3]),
      }))),
      mesh(pages, matte(0.8)), mesh(print, gold.mat),
    ),
  });
};

/** Three lever-arch files, folders and loose paper held together by a rubber band. */
export const files = (): Maker => {
  const parts: BufferGeometry[] = [], tags: BufferGeometry[] = [];
  const tag = sheet('akte', 0.17, 0.36, [256, 542], (c, w, h) => {
    c.fillStyle = '#f7f3e8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1d22'; c.lineWidth = 8; c.strokeRect(12, 12, w - 24, h - 24);
    c.fillStyle = '#c3121f'; c.fillRect(12, 12, w - 24, 110); c.fillStyle = '#fff'; label(c, 'AKTE', w / 2, 70, w - 50, 88);
    c.fillStyle = '#14171c'; label(c, '08/15', w / 2, 206, w - 60, 100);
    c.fillStyle = '#5a606b'; for (let i = 0; i < 6; i++) c.fillRect(36, 290 + i * 38, w - 72 - (i % 3) * 34, 9);
  }, { opaque: true, rough: 0.8 });
  const paper = (w: number, h: number, d: number, at: Vec3, ry: number, color: string) => tint(place(new BoxGeometry(w, h, d), { p: at, r: [0, ry, 0] }), color);
  const wd = 0.94, dp = 0.76, ht = 0.215;
  const binder = (y: number, rot: number, color: string, dark: string, turned: boolean) => {
    const g: BufferGeometry[] = [
      ...[1, -1].map((s) => tint(place(rbox(wd, 0.022, dp, 0.008), { p: [0, s * (ht / 2 - 0.011), 0] }), color)),
      tint(place(rbox(wd, ht, 0.024, 0.008), { p: [0, 0, dp / 2 - 0.012] }), dark, color),
      ...Array.from({ length: 7 }, (_, i) => paper(0.87 - (i % 2) * 0.02, 0.022, 0.68, [((i * 7) % 5) * 0.004, -0.082 + i * 0.0235, -0.02 - ((i * 3) % 4) * 0.005], 0, i % 2 ? '#f4f1e9' : '#c9c3b4')),
      // finger hole
      tint(place(new TorusGeometry(0.04, 0.01, 5, 16), { p: [0.33, 0, dp / 2 + 0.002] }), '#e4e9f0'), tint(place(new CircleGeometry(0.036, 16), { p: [0.33, 0, dp / 2 + 0.002] }), '#050608'),
    ];
    const o = { p: [0, y, 0] as Vec3, r: [0, rot + (turned ? Math.PI : 0), 0] as Vec3 };
    for (const x of g) parts.push(place(x, o));
    tags.push(place(place(tag.geo.clone(), { p: [-0.02, 0, dp / 2 + 0.002], r: [0, 0, H] }), o));
  };
  binder(-0.27, 0.04, '#2b3038', '#15181d', false);
  binder(-0.045, -0.07, '#1c4a86', '#12325e', true);
  binder(0.18, 0.06, '#9a1822', '#6b0e16', false);
  tag.geo.dispose();
  const folder = (y: number, rot: number, color: string, x = 0) => tint(place(rbox(0.86, 0.013, 0.66, 0.005), { p: [x, y, 0], r: [0, rot, 0] }), color);
  parts.push(
    folder(0.296, 0.12, '#e0b868'), paper(0.8, 0.012, 0.6, [0.03, 0.309, 0.02], 0.1, '#fdfcf8'), folder(0.322, -0.09, '#6f9e5c', -0.01), paper(0.8, 0.01, 0.58, [-0.03, 0.334, 0.03], -0.16, '#fdfcf8'),
    folder(0.346, 0.05, '#e0b868', 0.01), paper(0.72, 0.008, 0.52, [0.05, 0.357, 0.05], 0.2, '#f4f1e9'), paper(0.7, 0.007, 0.5, [0, 0.365, 0], 0.12, '#fffef9'),
    tint(place(extrude(hole(roundRect(0.79, 0.768, 0.02), [[-0.386, -0.376], [-0.386, 0.376], [0.386, 0.376], [0.386, -0.376]]), 0.05, 0.003, { curve: 2 }), { p: [-0.31, -0.005, 0], r: [0, H, 0] }), '#d8452a'),
  );
  const stamp = sheet('dringend', 0.46, 0.18, [512, 200], (c, w, h) => { c.strokeStyle = c.fillStyle = '#c3121f'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); label(c, 'DRINGEND', w / 2, h / 2 + 6, w - 70, 118); }, { rough: 0.8 });
  const g = merge(parts), t = merge(tags), st = merge([place(stamp.geo, { p: [0.09, 0.3695, 0.03], r: [-H, 0, 0.3] })]);
  return () => ({ object: group(mesh(g, matte(0.5)), mesh(t, tag.mat, false), mesh(st, stamp.mat, false)) });
};

/** Olive transport crate with steel corners and stencilled lettering. */
export const crate = (): Maker => {
  const W = 1, HT = 0.66, D = 0.66, wood: BufferGeometry[] = [], steel: BufferGeometry[] = [];
  let n = 0;
  /** board lying on one side of the crate: `r` turns its face outwards, u of the texture follows the grain */
  const board = (w: number, h: number, d: number, p: Vec3, r: Vec3) => {
    const g = plank(w, h, d, 0.01), uv = g.getAttribute('uv'), along = w >= h, i = n++;
    for (let k = 0; k < uv.count; k++) { const a = along ? uv.getX(k) : uv.getY(k), b = along ? uv.getY(k) : uv.getX(k); uv.setXY(k, (a + i * 0.37) * Math.max(w, h), b * 0.22 + ((i * 0.211) % 1)); }
    wood.push(tint(place(g, { p, r }), new Color('#7d8748').multiplyScalar(0.78 + ((i * 7) % 5) * 0.08)));
  };
  const back: Vec3 = [0, Math.PI, 0];
  // dark core behind the gaps between the boards
  wood.push(tint(new BoxGeometry(W - 0.05, HT - 0.05, D - 0.05), '#0c0d07'));
  for (let i = 0; i < 4; i++) {
    const o = -0.2445 + i * 0.163;
    board(W - 0.03, 0.156, 0.03, [0, o, D / 2 - 0.015], [0, 0, 0]); board(W - 0.03, 0.156, 0.03, [0, o, -D / 2 + 0.015], back);
    for (const s of [1, -1]) board(D - 0.03, 0.156, 0.03, [s * (W / 2 - 0.015), o, 0], [0, s * H, 0]);
    for (const s of [1, -1]) board(W - 0.03, 0.156, 0.03, [0, s * (HT / 2 - 0.015), o], [-s * H, 0, 0]);
  }
  for (const x of [-0.33, 0.33]) { board(0.08, HT - 0.01, 0.022, [x, 0, D / 2 + 0.01], [0, 0, 0]); board(0.08, HT - 0.01, 0.022, [x, 0, -D / 2 - 0.01], back); }
  const iron = (w: number, h: number, p: Vec3, r: Vec3) => steel.push(tint(place(plank(w, h, 0.02, 0.006), { p, r }), '#59606a', '#7d8590'));
  for (const x of [1, -1]) for (const z of [1, -1]) {
    iron(0.085, HT + 0.01, [x * (W / 2 - 0.0425), 0, z * (D / 2 + 0.006)], z > 0 ? [0, 0, 0] : back); iron(0.085, HT + 0.01, [x * (W / 2 + 0.006), 0, z * (D / 2 - 0.0425)], [0, x * H, 0]);
    for (const y of [0.27, 0.09, -0.09, -0.27]) for (const r of [0, 1]) steel.push(tint(place(new OctahedronGeometry(0.016), { p: r ? [x * (W / 2 + 0.016), y, z * (D / 2 - 0.045)] : [x * (W / 2 - 0.045), y, z * (D / 2 + 0.016)] }), '#d3dae3'));
  }
  for (const y of [1, -1]) {
    for (const z of [1, -1]) iron(W + 0.03, 0.06, [0, y * (HT / 2 + 0.006), z * (D / 2 - 0.025)], [-y * H, 0, 0]);
    for (const x of [1, -1]) iron(0.06, D, [x * (W / 2 - 0.025), y * (HT / 2 + 0.007), 0], [-y * H, 0, 0]);
  }
  for (const x of [1, -1]) steel.push(tint(tube([[x * 0.5, 0.06, -0.13], [x * 0.55, 0.03, -0.12], [x * 0.56, -0.01, 0], [x * 0.55, 0.03, 0.12], [x * 0.5, 0.06, 0.13]], 0.016, { seg: 12, radial: 6 }), '#c4ccd6'));
  const text = sheet('sonder', 0.82, 0.36, [1024, 450], (c, w, h) => {
    c.fillStyle = 'rgba(250,247,232,.96)';
    label(c, 'SONDERVERMÖGEN', w / 2, h * 0.38, w - 16, 220);
    label(c, 'NICHT STÜRZEN  ·  NICHT NACHFRAGEN', w / 2, h * 0.76, w - 90, 62);
    // stencil bridges and worn paint
    c.globalCompositeOperation = 'destination-out';
    for (let x = 34; x < w; x += 36.2) c.fillRect(x, h * 0.2, 4, h * 0.36);
    reseed(6); for (let i = 0; i < 260; i++) { c.globalAlpha = 0.2 + rnd() * 0.4; c.beginPath(); c.arc(rnd() * w, rnd() * h, rnd() * 4, 0, 7); c.fill(); }
  }, { rough: 0.85 });
  const boards = merge(wood), irons = merge(steel), print = merge([place(text.geo.clone(), { p: [0, HT / 2 + 0.002, 0], r: [-H, 0, 0] }), ...bothSides(text.geo, D / 2 + 0.024)]);
  const grain = () => cached('crate', () => new MeshStandardMaterial({
    vertexColors: true, roughness: 0.8, bumpMap: grunge(), bumpScale: 0.8,
    map: drawn('grain', 512, 256, (c, w, h) => {
      reseed(4); c.fillStyle = '#dedccd'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) { const y = rnd() * h; c.strokeStyle = `rgba(${rnd() > 0.7 ? '255,250,225' : '40,36,16'},${0.05 + rnd() * 0.22})`; c.lineWidth = 0.5 + rnd() * 2; c.beginPath(); c.moveTo(-10, y); c.bezierCurveTo(w * 0.3, y + rnd() * 9 - 4, w * 0.7, y + rnd() * 9 - 4, w + 10, y); c.stroke(); }
      for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(160,124,70,${rnd() * 0.5})`; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 14, 1 + rnd() * 3, 0, 0, 7); c.fill(); }
    }, { repeat: [1, 1] }),
  }));
  return () => ({ object: group(mesh(boards, grain()), mesh(irons, metal(0.4)), mesh(print, text.mat, false)) });
};

/** Ventilated brake disc with a red-hot edge, gripped by a caliper. */
export const brake = (): Maker => {
  const R = 0.47, turn = -0.42, half = 0.82;
  const heat = (p: Vector3, c: Color) => { const r = Math.hypot(p.x, p.y) / R; c.set('#b4bcc6').lerp(new Color('#4a3034'), Math.max(0, (r - 0.7) / 0.3)); };
  const flat = (g: BufferGeometry) => { g.rotateX(H); return g; };
  // friction ring as two separate plates, the gap between them glows
  const plates: [number, number][][] = [[[R - 0.008, 0.05], [0.2, 0.05]], [[R, 0.022], [R, 0.043], [R - 0.008, 0.05]], [[0.2, -0.05], [R - 0.008, -0.05]], [[R - 0.008, -0.05], [R, -0.043], [R, -0.022]]];
  const rings = plates.map((p) => surf(paint(flat(lathe(p, 40)), heat), { metal: 0.72, rough: 0.36 }));
  const drill = [1, -1].flatMap((z) => Array.from({ length: 27 }, (_, i) => { const a = (Math.floor(i / 3) / 9) * TAU + (i % 3) * 0.22, r = 0.27 + (i % 3) * 0.065; return part(place(new CircleGeometry(0.0155, 6), { p: [Math.cos(a) * r, Math.sin(a) * r, z * 0.0508], r: [0, z > 0 ? 0 : Math.PI, 0] }), '#07080a', { rough: 0.9 }); }));
  const HUB = { metal: 0.75, rough: 0.42 };
  const hub = [
    part(flat(lathe([[0.2, 0], [0.192, 0.05], [0.175, 0.066], [0.075, 0.07], [0.07, 0.085], [0, 0.085]], 26)), '#6c747f', HUB),
    part(place(flat(lathe([[0.2, 0], [0.192, 0.05], [0.16, 0.056], [0, 0.056]], 20)), { r: [0, Math.PI, 0] }), '#59616b', HUB),
    ...Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * TAU + 0.3; return part(place(new CylinderGeometry(0.02, 0.022, 0.034, 6), { p: [Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0.082], r: [H, 0, 0] }), '#eef2f7', POLISHED); }),
  ];
  // caliper follows the curvature of the disc
  const arc = (r0: number, r1: number, a: number, n = 11): [number, number][] => [...[0, 1].flatMap((k) => Array.from({ length: n }, (_, i): [number, number] => { const t = H + (k ? 1 : -1) * a * (1 - (2 * i) / (n - 1)), r = k ? r0 : r1; return [Math.cos(t) * r, Math.sin(t) * r]; }))];
  const paintJob = { rough: 0.24, accent: 1 };
  const caliper = [
    ...[1, -1].map((z) => part(place(extrude(poly(arc(0.255, 0.5, half)), 0.075, 0.02, { crease: 0.4 }), { p: [0, 0, z * 0.1], r: [0, 0, turn] }), '#ffffff', paintJob)),
    part(place(extrude(poly(arc(0.478, 0.505, half - 0.05)), 0.21, 0.01, { crease: 0.4 }), { r: [0, 0, turn] }), '#c8c8c8', paintJob),
    ...[1, -1].flatMap((z) => [half - 0.1, -half + 0.1].map((a) => part(place(new CylinderGeometry(0.024, 0.026, 0.02, 6), { p: [Math.cos(H + turn + a) * 0.38, Math.sin(H + turn + a) * 0.38, z * 0.144], r: [z * H, 0, 0] }), '#dfe5ec', POLISHED))),
  ];
  const all = merge([...rings, ...drill, ...hub, ...caliper]);
  const ember = merge([
    paint(place(new CylinderGeometry(R - 0.012, R - 0.012, 0.05, 40, 1, true), { r: [H, 0, 0] }), (_, c) => c.setScalar(1.2)),
    ...[1, -1].map((z) => paint(place(new RingGeometry(R - 0.12, R - 0.003, 40, 2), { p: [0, 0, z * 0.0515], r: z > 0 ? [0, 0, 0] : [0, Math.PI, 0] }), (p, c) => c.setScalar(Math.max(0, (Math.hypot(p.x, p.y) - (R - 0.12)) / 0.12) ** 1.7))),
  ]);
  const word = sheet('bremse', 1, 1, [1400, 160], (c, w, h) => { c.fillStyle = '#ffffff'; label(c, 'SCHULDENBREMSE', w / 2, h / 2 + 6, w - 20, 172); }, { rough: 0.5 });
  word.geo.dispose();
  const strip = () => surface(24, 1, (u, v, o) => { const t = H + 0.62 - u * 1.24, r = 0.312 + v * 0.13; o.set(Math.cos(t) * r, Math.sin(t) * r, 0); });
  const print = merge([place(strip(), { p: [0, 0, 0.1385], r: [0, 0, turn] }), place(place(strip(), { r: [0, 0, -turn] }), { p: [0, 0, -0.1385], r: [0, Math.PI, 0] })]);
  return (accent) => ({
    object: group(
      mesh(all, solid('plain', accent)),
      mesh(ember, glow('ember', new Color('#ff3c06'), { power: 3.4, additive: true, opacity: 1, double: true, rough: 1, base: '#000000', pulse: '0.8 + 0.2 * sin( uT * 11.0 + atan( vGlow.y, vGlow.x ) * 5.0 )' }), false),
      mesh(print, cached(`bremse:${getLanguage()}`, () => { const m = word.mat.clone(); m.color.set('#0b0c0f'); return m; }), false),
    ),
  });
};

/** The "black zero": matte black digit with a thin golden edge. */
export const zero = (): Maker => {
  const oval = (rx: number, ry: number, n: number): [number, number][] => ellipse(1, 1, n).map(([x, y]) => [Math.sign(x) * Math.abs(x) ** 0.86 * rx, Math.sign(y) * Math.abs(y) ** 0.86 * ry]);
  const o = oval(0.345, 0.5, 44), i = oval(0.155, 0.3, 32), D = 0.24;
  const body = merge([tint(extrude(hole(poly(o), i.slice().reverse()), D, 0.018, { steps: 2, crease: 0.5 }), '#0b0b0d')]);
  const line = (pts: [number, number][], z: number) => tint(tube(pts.map(([x, y]): Vec3 => [x, y, z]), 0.0105, { seg: pts.length, radial: 4, closed: true }), '#ffffff');
  const inset = (pts: [number, number][], d: number) => pts.map(([x, y]): [number, number] => { const l = Math.hypot(x, y); return [x * (1 - d / l), y * (1 - d / l)]; });
  const edge = merge([1, -1].flatMap((z) => [line(inset(o, 0.018), z * (D / 2 - 0.002)), line(inset(i, -0.018), z * (D / 2 - 0.002))]));
  return () => ({ object: group(
    mesh(body, cached('zero', () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, roughnessMap: grunge(), sheen: 0.6, sheenColor: '#8090b0', sheenRoughness: 0.5, clearcoat: 0.12 }))),
    mesh(edge, glow('goldedge', new Color('#ffa51a'), { power: 0.9, base: '#ffc648', metalness: 1, rough: 0.2, pulse: '0.6 + 2.2 * pow( max( 0.0, 0.5 + 0.5 * sin( atan( vGlow.y, vGlow.x ) - uT * 3.0 ) ), 8.0 )' }), false),
  ) });
};

/** Dark faceted monolith with glowing cracks. */
export const rock = (): Maker => {
  reseed(31);
  const planes = Array.from({ length: 19 }, (_, k) => { const z = 1 - (2 * k + 1) / 19, r = Math.sqrt(1 - z * z), a = k * 2.399963; return { n: new Vector3(Math.cos(a) * r + (rnd() - 0.5) * 0.35, z + (rnd() - 0.5) * 0.35, Math.sin(a) * r + (rnd() - 0.5) * 0.35).normalize(), h: 0.33 + rnd() * 0.1 }; });
  const g = new IcosahedronGeometry(1, 9), pos = g.getAttribute('position'), v = new Vector3(), n = new Vector3(), size = new Vector3(), mid = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 9;
    for (const p of planes) { const d = p.n.dot(v); if (d > 0.05) r = Math.min(r, p.h / d); }
    v.multiplyScalar(r); pos.setXYZ(i, v.x * 0.86, v.y * 1.2, v.z * 0.8);
  }
  g.computeVertexNormals(); g.computeBoundingBox();
  g.boundingBox!.getSize(size); g.boundingBox!.getCenter(mid);
  g.translate(-mid.x, -mid.y, -mid.z); g.scale(1 / size.y, 1 / size.y, 1 / size.y);
  const uv = g.getAttribute('uv'), nor = g.getAttribute('normal');
  // project the crack pattern along the dominant axis of each facet
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    if (az >= ax && az >= ay) uv.setXY(i, v.x, v.y); else if (ax >= ay) uv.setXY(i, v.z + 0.31, v.y + 0.17); else uv.setXY(i, v.x + 0.57, v.z + 0.43);
  }
  const stone = merge([g]);
  /** borders between random cells */
  const cells = (c: CanvasRenderingContext2D, w: number, h: number) => {
    reseed(12);
    const pts = Array.from({ length: 15 }, () => [rnd() * w, rnd() * h]), im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wx = x + Math.sin(y * 0.21) * 2.4 + Math.sin(y * 0.077 + 2) * 5, wy = y + Math.sin(x * 0.19 + 1) * 2.4 + Math.sin(x * 0.069) * 5;
      let a = 1e9, b = 1e9;
      for (const q of pts) { let dx = Math.abs(wx - q[0]), dy = Math.abs(wy - q[1]); if (dx > w / 2) dx = w - dx; if (dy > h / 2) dy = h - dy; const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      const i = (y * w + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.min(255, Math.max(0, 1 - (b - a) / 4.2) ** 1.4 * 255 + Math.max(0, 1 - (b - a) / 20) * 22); im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  };
  return (accent) => {
    const m = cached(`rock${accent.getHexString()}`, () => new MeshStandardMaterial({
      color: '#191c23', roughness: 0.6, metalness: 0.2, roughnessMap: grunge(2), bumpMap: grunge(2), bumpScale: 2, flatShading: true,
      emissive: accent, emissiveIntensity: 5, emissiveMap: drawn('cracks', 256, 256, cells, { repeat: [1.6, 1.6] }),
    }));
    return { object: group(mesh(stone, m)), update: (t) => { m.emissiveIntensity = 4.2 + Math.sin(t * 5) * 1.1 + Math.sin(t * 13.7) * 0.4; } };
  };
};

/** Traffic light whose three lamps cannot agree on anything. */
export const trafficlight = (): Maker => {
  const ys = [0.275, 0, -0.275], colors = ['#ff0818', '#ff9500', '#12ff5a'];
  /** visor: open at the bottom, longest at the top */
  const hood = (y: number, r: number, inside: boolean) => surface(14, 1, (u, v, o) => { const q = inside ? 1 - u : u, a = -0.15 + q * (Math.PI + 0.3), l = v * (0.03 + 0.12 * Math.max(0, Math.sin(a))); o.set(Math.cos(a) * r, y + Math.sin(a) * r, 0.085 + l); });
  const LAMP = { rough: 0.14, glow: 2.8 };
  const all = merge([
    part(rbox(0.32, 0.88, 0.18, 0.045, 2), '#161d1a', { rough: 0.36 }, '#222c28'),
    ...ys.flatMap((y) => [
      part(hood(y, 0.127, false), '#1a201e', { rough: 0.4 }), part(hood(y, 0.121, true), '#090b0a', { rough: 0.7 }),
      part(place(new TorusGeometry(0.122, 0.011, 5, 22), { p: [0, y, 0.09] }), '#2c3531', { rough: 0.35 }),
    ]),
    // white edged back board
    part(place(extrude(roundRect(0.45, 0.985, 0.07), 0.022, 0.006, { curve: 4 }), { p: [0, 0, -0.065] }), '#0c0f0e', { rough: 0.5 }),
    part(place(extrude(hole(roundRect(0.466, 1, 0.075), roundRect(0.422, 0.957, 0.055).getPoints(4).map((q): [number, number] => [q.x, q.y]).reverse()), 0.03, 0.005, { curve: 4 }), { p: [0, 0, -0.065] }), '#e4e8ec', { rough: 0.4 }),
    ...[0.2, -0.2].map((y) => part(place(new CylinderGeometry(0.04, 0.04, 0.12, 10), { p: [0, y, -0.13], r: [H, 0, 0] }), '#6b737b', STEEL)),
    ...ys.map((y, i) => part(place(new SphereGeometry(0.15, 20, 5, 0, TAU, 0, 0.9), { r: [H, 0, 0], s: [1, 0.55, 1], p: [0, y, 0.042] }), colors[i], LAMP)),
  ]);
  // red, yellow and green follow their own rhythm; the lens pattern is cut into the glass
  const flicker = '( vGlow.y > 0.137 ? 0.05 + 0.95 * step( 0.35, fract( uT * 0.9 ) ) : vGlow.y > -0.137 ? 0.05 + 0.95 * step( 0.55, fract( uT * 2.3 + 0.3 ) ) : 0.05 + 0.95 * step( 0.45, fract( uT * 1.4 + 0.6 ) ) ) * ( 0.75 + 0.25 * sin( vGlow.x * 150.0 ) * sin( vGlow.y * 150.0 ) )';
  return () => ({ object: group(mesh(all, solid('ampel', undefined, flicker))) });
};

/** Outdoor unit of a heat pump. The fan behind the grille keeps turning. */
export const heatpump = (): Maker => {
  const W = 1, HT = 0.72, D = 0.36, cx = -0.14, z = D / 2, R = 0.285, WHITE = { rough: 0.42 };
  const housing = merge([
    part(rbox(W, HT, D, 0.03, 2), '#cfd4d9', WHITE, '#eceff1'),
    part(place(new CylinderGeometry(R + 0.02, R + 0.02, 0.05, 34, 1, true), { p: [cx, 0, z + 0.012], r: [H, 0, 0] }), '#aeb5bc', WHITE),
    part(place(new CircleGeometry(R + 0.012, 34), { p: [cx, 0, z + 0.002] }), '#0b0d10', { rough: 0.8 }),
    // grille: rings and spokes
    ...[0.075, 0.13, 0.185, 0.24].map((r) => part(place(new TorusGeometry(r, 0.0062, 3, 22), { p: [cx, 0, z + 0.034] }), '#e7ebee', WHITE)),
    part(place(new TorusGeometry(R + 0.016, 0.014, 4, 30), { p: [cx, 0, z + 0.036] }), '#f4f6f7', WHITE),
    ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, m = R / 2 + 0.025; return part(place(new BoxGeometry(R - 0.03, 0.01, 0.007), { p: [cx + Math.cos(a) * m, Math.sin(a) * m, z + 0.034], r: [0, 0, a] }), '#e7ebee', WHITE); }),
    part(place(new CylinderGeometry(0.046, 0.05, 0.02, 18), { p: [cx, 0, z + 0.036], r: [H, 0, 0] }), '#f4f6f7', WHITE),
    // louvres on the right and on both sides
    ...Array.from({ length: 6 }, (_, i) => part(place(plank(0.2, 0.026, 0.02, 0.005), { p: [0.347, -0.06 - i * 0.045, z + 0.004], r: [0.35, 0, 0] }), '#868f98', WHITE)),
    ...[1, -1].flatMap((s) => Array.from({ length: 8 }, (_, i) => part(place(place(plank(0.25, 0.03, 0.02, 0.005), { r: [0.35, 0, 0] }), { p: [s * W / 2, -0.24 + i * 0.065, 0], r: [0, s * H, 0] }), '#868f98', WHITE))),
    // back: heat exchanger
    part(place(plank(W - 0.12, HT - 0.12, 0.01, 0.004), { p: [0, 0, -z - 0.001], r: [0, Math.PI, 0] }), '#20242a', { rough: 0.6 }),
    ...Array.from({ length: 12 }, (_, i) => part(place(plank(0.022, HT - 0.12, 0.016, 0.004), { p: [-0.41 + i * 0.0745, 0, -z - 0.01], r: [0, Math.PI, 0] }), '#a9b2bb', STEEL)),
    ...[-0.34, 0.34].map((x) => part(place(new BoxGeometry(0.13, 0.055, D + 0.06), { p: [x, -HT / 2 - 0.02, 0] }), '#30353c', { rough: 0.6 })),
  ]);
  const fan = merge([
    ...Array.from({ length: 5 }, (_, i) => tint(place(surface(6, 5, (u, v, o) => { const r = 0.045 + v * 0.215, w = 0.34 + v * 0.5, a = (u - 0.5) * w * 2 + v * 0.5; o.set(Math.cos(a) * r, Math.sin(a) * r, (u - 0.5) * 0.02); }), { r: [0, 0, (i / 5) * TAU] }), '#76818d')),
    tint(place(new CylinderGeometry(0.055, 0.055, 0.022, 16), { r: [H, 0, 0] }), '#3a4149'),
  ]);
  const word = sheet('pumpe', 0.29, 0.21, [560, 406], (c, w, h) => {
    c.fillStyle = '#1c7a35'; c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 40); c.fill(); c.fillStyle = '#fff';
    label(c, 'WÄRMEPUMPE', w / 2, h * 0.27, w - 50, 110);
    c.lineWidth = 16; c.lineCap = 'round'; c.strokeStyle = '#fff';
    for (const x of [0.3, 0.5, 0.7]) { c.beginPath(); c.moveTo(w * x, h * 0.86); c.bezierCurveTo(w * x - 38, h * 0.74, w * x + 38, h * 0.66, w * x, h * 0.5); c.stroke(); }
  }, { rough: 0.45 });
  const tag = merge([place(word.geo, { p: [0.335, 0.19, z + 0.002] })]);
  return () => {
    const f = mesh(fan, cached('fan', () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3, side: 2 })), false);
    f.position.set(cx, 0, z + 0.0165);
    return { object: group(mesh(housing, solid('plain')), f, mesh(tag, word.mat, false)), update: (t) => { f.rotation.z = -t * 11; } };
  };
};

/** Oversized gold coin with a raised euro sign and a beaded rim. */
export const coin = (): Maker => {
  const R = 0.5, a0 = 0.72, n = 18, outer: [number, number][] = [], inner: [number, number][] = [];
  for (let k = 0; k <= n; k++) { const a = a0 + (k / n) * (TAU - 2 * a0); outer.push([Math.cos(a) * 0.275 + 0.05, Math.sin(a) * 0.295]); inner.push([Math.cos(a) * 0.185 + 0.05, Math.sin(a) * 0.205]); }
  const euro = () => [
    place(extrude(poly([...outer, ...inner.slice().reverse()]), 0.06, 0.014, { crease: 0.4 }), { p: [0, 0, 0.052] }),
    ...[0.05, -0.05].map((y) => place(extrude(poly([[-0.32, y - 0.027], [0.085, y - 0.027], [0.115, y + 0.027], [-0.29, y + 0.027]]), 0.066, 0.01), { p: [0, 0, 0.052] })),
  ].map((g) => tint(g, '#fff1c0'));
  const profile: [number, number][] = [[0, -0.036], [0.4, -0.036], [0.425, -0.054], [0.475, -0.06], [R - 0.004, -0.054], [R, -0.045], [R, 0.045], [R - 0.004, 0.054], [0.475, 0.06], [0.425, 0.054], [0.4, 0.036], [0, 0.036]];
  const body = merge([
    // separate bands keep the steps crisp
    ...[[0, 1], [1, 2], [2, 3], [3, 5], [5, 6], [6, 8], [8, 9], [9, 10], [10, 11]].map(([a, b]) => tint(place(lathe(profile.slice(a, b + 1), 48), { r: [H, 0, 0] }), a === 0 || a === 10 ? '#d9a02e' : a === 5 ? '#d9a94a' : '#ffe08a')),
    ...Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * TAU; return [1, -1].map((z) => tint(place(new OctahedronGeometry(0.018), { p: [Math.cos(a) * 0.372, Math.sin(a) * 0.375, z * 0.037], r: [0, 0, a] }), '#fff1c0')); }).flat(),
    ...euro(), ...euro().map((g) => place(g, { r: [0, Math.PI, 0] })),
  ]);
  // flat projection: the turned parts would otherwise show a seam
  const uv = body.getAttribute('uv'), pos = body.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) + 0.5);
  return () => ({
    object: group(mesh(body, cached('gold', () => {
      const m = glow('coin', new Color('#ff9a10'), { power: 0.24, base: '#ffc848', metalness: 0.88, rough: 0.4, pulse: '0.6 + 3.0 * pow( max( 0.0, 0.5 + 0.5 * sin( ( vGlow.x + vGlow.y ) * 5.0 - uT * 4.0 ) ), 12.0 )' });
      m.roughnessMap = grunge(); m.bumpScale = 0.3;
      return m;
    }))),
  });
};
