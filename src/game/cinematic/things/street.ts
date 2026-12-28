import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, type Mesh, Object3D, Path, PlaneGeometry, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { Builder } from '@/game/arenas/kit';
import { beams, merged, plate } from '@/game/arenas/kitCity';
import { arcBox, horn, slab } from '@/game/arenas/kitInterior';
import { lathe } from './hall';
import { all, old, print, scrawl, set, type ThingMaker, type Workshop } from './workshop';

const H = Math.PI / 2, RAD = Math.PI / 180;

/** Folded beer bench, lying along x: a plank and its two iron legs flat below it. */
const folded = (): [BufferGeometry, BufferGeometry] => [
  merged([slab(2.2, 0.25, 0.022, 0.012, 0.003, 1).rotateX(-H).translate(0, 0.036, 0)]),
  merged([-0.62, 0.62].flatMap((x) => [new BoxGeometry(0.62, 0.014, 0.02).translate(x * 0.86, 0.02, 0.085), new BoxGeometry(0.62, 0.014, 0.02).translate(x * 0.86, 0.02, -0.085), new BoxGeometry(0.02, 0.014, 0.19).translate(x * 1.36, 0.02, 0)])),
];
/** The same set up. */
function bench(b: Builder, w: Workshop, p: { x?: number; z?: number; y?: number; ry?: number } = {}) {
  const o = new Object3D(); o.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); o.rotation.y = p.ry ?? 0; o.updateMatrix();
  const put = (m: 'pine' | 'green', g: BufferGeometry) => b.add(w.paint(m), g.applyMatrix4(o.matrix));
  put('pine', slab(2.2, 0.25, 0.022, 0.012, 0.003, 1).rotateX(-H).translate(0, 0.455, 0));
  for (const x of [-0.78, 0.78]) { for (const z of [-0.09, 0.09]) put('green', new BoxGeometry(0.026, 0.45, 0.016).translate(x, 0.225, z)); put('green', new BoxGeometry(0.026, 0.016, 0.3).translate(x, 0.01, 0)); put('green', new BoxGeometry(0.026, 0.016, 0.18).translate(x, 0.24, 0)); put('green', new BoxGeometry(0.5, 0.012, 0.012).rotateZ(x > 0 ? 0.75 : -0.75).translate(x * 0.72, 0.3, 0)); }
}
/** Rows of them, ready for whoever has ordered them. */
export const beerBenches: ThingMaker = (w) => ({ object: w.build((b) => { for (let r = 0; r < 4; r++) for (const s of [-1, 1]) bench(b, w, { x: s * 1.32, z: -r * 0.86, ry: Math.sin(r * 5 + s) * 0.03 }); }) });
/** One of the four hundred, tilted so that one can see what has happened to it. */
export const scratchedBench: ThingMaker = (w) => {
  const g = w.build((b) => bench(b, w)), mark = w.sheet(0.6, 0.2, 1024, (c, a, h) => {
    c.clearRect(0, 0, a, h); c.translate(a / 2, h / 2); c.lineJoin = 'miter';
    // two passes of something hard: dark at the bottom, splinters at the edge
    for (const [lw, col, o] of [[h * 0.085, 'rgba(66,36,14,.92)', 0], [h * 0.03, 'rgba(250,222,170,.95)', h * 0.022], [h * 0.018, 'rgba(40,20,8,.9)', -h * 0.014]] as const) { c.strokeStyle = col; c.lineWidth = lw * 1.35; c.beginPath(); c.moveTo(0, -h * 0.4 + o); c.lineTo(a * 0.18, o); c.lineTo(0, h * 0.4 + o); c.lineTo(-a * 0.18, o); c.closePath(); c.stroke(); }
    c.lineWidth = h * 0.012; for (let i = 0; i < 46; i++) { const k = i / 46, s = Math.floor(k * 4), u = k * 4 - s, P = [[0, -0.4], [0.18, 0], [0, 0.4], [-0.18, 0], [0, -0.4]], x = (P[s][0] + (P[s + 1][0] - P[s][0]) * u) * a, y = (P[s][1] + (P[s + 1][1] - P[s][1]) * u) * h, r = Math.sin(i * 91.7) * h * 0.09; c.strokeStyle = i % 2 ? 'rgba(244,214,160,.9)' : 'rgba(60,32,12,.75)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + r, y + Math.cos(i * 47.3) * h * 0.06); c.stroke(); }
  }, { transparent: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  g.add(set(mark, 0, 0.483, 0, -H)); (mark as Mesh).castShadow = false;
  return { object: g };
};

/** A lorry from the south: cab on the right, white and blue lozenges on its tarpaulin. `set(1)` rolls the side facing us up. */
export const lorry: ThingMaker = (w) => {
  const L = 6.4, HH = 2.5, Y = 1.08, D = 2.4, cloth = w.picture(1024, 512, (c, a, h) => {
    c.fillStyle = '#eef0f1'; c.fillRect(0, 0, a, h); c.fillStyle = '#2d74bd';
    // lozenges, every second one blue, leaning a little to the right
    const dx = a / 9, dy = h / 2.4, at = (u: number, v: number): [number, number] => { const y = ((u - v) / 2) * dy; return [((u + v) / 2) * dx + y * 0.22 - dx, y]; };
    for (let u = -4; u < 24; u++) for (let v = -8; v < 24; v++) if ((u + v) % 2 === 0) { c.beginPath(); c.moveTo(...at(u, v)); c.lineTo(...at(u + 1, v)); c.lineTo(...at(u + 1, v + 1)); c.lineTo(...at(u, v + 1)); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(20,30,40,.18)'; for (let i = 0; i < 14; i++) c.fillRect((i / 14) * a, 0, 3, h); c.fillStyle = '#23272d'; c.fillRect(0, h - 14, a, 14); c.fillRect(0, 0, a, 8);
  });
  const tarp = w.d.add(w.paint('white').clone()); tarp.map = cloth; tarp.color.set('#ffffff'); tarp.roughness = 0.62; tarp.side = 2;
  /** A side of it with lozenges of the same size as on the long one. */
  const side = (x: number, y: number) => { const g = new PlaneGeometry(x, y), t = g.getAttribute('uv'); for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * (x / L), t.getY(i) * (y / HH)); return g; };
  const body = w.build((b, m) => {
    b.box(m('iron'), L + 2.2, 0.2, 0.9, { x: 0.9, y: 0.72 }).box(m('iron'), L + 0.06, 0.13, D, { y: Y - 0.15 }).box(m('pine'), L, 0.03, D - 0.1, { y: Y - 0.02 });
    // hoops, roof and the walls that stay
    for (let i = 0; i <= 4; i++) { const x = -L / 2 + (i / 4) * L; for (const z of [-1, 1]) b.box(m('steel'), 0.05, HH, 0.05, { x, y: Y, z: z * (D / 2 - 0.03) }); b.box(m('steel'), 0.05, 0.05, D, { x, y: Y + HH - 0.02 }); }
    b.add(tarp, side(L + 0.04, D + 0.06).rotateX(-H), { y: Y + HH + 0.035 }).add(tarp, new PlaneGeometry(L, HH), { y: Y + HH / 2, z: -D / 2 - 0.02, ry: Math.PI }).add(tarp, side(D, HH), { x: -L / 2 - 0.02, y: Y + HH / 2, ry: -H }).add(tarp, side(D, HH), { x: L / 2 + 0.02, y: Y + HH / 2, ry: H });
    // cab
    const cx = L / 2 + 1.28;
    b.add(m('blue'), plate([[-1.02, 0.55], [1.08, 0.55], [1.16, 0.75], [1.14, 1.42], [0.92, 2.34], [0.72, 2.5], [-0.9, 2.52], [-1.02, 2.4]], 2.36, { bevel: 0.05 }), { x: cx }).add(m('dark'), plate([[0.9, 1.5], [1.13, 1.5], [0.915, 2.3], [0.75, 2.3]], 2.02), { x: cx + 0.035 }).add(m('dark'), plate([[-0.12, 1.5], [0.86, 1.5], [0.7, 2.24], [-0.12, 2.24]], 2.385), { x: cx });
    b.box(m('steel'), 0.05, 0.34, 1.7, { x: cx + 1.17, y: 0.98 }).box(m('iron'), 0.24, 0.3, 2.42, { x: cx + 1.08, y: 0.42 }).box(m('white'), 2.0, 0.09, 2.385, { x: cx, y: 1.28 });
    for (const z of [-0.86, 0.86]) b.add(m('chrome'), new CylinderGeometry(0.15, 0.15, 0.06, 20), { x: cx + 1.17, y: 0.78, z, rz: H });
    for (const z of [-1, 1]) b.box(m('dark'), 0.09, 0.42, 0.2, { x: cx + 1.02, y: 1.72, z: z * 1.36 }).box(m('iron'), 0.02, 0.02, 0.2, { x: cx + 1.02, y: 2.02, z: z * 1.27 });
    for (const x of [-L / 2 + 0.95, -L / 2 + 2.05, cx + 0.1]) for (const z of [-1, 1]) b.add(m('rubber'), new CylinderGeometry(0.49, 0.49, 0.3, 30), { x, y: 0.49, z: z * 0.98, rx: H }).add(m('steel'), new CylinderGeometry(0.27, 0.27, 0.31, 18), { x, y: 0.49, z: z * 0.98, rx: H }).add(m('iron'), new CylinderGeometry(0.1, 0.13, 0.36, 12), { x, y: 0.49, z: z * 0.98, rx: H });
    b.box(m('steel'), 0.5, 0.42, 0.5, { x: L / 2 - 0.95, y: 0.5, z: 0.92 });
    // seams of the door, its handle, two steps, the mudguard and the small lights along the frame
    const z = 1.228;
    for (const [w1, h1, x, y] of [[0.012, 1.62, -0.24, 0.72], [0.012, 0.6, 0.94, 0.72], [1.19, 0.012, 0.35, 0.72], [1.02, 0.012, 0.27, 2.34]] as const) b.box(m('dark'), w1, h1, 0.006, { x: cx + x, y, z });
    b.box(m('chrome'), 0.16, 0.03, 0.03, { x: cx - 0.1, y: 1.2, z: z + 0.012 }).box(m('iron'), 0.46, 0.05, 0.1, { x: cx + 0.62, y: 0.36, z: 1.17 }).box(m('steel'), 0.42, 0.012, 0.09, { x: cx + 0.62, y: 0.41, z: 1.18 }).box(m('steel'), 0.42, 0.012, 0.06, { x: cx + 0.62, y: 0.66, z: 1.21 });
    b.add(m('dark'), arcBox(0.55, 0.6, 0, 0.36, -88, 88, { seg: 20 }).rotateX(-H).translate(0, 0, 0), { x: cx + 0.1, y: 0.49, z: 0.86 });
    for (let i = 0; i < 6; i++) b.add(m('orange'), new SphereGeometry(0.035, 10, 7).scale(1, 1, 0.5), { x: -L / 2 + 0.35 + i * 1.12, y: Y - 0.08, z: D / 2 + 0.004 });
    b.box(m('blue'), 1.86, 0.34, 2.3, { x: cx - 0.08, y: 2.5 }).add(m('orange'), new CylinderGeometry(0.07, 0.08, 0.13, 14).translate(0, 0.065, 0), { x: cx + 0.3, y: 2.84, z: 0.7 });
  });
  // the four hundred: as many of them as one can see
  const [wood, iron] = folded(), rows = 17, stacks = [-1.75, 0.62].flatMap((x) => [0.92, 0.62, 0.32].map((z) => [x, z] as const)), n = rows * stacks.length, o = new Object3D(), tone = new Color(), load = new Group();
  for (const [g, m] of [[wood, w.paint('pine')], [iron, w.paint('green')]] as const) {
    const mesh = new InstancedMesh(w.d.add(g), m, n); mesh.castShadow = mesh.receiveShadow = true;
    for (let i = 0; i < n; i++) { const [x, z] = stacks[Math.floor(i / rows)], r = i % rows, j = Math.sin(i * 17.3); o.position.set(x + j * 0.05, Y + 0.02 + r * 0.062, z + Math.cos(i * 9.1) * 0.012); o.rotation.set(0, j * 0.012 + (r % 2 ? Math.PI : 0), 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); if (m === w.paint('pine')) mesh.setColorAt(i, tone.setScalar(0.82 + 0.18 * Math.abs(Math.cos(i * 5.7)))); }
    w.d.add(mesh); load.add(mesh);
  }
  const flap = w.mesh(new PlaneGeometry(L, HH).translate(0, -HH / 2, 0), tarp), uv = flap.geometry.getAttribute('uv'), v0 = Float32Array.from({ length: uv.count }, (_, i) => uv.getY(i)), roll = w.mesh(new CylinderGeometry(1, 1, L + 0.04, 18).rotateZ(H), tarp);
  flap.position.set(0, Y + HH, D / 2 + 0.03);
  const at = (k: number) => { const left = Math.max(0.001, 1 - k); flap.scale.y = left; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (1 - v0[i]) * left); uv.needsUpdate = true; const r = 0.035 + 0.13 * Math.sqrt(k); roll.scale.set(1, r, r); roll.rotation.x = k * 16; roll.position.set(0, Y + HH - HH * left + (k > 0.97 ? 0.02 : 0), D / 2 + 0.03 + r); load.visible = k > 0.01; };
  at(0);
  return { object: all(body, load, flap, roll), set: at };
};

/** A pretzel as large as a steering wheel, still warm, on a barrel. */
export const pretzel: ThingMaker = (w) => {
  const g = w.build((b, m) => {
    b.add(m('pine'), lathe([[0, 0], [0.27, 0], [0.335, 0.28], [0.345, 0.42], [0.335, 0.56], [0.28, 0.84], [0.25, 0.84], [0.25, 0.8], [0, 0.8]], 28));
    for (const [y, r] of [[0.1, 0.306], [0.3, 0.343], [0.54, 0.343], [0.74, 0.31]]) b.add(m('iron'), new CylinderGeometry(r, r, 0.045, 30, 1, true), { y });
    b.add(m('walnut'), lathe([[0, 0], [0.29, 0], [0.3, 0.008], [0.3, 0.018], [0.29, 0.026], [0, 0.026]], 36), { y: 0.84 });
  });
  // one strand: from an end over the crossing round the loop, the thick belly at the bottom, and back
  const pts: [number, number, number][] = [], half = [[0.12, -0.142, 0.045], [0.075, -0.07, 0.05], [0.02, 0.01, 0.055], [-0.045, 0.09, 0.03], [-0.12, 0.165, 0.01], [-0.2, 0.17, 0], [-0.26, 0.085, 0], [-0.255, -0.03, 0], [-0.19, -0.135, 0], [-0.09, -0.19, 0]] as const;
  const left = half.map(([x, y, z]) => [x + 0.02, y, z] as [number, number, number]), right = left.map(([x, y, z]) => [-x, y, z > 0 ? 0.055 - z : 0] as [number, number, number]).reverse();
  pts.push(...left, [0, -0.2, 0], ...right);
  const dough = w.d.add(w.paint('white').clone()); dough.color.set('#8a4316'); dough.roughness = 0.3;
  const loaf = w.mesh(horn(pts, [0.013, 0.017, 0.021, 0.025, 0.029, 0.033, 0.037, 0.041, 0.047, 0.053, 0.056, 0.053, 0.047, 0.041, 0.037, 0.033, 0.029, 0.025, 0.021, 0.017, 0.013], 110, 14), dough), salt = w.build((b, m) => { for (let i = 0; i < 70; i++) { const a = -H + Math.sin(i * 12.7) * 1.9, k = Math.cos(i * 4.1) * 0.02; b.box(m('white'), 0.008, 0.008, 0.008, { x: Math.cos(a) * (0.235 + k), y: Math.sin(a) * (0.19 + k) + 0.0, z: 0.036, rz: i, rx: i * 2 }); } }, false);
  const stand = all(loaf, salt); set(stand, 0, 1.085, 0.02, -0.3); g.add(stand);
  return { object: g, update(_, dt, stage) { if (Math.random() < dt * 9) stage.fx.particles.emit({ sprite: 'smoke', additive: false, x: g.position.x + (Math.random() - 0.5) * 0.3, y: 1.2 + Math.random() * 0.1, z: g.position.z + 0.04, vx: 0.04, vy: 0.2, vz: 0.02, size: 0.05, grow: 4, life: 1.9, color: '#cfd4da', alpha: 0.15, drag: 0.4 }); } };
};

/** A lectern on a platform, made of cardboard. From in front one could take it for wood. `set(1)` has it lying on its face. */
export const dummy: ThingMaker = (w) => {
  const wood = w.sheet(1.18, 1.0, 1024, (c, a, h) => {
    c.fillStyle = '#b98953'; c.fillRect(0, 0, a, h); c.strokeStyle = 'rgba(92,52,20,.55)';
    for (let i = 0; i < 34; i++) { const y = (i / 34) * h; c.lineWidth = 2 + (i % 3) * 2; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= a; x += a / 12) c.lineTo(x, y + Math.sin(x * 0.012 + i * 1.7) * h * 0.012); c.stroke(); }
    c.lineWidth = 5; for (const [x, y] of [[0.24, 0.32], [0.71, 0.66]]) for (let r = 1; r < 5; r++) { c.beginPath(); c.ellipse(a * x, h * y, r * 13, r * 7, 0, 0, 7); c.stroke(); }
    c.fillStyle = '#8d939c'; c.fillRect(0, h * 0.09, a, h * 0.03);
  }), W = 1.18, HH = 1.0;
  const g = w.build((b, m) => {
    b.add(m('board'), slab(3.2, 2.0, 0.26, 0.03, 0.004), { rx: -H });
    b.box(m('white'), 3.22, 0.05, 0.004, { y: 0.1, z: 1.004 });
  });
  const flat = w.build((b, m) => {
    // an open shell: front, two sides, a lid, and struts of the same stuff
    b.box(m('board'), W, HH, 0.012).box(m('board'), 0.012, HH, 0.46, { x: -W / 2, z: -0.23 }).box(m('board'), 0.012, HH, 0.46, { x: W / 2, z: -0.23 }).box(m('board'), W + 0.12, 0.014, 0.56, { y: HH, z: -0.2 });
    for (const s of [-1, 1]) b.box(m('board'), 0.05, 0.34, 0.012, { x: s * 0.44, z: -0.2, rx: 0.9 });
    for (const x of [-0.11, 0.11]) b.cyl(m('board'), 0.012, 0.014, 0.26, 10, { x, y: HH, z: -0.08, rx: -0.2 }).add(m('dark'), new SphereGeometry(0.028, 12, 9), { x, y: HH + 0.26, z: -0.13 });
    for (const [x, y, rz] of [[-0.52, 0.86, 0.7], [0.52, 0.86, -0.7], [-0.52, 0.12, -0.7], [0.52, 0.12, 0.7]]) b.box(m('linen'), 0.2, 0.05, 0.002, { x, y, z: -0.014, rz });
  });
  flat.add(set(wood, 0, HH / 2, 0.008));
  // written so that it can be read once the thing lies on its face
  const note = w.sheet(1.08, 0.66, 1280, (c, a, h) => { c.fillStyle = '#c9a06f'; c.fillRect(0, 0, a, h); c.fillStyle = 'rgba(90,58,26,.16)'; for (let i = 0; i < 44; i++) c.fillRect((i / 44) * a, 0, 2, h); c.translate(a, h); c.rotate(Math.PI); scrawl(c, 'Attrappe.', a / 2, h * 0.3, h * 0.33, '#15161a', -0.02, a * 0.8); scrawl(c, 'Original siehe Kuppel.', a / 2, h * 0.7, h * 0.2, '#15161a', -0.03, a * 0.9); });
  flat.add(set(note, 0, 0.5, -0.0075, 0, Math.PI));
  const hinge = all(flat); set(hinge, 0, 0.262, 0.42); g.add(hinge);
  // it falls forwards, down from the platform, until its lid touches the ground
  const at = (k: number) => { hinge.rotation.x = k * 84 * RAD; hinge.position.set(0, 0.262 - 0.2 * k * k, 0.42 + 0.66 * k); };
  return { object: g, set: at };
};
/** Four small floodlights on the ground that look at something in their middle from all sides. */
export const floods: ThingMaker = (w) => {
  const spots = [[-2.5, 1.7], [2.5, 1.7], [-2.7, -1.0], [2.7, -1.0]] as const, set4 = beams(w.d, 4, 4.4, 0.85, 0.06), dir = new Vector3(), warm = new Color('#ffdca8'), g = w.build((b, m) => {
    for (const [x, z] of spots) { const ry = Math.atan2(-x, -z); b.box(m('dark'), 0.3, 0.2, 0.16, { x, y: 0.1, z, ry, rx: -0.45 }).box(m('iron'), 0.34, 0.03, 0.2, { x, z, ry }); }
  });
  const glass = w.d.add(w.paint('white').clone()); glass.emissive.set('#ffe2b4'); glass.emissiveIntensity = 5;
  for (const [x, z] of spots) { const f = new Group(), p = w.mesh(new PlaneGeometry(0.25, 0.15), glass, false); f.add(set(p, 0, 0.215, 0.115, -0.45)); set(f, x, 0, z, 0, Math.atan2(-x, -z)); g.add(f); }
  g.add(set4.mesh); let k = 1;
  return { object: g, set: (v) => { k = v; glass.emissiveIntensity = 5 * v; }, update(_, __, stage) { for (const [i, [x, z]] of spots.entries()) set4.aim(i, [x * 0.97, 0.24, z * 0.97], dir.set(-x, 1.15, -z).normalize(), warm, 0.3 * k); set4.commit(); /* from well in front: whoever steps between the lamps and what they shine at must not burn out */ stage.fx.lamp(warm, g.position.x, 2.6, g.position.z + 5, 46 * k); } };
};

/** What the wind takes along: hats, and signs that say who is responsible. `set` is how much of a storm it is. */
export const storm: ThingMaker = (w) => {
  const hat = merged([new CylinderGeometry(0.1, 0.125, 0.12, 22).translate(0, 0.07, 0), new CylinderGeometry(0.21, 0.21, 0.012, 26).translate(0, 0.012, 0)]), band = merged([new CylinderGeometry(0.1275, 0.129, 0.03, 22, 1, true).translate(0, 0.028, 0)]);
  const WORDS = ['ZUSTÄNDIGKEIT', 'FEDERFÜHRUNG', 'MITZEICHNUNG', 'AUSSCHUSS'], sign = WORDS.map((t) => { const f = w.sheet(0.78, 0.17, 768, (c, a, h) => { c.fillStyle = '#f2f3f1'; c.fillRect(0, 0, a, h); c.strokeStyle = '#1c2026'; c.lineWidth = h * 0.05; c.strokeRect(h * 0.07, h * 0.07, a - h * 0.14, h * 0.86); print(c, t, a / 2, h / 2, { size: h * 0.62, weight: 800, max: a * 0.9 }); }, { back: true, roughness: 0.4 }), g = all(f, w.build((b, m) => { b.box(m('iron'), 0.035, 0.7, 0.02, { y: -0.72, z: -0.008 }); })); f.castShadow = true; return g; });
  const g = new Group(), n = 9, hats = [w.paint('dark'), w.paint('walnut')].map((m, i) => { const h = new InstancedMesh(i ? w.d.add(band) : w.d.add(hat), i ? w.paint('red') : m, n); h.instanceMatrix.setUsage(DynamicDrawUsage); h.castShadow = !i; h.frustumCulled = false; w.d.add(h); g.add(h); return h; }), o = new Object3D();
  g.add(...sign);
  let k = 1;
  // everything comes from the left, turns over and is gone on the right; each on its own way
  const fly = (x: Object3D, t: number, i: number, span: number, speed: number) => { const u = (((t * speed + i * 0.377) % 1) + 1) % 1, s = Math.sin(i * 12.9898) * 0.5 + 0.5, y = 0.7 + s * 2.6 + Math.sin(t * 1.7 + i * 2.1) * 0.35; x.position.set((u - 0.5) * span, y, -1.4 - ((i * 0.618) % 1) * 4.4); x.rotation.set(t * (1.6 + s) + i, t * 1.1 + i * 2, Math.sin(t * 2.3 + i) * 0.9); return Math.min(1, Math.min(u, 1 - u) * 14); };
  return { object: g, set: (v) => { k = v; }, update(t) {
    for (let i = 0; i < n; i++) { const e = fly(o, t, i + 3, 17, 0.17 + (i % 4) * 0.022); o.scale.setScalar(i < n * k ? e : 0); o.updateMatrix(); for (const h of hats) h.setMatrixAt(i, o.matrix); }
    for (const h of hats) h.instanceMatrix.needsUpdate = true;
    for (const [i, s] of sign.entries()) { const e = fly(s, t, i * 1.7 + 0.4, 19, 0.125 + i * 0.012); s.rotation.x *= 0.35; s.scale.setScalar(k > 0 ? e : 0); s.visible = k > 0; }
  } };
};

/** Two metres and more of measuring rod, with a mark at the only right height. */
export const rod: ThingMaker = (w) => {
  const HH = 2.5, tape = w.sheet(0.13, HH, 2048, (c, a, h) => {
    c.fillStyle = '#f5f2e6'; c.fillRect(0, 0, a, h); for (let i = 0; i < 25; i++) { const y = h - (i / 25) * h; if (i % 2) { c.fillStyle = '#c4202a'; c.fillRect(0, y - h / 25, a, h / 25); } }
    for (let i = 0; i <= 250; i++) { const y = h - (i / 250) * h, l = i % 10 ? (i % 5 ? 0.2 : 0.34) : 0.52; c.fillStyle = Math.floor((i - 0.01) / 10) % 2 ? '#fff' : '#1a1a1c'; c.fillRect(0, y - 1, a * l, 2); }
    for (let i = 1; i < 25; i++) print(c, String(i * 10), a * 0.76, h - (i / 25) * h + h * 0.011, { size: a * 0.3, weight: 700, color: i % 2 ? '#1a1a1c' : '#fff' });
  }, { roughness: 0.5 });
  const flag = w.sheet(0.66, 0.17, 768, (c, a, h) => { c.fillStyle = '#c4202a'; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(h * 0.5, 0); c.lineTo(a, 0); c.lineTo(a, h); c.lineTo(h * 0.5, h); c.closePath(); c.fill(); print(c, 'RICHTIGE HÖHE', a * 0.55, h / 2, { size: h * 0.6, weight: 800, color: '#fff', max: a * 0.8 }); }, { transparent: true, alphaTest: 0.4, roughness: 0.5 });
  const low = w.sheet(0.34, 0.09, 512, (c, a, h) => { c.fillStyle = '#8d939c'; c.fillRect(0, 0, a, h); print(c, 'ALLE ANDEREN', a / 2, h / 2, { size: h * 0.62, weight: 700, color: '#fff', max: a * 0.92 }); }, { roughness: 0.5 });
  const g = w.build((b, m) => { b.box(m('pine'), 0.15, HH, 0.03, { z: -0.018 }).box(m('iron'), 0.62, 0.04, 0.46).box(m('iron'), 0.05, 0.5, 0.05, { x: 0, y: 0.02, z: -0.09, rx: 0.12 }); });
  g.add(set(tape, 0, HH / 2, 0), set(low, 0.25, 1.1, 0.004));
  const at = (k: number) => { set(flag, 0.4, 1.1 + 0.98 * k, 0.006); };
  at(1); g.add(flag);
  return { object: g, set: at };
};

/** Every inch the same lectern, but golden, four metres high and with a staircase of its own. */
export const giant: ThingMaker = (w) => ({
  object: all(w.build((b, m) => {
    const S = 3.15, front = arcBox(1.05, 1.1, 0, 1.02, -38, 38, { cz: 0.72, seg: 32 }), top = arcBox(0.62, 1.16, 1.02, 1.07, -42, 42, { cz: 0.72, seg: 32, bottom: true }), up = 0.62;
    for (const g of [front, top]) b.add(m('gold'), g.scale(S, S, S), { y: up, ry: Math.PI });
    // flutes on its front, a rim, a base in two steps
    for (let i = 0; i <= 14; i++) { const a = (-36 + i * (72 / 14)) * RAD; b.add(m('gold'), new CylinderGeometry(0.05, 0.05, 2.5, 10), { x: Math.sin(a) * 1.1 * S, y: up + 1.6, z: Math.cos(a) * 1.1 * S - 0.72 * S }); }
    b.add(m('brass'), arcBox(1.1, 1.128, 0.9, 0.96, -38, 38, { cz: 0.72, seg: 32 }).scale(S, S, S), { y: up, ry: Math.PI }).add(m('white'), slab(5.4, 3.7, 0.3, 0.12, 0.02), { rx: -H, z: 0.05 }).add(m('gold'), slab(5.0, 3.3, 0.28, 0.1, 0.02), { y: 0.32, rx: -H, z: 0.05 });
    b.add(m('gold'), slab(1.5, 0.6, 0.06, 0.05, 0.015), { y: up + 2.0, z: 1.29 });
    // the staircase: up on the left, round behind it, with a railing
    for (let i = 0; i < 13; i++) b.box(m('gold'), 0.34, 0.09, 1.0, { x: -5.75 + i * 0.32, y: 0.12 + i * 0.235, z: -1.0 });
    b.box(m('gold'), 2.6, 0.12, 1.05, { x: -0.35, y: 3.02, z: -1.0 }); for (const x of [-1.55, 0.85]) for (const z of [-1.42, -0.58]) b.box(m('brass'), 0.08, 3.02, 0.08, { x, z });
    for (const z of [-1.5, -0.5]) { for (let i = 0; i < 13; i += 2) b.box(m('brass'), 0.03, 0.9, 0.03, { x: -5.75 + i * 0.32, y: 0.16 + i * 0.235, z }); b.box(m('brass'), 4.95, 0.045, 0.045, { x: -3.75, y: 2.48, z, rz: Math.atan2(0.235, 0.32) }); }
    // the microphone has the usual size
    b.cyl(m('chrome'), 0.008, 0.01, 0.3, 8, { x: 0, y: up + 1.07 * S, z: 0.6 }).add(m('dark'), new SphereGeometry(0.03, 12, 10), { x: 0, y: up + 1.07 * S + 0.31, z: 0.6 });
  }), set(w.sheet(1.42, 0.52, 1024, (c, a, h) => {
    c.fillStyle = '#d9a63a'; c.fillRect(0, 0, a, h); c.strokeStyle = '#6b4310'; c.lineWidth = h * 0.02; c.strokeRect(h * 0.05, h * 0.05, a - h * 0.1, h * 0.9);
    print(c, 'DAS GRÖSSTE PULT', a / 2, h * 0.36, { size: h * 0.36, weight: 800, color: '#3a2206', max: a * 0.9 }); print(c, '(Angabe des Pults)', a / 2, h * 0.72, { size: h * 0.17, weight: 600, color: '#5a3a10' });
  }), 0, 2.62, 1.378)),
});
export const golfCart: ThingMaker = (w) => ({
  object: w.build((b, m) => {
    b.add(m('white'), plate([[-1.15, 0.32], [1.05, 0.32], [1.22, 0.5], [1.1, 0.82], [0.86, 0.94], [0.68, 0.9], [0.52, 0.44], [-0.05, 0.42], [-0.14, 0.74], [-0.72, 0.78], [-0.82, 0.92], [-1.2, 0.9], [-1.26, 0.5]], 1.12, { bevel: 0.04 }));
    b.add(m('velvet'), slab(0.56, 1.06, 0.1, 0.05, 0.02), { x: -0.42, y: 0.78, rx: -H, ry: 0 }).add(m('velvet'), slab(1.06, 0.42, 0.08, 0.05, 0.02), { x: -0.74, y: 1.12, ry: H, rx: 0 }).add(m('gold'), slab(2.0, 1.22, 0.05, 0.12, 0.02), { x: -0.12, y: 1.86, rx: -H });
    for (const x of [0.76, -0.98]) for (const z of [-0.5, 0.5]) b.box(m('gold'), 0.03, 1.02, 0.03, { x, y: 0.86, z });
    for (const x of [-0.78, 0.78]) for (const z of [-0.54, 0.54]) b.add(m('rubber'), new CylinderGeometry(0.225, 0.225, 0.2, 24), { x, y: 0.225, z, rx: H }).add(m('gold'), new CylinderGeometry(0.13, 0.13, 0.21, 16), { x, y: 0.225, z, rx: H });
    b.add(m('dark'), new TorusGeometry(0.17, 0.015, 8, 26), { x: 0.36, y: 1.0, z: -0.24, ry: H, rx: 0.5 }).box(m('dark'), 0.02, 0.3, 0.02, { x: 0.5, y: 0.76, z: -0.24, rz: 0.45 });
    for (const z of [-0.36, 0.36]) b.add(m('chrome'), new SphereGeometry(0.07, 14, 10), { x: 1.14, y: 0.62, z });
    // clubs in their bag at the back
    b.cyl(m('green'), 0.13, 0.11, 0.62, 16, { x: -1.14, y: 0.62, z: 0.2, rz: 0.12 }); for (let i = 0; i < 4; i++) b.cyl(m('chrome'), 0.006, 0.006, 0.4, 6, { x: -1.24 + i * 0.03, y: 1.18, z: 0.14 + i * 0.04, rz: 0.12 }).box(m('gold'), 0.09, 0.05, 0.03, { x: -1.29 + i * 0.03, y: 1.57, z: 0.14 + i * 0.04 });
  }),
});
/** A barrier across the road, 3.6 m long, its post on the right. `set(1)` is open. */
export const tollGate: ThingMaker = (w) => {
  const post = w.build((b, m) => { b.box(m('white'), 0.34, 1.05, 0.34).box(m('red'), 0.36, 0.12, 0.36, { y: 0.78 }).box(m('iron'), 0.5, 0.05, 0.5); }), boom = w.build((b, m) => { for (let i = 0; i < 9; i++) b.box(m(i % 2 ? 'white' : 'red'), 0.4, 0.1, 0.05, { x: -0.2 - i * 0.4, y: -0.05 }); b.box(m('iron'), 0.42, 0.22, 0.12, { x: 0.3, y: -0.11 }); b.box(m('steel'), 0.02, 0.2, 0.02, { x: -3.5, y: -0.24 }); });
  set(boom, 0, 0.95, 0.21);
  return { object: all(post, boom), set: (k) => { boom.rotation.z = -k * 78 * RAD; } };
};

const birds = 15, p = new Vector3(), q = new Quaternion(), s1 = new Vector3(1, 1, 1), m4 = new Matrix4(), m5 = new Matrix4(), eul = new Object3D(), back = new Vector3(), out = new Vector3();
/** Pigeons that take a golden lectern over. `set` runs from 0 (none of them here yet) to 1 (all of them have settled). */
export const pigeons: ThingMaker = (w) => {
  const body = merged([new SphereGeometry(1, 14, 10).scale(0.07, 0.065, 0.12).translate(0, 0.085, 0), new SphereGeometry(0.036, 12, 9).translate(0, 0.17, 0.085), new CylinderGeometry(0.026, 0.045, 0.09, 10).rotateX(0.5).translate(0, 0.13, 0.065), new BoxGeometry(0.055, 0.012, 0.12).rotateX(0.12).translate(0, 0.075, -0.155), new CylinderGeometry(0.002, 0.011, 0.035, 6).rotateX(H).translate(0, 0.167, 0.132), ...[-1, 1].map((x) => new CylinderGeometry(0.004, 0.004, 0.05, 5).translate(x * 0.022, 0.024, 0.01))]);
  const wing = plate([[0, -0.05], [0.13, -0.07], [0.26, -0.13], [0.2, 0.02], [0.09, 0.075], [0, 0.06]], 0.007).rotateX(H);
  const g = new Group(), grey = w.d.add(w.paint('grey').clone()); grey.color.set('#79828f'); grey.roughness = 0.6;
  const flock = new InstancedMesh(w.d.add(body), grey, birds), wings = new InstancedMesh(w.d.add(wing), grey, birds * 2), c = new Color();
  for (const x of [flock, wings]) { x.instanceMatrix.setUsage(DynamicDrawUsage); x.castShadow = true; x.frustumCulled = false; w.d.add(x); g.add(x); }
  for (let i = 0; i < birds; i++) { c.setHSL(0.6, 0.06, i % 5 === 2 ? 0.95 : 0.55 + (i % 4) * 0.13); flock.setColorAt(i, c); wings.setColorAt(i * 2, c); wings.setColorAt(i * 2 + 1, c); }
  // where they sit: along the edge of the top (an arc) and on the steps of the base
  const seats = Array.from({ length: birds }, (_, i) => { if (i < 11) { const a = (-35 + i * 7 + Math.sin(i * 3.1) * 1.6) * RAD, r = 3.15 * (1.09 - (i % 3) * 0.045); return { x: Math.sin(a) * r, y: 0.62 + 3.15 * 1.07, z: Math.cos(a) * r - 0.72 * 3.15, ry: a + Math.sin(i * 7.7) * 0.7 }; } const k = i - 11; return { x: -1.9 + k * 1.25, y: 0.62, z: 1.58, ry: Math.sin(k * 5.3) }; });
  let k = 1;
  return { object: g, set: (v) => { k = v; }, update(t) {
    for (const [i, s] of seats.entries()) {
      // each comes in when its turn has come, in a curve from above, and shuffles about once it sits
      const from = (i * 0.618) % 0.72, u = Math.min(1, Math.max(0, (k - from) / 0.28)), e = 1 - (1 - u) ** 2, air = u < 1, a0 = i * 2.4, hop = air ? 0 : Math.max(0, Math.sin(t * 1.3 + i * 1.9) - 0.96) * 0.9;
      p.set(s.x + Math.cos(a0) * 7 * (1 - e), s.y + 3.4 * (1 - e) + Math.sin(u * Math.PI) * 0.7 + hop, s.z + 2.5 * (1 - e) + Math.sin(a0) * 4 * (1 - e));
      const nod = air ? -0.25 : 0.1 * Math.max(0, Math.sin(t * 5 + i * 2)) * (Math.sin(t * 0.7 + i) > 0.2 ? 1 : 0); eul.rotation.set(nod, air ? Math.atan2(s.x - p.x, s.z - p.z) : s.ry + 0.5 * Math.sin(t * 0.4 + i * 3), 0, 'YXZ'); q.copy(eul.quaternion);
      s1.setScalar(u > 0 ? 1 : 0); m4.compose(p, q, s1); flock.setMatrixAt(i, m4);
      const beat = Math.sin(t * 38 + i);
      // in the air they beat, on the ground they lie along the sides, their tips to the back
      for (const side of [0, 1]) {
        const s2 = side ? -1 : 1;
        if (air || hop > 0.01) { eul.rotation.set(0, 0, side ? Math.PI - beat : beat, 'XYZ'); m5.makeRotationFromEuler(eul.rotation); m5.setPosition(s2 * 0.05, 0.115, 0.01); }
        else { back.set(0, -0.1, -0.74); out.set(s2, 0.22, 0).normalize(); m5.makeBasis(back, out, p.copy(back).cross(out)); m5.setPosition(s2 * 0.066, side ? 0.125 : 0.072, 0.07); }
        m5.premultiply(m4); wings.setMatrixAt(i * 2 + side, m5);
      }
    }
    flock.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
  } };
};

// ------------------------------------------------------------------ letters
type Pt = [number, number];
const RECT = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Block letters, .7 wide and 1 high: outline, then holes. */
const GLYPHS: Readonly<Record<string, Pt[][]>> = {
  G: [[[0.12, 0], [0.7, 0], [0.7, 0.54], [0.36, 0.54], [0.36, 0.38], [0.5, 0.38], [0.5, 0.18], [0.24, 0.18], [0.2, 0.22], [0.2, 0.78], [0.24, 0.82], [0.5, 0.82], [0.5, 0.7], [0.7, 0.7], [0.7, 0.88], [0.58, 1], [0.12, 1], [0, 0.88], [0, 0.12]]],
  R: [[[0, 0], [0.2, 0], [0.2, 0.36], [0.3, 0.36], [0.48, 0], [0.7, 0], [0.5, 0.4], [0.7, 0.52], [0.7, 0.88], [0.58, 1], [0, 1]], [[0.2, 0.53], [0.46, 0.53], [0.5, 0.57], [0.5, 0.79], [0.46, 0.83], [0.2, 0.83]]],
  A: [[[0, 0], [0.2, 0], [0.245, 0.22], [0.455, 0.22], [0.5, 0], [0.7, 0], [0.46, 1], [0.24, 1]], [[0.28, 0.39], [0.42, 0.39], [0.35, 0.74]]],
  N: [[[0, 0], [0.19, 0], [0.19, 0.6], [0.5, 0], [0.7, 0], [0.7, 1], [0.51, 1], [0.51, 0.4], [0.2, 1], [0, 1]]],
  D: [[[0, 0], [0.54, 0], [0.7, 0.16], [0.7, 0.84], [0.54, 1], [0, 1]], [[0.2, 0.18], [0.45, 0.18], [0.5, 0.23], [0.5, 0.77], [0.45, 0.82], [0.2, 0.82]]],
  I: [RECT(0.25, 0, 0.45, 1)],
  O: [[[0.12, 0], [0.58, 0], [0.7, 0.12], [0.7, 0.88], [0.58, 1], [0.12, 1], [0, 0.88], [0, 0.12]], [[0.24, 0.18], [0.46, 0.18], [0.5, 0.22], [0.5, 0.78], [0.46, 0.82], [0.24, 0.82], [0.2, 0.78], [0.2, 0.22]]],
  S: [[[0.12, 0], [0.58, 0], [0.7, 0.12], [0.7, 0.46], [0.58, 0.58], [0.24, 0.58], [0.2, 0.62], [0.2, 0.79], [0.24, 0.83], [0.5, 0.83], [0.5, 0.72], [0.7, 0.72], [0.7, 0.88], [0.58, 1], [0.12, 1], [0, 0.88], [0, 0.54], [0.12, 0.42], [0.46, 0.42], [0.5, 0.38], [0.5, 0.21], [0.46, 0.17], [0.2, 0.17], [0.2, 0.29], [0, 0.29], [0, 0.12]]],
};
const WORD = 'GRANDIOS';
/** Golden letters that are bolted to a girder one after the other. `set` is how many of them hang there, 0..8. */
export const letters: ThingMaker = (w) => {
  const S = 0.92, step = (c: string) => (c === 'I' ? 0.46 : 0.86) * S, g = new Group(), list: { o: Mesh; x: number }[] = [], wide = [...WORD].reduce((s, c) => s + step(c), 0);
  let x = -wide / 2;
  for (const c of WORD) {
    const [outer, ...holes] = GLYPHS[c], s = new Shape(); s.moveTo(...outer[0]); for (const q2 of outer.slice(1)) s.lineTo(...q2); s.closePath();
    for (const h of holes) { const l = new Path(); l.moveTo(...h[0]); for (const q2 of h.slice(1)) l.lineTo(...q2); l.closePath(); s.holes.push(l); }
    const o = w.mesh(plate(s, 0.2, { bevel: 0.022 }).translate(-0.35, -0.5, 0).scale(S, S, S), w.paint('gold')); g.add(o); list.push({ o, x: x + step(c) / 2 }); x += step(c);
  }
  g.add(w.build((b, m) => { for (const y of [1.32, 1.86]) b.box(m('iron'), wide + 0.5, 0.07, 0.07, { y, z: -0.19 }); for (const s of [-1, 0, 1]) b.box(m('iron'), 0.09, 2.3, 0.09, { x: s * (wide / 2 + 0.1), z: -0.24 }).box(m('iron'), 0.5, 0.05, 0.7, { x: s * (wide / 2 + 0.1), z: -0.24 }); }));
  return { object: g, set: (k) => { for (const [i, { o, x: at }] of list.entries()) { const u = Math.min(1, Math.max(0, k - i)), far = (1 - u) ** 2; o.visible = u > 0; set(o, at, 1.62 + far * 0.5, far * 3.4, -far * 0.9, far * 0.8, far * (i % 2 ? 0.5 : -0.5)); } } };
};

/** The price list of somebody who has bought a road. */
export const prices: ThingMaker = (w) => {
  const f = w.sheet(0.9, 1.15, 1024, (c, a, h) => {
    old(c, a, h, '#17191d'); c.strokeStyle = '#e4b33f'; c.lineWidth = a * 0.02; c.strokeRect(a * 0.035, a * 0.035, a * 0.93, h - a * 0.07); print(c, 'STRASSE', a / 2, h * 0.13, { size: h * 0.13, weight: 800, color: '#e4b33f' });
    for (const [i, [t, v]] of ([['Hinüber', '9,99'], ['Zurück', '19,99'], ['Stehen bleiben', '49,99'], ['Hinsehen', '4,99'], ['Weitersagen', 'gratis']] as const).entries()) { const y = h * (0.3 + i * 0.13); print(c, t, a * 0.1, y, { size: h * 0.075, weight: 600, align: 'left', color: '#f3efe4', max: a * 0.55 }); print(c, v, a * 0.9, y, { size: h * 0.085, weight: 800, align: 'right', color: '#e4b33f' }); }
    print(c, 'Nur Hinüber und Zurück zusammen', a / 2, h * 0.93, { size: h * 0.042, weight: 500, color: '#b9b3a4', max: a * 0.86 });
  }, { roughness: 0.45 });
  const g = w.build((b, m) => { b.box(m('gold'), 0.96, 1.21, 0.04, { y: 0.55, z: -0.025 }); for (const x of [-0.4, 0.4]) b.box(m('gold'), 0.05, 0.6, 0.05, { x, z: -0.03 }); }); g.add(set(f, 0, 1.155, 0));
  return { object: g };
};
