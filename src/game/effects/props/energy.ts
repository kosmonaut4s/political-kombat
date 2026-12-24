/** Props made of light and energy: they travel as projectiles and have to read as a bright silhouette. */
import { Color, CylinderGeometry, IcosahedronGeometry, Shape, SphereGeometry, TorusGeometry, type Vector3 } from 'three';
import {
  extrude, glow, group, hole, lump, type Maker, matte, merge, mesh, metal, paint, place, poly, reseed, rnd, solid, part, surface, tint, tube, type Vec3,
} from './kit';

const TAU = Math.PI * 2;
const rhombus = (w: number, h: number): [number, number][] => [[0, h], [-w, 0], [0, -h], [w, 0]];

/** Diamond-shaped energy crystal inside a double frame. */
export const raute = (): Maker => {
  const bezel = merge([
    tint(extrude(hole(poly(rhombus(0.4, 0.5)), rhombus(0.315, 0.4)), 0.17, 0.03), '#c9d4e6'),
    // small claws hold the crystal in the bezel
    ...([[0, 0.375, 0], [0, -0.375, 0], [0.297, 0, 1], [-0.297, 0, 1]] as Vec3[]).map(([x, y, side]) => tint(place(extrude(poly(rhombus(0.035, 0.06)), 0.2, 0.012), { p: [x, y, 0], r: [0, 0, side ? Math.PI / 2 : 0] }), '#e8eefc')),
  ]);
  const light = merge([
    extrude(hole(poly(rhombus(0.322, 0.408)), rhombus(0.282, 0.36)), 0.11, 0.012),
    extrude(hole(poly(rhombus(0.375, 0.47)), rhombus(0.345, 0.437)), 0.19, 0.008),
  ]);
  const cut = (w: number, h: number, d: number, bevel: number) => extrude(poly(rhombus(w, h)), d, bevel, { crease: 0.01 });
  const crystal = merge([
    paint(cut(0.262, 0.335, 0.26, 0.115), (p, c) => c.setScalar(0.3 + 0.7 * Math.min(1, Math.hypot(p.x / 0.26, p.y / 0.33)))),
    paint(cut(0.12, 0.155, 0.15, 0.07), (_, c) => c.setScalar(2.4)),
  ]);
  return (accent) => {
    const gem = mesh(crystal, glow('gem', accent, { power: 1.7, core: 0.5, edge: 1.4, opacity: 0.88, base: accent, rough: 0.06, metalness: 0.2, flat: true }), false);
    const lamp = glow('raute', accent, { power: 2.1, core: 1.5, edge: 1, pulse: '0.85 + 0.15 * sin( uT * 9.0 + vGlow.y * 7.0 )' });
    return { object: group(mesh(bezel, metal(0.22)), mesh(light, lamp, false), gem), update: (t) => { gem.rotation.y = Math.sin(t * 2.4) * 0.5; } };
  };
};

/** Concentric pressure fronts that travel along +x. */
export const soundwave = (): Maker => {
  const A = 0.92, radii = [0.24, 0.46, 0.69, 0.93], k = 0.68, at: Vec3 = [-0.5 * k, 0, 0];
  const arcs = merge(radii.map((r, i) => {
    const w = 0.026 + i * 0.012, power = 0.72 + i * 0.17;
    return paint(place(place(new TorusGeometry(r, w, 7, 24, A * 2), { r: [0, 0, -A] }), { s: k, p: at }), (_, c, u) => c.setScalar(power * (0.3 + 0.7 * Math.sin(u * Math.PI) ** 0.6)));
  }));
  // the domes fade towards their rim, so that no hard cut is visible from the side
  const shells = merge(radii.map((r, i) => paint(place(place(new SphereGeometry(r, 24, 5, 0, TAU, 0, A * 0.97), { r: [0, 0, -Math.PI / 2] }), { s: k, p: at }), (_, c, __, v) => c.setScalar((0.4 + i * 0.25) * Math.min(1, v * 1.5)))));
  const pulse = '0.55 + 0.75 * pow( max( 0.0, 0.5 + 0.5 * sin( length( vGlow - vec3( -0.34, 0.0, 0.0 ) ) * 21.0 - uT * 17.0 ) ), 2.0 )';
  return (accent) => ({
    object: group(
      mesh(arcs, glow('sound', accent, { power: 1.7, core: 1.9, hot: 0.12, edge: 0.8, pulse }), false),
      mesh(shells, glow('shell', accent, { power: 0.9, core: 0.14, edge: 1.2, additive: true, opacity: 0.7, double: true, rough: 1, base: '#000000', pulse }), false),
    ),
  });
};

/** Curved arms like a wind symbol, turning quickly. */
export const spiral = (): Maker => {
  const arm = (a0: number, len: number, width: number, inner: number, bright: number) => {
    const pts: Vec3[] = Array.from({ length: 14 }, (_, i) => {
      const s = i / 13, r = inner + (0.485 - inner) * s ** 0.85, a = a0 - s * len;
      return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(s * Math.PI * 2 + a0) * 0.09 * s];
    });
    return paint(tube(pts, (s) => width * (0.25 + 0.75 * Math.sin(Math.min(1, s * 1.25 + 0.12) * Math.PI) ** 0.7) + 0.004, { seg: 28, radial: 6 }),
      (p, c) => c.setScalar(bright * (1.45 - 1.7 * Math.hypot(p.x, p.y))));
  };
  const arms = merge([
    ...[0, 1, 2].map((i) => arm((i / 3) * TAU, 3.9, 0.05, 0.045, 1.2)),
    ...[0, 1, 2].map((i) => arm((i / 3) * TAU + 0.05, 3.0, 0.017, 0.2, 1.15)),
    paint(new IcosahedronGeometry(0.095, 2), (_, c) => c.setScalar(1.7)),
  ]);
  const disc = merge([paint(surface(28, 3, (u, v, o) => { const a = u * TAU, r = 0.08 + v * 0.4; o.set(Math.cos(a) * r, Math.sin(a) * r, 0); }), (p, c) => c.setScalar(Math.max(0, 1 - Math.hypot(p.x, p.y) / 0.49)))]);
  return (accent) => {
    const a = mesh(arms, glow('spiral', accent, { power: 1.15, core: 1.7, hot: 0.12, edge: 0.8 }), false);
    const d = mesh(disc, glow('haze', accent, { power: 0.8, additive: true, opacity: 0.5, double: true, rough: 1, base: '#000000', pulse: '0.55 + 0.45 * sin( atan( vGlow.y, vGlow.x ) * 3.0 + length( vGlow.xy ) * 16.0 + uT * 22.0 )' }), false);
    return { object: group(a, d), update: (t) => { a.rotation.z = -t * 9; } };
  };
};

/** Twelve golden stars on a turning circle. They point outwards and alternate in size, so that the ring does not copy an official emblem. */
export const stars = (): Maker => {
  const star: [number, number][] = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 0.045 : 0.11; return [Math.cos(a) * r, Math.sin(a) * r]; });
  // raised centre: every star is a flat pyramid on both sides
  const one = () => extrude(poly(star), 0.075, 0.03, { crease: 0.05 });
  const ring = merge(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return tint(place(one(), { p: [Math.cos(a) * 0.385, Math.sin(a) * 0.385, 0], r: [0, 0, a - Math.PI / 2], s: i % 2 ? 0.72 : 1.1 }), '#ffffff'); }));
  const halo = merge([paint(surface(48, 2, (u, v, o) => { const a = u * TAU, r = 0.3 + v * 0.18; o.set(Math.cos(a) * r, Math.sin(a) * r, 0); }), (p, c) => c.setScalar(Math.max(0, 1 - Math.abs(Math.hypot(p.x, p.y) - 0.39) / 0.088)))]);
  return (accent) => {
    const s = mesh(ring, glow('star', new Color('#ffab14'), { power: 0.55, base: '#ffc23a', metalness: 1, rough: 0.24, pulse: '1.0 + 1.6 * pow( max( 0.0, 0.5 + 0.5 * sin( atan( vGlow.y, vGlow.x ) * 2.0 - uT * 6.0 ) ), 4.0 )' }));
    const h = mesh(halo, glow('starhalo', accent, { power: 1, additive: true, opacity: 0.7, double: true, rough: 1, base: '#000000', pulse: '0.55 + 0.45 * sin( atan( vGlow.y, vGlow.x ) * 3.0 + uT * 8.0 )' }), false);
    return { object: group(s, h), update: (t) => { s.rotation.z = -t * 2.2; } };
  };
};

/** Breaking wave that rolls towards +x: a solid, tapering body of water with foam along the lip. */
export const wave = (): Maker => {
  // back of the wave from the ground over the crest to the lip, and the hollow face from the trough to the same lip
  const back: [number, number][] = [[-0.5, -0.4], [-0.42, -0.24], [-0.33, -0.05], [-0.21, 0.15], [-0.05, 0.31], [0.14, 0.39], [0.32, 0.35], [0.45, 0.22], [0.5, 0.06], [0.47, -0.05]];
  const face: [number, number][] = [[0.42, -0.4], [0.24, -0.33], [0.13, -0.22], [0.08, -0.08], [0.09, 0.05], [0.16, 0.14], [0.27, 0.16], [0.37, 0.11], [0.43, 0.03], [0.47, -0.05]];
  const at = (l: [number, number][], u: number): [number, number] => {
    const f = Math.min(u * (l.length - 1), l.length - 1.0001), i = Math.floor(f), t = f - i, g = (k: number) => l[Math.min(l.length - 1, Math.max(0, k))];
    const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    return [cr(g(i - 1)[0], g(i)[0], g(i + 1)[0], g(i + 2)[0]), cr(g(i - 1)[1], g(i)[1], g(i + 1)[1], g(i + 2)[1])];
  };
  // w runs from the face (0) to the back (1); the flanks bulge outwards
  const half = 0.25, point = (u: number, w: number, side: number, o: Vector3) => {
    const a = at(face, u), b = at(back, u), e = Math.abs(w * 2 - 1);
    o.set(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, side * half * (1 - 0.42 * e ** 3) * (1 - 0.35 * u * u));
  };
  const shade = (p: Vector3, c: Color, u: number) => c.setScalar(0.3 + 0.55 * u + 0.25 * Math.max(0, p.y));
  /** strip along the curl; v of the texture coordinate always tells how far a point is from the hollow face */
  const strip = (nv: number, w: (v: number) => number, side: (v: number) => number) => {
    const g = surface(22, nv, (u, v, o) => point(u, w(v), side(v), o)), uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, w(uv.getY(i)));
    return paint(g, shade);
  };
  const water = merge([strip(6, (v) => v, () => 1), strip(6, (v) => 1 - v, () => -1), strip(3, () => 1, (v) => 1 - v * 2), strip(3, () => 0, (v) => v * 2 - 1)]);
  reseed(11);
  const blob = (x: number, y: number, z: number, r: number) => tint(place(lump(r), { p: [x, y, z], s: [1.15, 0.9, 1.1] }), '#ffffff');
  const foam = merge([
    // the lip breaks into foam, thickest at the tip
    ...Array.from({ length: 13 }, (_, i) => { const u = 0.62 + i * 0.031, [x, y] = at(back, u), z = ((i * 0.618) % 1) * 2 - 1; return blob(x + 0.004, y + 0.004, z * half * 0.62, 0.026 + (i / 12) * 0.03 + rnd() * 0.012); }),
    ...Array.from({ length: 6 }, (_, i) => blob(0.2 + i * 0.05 + rnd() * 0.02, -0.4 + rnd() * 0.025, (((i * 0.618) % 1) * 2 - 1) * half * 0.8, 0.035 + rnd() * 0.03)),
    ...Array.from({ length: 6 }, () => tint(place(new IcosahedronGeometry(0.008 + rnd() * 0.012, 0), { p: [0.4 + rnd() * 0.12, 0.2 + rnd() * 0.22, (rnd() * 2 - 1) * half] }), '#ffffff')),
  ]);
  for (const g of [water, foam]) g.translate(-0.025, 0, 0);
  return (accent) => ({
    object: group(
      mesh(water, glow('wave', accent, {
        power: 2, core: 0.65, edge: 1.3, opacity: 0.94, rough: 0.08, base: accent.clone().multiplyScalar(0.6),
        // streaks follow the curl from the trough to the lip
        pulse: '0.4 + 0.95 * pow( max( 0.0, 0.5 + 0.5 * sin( vGlowUv.y * 23.0 + sin( vGlowUv.x * 9.0 - uT * 5.0 ) * 1.3 ) ), 5.0 ) * ( 0.55 + 0.45 * sin( vGlowUv.x * 12.0 - uT * 14.0 + vGlowUv.y * 5.0 ) )',
      }), false),
      mesh(foam, matte(0.55)),
    ),
  });
};

/** Speech bubble with three glowing dots on both sides. */
export const speech = (): Maker => {
  /** rounded rectangle and tail in one outline; `i` insets it, `bend` shapes the tail and `tip` is its end */
  const bubble = (i: number, bend: [number, number], tip: [number, number][]) => {
    const x = 0.5 - i, top = 0.45 - i, bot = -0.2 + i, r = 0.2 - i * 0.6, s = new Shape(), k = i * 0.8;
    s.moveTo(-0.08 - k, bot); s.lineTo(x - r, bot); s.quadraticCurveTo(x, bot, x, bot + r); s.lineTo(x, top - r); s.quadraticCurveTo(x, top, x - r, top);
    s.lineTo(-x + r, top); s.quadraticCurveTo(-x, top, -x, top - r); s.lineTo(-x, bot + r); s.quadraticCurveTo(-x, bot, -0.33 + k, bot);
    s.quadraticCurveTo(...bend, ...tip[0]); if (tip[1]) s.lineTo(...tip[1]); s.quadraticCurveTo(-0.16 - k, -0.34, -0.08 - k, bot);
    return s;
  };
  const dot = (x: number, z: number) => part(place(new CylinderGeometry(0.07, 0.082, 0.05, 22), { p: [x, 0.125, z], r: [z > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0] }), '#ffffff', { rough: 0.25, glow: 1.5, accent: 1 });
  const body = merge([
    part(extrude(bubble(0.034, [-0.318, -0.24], [[-0.334, -0.318], [-0.25, -0.322]]), 0.26, 0.026, { steps: 2, curve: 7, crease: 0.9 }), '#c9ccd4', { rough: 0.2 }, '#e6e8ee'),
    part(extrude(bubble(0, [-0.32, -0.32], [[-0.41, -0.45]]), 0.12, 0.012, { curve: 7 }), '#ffffff', { rough: 0.3, glow: 0.9, accent: 1 }),
    ...[-0.25, 0, 0.25].flatMap((x) => [dot(x, 0.135), dot(x, -0.135)]),
  ]);
  return (accent) => ({ object: group(mesh(body, solid('speech', accent, 'mix( 1.0, 0.25 + 0.95 * step( 0.0, sin( uT * 7.0 - floor( vGlow.x * 4.0 + 0.5 ) * 2.0 ) ), step( 0.12, abs( vGlow.z ) ) )'))) });
};
