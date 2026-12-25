/** Props that can be held in the hand. They extend along +y, the grip offset is listed in HELD. */
import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, LatheGeometry, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import {
  cached, drawn, embossed, extrude, glass, glow, group, label, lump, type Maker, matte, merge, mesh, metal, paint, part, place, poly, rbox, reseed, rnd, sheet, solid, surface, tint, tube, type Vec3,
} from './kit';

const TAU = Math.PI * 2, H = Math.PI / 2;
const lathe = (pts: [number, number][], seg = 24) => new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), seg);
/** Turned part whose steps stay crisp: every section gets its own normals. */
const turned = (pts: [number, number][], seg: number) => pts.slice(1).map((b, i) => lathe([pts[i], b], seg));
const STEEL = { metal: 1, rough: 0.3 }, POLISHED = { metal: 1, rough: 0.16 };

/** Oversized steel sledge hammer with a raised upward arrow on both cheeks. */
export const hammer = (): Maker => {
  const y = 0.297;
  const barrel = (dir: number) => {
    const p: [number, number][] = [[0.17, 0.12], [0.17, 0.165], [0.188, 0.185], [0.188, 0.215], [0.17, 0.235], [0.17, 0.265], [0.212, 0.3], [0.212, 0.365], [0.18, 0.392], [0, 0.392]];
    return turned(p, 8).map((g, i) => {
      const f = place(g, { r: [0, Math.PI / 8, 0] }).toNonIndexed(); f.computeVertexNormals();
      return part(place(f, { r: [0, 0, dir * -H], p: [0, y, 0] }), i === 8 ? '#eef2f8' : i > 4 ? '#b9c2ce' : i === 2 ? '#e8b64a' : '#78818f', i === 8 ? POLISHED : STEEL);
    });
  };
  const arrow = poly([[0, 0.135], [-0.115, 0.012], [-0.05, 0.012], [-0.05, -0.13], [0.05, -0.13], [0.05, 0.012], [0.115, 0.012]]);
  const all = merge([
    ...barrel(1), ...barrel(-1),
    part(place(rbox(0.29, 0.385, 0.37, 0.04), { p: [0, y, 0] }), '#4d5562', { metal: 1, rough: 0.38 }, '#6d7685'),
    ...[1, -1].flatMap((z) => [
      part(place(extrude(arrow, 0.04, 0.01), { p: [0, y - 0.003, z * 0.193] }), '#ffffff', { rough: 0.3, glow: 1.9, accent: 1 }),
      ...[[-0.112, 0.16], [0.112, 0.16], [-0.112, -0.16], [0.112, -0.16]].map(([rx, ry]) => part(place(new CylinderGeometry(0.014, 0.017, 0.02, 6), { p: [rx, y + ry, z * 0.188], r: [H, 0, 0] }), '#d6dde7', STEEL)),
    ]),
    // stout below the head, as thick as a fist can close around where the hands are
    part(lathe([[0.0145, -0.51], [0.0145, -0.31], [0.017, -0.24], [0.024, -0.1], [0.031, 0.05], [0.033, 0.12]], 12), '#3a2415', { rough: 0.55 }, '#6b4526'),
    ...[[0.085, 0.05, 0.05], [-0.13, 0.031, 0.022], [-0.268, 0.0215, 0.014], [-0.514, 0.022, 0.014]].map(([py, r, h]) => part(place(new CylinderGeometry(r, r, h, 12), { p: [0, py, 0] }), '#cfd6e0', STEEL)),
    part(place(new SphereGeometry(0.0255, 12, 8), { p: [0, -0.531, 0], s: [1, 0.72, 1] }), '#cfd6e0', STEEL),
    // leather wrap, wound like a ribbon
    ...Array.from({ length: 17 }, (_, i) => part(place(new CylinderGeometry(0.0158, 0.0168, 0.0142, 12), { p: [0, -0.5 + i * 0.0138, 0], r: [0.1, 0, 0] }), i % 2 ? '#1c1410' : '#2e2017', { rough: 0.72 })),
  ]);
  return (accent) => ({ object: group(mesh(all, solid('hammer', accent, '0.85 + 0.15 * sin( uT * 6.0 )'))) });
};

/** Traditional twisted pretzel: thick belly at the bottom, thin arms crossing twice. */
export const pretzel = (): Maker => {
  const left: Vec3[] = [
    [-0.235, -0.3, 0.1], [-0.17, -0.2, 0.085], [-0.055, -0.075, 0.055], [0.05, 0.03, -0.01], [-0.045, 0.15, -0.055], [-0.17, 0.3, -0.03], [-0.32, 0.365, 0], [-0.455, 0.25, 0], [-0.48, 0.03, 0], [-0.4, -0.19, 0], [-0.23, -0.345, 0],
  ];
  // the right half is the mirror image, only the crossing passes on the other side
  const right: Vec3[] = left.slice().reverse().map(([x, y, z]) => [-x, y, z]);
  right[5] = [0.17, 0.3, 0.03]; right[6] = [0.045, 0.15, 0.055]; right[7] = [-0.05, 0.03, 0]; right[8] = [0.055, -0.075, -0.045]; right[9] = [0.17, -0.2, 0.05];
  const belly = (s: number) => Math.exp(-(((s - 0.5) / 0.15) ** 2));
  const crust = new Color('#7a3408'), dark = new Color('#3d1604'), crumb = new Color('#f3d7a0');
  const body = merge([paint(
    tube([...left, [0, -0.4, 0], ...right], (s) => 0.036 + 0.028 * Math.min(1, Math.min(s, 1 - s) * 5) + 0.027 * belly(s), { seg: 92, radial: 10 }),
    (p, c, u) => {
      c.copy(crust).lerp(dark, Math.min(1, Math.max(0, -p.z * 5 + 0.15)));
      // the belly bursts open while baking
      c.lerp(crumb, Math.min(1, belly(u) * Math.max(0, 1 - Math.abs(p.y + 0.405) / 0.034) * (p.z > 0.038 ? 1.8 : 0)));
    },
  )]);
  reseed(9);
  const pos = body.getAttribute('position'), nor = body.getAttribute('normal'), grains: BufferGeometry[] = [];
  while (grains.length < 50) {
    const i = Math.floor(rnd() * pos.count);
    if (nor.getZ(i) < 0.1 && rnd() < 0.7) continue;
    const s = 0.8 + rnd() * 0.7;
    grains.push(tint(place(new BoxGeometry(0.019 * s, 0.014 * s, 0.015 * s), { p: [pos.getX(i) + nor.getX(i) * 0.004, pos.getY(i) + nor.getY(i) * 0.004, pos.getZ(i) + nor.getZ(i) * 0.004], r: [rnd() * 3, rnd() * 3, rnd() * 3] }), '#ffffff'));
  }
  const salt = merge(grains);
  const glaze = () => cached('pretzel', () => new MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.42, clearcoat: 0.85, clearcoatRoughness: 0.22,
    bumpMap: drawn('crust', 256, 256, (c, w, h) => {
      reseed(3); c.fillStyle = '#888'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { const v = rnd() * 255; c.fillStyle = `rgba(${v},${v},${v},0.12)`; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 9, 1 + rnd() * 3, rnd() * 3, 0, 7); c.fill(); }
    }, { srgb: false, repeat: [9, 1] }), bumpScale: 1.6,
  }));
  return () => ({ object: group(mesh(body, glaze()), mesh(salt, matte(0.5))) });
};

/** One-litre beer glass with dimples, amber beer, foam and drips. */
export const mug = (): Maker => {
  const R = 0.29, x = -0.1;
  const dimples = () => embossed('dimples', 512, 256, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) for (const o of [0, w]) {
      const cx = (i + (r % 2) * 0.5) * (w / 9) - o, cy = h * (0.17 + r * 0.22), g = c.createRadialGradient(cx, cy, 0, cx, cy, 30);
      g.addColorStop(0, '#000'); g.addColorStop(0.75, '#666'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(cx - 30, cy - 30, 60, 60);
    }
  }, 3.2);
  const wall = place(lathe([[0.2, -0.5], [0.285, -0.5], [0.3, -0.47], [0.3, -0.43], [R, -0.4], [R, 0.24], [0.302, 0.27], [0.302, 0.31], [0.27, 0.3]], 30), { p: [x, 0, 0] });
  const handle = tube([[x + 0.27, 0.2, 0], [x + 0.4, 0.23, 0], [x + 0.545, 0.13, 0], [x + 0.56, -0.05, 0], [x + 0.5, -0.22, 0], [x + 0.38, -0.3, 0], [x + 0.27, -0.29, 0]], (s) => 0.038 + 0.012 * Math.sin(s * Math.PI), { seg: 18, radial: 8 });
  const shell = merge([tint(wall, '#5d7483'), handle]);
  const beer = merge([paint(place(lathe([[0, -0.42], [0.255, -0.42], [0.262, -0.4], [0.262, 0.2], [0, 0.2]], 24), { p: [x, 0, 0] }), (p, c) => { const k = (p.y + 0.42) / 0.62; c.setRGB(0.8 + 0.14 * k, 0.31 + 0.2 * k, 0.012 + 0.035 * k); })]);
  const bubbles = () => drawn('bubbles', 512, 512, (c, w, h) => { reseed(17); c.fillStyle = '#e9e9e9'; c.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const r = 1 + rnd() * 3.2; c.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.65})`; c.beginPath(); c.arc(rnd() * w, h - rnd() ** 1.4 * h, r, 0, 7); c.fill(); } }, { repeat: [2, 1] });
  reseed(21);
  const blob = (px: number, py: number, pz: number, r: number) => tint(place(lump(r), { p: [x + px, py, pz], s: [1.1, 0.85, 1.1] }), '#fff3da');
  const foam = merge([
    tint(place(lathe([[0.265, 0.19], [0.275, 0.25], [0.29, 0.33], [0.27, 0.4], [0.2, 0.455], [0.1, 0.48], [0, 0.485]], 20), { p: [x, 0, 0] }), '#fbe6bd', '#fffaf0'),
    ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + 0.2; return blob(Math.cos(a) * 0.255, 0.35 + rnd() * 0.035, Math.sin(a) * 0.255, 0.058 + rnd() * 0.022); }),
    ...Array.from({ length: 4 }, (_, i) => { const a = (i / 4) * TAU; return blob(Math.cos(a) * 0.1, 0.44 + rnd() * 0.015, Math.sin(a) * 0.1, 0.075 + rnd() * 0.02); }),
    // foam running down the glass
    ...[0.75, 1.35, 2.1].flatMap((a, i) => { const l = [0.2, 0.1, 0.15][i], c = Math.cos(a) * 0.3, s = Math.sin(a) * 0.3; return [
      tint(place(new SphereGeometry(0.03, 8, 5), { p: [x + c, 0.31 - l, s], s: [1, 1.3, 0.8] }), '#fff3da'),
      tint(place(new CylinderGeometry(0.036, 0.022, l, 7, 1, true), { p: [x + c, 0.33 - l / 2, s] }), '#fff3da')]; }),
  ]);
  return () => {
    const thick = cached('muglass', () => { const m = glass('#b4cfe0', 0.25).clone(); m.normalMap = dimples(); m.normalScale.set(1.1, 1.1); return m; });
    const amber = cached('beer', () => new MeshPhysicalMaterial({ vertexColors: true, map: bubbles(), roughness: 0.35, emissive: '#ff8c00', emissiveMap: bubbles(), emissiveIntensity: 0.16 }));
    const o = group(mesh(beer, amber), mesh(foam, matte(0.75)), mesh(shell, thick, false));
    o.children[2].renderOrder = 2;
    return { object: o };
  };
};

/** Salt shaker with a perforated steel cap. */
export const salt = (): Maker => {
  const oct = (pts: [number, number][]) => place(lathe(pts, 8), { r: [0, Math.PI / 8, 0] });
  const body = merge([oct([[0, -0.5], [0.24, -0.5], [0.262, -0.48], [0.262, -0.45], [0.205, 0.17], [0.19, 0.2], [0, 0.2]])]);
  const holes: [number, number][] = [[0, 0], ...Array.from({ length: 6 }, (_, i): [number, number] => [Math.cos((i / 6) * TAU) * 0.078, Math.sin((i / 6) * TAU) * 0.078])];
  const inside = merge([
    part(oct([[0, -0.46], [0.226, -0.46], [0.196, -0.02], [0.13, 0.045], [0, 0.02]]), '#a9aeb8', { rough: 0.95 }),
    part(lathe([[0.225, 0.16], [0.235, 0.17], [0.235, 0.29], [0.222, 0.305], [0.215, 0.36], [0.185, 0.43], [0.13, 0.478], [0.06, 0.498], [0, 0.5]], 28), '#dfe5ee', POLISHED),
    ...Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU; return part(place(new BoxGeometry(0.018, 0.1, 0.014), { p: [Math.cos(a) * 0.237, 0.23, Math.sin(a) * 0.237], r: [0, -a + H, 0] }), '#b9c2cf', STEEL); }),
    ...holes.map(([hx, hz]) => part(place(new CylinderGeometry(0.018, 0.018, 0.02, 10), { p: [hx, 0.499 - Math.hypot(hx, hz) * 0.19, hz], r: [hz * 2.4, 0, -hx * 2.4] }), '#07080a', { rough: 0.9 })),
  ]);
  const word = sheet('salz', 0.31, 0.36, [512, 595], (c, w, h) => {
    c.fillStyle = '#b81220'; c.beginPath(); c.roundRect(10, 10, w - 20, h - 20, 46); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 12; c.beginPath(); c.roundRect(32, 32, w - 64, h - 64, 32); c.stroke();
    c.fillStyle = '#fff'; label(c, 'SALZ', w / 2, h * 0.44, w - 110, 230);
    label(c, 'NUR EINE PRISE', w / 2, h * 0.76, w - 130, 64);
  }, { rough: 0.45 });
  const tilt = 0.085, labels = merge([place(word.geo.clone(), { p: [0, -0.18, 0.222], r: [-tilt, 0, 0] }), place(word.geo, { p: [0, -0.18, -0.222], r: [tilt, Math.PI, 0] })]);
  return () => {
    const o = group(mesh(inside, solid('plain')), mesh(labels, word.mat), mesh(body, glass('#eaf4ff', 0.24), false));
    o.children[2].renderOrder = 2; o.children[1].renderOrder = 3;
    return { object: o };
  };
};

/** Broadcast microphone with a glowing ring and a generic TV cube. */
export const mic = (): Maker => {
  const y = 0.305, body = merge([
    part(lathe([[0, -0.5], [0.06, -0.5], [0.07, -0.485], [0.068, -0.455]], 16), '#8d97a6', STEEL),
    part(lathe([[0.068, -0.455], [0.072, -0.2], [0.086, 0.02], [0.112, 0.1], [0.125, 0.135]], 20), '#15171c', { rough: 0.34 }, '#2a2e37'),
    part(place(rbox(0.036, 0.075, 0.02, 0.008), { p: [0, -0.26, 0.074] }), '#c0c7d2', STEEL),
    part(lathe([[0.125, 0.128], [0.136, 0.13], [0.136, 0.152], [0.125, 0.154]], 24), '#ffffff', { glow: 2.6, accent: 1 }),
    part(lathe([[0.124, 0.152], [0.142, 0.16], [0.142, 0.186], [0.12, 0.196]], 24), '#d9e0ea', POLISHED),
    part(place(new TorusGeometry(0.197, 0.016, 6, 30), { p: [0, y, 0], r: [H, 0, 0] }), '#e6ecf4', POLISHED),
    part(place(rbox(0.265, 0.2, 0.265, 0.03, 2), { p: [0, -0.02, 0] }), '#ffffff', { rough: 0.28, accent: 1 }),
  ]);
  const head = merge([tint(place(new SphereGeometry(0.195, 26, 16), { p: [0, y, 0] }), '#aab3c0')]);
  const flag = sheet('talk', 0.22, 0.12, [330, 180], (c, w, h) => { c.fillStyle = '#0c0e12'; label(c, 'TALK', w / 2, h / 2 + 8, w * 0.96, 170); });
  const flags = merge([0, 1, 2, 3].map((i) => place(place(flag.geo.clone(), { p: [0, -0.02, 0.1335] }), { r: [0, i * H, 0] })));
  flag.geo.dispose();
  const mesh2 = () => embossed('grille', 256, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 9; for (let i = -16; i < 32; i++) { c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + w, h); c.moveTo(i * 16, h); c.lineTo(i * 16 + w, 0); c.stroke(); } }, 2.4, [6, 3]);
  return (accent) => ({
    object: group(
      mesh(body, solid('mic', accent, '0.85 + 0.15 * sin( uT * 8.0 )')),
      mesh(head, cached('grille', () => { const m = metal(0.34).clone(); m.normalMap = mesh2(); m.normalScale.set(1.8, 1.8); m.bumpMap = null; return m; })),
      mesh(flags, flag.mat, false),
    ),
  });
};

/** Large medical syringe with a glowing filling. */
export const syringe = (): Maker => {
  const R = 0.15, marks = Array.from({ length: 8 }, (_, i) => [1, -1].map((side) => part(place(new TorusGeometry(R + 0.001, 0.0035, 4, 9, i % 2 ? 0.6 : 1.05), { p: [0, -0.125 + i * 0.041, 0], r: [H, 0, (side > 0 ? 0 : Math.PI) + 0.35] }), '#0b1016', { rough: 0.6 }))).flat();
  const hard = merge([
    part(place(new CylinderGeometry(0.007, 0.0135, 0.2, 8), { p: [0, 0.4, 0] }), '#eef3fa', POLISHED),
    part(place(new CylinderGeometry(0.03, 0.075, 0.06, 16), { p: [0, 0.277, 0] }), '#c3ccd8', STEEL),
    part(place(new CylinderGeometry(R + 0.014, R + 0.014, 0.036, 26), { p: [0, 0.232, 0] }), '#d4dbe6', STEEL),
    part(place(new CylinderGeometry(R + 0.014, R + 0.014, 0.028, 26), { p: [0, -0.215, 0] }), '#d4dbe6', STEEL),
    part(place(new CylinderGeometry(0.036, 0.036, 0.24, 12), { p: [0, -0.34, 0] }), '#b4becb', STEEL),
    part(place(rbox(0.52, 0.036, 0.15, 0.016, 2), { p: [0, -0.244, 0] }), '#eef2f7', { rough: 0.35 }),
    part(place(new CylinderGeometry(0.13, 0.138, 0.04, 26), { p: [0, -0.48, 0] }), '#eef2f7', { rough: 0.35 }),
    part(place(new CylinderGeometry(R - 0.018, R - 0.018, 0.05, 22), { p: [0, -0.165, 0] }), '#15181d', { rough: 0.6 }),
    ...marks,
  ]);
  const fluid = merge([paint(place(new CylinderGeometry(R - 0.02, R - 0.02, 0.35, 24), { p: [0, 0.036, 0] }), (p, c) => c.setScalar(0.65 + (p.y + 0.14) * 1.3))]);
  const barrel = merge([place(new CylinderGeometry(R, R, 0.42, 28, 1, true), { p: [0, 0.006, 0] })]);
  return (accent) => {
    const o = group(
      mesh(hard, solid('plain')),
      mesh(fluid, glow('fluid', accent, { power: 1.1, core: 0.75, base: accent, rough: 0.1, pulse: '0.8 + 0.5 * pow( max( 0.0, 0.5 + 0.5 * sin( vGlow.y * 44.0 - uT * 5.0 + sin( vGlow.x * 30.0 + uT * 2.0 ) * 2.0 ) ), 6.0 )' }), false),
      mesh(barrel, glass('#e6f3ff', 0.2), false),
    );
    o.children[2].renderOrder = 2;
    return { object: o };
  };
};

/** Heavy shield, steel rim, enamel lozenges in the accent colour. */
export const shield = (): Maker => {
  // half width from the top edge (0) to the tip (1)
  const half = (v: number) => 0.41 * (v < 0.42 ? 1 - 0.035 * (v / 0.42) : 0.965 * Math.sqrt(Math.max(0, 1 - ((v - 0.42) / 0.58) ** 2.15)));
  const point = (u: number, v: number, o: Vector3, off = 0) => { const x = u * half(v); o.set(x, 0.47 - v * 0.96 + 0.03 * (1 - v) * (1 - Math.abs(u) ** 1.6), 0.14 - 0.62 * x * x - 0.1 * (v - 0.35) ** 2 + off); };
  const face = surface(14, 15, (u, v, o) => point(1 - u * 2, Math.min(v, 0.9995), o)), uv = face.getAttribute('uv'), p = face.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) + 0.5);
  const front = merge([face]);
  const outline: Vec3[] = [], q = new Vector3();
  const add = (u: number, v: number) => { point(u, v, q, -0.012); outline.push([q.x, q.y, q.z]); };
  for (let i = 0; i <= 12; i++) add(-1, i / 12 * 0.97);
  add(0, 0.9999);
  for (let i = 12; i >= 0; i--) add(1, i / 12 * 0.97);
  for (let i = 1; i < 6; i++) add(1 - i / 3, 0);
  const rivets = [0.06, 0.2, 0.34, 0.48, 0.62, 0.76].flatMap((v) => [1, -1].map((side) => { point(side * 0.89, v, q, 0.001); return part(place(new SphereGeometry(0.018, 7, 3, 0, TAU, 0, H), { r: [H, 0, 0], p: [q.x, q.y, q.z] }), '#f4f7fb', POLISHED); }));
  const steel = merge([
    part(tube(outline, 0.028, { seg: 60, radial: 6, closed: true }), '#c5ced9', { metal: 1, rough: 0.26 }),
    part(surface(10, 10, (u, v, o) => point(u * 2 - 1, Math.min(v, 0.9995), o, -0.03)), '#4a5260', STEEL), ...rivets,
    part(place(new SphereGeometry(0.09, 18, 7, 0, TAU, 0, H), { r: [H, 0, 0], s: [1, 0.75, 1], p: [0, 0.1, 0.128] }), '#e3e9f1', POLISHED),
    part(place(new TorusGeometry(0.094, 0.015, 6, 22), { p: [0, 0.1, 0.133] }), '#8a94a3', STEEL),
    // grip on the back
    part(tube([[-0.12, 0.05, 0.07], [-0.1, 0.05, -0.02], [0.1, 0.05, -0.02], [0.12, 0.05, 0.07]], 0.018, { seg: 10, radial: 6 }), '#2a2f38', { rough: 0.6 }),
  ]);
  // separate lozenge studs on dark steel: an invented pattern, deliberately unlike any coat of arms
  const studs = (c: CanvasRenderingContext2D, fill: string, size = 0.31) => {
    c.fillStyle = fill;
    const a = 64, b = 86;
    for (let row = -1; row < 13; row++) for (let i = -1; i < 9; i++) { const x = i * a + (row % 2 ? a / 2 : 0), y = row * b * 0.5 + 6; c.beginPath(); c.moveTo(x, y - b * size); c.lineTo(x + a * size, y); c.lineTo(x, y + b * size); c.lineTo(x - a * size, y); c.closePath(); c.fill(); }
  };
  return (accent) => ({
    object: group(mesh(front, cached(`shield${accent.getHexString()}`, () => new MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.42, metalness: 0.75, clearcoat: 0.8, clearcoatRoughness: 0.16, emissive: accent, emissiveIntensity: 0.55,
      emissiveMap: drawn('studs', 512, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); studs(c, '#fff'); }),
      normalMap: embossed('studsN', 512, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (const [k, v] of ['#404040', '#808080', '#c0c0c0', '#ffffff'].entries()) studs(c, v, 0.325 - k * 0.018); }, 2.4),
      map: drawn(`plate${accent.getHexString()}`, 512, 512, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8b95a4'); g.addColorStop(1, '#3d4552'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        reseed(14); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.07})`; c.fillRect(rnd() * w, 0, 1 + rnd() * 2, h); }
        studs(c, `#${accent.getHexString()}`);
      }),
    }))), mesh(steel, solid('plain'))),
  });
};

/** Wind turbine: rotor turns in front of the nacelle, the tower doubles as a handle. */
export const turbine = (): Maker => {
  const L = 0.42, blade = () => paint(surface(8, 11, (u, v, o) => {
    const r = 0.035 + v * (L - 0.035), a = u * TAU, chord = v < 0.16 ? 0.024 + (v / 0.16) * 0.04 : 0.064 * (1 - ((v - 0.16) / 0.84) ** 1.3 * 0.8), thick = 0.02 * (1 - v * 0.75), tw = 0.65 * (1 - v) + 0.06;
    const cx = Math.cos(a) * chord - chord * 0.35, cz = Math.sin(a) * thick * (1 - 0.35 * Math.cos(a));
    o.set(cx * Math.cos(tw) - cz * Math.sin(tw), v >= 1 ? L : r, cx * Math.sin(tw) + cz * Math.cos(tw));
  }), (p, c) => { const s = p.y / L; c.set(s > 0.9 || (s > 0.66 && s < 0.78) ? '#d3222a' : '#eef1f5'); });
  const rotor = merge([...[0, 1, 2].map((i) => place(blade(), { r: [0, 0, (i / 3) * TAU] })), tint(place(lathe([[0, 0.062], [0.026, 0.05], [0.045, 0.02], [0.05, -0.02], [0, -0.03]], 16), { r: [H, 0, 0] }), '#e9edf3')]);
  const y = 0.08, mast = merge([
    tint(place(lathe([[0, -0.58], [0.036, -0.58], [0.036, -0.562], [0.0205, -0.55], [0.0185, -0.38], [0.0145, 0], [0, 0]], 14), { p: [0, y, -0.1] }), '#d5dbe4', '#f2f4f8'),
    tint(place(rbox(0.1, 0.1, 0.26, 0.03, 2), { p: [0, y + 0.01, -0.13] }), '#e6eaf0'),
    tint(place(rbox(0.012, 0.045, 0.03, 0.004), { p: [0, y + 0.078, -0.2] }), '#c93038'),
    // grip tape near the foot, no thicker than a fist can hold
    ...[-0.525, -0.48, -0.435].map((h) => tint(place(new CylinderGeometry(0.0192, 0.0196, 0.036, 14), { p: [0, y + h, -0.1] }), '#23272e')),
  ]);
  return () => {
    const r = mesh(rotor, matte(0.3, 0.6));
    r.position.set(0, y + 0.01, 0.035);
    return { object: group(mesh(mast, matte(0.3, 0.6)), r), update: (t) => { r.rotation.z = -t * 7; } };
  };
};
