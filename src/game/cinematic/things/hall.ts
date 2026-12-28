import { AdditiveBlending, type BufferGeometry, type CanvasTexture, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, EdgesGeometry, Group, LatheGeometry, LineSegments, Mesh, type MeshStandardMaterial, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import type { Builder } from '@/game/arenas/kit';
import { merged, plate } from '@/game/arenas/kitCity';
import { arcBox, Assembly, microphone, slab } from '@/game/arenas/kitInterior';
import { tr } from '@/i18n';
import { all, old, type Paint, print, scrawl, set, type ThingMaker, type Workshop } from './workshop';

const RAD = Math.PI / 180, H = Math.PI / 2;
export const lathe = (pts: readonly (readonly [number, number])[], seg = 24): BufferGeometry => new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), seg);

/** The lectern of the plenary hall: a curved front of oak, a pale top, two microphones. Everything in this story is about it. */
const front = (): BufferGeometry[] => [arcBox(1.05, 1.1, 0, 1.02, -38, 38, { cz: 0.72, seg: 20 }), arcBox(0.62, 1.16, 1.02, 1.07, -42, 42, { cz: 0.72, seg: 20, bottom: true })];
const TURN = { ry: Math.PI };
export const lectern: ThingMaker = (w) => ({
  object: w.build((b, m) => {
    const [body, top] = front(), mics = new Assembly();
    b.add(m('oak'), body, TURN).add(m('grey'), top, TURN)
      .add(m('steel'), arcBox(1.1, 1.116, 0.9, 0.932, -38, 38, { cz: 0.72, seg: 20 }), TURN).add(m('iron'), arcBox(1.04, 1.21, 0, 0.016, -38, 38, { cz: 0.72, seg: 20 }), TURN)
      .box(m('dark'), 0.46, 0.02, 0.32, { y: 1.09, z: 0.1, rx: 0.12 }).box(m('paper'), 0.21, 0.006, 0.297, { x: -0.05, y: 1.112, z: 0.1, rx: 0.12, ry: 0.06 });
    for (const x of [-0.13, 0.13]) microphone(mics, m('steel'), m('dark'), { x, y: 1.07, z: 0.33, len: 0.33, lean: 0.27, side: -x * 0.4, r: 0.024 });
    mics.stamp(b, {}); mics.dispose();
  }),
});
/** A piece of the plenary hall for a dark stage somewhere else: its floor with the white arcs, and the front of the presidium behind the lectern. */
export const plenum: ThingMaker = (w) => ({
  object: w.build((b, m) => {
    b.add(m('slate'), new CircleGeometry(8, 56).rotateX(-H), { y: 0.012 });
    for (const r of [4.4, 6.9, 9.4]) b.add(m('white'), arcBox(r, r + 0.07, 0.012, 0.016, -46, 46, { cz: 3.1, seg: 48 }), TURN);
    b.add(m('oak'), arcBox(6.6, 7, 0, 1.62, -34, 34, { cz: 3.0, seg: 40 })).add(m('grey'), arcBox(6.5, 7.1, 1.62, 1.68, -34.5, 34.5, { cz: 3.0, seg: 40 })).add(m('brass'), arcBox(6.585, 6.6, 1.44, 1.47, -34, 34, { cz: 3.0, seg: 40 }));
  }, false),
});
/** Where the screws sit in the foot of the lectern, seen from in front; the fifth is the one that was added. */
export const bolts = (n: number): ThingMaker => (w) => ({
  object: w.build((b, m) => {
    const at = n === 5 ? [-32, -17, 0, 17, 32] : [-31, -11, 11, 31];
    for (const [i, a] of at.entries()) {
      const p = { x: Math.sin(a * RAD) * 1.165, y: 0.016, z: Math.cos(a * RAD) * 1.165 - 0.72, ry: a * 0.21 }, metal = m(n === 5 && i === 2 ? 'gold' : 'chrome');
      b.add(metal, lathe([[0.026, 0], [0.026, 0.006], [0.021, 0.012], [0.012, 0.012], [0.011, 0.004], [0, 0.004]], 22), p).add(metal, lathe([[0.034, 0], [0.034, 0.002], [0.024, 0.003]], 22), p);
    }
  }),
});

/** What is left of it in everybody's memory: the same lectern drawn in light. `set(1)` is all of it, `set(0)` nothing. */
export const ghost: ThingMaker = (w) => {
  const solid = w.d.add(merged(front().map((g) => g.rotateY(Math.PI)))), edges = w.d.add(new EdgesGeometry(solid, 24)), uniforms = { uK: { value: 1 }, uT: { value: 0 } }, g = new Group();
  const melt = 'float cell = fract( sin( dot( floor( vP * 26.0 ), vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 ), gone = uK * 1.5 - vP.y * 0.32 - cell * 0.5; if ( gone < 0.0 ) discard; float hot = 1.0 - smoothstep( 0.0, 0.12, gone );';
  const vert = 'varying vec3 vP, vN, vV; void main(){ vP = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }';
  const body = new Mesh(solid, w.d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexShader: vert,
    fragmentShader: `varying vec3 vP, vN, vV; uniform float uK, uT; void main(){ ${melt} float rim = pow( max( 0.0, 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ) ), 2.0 ), lines = 0.62 + 0.38 * sin( vP.y * 190.0 - uT * 5.0 ), run = smoothstep( 0.93, 1.0, sin( vP.y * 2.4 - uT * 1.7 ) );
      gl_FragColor = vec4( vec3( 0.16, 0.5, 1.0 ) * ( ( 0.1 + 0.5 * rim ) * lines + 0.35 * run ) + vec3( 0.5, 0.85, 1.0 ) * hot * 1.4, 1.0 ); }` })));
  const wire = new LineSegments(edges, w.d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec3 vP; uniform float uK, uT; void main(){ ${melt} gl_FragColor = vec4( vec3( 0.35, 0.75, 1.0 ) * ( 1.1 + hot * 2.0 ), 1.0 ); }` })));
  body.renderOrder = wire.renderOrder = 12; g.add(body, wire);
  const c = new Color('#5fb0ff');
  return { object: g, set: (k) => { uniforms.uK.value = k; }, update(t, _, stage) { uniforms.uT.value = t; stage.fx.lamp(c, g.position.x, 0.9, g.position.z + 0.8, 9 * Math.min(1, uniforms.uK.value * 1.4)); } };
};

/** A long wood screw, lying along x, its head to the left. */
function screw(b: Builder, metal: ReturnType<Workshop['paint']>, p: Parameters<Builder['add']>[2], k = 1) {
  const L = 0.085 * k, r = 0.0052 * k, pts: [number, number][] = [[0, 0], [r * 0.5, 0.006 * k]];
  // the thread, one turn after the other, sharp at its edge
  for (let y = 0.007 * k; y < L * 0.68; y += 0.0046 * k) { const s = Math.min(1, y / (0.016 * k)); pts.push([r * 0.7 * s, y], [r * 1.35 * s, y + 0.0016 * k], [r * 0.7 * s, y + 0.0022 * k]); }
  pts.push([r * 0.86, L * 0.7], [r * 0.86, L - 0.006 * k], [r * 2.3, L - 0.0008 * k], [r * 2.3, L], [r * 1.1, L], [r * 0.95, L - 0.003 * k], [0, L - 0.003 * k]);
  b.add(metal, lathe(pts, 16).rotateZ(H), p);
}
/** Four of them on the floor, where a lectern has stood. */
export const screws: ThingMaker = (w) => ({ object: w.build((b, m) => { for (const [x, z, ry] of [[-0.12, 0.03, 0.5], [0.05, -0.06, 2.4], [0.13, 0.07, -0.7], [-0.02, 0.11, 1.5]] as const) screw(b, m('chrome'), { x, y: 0.011, z, ry, rz: 0.07 }); }) });
/** One of them to be held between two fingers, its tip upwards. */
export const oneScrew: ThingMaker = (w) => ({ object: w.build((b, m) => { screw(b, m('chrome'), { rz: H }); }) });
/** The one with golden dust in its thread, much larger than life: it is only seen from close by. */
export const goldScrew: ThingMaker = (w) => {
  const g = w.build((b, m) => { screw(b, m('chrome'), { x: 0.17, y: 0.052, rz: 0.075 }, 4); }), dust = new Color('#ffd35c');
  g.add(w.build((b, m) => { for (let i = 0; i < 90; i++) { const a = i * 2.39996, r = 0.03 + 0.2 * Math.sqrt(i / 90); b.add(m('gold'), new SphereGeometry(0.0016 + (i % 5) * 0.0007, 5, 4), { x: Math.cos(a) * r * 1.4 - 0.03, y: i % 3 ? 0.002 : 0.05 + (i % 7) * 0.004, z: Math.sin(a) * r * (i % 3 ? 0.7 : 0.1) }); } }, false));
  return { object: g, update(t, dt, stage) { stage.fx.lamp(dust, g.position.x + 0.1, g.position.y + 0.55, g.position.z + 0.4, 3.2); if (Math.random() < dt * 9) stage.fx.particles.emit({ sprite: 'star', x: g.position.x + (Math.random() - 0.5) * 0.34, y: g.position.y + 0.05 + Math.random() * 0.06, z: g.position.z + 0.04, vx: 0, vy: 0.03, vz: 0, size: 0.018 + Math.random() * 0.03, life: 0.5, color: '#ffe08a', power: 3 + Math.sin(t), spin: 2 }); } };
};

/** Small yellow tents with numbers, as they stand wherever something has happened. */
export const markers: ThingMaker = (w) => ({ object: all(...[[-0.42, 0.22, 0.4], [0.35, -0.2, -0.3], [0.5, 0.34, -0.55], [-0.2, -0.36, 0.2]].map(([x, z, ry], i) => {
  const face = w.sheet(0.12, 0.15, 128, (c, a, h) => { c.fillStyle = '#f2c21a'; c.fillRect(0, 0, a, h); print(c, String(i + 1), a / 2, h * 0.47, { size: h * 0.8, weight: 800, color: '#15130c' }); }, { roughness: 0.5, back: true });
  const back = face.clone(); set(face, 0, 0.071, 0.028, -0.36); set(back, 0, 0.071, -0.028, -0.36, Math.PI); back.rotation.set(0.36, Math.PI, 0);
  return set(all(face, back), x, 0, z, 0, ry);
})) });

const receiptDraw = (c: CanvasRenderingContext2D, w: number, h: number) => {
  old(c, w, h, '#f4f1e6'); print(c, 'QUITTUNG', w / 2, h * 0.1, { size: h * 0.1, weight: 800 });
  c.fillStyle = '#55524a'; for (const y of [0.18, 0.62, 0.84]) c.fillRect(w * 0.08, h * y, w * 0.84, h * 0.006);
  for (const [i, [a, b]] of ([['1 × Rednerpult, Eiche', '0,00 €'], ['Abholung nachts', '0,00 €'], ['4 Schrauben, lose', '0,00 €']] as const).entries()) { print(c, a, w * 0.08, h * (0.27 + i * 0.115), { size: h * 0.068, weight: 500, align: 'left', max: w * 0.6 }); print(c, b, w * 0.92, h * (0.27 + i * 0.115), { size: h * 0.068, weight: 600, align: 'right' }); }
  print(c, 'SUMME', w * 0.08, h * 0.73, { size: h * 0.1, weight: 800, align: 'left' }); print(c, '0,00 €', w * 0.92, h * 0.73, { size: h * 0.12, weight: 800, align: 'right', color: '#a3141b' });
  print(c, 'Vielen Dank. Kein Umtausch.', w / 2, h * 0.92, { size: h * 0.055, weight: 500 });
};
/** On the floor, one corner in the air. */
export const receipt: ThingMaker = (w) => ({ object: all(set(w.sheet(0.17, 0.24, 640, receiptDraw, { back: true }), 0, 0.006, 0, -H + 0.03, 0, 0.12)) });

/** A card that stands on a table by itself. */
const tent = (w: Workshop, wide: number, high: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => { const f = w.sheet(wide, high, 512, draw, { back: true }), b = w.build((x, m) => { x.box(m('paper'), wide, high, 0.004); }); return all(set(f, 0, high / 2, 0.006, -0.2), set(b, 0, 0, -high * 0.2, 0.2)); };
export const homeCard: ThingMaker = (w) => ({ object: tent(w, 0.42, 0.24, (c, a, h) => { old(c, a, h, '#f7f3e8'); scrawl(c, 'Bin zu Hause.', a / 2, h * 0.38, h * 0.32, '#1b2a55', -0.03, a * 0.86); scrawl(c, 'Bitte weiterlaufen lassen', a / 2, h * 0.74, h * 0.16, '#1b2a55', -0.02, a * 0.86); }) });

/** A high table that somebody has put a cloth over. Under it something seems to be hidden that looks very much like a lectern. */
export const clothTable: ThingMaker = (w) => {
  const N = 72, R = 26, g = w.d.add(new CylinderGeometry(1, 1, 1, N, R, true)), p = g.getAttribute('position');
  // a rectangle with round corners at the top that falls in folds and gets wider towards the ground
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
    const v = j / R, a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c) ** 5 + Math.abs(s) ** 5, 1e-6) ** 0.2, fold = (Math.sin(a * 17 + Math.sin(a * 3) * 2) * 0.05 + Math.sin(a * 31 + 1) * 0.016) * Math.min(1, v * 1.9) + 0.13 * v * v;
    p.setXYZ(j * (N + 1) + i, c * k * 0.56 + c * fold, 1.115 * (1 - v) + 0.004 + (v > 0.97 ? Math.abs(Math.sin(a * 17)) * 0.012 : 0), s * k * 0.36 + s * fold);
  }
  g.computeVertexNormals();
  const cloth = new Mesh(g, w.paint('velvet')), top = w.build((b, m) => {
    const mics = new Assembly(); b.add(m('velvet'), slab(1.12, 0.72, 0.012, 0.06, 0.012, 4), { y: 1.107, rx: -H });
    for (const x of [-0.12, 0.12]) microphone(mics, m('steel'), m('dark'), { x, y: 1.125, z: 0.2, len: 0.31, lean: 0.24, side: -x * 0.4, r: 0.024 });
    mics.stamp(b, {}); mics.dispose();
  });
  (cloth.material as { side: number }).side = 2; cloth.castShadow = cloth.receiveShadow = true;
  return { object: all(cloth, top) };
};
/** What was under it. `set(1)` pulls the drawer out, and the card inside it stands up. */
export const drawerTable: ThingMaker = (w) => {
  const table = w.build((b, m) => {
    b.add(m('pine'), slab(1.12, 0.72, 0.03, 0.03, 0.006), { y: 1.06, rx: -H }).box(m('pine'), 0.98, 0.17, 0.02, { y: 0.88, z: -0.29 }).box(m('pine'), 0.02, 0.17, 0.58, { x: -0.48, y: 0.88 }).box(m('pine'), 0.02, 0.17, 0.58, { x: 0.48, y: 0.88 });
    for (const s of [-1, 1]) b.box(m('pine'), 0.25, 0.17, 0.02, { x: s * 0.36, y: 0.88, z: 0.29 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(m('pine'), 0.06, 0.9, 0.06, { x: x * 0.46, z: z * 0.27 });
    b.box(m('pine'), 0.9, 0.04, 0.03, { y: 0.22, z: -0.27 });
  });
  const drawer = w.build((b, m) => { b.box(m('pine'), 0.46, 0.012, 0.5, { z: 0.02 }).box(m('pine'), 0.012, 0.11, 0.5, { x: -0.23, z: 0.02 }).box(m('pine'), 0.012, 0.11, 0.5, { x: 0.23, z: 0.02 }).box(m('pine'), 0.46, 0.11, 0.012, { z: -0.23 }).box(m('pine'), 0.485, 0.155, 0.022, { y: -0.01, z: 0.275 }).add(m('brass'), new SphereGeometry(0.02, 14, 10), { y: 0.066, z: 0.305 }); });
  const card = w.sheet(0.4, 0.27, 1024, (c, a, h) => {
    old(c, a, h, '#faf6ea'); c.strokeStyle = '#b08a3a'; c.lineWidth = h * 0.012; c.strokeRect(h * 0.05, h * 0.05, a - h * 0.1, h * 0.9);
    print(c, 'EINLADUNG', a / 2, h * 0.24, { size: h * 0.2, weight: 800, color: '#8a1620' }); print(c, 'zur Pressekonferenz', a / 2, h * 0.43, { size: h * 0.12, weight: 600 }); print(c, 'Thema: wird nachgereicht', a / 2, h * 0.61, { size: h * 0.09, weight: 500 }); print(c, 'Ankündigung: entfällt', a / 2, h * 0.73, { size: h * 0.09, weight: 500 });
    print(c, 'Bitte nicht weitersagen', a / 2, h * 0.87, { size: h * 0.06, weight: 500, color: '#6a665c' });
  }, { back: true });
  const box = all(drawer, card); set(box, 0, 0.895, 0);
  const at = (k: number) => { box.position.z = 0.36 * Math.min(1, k * 1.6); const u = Math.min(1, Math.max(0, k * 2.4 - 1.4)); set(card, 0, 0.02 + 0.2 * u, 0.09 - 0.05 * u, -H + (H - 0.36) * u); };
  at(0);
  return { object: all(table, box), set: at };
};

const HUES = ['#31527a', '#7a2f33', '#3f6b52', '#c9c2b2', '#5b4a78', '#a8702c', '#2f3a44', '#8f9aa6'];
/** Studies, numbered on their backs, 26 of them from number 36 on. `set(1)` pulls out what sticks between number 48 and number 49. */
export const studies: ThingMaker = (w) => {
  const n = 26, first = 36, th = 0.046, g = new Group(), spines = w.picture(512, 1664, (c, a, h) => {
    for (let i = 0; i < n; i++) { const y = h - (i + 1) * (h / n), hh = h / n, light = i % 8 === 3 || i % 8 === 7; c.fillStyle = HUES[i % 8]; c.fillRect(0, y, a, hh); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, y + hh - 3, a, 3); print(c, tr('STUDIE {n}', { n: first + i }), a * 0.07, y + hh * 0.5, { size: hh * 0.66, weight: 800, align: 'left', color: light ? '#20242a' : '#f3efe4' }); print(c, ['vorläufig', 'ergänzt', 'Entwurf', 'Teil 2 von 9'][i % 4], a * 0.93, y + hh * 0.5, { size: hh * 0.4, weight: 500, align: 'right', color: light ? '#4a4f57' : '#cfc9ba' }); }
  });
  const back = w.d.add(w.paint('white').clone()); back.map = spines; back.color.set('#ffffff'); back.needsUpdate = true;
  const covers = HUES.map((h) => { const m = w.d.add(w.paint('white').clone()); m.color.set(h); return m; });
  const pile = (from: number, to: number) => { const o = w.build((b, m) => {
    for (let i = from; i < to; i++) {
      const j = Math.sin(i * 12.9) * 0.5, p = { x: j * 0.035, y: i * th, z: Math.cos(i * 7.7) * 0.02, ry: j * 0.13 }, s = plate([[-0.155, 0.001], [0.155, 0.001], [0.155, th - 0.002], [-0.155, th - 0.002]], 0.002), uv = s.getAttribute('uv'), q = s.getAttribute('position');
      for (let v = 0; v < uv.count; v++) uv.setXY(v, 0.5 + q.getX(v) / 0.31, (i + q.getY(v) / th) / n);
      b.box(covers[i % 8], 0.31, 0.004, 0.225, p).box(covers[i % 8], 0.31, 0.004, 0.225, { ...p, y: p.y + th - 0.005 }).box(m('paper'), 0.3, th - 0.01, 0.215, { ...p, y: p.y + 0.004, z: p.z - 0.003 }).add(back, s.translate(0, 0, 0.1135), p);
    }
  }); return o; };
  const note = all(set(w.sheet(0.27, 0.18, 1024, (c, a, h) => {
    old(c, a, h, '#f6d9dd'); print(c, 'LIEFERSCHEIN', a * 0.06, h * 0.15, { size: h * 0.17, weight: 800, align: 'left' }); print(c, 'Nr. 0815', a * 0.94, h * 0.15, { size: h * 0.09, weight: 500, align: 'right' }); c.fillStyle = '#6b4a50'; c.fillRect(a * 0.06, h * 0.28, a * 0.88, h * 0.01);
    print(c, '1 Pult, Eiche, gebraucht', a * 0.06, h * 0.45, { size: h * 0.16, weight: 700, align: 'left', max: a * 0.88 }); print(c, 'Empfänger:', a * 0.06, h * 0.72, { size: h * 0.11, weight: 500, align: 'left' }); scrawl(c, 'Süden', a * 0.62, h * 0.74, h * 0.3, '#1d3f9a', -0.06, a * 0.5);
  }, { back: true }), 0, -0.09, 0));
  const cut = 13; // number 49 lies on number 48
  g.add(pile(0, cut), pile(cut, n), note);
  // flat between the two while it slides, and it drops down over the others as soon as it is out
  const at = (k: number) => { const out = Math.min(1, k / 0.6), down = Math.max(0, (k - 0.45) / 0.55); set(note, 0.02, cut * th + 0.002, -0.07 + 0.2 * out, -H + (H - 0.22) * down * down * (3 - 2 * down), 0, -0.05 * k); };
  at(0);
  return { object: g, set: at };
};

/** The desk lamp size of things for the last chapter: a crate with everything on it that is needed for a repair. `set` draws the tick, 0..1. */
export const tools: ThingMaker = (w) => {
  const LINES = ['Glühbirne im Flur', 'Drucker, 2. Stock', 'Pult wackelt', 'Reform (irgendeine)', 'Uhr auf Winterzeit'], HH = 880;
  let done = 0;
  const draw = (c: CanvasRenderingContext2D, a: number, h: number) => {
    old(c, a, h, '#f7f4ea'); print(c, 'Dinge, die', a * 0.5, h * 0.08, { size: h * 0.066, weight: 800 }); print(c, 'liegen geblieben sind', a * 0.5, h * 0.145, { size: h * 0.066, weight: 800, max: a * 0.9 });
    for (const [i, l] of LINES.entries()) {
      const y = h * (0.29 + i * 0.135); c.strokeStyle = '#2a2c30'; c.lineWidth = 5; c.strokeRect(a * 0.08, y - h * 0.032, h * 0.064, h * 0.064); scrawl(c, l, a * 0.59, y, h * 0.052, '#22336b', -0.01);
      if (i === 2 && done > 0) { const x0 = a * 0.075, u = done; c.strokeStyle = '#b3141d'; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x0, y - 4); const v = Math.min(1, u / 0.35), z = Math.max(0, (u - 0.35) / 0.65); c.lineTo(x0 + 26 * v, y + 26 * v); if (z) c.lineTo(x0 + 26 + 78 * z, y + 26 - 92 * z); c.stroke(); }
    }
  };
  const list = w.sheet(0.24, 0.33, HH, draw), map = (list.material as MeshStandardMaterial).map as CanvasTexture, screwdriver = new Assembly();
  screwdriver.add(w.paint('red'), lathe([[0, 0], [0.013, 0.002], [0.017, 0.02], [0.0145, 0.05], [0.017, 0.085], [0.011, 0.105], [0.006, 0.11]], 14)).add(w.paint('chrome'), new CylinderGeometry(0.0034, 0.0034, 0.15, 10).translate(0, 0.18, 0)).add(w.paint('chrome'), plate([[-0.0055, 0.25], [0.0055, 0.25], [0.004, 0.275], [-0.004, 0.275]], 0.0022));
  const g = w.build((b, m) => {
    // a wooden crate, upside down
    for (let i = 0; i < 4; i++) b.box(m('pine'), 0.78, 0.1, 0.018, { y: 0.02 + i * 0.125, z: 0.27 }).box(m('pine'), 0.78, 0.1, 0.018, { y: 0.02 + i * 0.125, z: -0.27 }).box(m('pine'), 0.018, 0.1, 0.52, { x: -0.39, y: 0.02 + i * 0.125 }).box(m('pine'), 0.018, 0.1, 0.52, { x: 0.39, y: 0.02 + i * 0.125 });
    for (let i = 0; i < 5; i++) b.box(m('pine'), 0.8, 0.018, 0.1, { y: 0.515, z: -0.228 + i * 0.114 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(m('pine'), 0.035, 0.5, 0.035, { x: x * 0.365, z: z * 0.245 });
    // the flask with its cup
    b.add(m('steel'), lathe([[0, 0], [0.043, 0], [0.045, 0.01], [0.045, 0.2], [0.034, 0.225], [0.034, 0.24]], 26), { x: -0.27, y: 0.533, z: -0.08 }).add(m('red'), lathe([[0.0455, 0.05], [0.0465, 0.052], [0.0465, 0.15], [0.0455, 0.152]], 26), { x: -0.27, y: 0.533, z: -0.08 }).add(m('dark'), lathe([[0.036, 0.232], [0.036, 0.262], [0.03, 0.27], [0, 0.27]], 22), { x: -0.27, y: 0.533, z: -0.08 });
    b.add(m('steel'), lathe([[0, 0.004], [0.03, 0.004], [0.036, 0.058], [0.038, 0.06], [0.037, 0], [0, 0]], 22), { x: -0.17, y: 0.533, z: 0.12 }).add(m('walnut'), new CylinderGeometry(0.033, 0.033, 0.002, 18), { x: -0.17, y: 0.577, z: 0.12 });
    screwdriver.stamp(b, { x: 0.09, y: 0.551, z: 0.2, rz: H, ry: 0.35 }); screwdriver.dispose();
    b.box(m('board'), 0.27, 0.008, 0.37, { x: 0.18, y: 0.533, z: -0.05, ry: -0.12 }).box(m('steel'), 0.1, 0.014, 0.03, { x: 0.2, y: 0.541, z: -0.215, ry: -0.12 });
  });
  list.position.set(0.18, 0.5435, -0.045); list.rotation.set(-H, 0, -0.12); g.add(list);
  const steam = { sprite: 'smoke', additive: false, vx: 0.01, vz: 0, size: 0.03, grow: 3.4, life: 1.5, color: '#cfd6de', alpha: 0.12, drag: 0.4 } as const;
  return {
    object: g,
    set: (k) => { if (Math.abs(k - done) < 0.02 && k !== 1 && k !== 0) return; done = k; const cv = map.image as HTMLCanvasElement; draw(cv.getContext('2d')!, cv.width, cv.height); map.needsUpdate = true; },
    update(_, dt, stage) { if (Math.random() < dt * 5) stage.fx.particles.emit({ ...steam, x: g.position.x - 0.17, y: 0.61, z: g.position.z + 0.12, vy: 0.13 }); },
  };
};

/** A ring binder for everything there is no time for now, and what has been in it for half a year. */
export const binder: ThingMaker = (w) => {
  const back = w.sheet(0.075, 0.3, 512, (c, a, h) => { c.fillStyle = '#23272e'; c.fillRect(0, 0, a, h); c.fillStyle = '#efe9da'; c.fillRect(a * 0.12, h * 0.08, a * 0.76, h * 0.55); c.save(); c.translate(a / 2, h * 0.355); c.rotate(-H); print(c, 'SPÄTER', 0, 0, { size: a * 0.62, weight: 800, color: '#a3141b', max: h * 0.5 }); c.restore(); c.fillStyle = '#0c0d0f'; c.beginPath(); c.arc(a / 2, h * 0.82, a * 0.24, 0, 7); c.fill(); c.strokeStyle = '#c9d0d8'; c.lineWidth = a * 0.06; c.stroke(); });
  const letter = w.sheet(0.24, 0.17, 768, (c, a, h) => { old(c, a, h, '#f3ead2'); print(c, 'ANMELDUNG', a / 2, h * 0.27, { size: h * 0.2, weight: 800 }); print(c, 'Gipfeltreffen, 3 Gäste', a / 2, h * 0.52, { size: h * 0.15, weight: 600, max: a * 0.88 }); print(c, 'Eingang: vor einem halben Jahr', a / 2, h * 0.76, { size: h * 0.115, weight: 600, color: '#a3141b', max: a * 0.88 }); }, { back: true });
  const g = w.build((b, m) => { b.box(m('dark'), 0.078, 0.315, 0.285, { z: -0.003 }).box(m('paper'), 0.06, 0.29, 0.27, { z: -0.02, y: 0.012 }); for (const s of [-1, 1]) b.box(m('dark'), 0.075, 0.315, 0.285, { x: s * 0.12, z: -0.004, rz: s * -0.02 }); });
  g.add(set(back, 0, 0.158, 0.1415)); letter.rotation.set(0, H - 0.3, 0);
  const at = (k: number) => { letter.position.set(0.006, 0.2 + 0.19 * k, -0.02); letter.rotation.set(-0.12 * k, H * (1 - k) + 0.12 * k, 0.05); };
  at(0); g.add(letter);
  return { object: g, set: at };
};

/** Two strips of tape on the floor: here somebody has to stand. */
export const cross: ThingMaker = (w) => ({ object: w.build((b, m) => { b.box(m('yellow'), 0.62, 0.003, 0.05, { ry: 0.785 }).box(m('yellow'), 0.62, 0.0034, 0.05, { ry: -0.785 }); }, false) });

/** A mat of a judo hall, four pieces. */
export const mat: ThingMaker = (w) => ({ object: w.build((b, m) => { for (const [x, z, c] of [[-0.5, -0.5, 'red'], [0.5, -0.5, 'green'], [-0.5, 0.5, 'green'], [0.5, 0.5, 'red']] as const) b.box(m(c), 0.99, 0.045, 0.99, { x, z }); }) });

/** A chair one could fall asleep in. */
export const chair: ThingMaker = (w) => ({
  object: w.build((b, m) => {
    const y = 0.4;
    b.add(m('velvet'), slab(0.56, 0.54, 0.09, 0.07, 0.02), { y: y + 0.02, z: 0.02, rx: -H }).add(m('velvet'), slab(0.52, 0.86, 0.07, 0.08, 0.02), { y: y + 0.52, z: -0.3, rx: -0.1 });
    for (const s of [-1, 1]) {
      b.box(m('gold'), 0.045, 1.42, 0.05, { x: s * 0.31, z: -0.33, rx: -0.07 }).add(m('gold'), new SphereGeometry(0.045, 14, 10), { x: s * 0.31, y: 1.46, z: -0.43 }).box(m('gold'), 0.045, 0.62, 0.045, { x: s * 0.31, z: 0.27 }).box(m('velvet'), 0.055, 0.04, 0.5, { x: s * 0.31, y: 0.63, z: 0 }).box(m('gold'), 0.04, 0.05, 0.56, { x: s * 0.31, y: 0.34, z: -0.03 });
    }
    b.box(m('gold'), 0.62, 0.05, 0.04, { y: 1.3, z: -0.42 }).box(m('gold'), 0.62, 0.05, 0.04, { y: 0.34, z: 0.27 });
  }),
});

/**
 * The table of the summit: fourteen metres along z, and at its far end another dialling code. `set(k)` is how many metres the two halves
 * have been moved apart after somebody has sawn it through.
 */
export const LONG = 14;
export const longTable: ThingMaker = (w) => {
  const half = (s: 1 | -1) => w.build((b, m) => {
    const L = LONG / 2, mid = (s * L) / 2;
    b.box(m('walnut'), 1.24, 0.06, L, { y: 0.72, z: mid }).box(m('brass'), 0.9, 0.002, 0.012, { y: 0.78, z: s * (L - 0.2) });
    for (const x of [-1, 1]) b.box(m('brass'), 0.012, 0.002, L - 0.2, { x: x * 0.45, y: 0.78, z: mid }).box(m('walnut'), 0.05, 0.1, L, { x: x * 0.52, y: 0.62, z: mid });
    for (let i = 0; i < 3; i++) { const z = s * (0.7 + i * 2.8); b.add(m('walnut'), lathe([[0.24, 0], [0.26, 0.04], [0.12, 0.1], [0.085, 0.3], [0.13, 0.5], [0.2, 0.62]], 18), { z }); }
    // what lies on it: for nobody
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) { const z = s * (0.8 + i * 1.32); b.box(m('paper'), 0.17, 0.005, 0.24, { x: x * 0.4, y: 0.78, z, ry: x * 0.05 }).add(m('chrome'), lathe([[0.022, 0], [0.026, 0.09], [0.024, 0.09], [0.02, 0.004], [0, 0.004]], 14), { x: x * 0.3, y: 0.78, z: z + 0.17 }); }
  });
  const a = half(1), b = half(-1);
  return { object: all(a, b), set: (k) => { a.position.z = k / 2; b.position.z = -k / 2; a.rotation.y = k * 0.03; b.rotation.y = -k * 0.04; } };
};
/** A sign on a foot, for whatever there is to say. */
export const placard = (lines: [string, number, string?][], o: { w?: number; h?: number; y?: number; bg?: string; fg?: string; pole?: Paint } = {}): ThingMaker => (w) => {
  const W = o.w ?? 0.6, HH = o.h ?? 0.4, y = o.y ?? 1.1, face = w.sheet(W, HH, 768, (c, a, h) => {
    c.fillStyle = o.bg ?? '#f4f1e8'; c.fillRect(0, 0, a, h); c.strokeStyle = o.fg ?? '#1a1a1c'; c.lineWidth = h * 0.022; c.strokeRect(h * 0.045, h * 0.045, a - h * 0.09, h * 0.91);
    const sum = lines.reduce((s, l) => s + l[1], 0); let at = (h - sum * h) / 2; for (const [t, size, col] of lines) { print(c, t, a / 2, at + (size * h) / 2, { size: size * h * 0.84, weight: size > 0.17 ? 800 : 600, color: col ?? o.fg ?? '#1a1a1c', max: a * 0.88 }); at += size * h; }
  }, { roughness: 0.5 });
  const g = w.build((b, m) => { b.box(m('iron'), W + 0.03, HH + 0.03, 0.02, { y: y - HH / 2 - 0.015, z: -0.012 }); if (y - HH / 2 > 0.1) b.cyl(m(o.pole ?? 'iron'), 0.014, 0.014, y - HH / 2, 12).cyl(m('iron'), 0.17, 0.19, 0.03, 28); });
  g.add(set(face, 0, y, 0.002));
  return { object: g };
};
/** A big saw, still stuck in what it has cut. */
export const saw: ThingMaker = (w) => ({
  object: w.build((b, m) => {
    const L = 1.5, n = 46, top: [number, number][] = [[-L / 2, 0.02], [L / 2, 0.02]], teeth: [number, number][] = [];
    for (let i = 0; i < n; i++) { const x = L / 2 - (i / n) * L, y = -0.13 - 0.035 * Math.cos((x / L) * Math.PI); teeth.push([x, y], [x - L / n / 2, y - 0.022]); }
    b.add(m('steel'), plate([...top, ...teeth, [-L / 2, -0.1]], 0.004), { y: 0.92, rz: 0.05 });
    for (const s of [-1, 1]) b.add(m('pine'), new CapsuleGeometry(0.018, 0.2, 4, 12), { x: s * (L / 2 + 0.02), y: 0.97 + s * 0.038 });
    b.add(m('pine'), new SphereGeometry(1, 26, 8).scale(0.34, 0.05, 0.15)); for (let i = 0; i < 170; i++) { const a = i * 2.39996, r = 0.72 * Math.sqrt(i / 170); b.box(m('pine'), 0.008 + (i % 4) * 0.004, 0.004, 0.006, { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.45, ry: i }); }
  }),
});
/** What the interpreters go to and fro with: a bicycle, with a headset over its handlebar. */
export const bicycle: ThingMaker = (w) => ({
  object: w.build((b, m) => {
    const tube = (x0: number, y0: number, x1: number, y1: number, r: number, p: Paint, z0 = 0, z1 = 0) => { const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), g = new CylinderGeometry(r, r, len, 10), v = new Assembly(); v.add(m(p), g, { rz: Math.atan2(y1 - y0, x1 - x0) - H, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, rx: Math.atan2(z1 - z0, Math.hypot(x1 - x0, y1 - y0)) }); v.stamp(b, {}); v.dispose(); };
    for (const x of [-0.52, 0.54]) {
      b.add(m('rubber'), new TorusGeometry(0.335, 0.017, 10, 44), { x, y: 0.352 }).add(m('chrome'), new TorusGeometry(0.315, 0.009, 6, 44), { x, y: 0.352 }).add(m('chrome'), new CylinderGeometry(0.022, 0.022, 0.09, 12), { x, y: 0.352, rx: H });
      for (let i = 0; i < 9; i++) b.add(m('chrome'), new CylinderGeometry(0.0014, 0.0014, 0.63, 4), { x, y: 0.352, rz: (i / 9) * Math.PI });
    }
    for (const [x0, y0, x1, y1, r] of [[-0.05, 0.3, -0.2, 0.86, 0.016], [-0.17, 0.76, 0.36, 0.8, 0.016], [-0.05, 0.3, 0.39, 0.7, 0.018], [0.33, 0.93, 0.43, 0.6, 0.02], [-0.52, 0.352, -0.05, 0.3, 0.011], [-0.52, 0.352, -0.165, 0.74, 0.01], [0.43, 0.6, 0.54, 0.352, 0.014]] as const) tube(x0, y0, x1, y1, r, 'red');
    tube(0.33, 0.93, 0.31, 1.03, 0.012, 'chrome'); b.add(m('chrome'), new CylinderGeometry(0.0115, 0.0115, 0.56, 10), { x: 0.29, y: 1.04, rx: H });
    for (const s of [-1, 1]) b.add(m('dark'), new CylinderGeometry(0.016, 0.016, 0.11, 12), { x: 0.29, y: 1.04, z: s * 0.23, rx: H });
    b.add(m('dark'), new SphereGeometry(1, 18, 12).scale(0.14, 0.035, 0.075), { x: -0.22, y: 0.9 }).add(m('chrome'), new TorusGeometry(0.095, 0.007, 6, 28), { x: -0.05, y: 0.3, z: 0.05 }).cyl(m('chrome'), 0.008, 0.008, 0.3, 8, { x: -0.06, z: -0.06, rx: -0.3 });
    // the headset hangs over the grip, its microphone sticks out
    b.add(m('dark'), new TorusGeometry(0.085, 0.009, 8, 26, Math.PI), { x: 0.29, y: 0.965, z: 0.2, ry: 0.3 });
    for (const s of [-1, 1]) b.add(m('dark'), new CylinderGeometry(0.036, 0.036, 0.028, 18), { x: 0.29 + s * 0.082, y: 0.95, z: 0.2 - s * 0.024, rz: H, ry: 0.3 });
    b.add(m('steel'), new CylinderGeometry(0.003, 0.003, 0.13, 6), { x: 0.42, y: 0.93, z: 0.18, rz: 1.1 }).add(m('red'), new SphereGeometry(0.012, 10, 8), { x: 0.475, y: 0.955, z: 0.18 });
    // carrier with a sign
    b.box(m('steel'), 0.3, 0.012, 0.13, { x: -0.5, y: 0.73 });
  }),
});
