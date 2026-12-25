/** Props of the three boss characters. Same conventions as in props.ts: about 1 in size, centred, facing +z, held tools along +y. */
import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { extrude, glow, group, label, type Maker, merge, mesh, part, place, poly, rbox, reseed, rnd, sheet, solid, tube } from './kit';

const H = Math.PI / 2;
const lathe = (pts: [number, number][], seg = 24) => new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), seg);
const cyl = (r0: number, r1: number, h: number, seg = 14, open = false) => new CylinderGeometry(r0, r1, h, seg, 1, open);
const STEEL = { metal: 1, rough: 0.28 }, CHROME = { metal: 1, rough: 0.14 }, GOLD = { metal: 1, rough: 0.2 }, LACQUER = { rough: 0.13 };

/** Barrier of a customs post: red and white boom, reflectors, counterweight and a sign. */
export const barrier = (): Maker => {
  // the boom ends in a round handle with room for two fists, in front of the counterweight
  const from = -0.375, N = 8, l = (0.5 - from) / N, parts: BufferGeometry[] = [];
  for (let i = 0; i < N; i++) parts.push(part(place(rbox(0.05, l, 0.032, 0.006), { p: [0, from + (i + 0.5) * l, 0] }), i % 2 ? '#c8141e' : '#f4f4f1', { rough: 0.32 }));
  for (const y of [-0.22, 0.02, 0.26]) for (const z of [1, -1]) parts.push(part(place(cyl(0.017, 0.017, 0.01, 12), { p: [0, y, z * 0.019], r: [H, 0, 0] }), '#ff2a1c', { rough: 0.15, glow: 1.4 }));
  parts.push(part(place(cyl(0.0108, 0.0108, 0.16, 14), { p: [0, -0.445, 0] }), '#17191d', { rough: 0.8 }), ...[-0.392, -0.517].map((y) => part(place(cyl(0.0165, 0.0165, 0.008, 14), { p: [0, y, 0] }), '#c9d0da', STEEL)));
  parts.push(part(place(rbox(0.062, 0.07, 0.056, 0.01), { p: [0, -0.556, 0] }), '#2c3036', { metal: 1, rough: 0.45 }), part(place(cyl(0.015, 0.015, 0.062, 12), { p: [0, -0.355, 0], r: [H, 0, 0] }), '#c9d0da', STEEL), part(place(rbox(0.055, 0.02, 0.036, 0.006), { p: [0, 0.505, 0] }), '#24272c', { rough: 0.7 }));
  const boom = merge(parts), sign = sheet('zoll', 0.25, 0.25, [256, 256], (c, w, h) => {
    c.fillStyle = '#c8141e'; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, 7); c.fill();
    c.fillStyle = '#fbfbf8'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.385, 0, 7); c.fill();
    c.fillStyle = '#14161a'; c.fillRect(w * 0.13, h * 0.465, w * 0.74, h * 0.07);
    label(c, 'ZOLL', w / 2, h * 0.335, w * 0.5, 62); label(c, 'ZOLL', w / 2, h * 0.68, w * 0.5, 62);
  }, { rough: 0.4 });
  const plate = merge([part(place(cyl(0.128, 0.128, 0.012, 32), { p: [0, 0.18, 0.028], r: [H, 0, 0] }), '#aeb6c1', STEEL), part(place(cyl(0.128, 0.128, 0.012, 32), { p: [0, 0.18, -0.028], r: [H, 0, 0] }), '#aeb6c1', STEEL)]);
  const faces = merge([place(sign.geo.clone(), { p: [0, 0.18, 0.0355] }), place(sign.geo, { p: [0, 0.18, -0.0355], r: [0, Math.PI, 0] })]);
  return () => ({ object: group(mesh(boom, solid('plain')), mesh(plate, solid('plain')), mesh(faces, sign.mat, false)) });
};

/** Golden golf driver. The head sits at the far end and faces +x. */
export const club = (): Maker => {
  const head = place(new SphereGeometry(0.135, 22, 14), { s: [0.72, 0.52, 1] }), p = head.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0.06) p.setX(i, 0.06 + (p.getX(i) - 0.06) * 0.15);
  head.computeVertexNormals();
  const all = merge([
    part(place(cyl(0.0115, 0.009, 0.84, 10), { p: [0, 0.03, 0] }), '#e9c258', GOLD),
    part(place(cyl(0.0132, 0.0152, 0.27, 14), { p: [0, -0.365, 0] }), '#17120f', { rough: 0.75 }), part(place(new SphereGeometry(0.0158, 12, 8), { p: [0, -0.5, 0], s: [1, 0.5, 1] }), '#f1d071', GOLD),
    ...Array.from({ length: 9 }, (_, i) => part(place(new TorusGeometry(0.0149 - i * 0.0002, 0.0011, 4, 14), { p: [0, -0.475 + i * 0.027, 0], r: [H, 0, 0] }), '#3a2c22', { rough: 0.8 })),
    part(place(cyl(0.012, 0.016, 0.07, 12), { p: [0, 0.43, -0.012], r: [0.32, 0, 0] }), '#b98a2a', GOLD),
    part(place(head, { p: [0.004, 0.462, 0.085], r: [0.12, 0, 0] }), '#d9a834', GOLD, '#ffe9a6'),
    ...[0, 1, 2, 3, 4].map((i) => part(place(rbox(0.004, 0.004, 0.13, 0.001), { p: [0.07, 0.43 + i * 0.016, 0.09] }), '#4a3510', { rough: 0.6 })),
  ]);
  return () => ({ object: group(mesh(all, solid('plain'))) });
};

/** Stacked gold bars, the top one stamped. */
export const goldbar = (): Maker => {
  const bar = (w: number, h: number, d: number) => {
    const g = rbox(w, h, d, 0.018, 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const k = 1 - 0.17 * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * (1 - (1 - k) * 0.42)); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals();
    return g;
  };
  const tone = (i: number) => (['#f0b93a', '#e6ab2c', '#f6c64e'] as const)[i % 3];
  const spots: [number, number, number, number][] = [[-0.24, -0.28, 0, 0.02], [0.24, -0.28, 0.01, -0.03], [-0.24, -0.095, -0.01, -0.02], [0.24, -0.095, 0, 0.03], [0, 0.09, 0, H + 0.04], [0.02, 0.275, 0, 0.09]];
  const all = merge(spots.map(([x, y, z, r], i) => part(place(bar(i === 4 ? 0.62 : 0.46, 0.18, i === 4 ? 0.4 : 0.6), { p: [x, y, z], r: [0, i === 4 ? 0 : r, 0] }), tone(i), GOLD, '#ffe79a')));
  const stamp = sheet('feingold', 0.36, 0.3, [360, 300], (c, w, h) => {
    c.strokeStyle = 'rgba(92,58,8,.85)'; c.lineWidth = 9; c.beginPath(); c.roundRect(14, 14, w - 28, h - 28, 26); c.stroke();
    c.fillStyle = 'rgba(92,58,8,.9)'; label(c, 'GOLD', w / 2, h * 0.36, w * 0.74, 108); label(c, '999,9', w / 2, h * 0.7, w * 0.6, 76);
  }, { rough: 0.35 });
  const top = merge([place(stamp.geo, { p: [0.02, 0.367, 0], r: [-H, 0, 0.09] })]);
  return (accent) => ({ object: group(mesh(all, solid('goldbar', accent, '0.0')), mesh(top, stamp.mat, false)) });
};

/** Ice hockey puck with a trail of ice crystals. */
export const puck = (): Maker => {
  const side = lathe([[0.36, -0.12], [0.4, -0.095], [0.4, 0.095], [0.36, 0.12]], 36), rings: BufferGeometry[] = [];
  for (let i = 0; i < 40; i++) for (const y of [-0.055, 0, 0.055]) rings.push(part(place(new BoxGeometry(0.022, 0.03, 0.03), { p: [Math.cos((i / 40) * H * 4) * 0.398, y, Math.sin((i / 40) * H * 4) * 0.398], r: [0, -(i / 40) * H * 4, 0.7] }), '#26292e', { rough: 0.8 }));
  const body = merge([part(side, '#121417', { rough: 0.62 }), part(place(cyl(0.36, 0.36, 0.24, 36), {}), '#1a1d21', { rough: 0.55 }), ...rings]);
  const disc = sheet('puck', 0.62, 0.62, [256, 256], (c, w, h) => {
    c.strokeStyle = '#dfe9f5'; c.lineWidth = 12; c.beginPath(); c.arc(w / 2, h / 2, w * 0.44, 0, 7); c.stroke();
    c.fillStyle = '#dfe9f5'; label(c, '11', w / 2, h * 0.53, w * 0.6, 150);
  }, { rough: 0.5 });
  const faces = merge([place(disc.geo.clone(), { p: [0, 0.1215, 0], r: [-H, 0, 0] }), place(disc.geo, { p: [0, -0.1215, 0], r: [H, 0, 0] })]);
  reseed(12);
  const ice = merge(Array.from({ length: 26 }, () => { const a = rnd() * 6.283, r = 0.34 + rnd() * 0.24, s = 0.02 + rnd() * 0.05; return place(new SphereGeometry(s, 4, 2), { p: [Math.cos(a) * r, (rnd() - 0.5) * 0.4, Math.sin(a) * r], r: [rnd() * 3, rnd() * 3, 0], s: [0.5, 1.8, 0.5] }); }));
  return (accent) => {
    const o = group(mesh(body, solid('plain')), mesh(faces, disc.mat, false), mesh(ice, glow('ice', accent, { power: 0.9, base: '#cfe9ff', rough: 0.08, flat: true, pulse: '0.6 + 0.4 * sin( uT * 9.0 + vGlow.x * 20.0 )' }), false));
    o.rotation.x = 0.35;
    return { object: group(o), update: (t) => { o.rotation.y = t * 16; } };
  };
};

/** Ice hockey stick, blade at the far end pointing to +x. */
export const stick = (): Maker => {
  const all = merge([
    part(place(rbox(0.0262, 0.86, 0.021, 0.0075), { p: [0, -0.07, 0] }), '#1d232c', { rough: 0.35 }),
    part(place(rbox(0.0278, 0.25, 0.0228, 0.0085), { p: [0, -0.365, 0] }), '#f0f2f4', { rough: 0.85 }), part(place(rbox(0.034, 0.03, 0.028, 0.009), { p: [0, -0.5, 0] }), '#f0f2f4', { rough: 0.85 }),
    ...[-0.16, 0.02, 0.2].map((y) => part(place(rbox(0.0275, 0.07, 0.0223, 0.008), { p: [0, y, 0] }), '#ffffff', { rough: 0.3, accent: 1 })),
    part(extrude(poly([[-0.014, 0.33], [0.014, 0.33], [0.04, 0.39], [0.24, 0.432], [0.262, 0.462], [0.25, 0.5], [0.03, 0.482], [-0.014, 0.44]]), 0.017, 0.004), '#1d232c', { rough: 0.4 }),
    ...[0, 1, 2, 3, 4, 5].map((i) => part(place(rbox(0.02, 0.066, 0.021, 0.003), { p: [0.075 + i * 0.028, 0.44 + i * 0.0055, 0], r: [0, 0, 0.12] }), '#e8eaed', { rough: 0.9 })),
  ]);
  return (accent) => ({ object: group(mesh(all, solid('stick', accent))) });
};

/** Very long white conference table with golden trim and a chair at each end. Its length runs along x. */
export const longtable = (): Maker => {
  const oval = (L: number, D: number, n = 12): [number, number][] => { const r = D / 2, x = L / 2 - r, out: [number, number][] = []; for (let i = 0; i <= n; i++) { const a = -H + (i / n) * Math.PI; out.push([x + Math.cos(a) * r, Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = H + (i / n) * Math.PI; out.push([-x + Math.cos(a) * r, Math.sin(a) * r]); } return out; };
  const slab = (L: number, D: number, t: number, y: number) => place(extrude(poly(oval(L, D)), t, Math.min(0.006, t / 3)), { p: [0, y, 0], r: [H, 0, 0] });
  const leg = (x: number): BufferGeometry[] => [
    part(place(lathe([[0.058, 0], [0.06, 0.012], [0.034, 0.03], [0.026, 0.06], [0.044, 0.095], [0.046, 0.115], [0.026, 0.14], [0.05, 0.163]], 20), { p: [x, -0.17, 0] }), '#b0aca1', { rough: 0.3 }),
    ...[0.013, 0.105, 0.158].map((y, i) => part(place(new TorusGeometry([0.06, 0.0465, 0.05][i], 0.0032, 6, 24), { p: [x, -0.17 + y, 0], r: [H, 0, 0] }), '#e2b13c', GOLD)),
  ];
  const chair = (s: 1 | -1): BufferGeometry[] => {
    const x = s * 0.455, at = (g: BufferGeometry, p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => place(g, { p: [x + s * p[0], p[1], p[2]], r });
    return [
      part(at(rbox(0.075, 0.018, 0.08, 0.007, 2), [0, -0.082, 0]), '#9a1f2a', { rough: 0.8 }), part(at(rbox(0.012, 0.11, 0.076, 0.006, 2), [0.036, -0.022, 0], [0, 0, -s * 0.12]), '#9a1f2a', { rough: 0.8 }),
      part(at(rbox(0.01, 0.13, 0.086, 0.005), [0.043, -0.02, 0], [0, 0, -s * 0.12]), '#e2b13c', GOLD),
      ...[[-0.03, -0.034], [-0.03, 0.034], [0.03, -0.034], [0.03, 0.034]].map(([a, z]) => part(at(cyl(0.005, 0.004, 0.08, 8), [a, -0.13, z]), '#e2b13c', GOLD)),
    ];
  };
  const all = merge([
    part(slab(0.8, 0.21, 0.02, 0), '#b4b0a5', { rough: 0.16 }), part(slab(0.806, 0.216, 0.007, -0.011), '#e2b13c', GOLD), part(slab(0.74, 0.16, 0.022, -0.02), '#a5a196', { rough: 0.35 }),
    ...[-0.25, 0, 0.25].flatMap(leg), ...chair(1), ...chair(-1),
    // a single small vase in the middle, far away from everybody
    part(place(lathe([[0.009, 0], [0.016, 0.014], [0.007, 0.03], [0.01, 0.036]], 14), { p: [0, 0.01, 0] }), '#2b5fae', { rough: 0.15 }), ...[-0.006, 0.002, 0.007].map((x, i) => part(place(new SphereGeometry(0.008, 8, 6), { p: [x, 0.055 + i * 0.004, x] }), '#f2f2f2', { rough: 0.7 })),
  ]);
  return () => ({ object: group(mesh(all, solid('plain'))) });
};

/** Concert grand piano, lid open. */
export const piano = (): Maker => {
  const outline: [number, number][] = [[-0.44, -0.3], [0.44, -0.3], [0.44, 0.02], [0.4, 0.13], [0.26, 0.2], [0.13, 0.29], [0.05, 0.42], [-0.08, 0.5], [-0.26, 0.5], [-0.39, 0.43], [-0.44, 0.32]];
  const shell = (t: number, y: number, k = 1) => place(extrude(poly(outline.map(([x, z]): [number, number] => [x * k, (z - 0.05) * k + 0.05])), t, 0.008, { crease: 0.9 }), { p: [0, y, 0], r: [H, 0, 0] });
  const flipZ = (g: BufferGeometry) => place(g, { r: [0, Math.PI, 0] });
  const lid = place(place(extrude(poly(outline.map(([x, z]): [number, number] => [x + 0.44, z])), 0.018, 0.005, { crease: 0.9 }), { r: [H, 0, 0] }), { r: [0, 0, 0.62], p: [-0.44, 0.115, 0] });
  const parts = [
    part(flipZ(shell(0.19, 0)), '#0b0b0d', LACQUER), part(flipZ(shell(0.006, 0.0985, 0.94)), '#c8963a', { metal: 1, rough: 0.35 }), part(flipZ(lid), '#0d0d10', LACQUER),
    part(place(cyl(0.006, 0.006, 0.36, 8), { p: [-0.2, 0.26, -0.02], r: [0, 0, 0.35] }), '#0b0b0d', LACQUER),
    part(place(rbox(0.92, 0.055, 0.17, 0.01), { p: [0, -0.06, 0.335] }), '#0b0b0d', LACQUER), part(place(rbox(0.05, 0.085, 0.17, 0.012), { p: [0.44, -0.012, 0.335] }), '#0b0b0d', LACQUER), part(place(rbox(0.05, 0.085, 0.17, 0.012), { p: [-0.44, -0.012, 0.335] }), '#0b0b0d', LACQUER),
    part(place(rbox(0.5, 0.17, 0.012, 0.004), { p: [0, 0.185, 0.15], r: [-0.3, 0, 0] }), '#0b0b0d', LACQUER),
    ...[[-0.36, 0.24], [0.36, 0.24], [0.06, -0.34]].flatMap(([x, z]) => [part(place(cyl(0.036, 0.022, 0.3, 12), { p: [x, -0.24, z] }), '#0b0b0d', LACQUER), part(place(cyl(0.02, 0.02, 0.03, 12), { p: [x, -0.405, z], r: [0, 0, H] }), '#d9a834', GOLD)]),
    part(place(rbox(0.09, 0.2, 0.03, 0.008), { p: [0, -0.2, 0.2] }), '#0b0b0d', LACQUER), ...[-0.03, 0, 0.03].map((x) => part(place(rbox(0.016, 0.008, 0.07, 0.004), { p: [x, -0.3, 0.235] }), '#d9a834', GOLD)),
  ];
  for (let i = 0; i < 28; i++) {
    const w = 0.82 / 28, x = -0.41 + (i + 0.5) * w;
    parts.push(part(place(rbox(w * 0.93, 0.02, 0.14, 0.002), { p: [x, -0.026, 0.348] }), '#f6f3ea', { rough: 0.25 }));
    if (![2, 6].includes(i % 7) && i < 27) parts.push(part(place(rbox(w * 0.55, 0.022, 0.088, 0.003), { p: [x + w / 2, -0.012, 0.322] }), '#0a0a0c', { rough: 0.2 }));
  }
  const all = merge(parts);
  return () => ({ object: group(mesh(all, solid('plain'))) });
};

/** Theatre spotlight with barn doors and a bright lens; it looks along +z. */
export const spotlight = (): Maker => {
  const turn = (g: BufferGeometry) => place(g, { r: [H, 0, 0] });
  const doors = [0, 1, 2, 3].map((i) => part(place(place(rbox(0.36, 0.17, 0.012, 0.004), { p: [0, 0.295, 0.365], r: [0.85, 0, 0] }), { r: [0, 0, i * H] }), '#1a1c21', { metal: 0.6, rough: 0.45 }));
  const body = merge([
    part(turn(lathe([[0, -0.42], [0.12, -0.42], [0.17, -0.37], [0.2, -0.3], [0.21, 0.1], [0.255, 0.2], [0.262, 0.3], [0.235, 0.3], [0.225, 0.24]], 30)), '#23262c', { metal: 0.6, rough: 0.42 }),
    ...[-0.27, -0.2, -0.13, -0.06].map((z) => part(place(new TorusGeometry(0.21, 0.012, 6, 30), { p: [0, 0, z] }), '#343942', { metal: 0.7, rough: 0.4 })),
    part(place(new TorusGeometry(0.25, 0.013, 6, 34), { p: [0, 0, 0.3] }), '#aeb6c1', STEEL), ...doors,
    // yoke and clamp
    part(tube([[-0.27, 0, 0], [-0.3, 0.16, 0], [-0.2, 0.37, 0], [0, 0.42, 0], [0.2, 0.37, 0], [0.3, 0.16, 0], [0.27, 0, 0]], 0.018, { seg: 30, radial: 8 }), '#2a2e35', { metal: 0.7, rough: 0.4 }),
    ...[-1, 1].map((s) => part(place(cyl(0.045, 0.045, 0.05, 14), { p: [s * 0.255, 0, 0], r: [0, 0, H] }), '#c9d0da', CHROME)), part(place(rbox(0.09, 0.1, 0.07, 0.012), { p: [0, 0.465, 0] }), '#c9d0da', STEEL),
    ...Array.from({ length: 6 }, (_, i) => part(place(place(rbox(0.012, 0.06, 0.16, 0.004), { p: [0, -0.222, 0] }), { r: [0, 0, (i - 2.5) * 0.22] }), '#15171b', { rough: 0.6 })),
  ]);
  const lens = merge([place(new SphereGeometry(0.235, 28, 12, 0, Math.PI * 2, 0, 0.95), { r: [H, 0, 0], p: [0, 0, 0.13] })]);
  return () => ({ object: group(mesh(body, solid('plain')), mesh(lens, glow('stage', new Color('#ffe9b8'), { power: 3.2, base: '#fff6dc', rough: 0.08, pulse: '0.85 + 0.15 * sin( uT * 13.0 )' }), false)) });
};
