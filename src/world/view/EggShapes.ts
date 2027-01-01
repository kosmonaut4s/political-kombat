import { type BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, type Group, IcosahedronGeometry, LatheGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { tr } from '@/i18n';
import { EXCUSES } from '../guide/eggs';
import { box, egg, type Rgb } from './city/LifeShape';
import { block, form, hill, type Kit, part, ramp, rgb, write } from './EggKit';

/** What one of them is told in every picture. */
export interface Act {
  /** seconds since somebody has used it, -1 while nothing happens; seconds in general */ t: number; time: number;
  /** where the nearest one is, seen from it: to the side and in front of it */ x: number; z: number;
  /** the player looks at it */ seen: boolean;
  /** how often it has been used */ n: number;
}
export type Make = (k: Kit) => (a: Act) => void;

const TAU = Math.PI * 2, STEEL = rgb('#8d949f'), DARK = rgb('#22252d'), STONE = rgb('#b9b2a4'), GOLD = rgb('#f2b632'), RED = rgb('#c8202f'), WHITE = rgb('#ece8dd'), GREEN = rgb('#2f8f57'), BLUE = rgb('#2b5fae'), YELLOW = rgb('#ffc928'), WOOD = rgb('#7a4a26'), SKIN = rgb('#e2a987');
export const cyl = (top: number, foot: number, h: number, x: number, y: number, z: number, n = 20) => new CylinderGeometry(top, foot, h, n).translate(x, y + h / 2, z);
export const ring = (r: number, thick: number, x: number, y: number, z: number, flat = false, n = 28) => { const g = new TorusGeometry(r, thick, 10, n); if (flat) g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
export const turned = (points: readonly (readonly [number, number])[], n = 24) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), n);
/** Pseudo-random and always the same: 0 to 1. */
const dice = (i: number, salt = 0) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); };
const between = (a: number, b: number, k: number) => a + (b - a) * k;

const telefon: Make = (k) => {
  const P = rgb('#0f6b70'), post = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((z) => part(block(0.08, 2.2, 0.08, x, 0.06, z), P)));
  k.shade(2, 2);
  k.solid([...post, part(block(1.12, 0.08, 1.12, 0, 0, 0), DARK), part(block(1.16, 0.3, 1.16, 0, 2.24, 0, 0.06), P), part(turned([[0.5, 2.54], [0.36, 2.64], [0, 2.7]]), P), part(block(0.92, 2.1, 0.03, 0, 0.1, -0.49), rgb('#14343a')),
    ...[0.72, 1.4].flatMap((y) => [part(block(1, 0.035, 0.035, 0, y, -0.5), P), part(block(0.035, 0.035, 1, -0.5, y, 0), P), part(block(0.035, 0.035, 1, 0.5, y, 0), P)]),
    part(block(0.44, 0.62, 0.16, 0, 1.02, -0.4), DARK), part(block(0.5, 0.05, 0.3, 0, 0.94, -0.34), STEEL), ...Array.from({ length: 12 }, (_, i) => part(block(0.055, 0.045, 0.03, -0.02 + (i % 3) * 0.075, 1.1 + Math.floor(i / 3) * 0.06, -0.31, 0.01), i === 10 ? RED : WHITE, 0.15)), part(block(0.012, 0.4, 0.012, -0.15, 0.72, -0.3), DARK)]);
  for (const x of [-0.5, 0.5]) k.clear(new PlaneGeometry(0.94, 2.1).rotateY(Math.PI / 2).translate(x, 1.2, 0), '#4ad0ff', 0.07);
  const name = (c: CanvasRenderingContext2D, w: number, h: number) => { c.fillStyle = '#031416'; c.fillRect(0, 0, w, h); c.shadowColor = '#7dfff2'; c.shadowBlur = 14; write(c, 'TELEFON', w / 2, h * 0.54, h * 0.94, w * 0.9, '#c9fffa'); c.shadowBlur = 0; };
  for (const [x, z, r] of [[0, 0.61, 0], [0.61, 0, Math.PI / 2], [-0.61, 0, -Math.PI / 2]]) { const s = k.screen(0.94, 0.22, 512, name, 0, { bright: 1.4 }); s.mesh.position.set(x, 2.39, z); s.mesh.rotation.y = r; }
  const says = k.screen(0.36, 0.17, 256, (c, w, h, s) => { c.fillStyle = '#04180c'; c.fillRect(0, 0, w, h); write(c, s === 'on' ? 'VERBUNDEN' : s ? 'WARTEPLATZ' : 'BITTE ABHEBEN', w / 2, h * (s && s !== 'on' ? 0.27 : 0.5), h * (s && s !== 'on' ? 0.32 : 0.42), w * 0.9, '#77ff9e'); if (s && s !== 'on') write(c, String(s), w / 2, h * 0.68, h * 0.52, w * 0.9, '#d8ffe2'); }, 0, { bright: 1.5 }); says.mesh.position.set(0, 1.5, -0.315);
  const arm = k.joint(-0.15, 1.3, -0.3); k.solid([part(block(0.05, 0.26, 0.05, 0, -0.13, 0.02, 0.02), rgb('#101216')), part(cyl(0.045, 0.045, 0.05, 0, -0.16, 0.035, 14), rgb('#101216')), part(cyl(0.045, 0.045, 0.05, 0, 0.1, 0.035, 14), rgb('#101216'))], arm);
  const hole = k.swirl(0.98, '#7a2bff', '#35e8ff'), glow = k.halo('#6a7bff', 4, 0, 1.2, 0.3), lamp = k.halo('#7dfff2', 1.6, 0, 2.4, 1); hole.mesh.position.set(0, 1.18, 0.52); hole.mesh.scale.set(0.5, 1, 1);
  return ({ t, time }) => {
    const rings = t < 0 && time % 5 < 1.1 ? Math.sin(time * 70) * 0.05 : 0, up = hill(t, 0, 0.5, 8.4, 9.2);
    arm.position.set(-0.15 + up * 0.1, 1.3 + up * 0.18 + Math.abs(rings) * 0.3, -0.3 + up * 0.3); arm.rotation.z = rings + up * (0.5 + Math.sin(time * 3) * 0.12); lamp.power(0.35 + (rings ? 0.4 : 0));
    says.put(t < 0.5 ? 0 : t < 4.3 ? Math.max(1, Math.round(4711 * (1 - ramp(t, 0.6, 4.2)))) : 'on'); hole.open(0.97 * hill(t, 4.4, 5.2, 8, 8.7)); glow.power(hill(t, 4.4, 5, 8, 8.7) * (0.7 + Math.sin(time * 9) * 0.1));
  };
};

const nummer: Make = (k) => {
  k.shade(1.1, 1.1); k.solid([part(cyl(0.3, 0.32, 0.06, 0, 0, 0, 28), DARK), part(cyl(0.05, 0.06, 0.85, 0, 0.05, 0), STEEL), part(block(0.5, 0.52, 0.28, 0, 0.86, 0, 0.09), rgb('#e4532b')), part(block(0.26, 0.05, 0.04, 0, 0.98, 0.14, 0.01), rgb('#0c0d11')), part(new SphereGeometry(0.06, 16, 10).scale(1, 1, 0.5).translate(0, 1.13, 0.15), GREEN, 0.8), part(block(0.62, 0.3, 0.06, 0, 1.5, 0), DARK), part(cyl(0.02, 0.02, 0.16, 0, 1.36, 0), STEEL)]);
  const s = k.screen(0.56, 0.25, 384, (c, w, h, n) => { c.fillStyle = '#120203'; c.fillRect(0, 0, w, h); write(c, n ? 'DEINE NUMMER' : 'AUFGERUFEN', w * 0.5, h * 0.22, h * 0.28, w * 0.9, '#ffb3a0'); write(c, n ? '9.000.001' : '12', w / 2, h * 0.65, h * 0.62, w * 0.92, '#ff4b33', 900); }, 0, { bright: 1.5 }); s.mesh.position.set(0, 1.65, 0.035);
  const title = k.screen(0.4, 0.1, 256, (c, w, h) => { c.fillStyle = '#e4532b'; c.fillRect(0, 0, w, h); write(c, 'BITTE ZIEHEN', w / 2, h / 2, h * 0.8, w * 0.94, '#fff6e8'); }); title.mesh.position.set(0, 1.27, 0.145);
  const N = k.fine ? 150 : 80, S = 13 / N, paper = k.swarm(N, 0.1, S * 1.3, (c, w, h) => { c.fillStyle = '#fbf6e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4532b'; c.fillRect(0, 0, w, h * 0.1); write(c, '9.000.001', w / 2, h * 0.55, h * 0.4, w * 0.9, '#20232c'); }, 0.85), at = new Vector3(), to = new Vector3();
  /** the way of the strip: out, down in a bow, and in a spiral over the ground */
  const way = (l: number, o: Vector3) => { if (l < 1.25) { const u = l / 1.25; o.set(0, 1 - u * u * 0.96 + Math.sin(u * Math.PI) * 0.06, 0.16 + Math.sin(u * 1.57) * 0.5); return; } const a = (l - 1.25) / 0.95, r = 0.3 + a * 0.085; o.set(Math.sin(a) * r, 0.05 + 0.025 * Math.sin(l * 9), 1 - Math.cos(a) * r - 0.04); };
  return ({ t, time }) => {
    s.put(t > 0.2 && t < 8.6 ? 1 : 0); const long = 13 * (t < 0 ? 0.006 : ramp(t, 0.2, 6.4) * (1 - ramp(t, 7.9, 9.1)) + 0.006);
    for (let i = 0; i < N; i++) { const l = i * S; if (l > long + S) { paper.set(i, 0, 1, 0, 0, 0, 0, 0); continue; } way(l, at); way(l + 0.02, to); to.sub(at).normalize(); const flat = l > 1.25; paper.set(i, at.x, at.y + Math.sin(time * 4 + i) * 0.004, at.z, flat ? -Math.PI / 2 : Math.PI - Math.atan2(to.z, to.y), 0, flat ? Math.atan2(-to.x, -to.z) : 0); }
    paper.done();
  };
};

const vorhang: Make = (k) => {
  const V = rgb('#5a1220'); k.shade(3, 1.6);
  k.solid([part(block(2.1, 0.9, 0.8, 0, 0, 0), V), part(block(0.36, 1.3, 0.8, -0.87, 0.9, 0), V), part(block(0.36, 1.3, 0.8, 0.87, 0.9, 0), V), part(block(2.2, 0.34, 0.86, 0, 2.14, 0), V), part(box(1.5, 1.3, 0.04, 0, 1.5, -0.36), DARK), part(block(1.44, 0.05, 0.7, 0, 0.88, 0), WOOD), ...[-1, 1].flatMap((s) => [part(ring(0.09, 0.025, s * 0.87, 2.3, 0.44), GOLD, 0.3), part(cyl(0.07, 0.07, 1.24, s * 0.72, 0.92, 0.4, 14), GOLD, 0.15), part(egg(0.11, 0.06, 0.11, s * 0.72, 2.16, 0.4), GOLD, 0.2)]), part(block(2.14, 0.05, 0.84, 0, 0.84, 0.02), GOLD, 0.2), part(ring(0.3, 0.05, 0, 2.48, 0.3, false, 20), GOLD, 0.25)]);
  const back = k.screen(1.4, 1.22, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#22305e'); g.addColorStop(1, '#b7643c'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe9b0'; c.beginPath(); c.arc(w * 0.76, h * 0.25, h * 0.1, 0, TAU); c.fill();
    c.fillStyle = '#14182c'; for (let i = 0; i < 11; i++) { const x = (i * w) / 11, b = h * (0.35 + dice(i) * 0.35); c.fillRect(x, h - b, w / 11 + 1, b); c.fillStyle = '#ffd37a'; for (let j = 0; j < 8; j++) if (dice(i, j) > 0.5) c.fillRect(x + 8 + (j % 3) * 11, h - b + 12 + Math.floor(j / 3) * 18, 5, 8); c.fillStyle = '#14182c'; }
  }, 0, { bright: 0.7 }); back.mesh.position.set(0, 1.52, -0.33);
  const sign = k.screen(1.6, 0.2, 512, (c, w, h) => { c.fillStyle = '#1b0508'; c.fillRect(0, 0, w, h); write(c, 'HEUTE: ABGELEHNT', w / 2, h * 0.54, h * 0.78, w * 0.95, '#ffd98a'); }, 0, { bright: 1.2 }); sign.mesh.position.set(0, 2.31, 0.435);
  const folds = () => { const g = new PlaneGeometry(0.74, 1.24, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 44) * 0.035); g.computeVertexNormals(); return g; };
  const left = k.joint(-0.7, 1.52, 0.3), right = k.joint(0.7, 1.52, 0.3); k.solid([part(folds().translate(0.36, 0, 0), RED, 0.25)], left); k.solid([part(folds().translate(-0.36, 0, 0), RED, 0.25)], right);
  const hero = k.joint(0, 0.93, 0.02); k.solid([part(cyl(0.17, 0.18, 0.13, 0, 0, 0, 24), rgb('#c02334'), 0.15), part(turned([[0.17, 0.13], [0.06, 0.22], [0.045, 0.32], [0.09, 0.42], [0.11, 0.5], [0.08, 0.58], [0, 0.61]]), WOOD, 0.25), ...[-1, 1].map((s) => part(egg(0.022, 0.03, 0.015, s * 0.04, 0.51, 0.1), WHITE, 1)), ...[-1, 1].map((s) => part(egg(0.01, 0.014, 0.01, s * 0.04, 0.51, 0.117), DARK))], hero);
  const spot = k.halo('#ffe6b0', 1.9, 0, 1.4, 0.2), beam = k.clear(new ConeGeometry(0.42, 1.2, 24, 1, true).translate(0, 1.5, 0.02), '#ffe2a0', 0.2, k.group, 1), flowers = k.beads(16, new IcosahedronGeometry(0.035), ['#ff5d8f', '#ffd23c', '#ff8a3c']);
  return ({ t, time }) => {
    const open = hill(t, 0.5, 1.8, 8.4, 9.6), peek = t < 0 ? Math.max(0, Math.sin(time * 0.7)) ** 6 * 0.1 : 0; left.scale.x = 1 - 0.78 * open - peek; right.scale.x = 1 - 0.78 * open;
    const hop = (a: number) => (t > a && t < a + 0.6 ? Math.sin(((t - a) / 0.6) * Math.PI) : 0); hero.position.set(between(-0.5, 0, ramp(t, 1.8, 3.8)), 0.93 + 0.2 * (hop(1.8) + hop(2.7) + hop(3.6)), 0.02); hero.rotation.x = 1.0 * (hill(t, 4.8, 5.3, 5.8, 6.2) + hill(t, 6.4, 6.9, 7.4, 7.8)); hero.rotation.y = Math.sin(time * 2) * 0.15;
    spot.power(open * 0.5); beam.visible = open > 0.05; for (let i = 0; i < 16; i++) { const s = (t - 5 - dice(i) * 1.4) / 1; if (t < 0 || s < 0 || t > 9.6) flowers.set(i, 0, 1, 0, 0, 0, 0, 0); else { const u = Math.min(1, s); flowers.set(i, between((dice(i, 1) - 0.5) * 2.4, (dice(i, 2) - 0.5) * 1.1, u), 0.96 + Math.sin(u * Math.PI) * 0.8, between(1.8, 0.1 + dice(i, 3) * 0.2, u), s, s); } } flowers.done();
  };
};

const tuer: Make = (k) => {
  const COLOURS = ['#8a2f2b', '#24606b', '#b88a2c', '#4b3a72'], leaves: Group[] = []; k.shade(2.4, 1.2);
  k.solid([part(block(1.5, 0.08, 0.5, 0, 0, 0), STONE)]); let to = k.joint(0, 0.08, 0.1);
  COLOURS.forEach((colour, i) => {
    // every one stands in the opening of the one before it
    const P = rgb('#e6dfce'); k.solid([part(block(0.13, 2.25, 0.2, -0.6, 0, -0.1), P), part(block(0.13, 2.25, 0.2, 0.6, 0, -0.1), P), part(block(1.33, 0.13, 0.2, 0, 2.18, -0.1), P), part(box(1.1, 2.2, 0.02, 0, 1.1, -0.19), rgb('#191322'), 0.2)], to);
    const hinge = k.joint(-0.53, 0, -0.03, to), C = rgb(colour), L = C.map((v) => v * 1.7) as unknown as Rgb; leaves.push(hinge);
    k.solid([part(block(1.04, 2.16, 0.05, 0.53, 0.01, 0, 0.01), C), ...[[0.28, 1.35], [0.78, 1.35], [0.28, 0.75], [0.78, 0.75], [0.28, 0.2], [0.78, 0.2]].map(([x, y]) => part(block(0.36, y > 1.3 ? 0.62 : 0.44, 0.02, x, y, 0.028, 0.02), L)), part(cyl(0.035, 0.035, 0.03, 0, 0, 0, 16).rotateX(Math.PI / 2).translate(0.94, 1.04, 0.05), GOLD, 0.3), part(egg(0.045, 0.045, 0.045, 0.94, 1.04, 0.11, 14, 10), GOLD, 0.35), part(cyl(0.035, 0.035, 0.03, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(0.53, 1.62, 0.042), GOLD, 0.6)], hinge);
    const plate = k.screen(0.42, 0.14, 256, (c, w, h) => { c.fillStyle = '#f0e7d2'; c.fillRect(0, 0, w, h); write(c, i ? 'AUCH EINGANG' : 'EINGANG', w / 2, h * 0.54, h * 0.74, w * 0.9, '#2a2320'); }, 0, { to: hinge }); plate.mesh.position.set(0.53, 1.96, 0.05);
    const inner = k.joint(0, 0, -0.06, to); inner.scale.setScalar(0.74); to = inner;
  });
  const end = k.screen(1, 1.3, 384, (c, w, h) => { c.fillStyle = '#f6c21c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#15171c'; c.lineWidth = 16; c.strokeRect(16, 16, w - 32, h - 32); write(c, 'BITTE DEN', w / 2, h * 0.2, h * 0.13, w * 0.8, '#15171c'); write(c, 'HAUPTEINGANG', w / 2, h * 0.36, h * 0.16, w * 0.86, '#15171c', 900); write(c, 'BENUTZEN', w / 2, h * 0.52, h * 0.13, w * 0.8, '#15171c'); c.fillStyle = '#15171c'; c.beginPath(); c.moveTo(w * 0.12, h * 0.77); c.lineTo(w * 0.42, h * 0.64); c.lineTo(w * 0.42, h * 0.72); c.lineTo(w * 0.86, h * 0.72); c.lineTo(w * 0.86, h * 0.82); c.lineTo(w * 0.42, h * 0.82); c.lineTo(w * 0.42, h * 0.9); c.fill(); }, 0, { to, bright: 1.1 }); end.mesh.position.set(0, 1.05, -0.12);
  const glow = k.halo('#ffd27a', 1.8, 0, 1, 0.3);
  return ({ t, time }) => {
    leaves.forEach((g, i) => { g.rotation.y = -(1.75 * hill(t, 0.2 + i * 1.4, 1.3 + i * 1.4, 8.2 - i * 0.25, 9.2 - i * 0.2) + (t < 0 && !i ? 0.12 * Math.max(0, Math.sin(time * 0.9)) ** 3 : 0)); }); glow.power(0.45 * hill(t, 5, 5.8, 7.4, 8.2) + (t < 0 ? 0.1 : 0));
  };
};

const paper1998 = (c: CanvasRenderingContext2D, w: number, h: number) => form(c, w, h, 'ANTRAG', 'EINGANG 1998');
const sheet = (c: CanvasRenderingContext2D, w: number, h: number) => form(c, w, h, 'FORMULAR', 'VERTAGT');

const gully: Make = (k) => {
  k.solid([part(ring(0.47, 0.05, 0, 0.02, 0, true, 40), STEEL)]); const hole = k.swirl(0.46, '#0d6b3c', '#8dffb0'); hole.mesh.rotation.x = -Math.PI / 2; hole.mesh.position.y = 0.03;
  const lid = k.joint(0, 0.05, 0); k.solid([part(cyl(0.44, 0.44, 0.05, 0, 0, 0, 40), DARK)], lid);
  const top = k.screen(0.86, 0.86, 512, (c, w) => {
    const m = w / 2; c.clearRect(0, 0, w, w); c.beginPath(); c.arc(m, m, m, 0, TAU); c.clip(); c.fillStyle = '#4b4f58'; c.fillRect(0, 0, w, w); c.strokeStyle = '#8f96a3'; for (const [r, l] of [[0.96, 10], [0.74, 6], [0.4, 6]]) { c.lineWidth = l; c.beginPath(); c.arc(m, m, m * r, 0, TAU); c.stroke(); } c.lineWidth = 9; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; c.beginPath(); c.moveTo(m + Math.cos(a) * m * 0.44, m + Math.sin(a) * m * 0.44); c.lineTo(m + Math.cos(a) * m * 0.7, m + Math.sin(a) * m * 0.7); c.stroke(); }
    [...tr('ZENTRALARCHIV ★ BERLIN ★ ')].forEach((s, i, all) => { const a = (i / all.length) * TAU; c.save(); c.translate(m, m); c.rotate(a); write(c, s, 0, -m * 0.845, 50, 60, '#cfd4dd'); c.restore(); }); write(c, 'ABLAGE', m, m, 76, m * 0.72, '#cfd4dd');
  }, 0, { to: lid, bright: 0.35 }); top.mesh.rotation.x = -Math.PI / 2; top.mesh.position.y = 0.053;
  const beam = k.clear(new CylinderGeometry(0.8, 0.42, 3.4, 28, 1, true).translate(0, 1.7, 0), '#59ff9d', 0.2, k.group, -1), big = k.screen(0.86, 1.2, 384, paper1998, 0, { both: true, bright: 0.95 }), few = k.swarm(16, 0.21, 0.3, sheet), glow = k.halo('#59ff9d', 2.6, 0, 0.5, 0), slit = k.halo('#59ff9d', 1.3, 0, 0.12, 0);
  return ({ t, time }) => {
    const open = hill(t, 0, 0.8, 7.9, 8.7), rattle = t < 0 && time % 4 < 0.7 ? Math.abs(Math.sin(time * 38)) : 0; lid.position.set(open * 0.92, 0.05 + rattle * 0.03 + hill(t, 0, 0.35, 0.45, 0.8) * 0.4 + hill(t, 7.8, 8.2, 8.3, 8.7) * 0.4, 0); lid.rotation.z = rattle * 0.05; lid.rotation.y = open * 1.2;
    hole.open(open > 0.4 ? 0.45 : 0); beam.visible = open > 0.1; glow.power(open * 0.6); slit.power(t < 0 ? 0.22 + rattle * 0.5 : 0);
    const up = ramp(t, 0.7, 3), off = ramp(t, 6.4, 7.8); big.mesh.visible = t > 0.7 && off < 1; big.mesh.position.set(0, -0.6 + up * 2.3 + off * 4 + Math.sin(time * 2) * 0.05, 0); big.mesh.rotation.y = (1 - up) * 9 + Math.sin(time * 1.4) * 0.3 + off * 6; big.mesh.scale.setScalar((0.3 + up * 0.7) * (1 - off * 0.7) + 0.001);
    for (let i = 0; i < 16; i++) { const s = t - 1 - i * 0.14, u = Math.min(1, s / 3), a = i * 2.4 + s * 1.3, r = 0.3 + u * (0.6 + dice(i) * 0.7), end = 1 - ramp(t, 7, 8); few.set(i, Math.cos(a) * r, Math.max(0, s) * (0.5 + dice(i, 1) * 0.35), Math.sin(a) * r, s * 1.7 + i, s * 2.1, s, t < 0 || s < 0 ? 0 : end); } few.done();
  };
};

const statue: Make = (k) => {
  const S = rgb('#a3b3aa'), D = rgb('#7d8c86'); k.shade(1.7, 1.7);
  k.solid([part(block(1, 0.16, 1, 0, 0, 0), S), part(block(0.78, 1.06, 0.78, 0, 0.16, 0, 0.04), S), part(block(0.92, 0.1, 0.92, 0, 1.22, 0), S), part(block(0.7, 0.44, 0.34, 0, 1.36, 0, 0.13), D), ...[-1, 1].map((s) => part(egg(0.15, 0.13, 0.15, s * 0.31, 1.69, 0, 18, 12), D)), part(cyl(0.2, 0.26, 0.14, 0, 1.3, 0, 24), D), part(cyl(0.1, 0.13, 0.2, 0, 1.84, 0.01), S), part(new ConeGeometry(0.06, 0.3, 4).rotateX(Math.PI).translate(0, 1.66, 0.17), rgb('#6d675b')), ...[-1, 1].map((s) => part(block(0.09, 0.4, 0.04, 0, 0, 0, 0.015).rotateZ(s * -0.34).translate(s * 0.03, 1.42, 0.175), S))]);
  const plate = k.screen(0.58, 0.4, 384, (c, w, h) => { c.fillStyle = '#3d2f1a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9b45c'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); write(c, 'DER AMTSRAT', w / 2, h * 0.27, h * 0.2, w * 0.84, '#f2cf7a', 900); write(c, 'SEIT 1911 IM DIENST', w / 2, h * 0.52, h * 0.13, w * 0.84, '#f2cf7a'); write(c, 'HAT NIE GEFEHLT', w / 2, h * 0.74, h * 0.13, w * 0.84, '#f2cf7a'); }, 0, { bright: 0.8 }); plate.mesh.position.set(0, 0.7, 0.4);
  const head = k.joint(0, 2.06, 0.02); k.solid([part(egg(0.17, 0.21, 0.185, 0, 0, 0, 26, 20), S), part(new ConeGeometry(0.035, 0.12, 8).rotateX(-0.3).translate(0, -0.01, 0.19), S), ...[-1, 1].flatMap((s) => [part(egg(0.035, 0.055, 0.03, s * 0.17, -0.01, 0, 10, 8), S), part(ring(0.05, 0.009, s * 0.066, 0.035, 0.18), rgb('#5e584c')), part(egg(0.075, 0.03, 0.035, s * 0.055, -0.085, 0.17, 12, 8).rotateZ(s * -0.1), rgb('#7b7466')), part(block(0.08, 0.02, 0.03, s * 0.066, 0.095, 0.17, 0.008), rgb('#7b7466'))])], head);
  const hat = k.joint(0, 0.13, 0, head); k.solid([part(cyl(0.27, 0.27, 0.025, 0, 0, 0, 32), rgb('#6d675b')), part(turned([[0.175, 0.02], [0.175, 0.12], [0.13, 0.2], [0, 0.22]]), rgb('#6d675b')), part(cyl(0.178, 0.178, 0.045, 0, 0.02, 0, 28), rgb('#3f3b33'))], hat);
  const eyes = [-1, 1].map((s) => k.halo('#ffb14a', 0.26, s * 0.066, 0.035, 0.22, head)); let yaw = 0.9;
  return ({ t, time, x, z, seen }) => {
    const to = Math.atan2(x, z);
    // it only moves while nobody looks
    if (t < 0 && !seen) { const by = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)); yaw += by * 0.12; }
    const wake = hill(t, 0.2, 1, 6.8, 7.8), by = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)); if (wake > 0) yaw += by * 0.08;
    head.rotation.y = yaw + ramp(t, 2, 3.4) * TAU; head.rotation.x = 0.16 * hill(t, 3.8, 4.3, 5.4, 6); hat.position.set(hill(t, 3.8, 4.4, 5.6, 6.6) * 0.12, 0.13 + hill(t, 3.8, 4.4, 5.6, 6.6) * 0.42, 0.05 * wake); hat.rotation.z = -0.5 * hill(t, 3.8, 4.4, 5.6, 6.6);
    for (const e of eyes) e.power(wake * (1.1 + Math.sin(time * 11) * 0.12));
  };
};

const CAPS = ['#ff4f6d', '#ffd23c', '#3cd5ff', '#7bea6a', '#c98bff'];
const ausrede: Make = (k) => {
  k.shade(1.5, 1.5);
  k.solid([part(cyl(0.36, 0.4, 0.08, 0, 0, 0, 32), DARK), part(turned([[0.13, 0.08], [0.11, 0.3], [0.16, 0.42]]), STEEL), part(turned([[0.2, 0.4], [0.33, 0.46], [0.35, 0.9], [0.3, 0.98], [0.26, 1]], 32), RED), part(turned([[0.3, 1.66], [0.31, 1.72], [0.2, 1.8], [0.05, 1.84], [0.05, 1.9], [0, 1.92]], 32), RED), part(ring(0.3, 0.025, 0, 1, 0, true, 36), STEEL), part(ring(0.3, 0.025, 0, 1.66, 0, true, 36), STEEL), part(block(0.2, 0.15, 0.08, 0, 0.47, 0.32), DARK), part(block(0.24, 0.03, 0.14, 0, 0.45, 0.36), STEEL)]);
  const s = k.screen(0.38, 0.1, 256, (c, w, h) => { c.fillStyle = '#fff3d6'; c.fillRect(0, 0, w, h); write(c, 'AUSREDEN', w / 2, h * 0.55, h * 0.86, w * 0.9, '#b01c29', 900); }); s.mesh.position.set(0, 0.92, 0.345);
  const knob = k.joint(0, 0.76, 0.35); k.solid([part(cyl(0.075, 0.075, 0.05, 0, 0, 0, 24).rotateX(Math.PI / 2), STEEL), part(block(0.13, 0.03, 0.035, 0, -0.015, 0.06, 0.01), WHITE)], knob);
  const N = k.fine ? 46 : 26, balls = k.beads(N, new SphereGeometry(0.075, 12, 9), CAPS, 0.7), glass = k.clear(new SphereGeometry(0.4, 28, 20, 0, TAU, 0.72, 1.7).translate(0, 1.33, 0), '#9fdcff', 0.13); glass.renderOrder = 3;
  const cap = k.joint(0, 0.5, 0.4), low = k.joint(0, 0, 0, cap), high = k.joint(0, 0, 0, cap); k.solid([part(new SphereGeometry(0.075, 20, 8, 0, TAU, Math.PI / 2, Math.PI / 2), rgb('#f3f5f8'), 0.1)], low); k.solid([part(new SphereGeometry(0.076, 20, 8, 0, TAU, 0, Math.PI / 2), rgb('#ff4f6d'), 0.2)], high);
  const slip = k.screen(1.3, 0.62, 640, (c, w, h, n) => { c.fillStyle = '#fbf6e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff4f6d'; c.fillRect(0, 0, w, h * 0.2); write(c, 'DEINE AUSREDE', w / 2, h * 0.11, h * 0.15, w * 0.9, '#fff'); const all = tr(EXCUSES[Number(n) % EXCUSES.length]).split(' '), half = Math.ceil(all.length / 2); write(c, `„${all.slice(0, half).join(' ')}`, w / 2, h * 0.45, h * 0.19, w * 0.92, '#20232c'); write(c, `${all.slice(half).join(' ')}“`, w / 2, h * 0.72, h * 0.19, w * 0.92, '#20232c'); }, 0, { bright: 0.9 }), glow = k.halo('#ff7a93', 2, 0, 1.1, 0.9), lamp = k.halo('#ffd9a0', 1.1, 0, 1.4, 0.2);
  return ({ t, time, n }) => {
    const shake = hill(t, 0, 0.2, 1.4, 1.9); knob.rotation.z = -ramp(t, 0, 1.5) * TAU * 1.5; lamp.power(0.2);
    for (let i = 0; i < N; i++) { const a = i * 2.4, l = Math.floor(i / 9), r = 0.3 * Math.sqrt(((i % 9) + 0.5) / 9) * (l ? 1 : 0.8); balls.set(i, Math.cos(a) * r + shake * Math.sin(time * 31 + i) * 0.02, 1.07 + l * 0.105 + (i % 3) * 0.02 + shake * Math.abs(Math.sin(time * 23 + i * 2)) * 0.07, Math.sin(a) * r); } balls.done();
    const roll = ramp(t, 2, 3), big = 1 + ramp(t, 3, 3.6) * 2.2, open = ramp(t, 3.4, 4), end = 1 - ramp(t, 9, 9.8); cap.visible = t > 1.6; cap.position.set(0, between(0.5, 0.075 * big, ramp(t, 1.6, 2.1)), 0.42 + roll * 0.6); cap.scale.setScalar(big * end + 0.001); cap.rotation.x = roll * TAU; high.position.y = open * 0.14; high.rotation.x = -open * 1.3; high.position.z = -open * 0.06;
    slip.put(Math.max(0, n - 1)); const out = ramp(t, 3.7, 4.6) * end; slip.mesh.visible = out > 0.01; slip.mesh.scale.setScalar(out + 0.001); slip.mesh.position.set(0, 0.3 + out * 1.25 + Math.sin(time * 2) * 0.02, 1.02); glow.power(out * 0.35);
  };
};

const wahl: Make = (k) => {
  const B = rgb('#1c2c5e'); k.shade(2.2, 1.4);
  k.solid([part(block(1.5, 0.1, 0.8, 0, 0, 0), DARK), part(block(1.3, 0.86, 0.5, 0, 0.1, -0.05, 0.05), B), part(block(1.36, 0.05, 0.56, 0, 0, 0, 0.02).rotateX(0.35).translate(0, 0.98, 0.06), STEEL), part(block(1.5, 1.14, 0.12, 0, 1.02, -0.26, 0.04), B), ...[-0.62, 0.62].map((x) => part(cyl(0.03, 0.03, 0.5, x, 2.1, -0.26, 12), STEEL))]);
  const knobs = [['#26c065', -0.34], ['#e0303f', 0.34]].map(([c, x]) => { const g = k.joint(x as number, 1.03, 0.09); g.rotation.x = 0.35; k.solid([part(cyl(0.13, 0.13, 0.05, 0, 0, 0, 28), DARK), part(turned([[0.1, 0.05], [0.1, 0.09], [0.06, 0.12], [0, 0.13]]), rgb(c as string), 0.9)], g); return g; });
  const front = k.screen(1.2, 0.3, 512, (c, w, h) => { c.fillStyle = '#f3efe2'; c.fillRect(0, 0, w, h); write(c, 'HIER ABSTIMMEN', w / 2, h * 0.36, h * 0.5, w * 0.9, '#1c2c5e', 900); write(c, 'Ihre Stimme zählt. Irgendwas.', w / 2, h * 0.78, h * 0.26, w * 0.9, '#5a6070', 600); }); front.mesh.position.set(0, 0.5, 0.21);
  const s = k.screen(1.4, 1.02, 512, (c, w, h, n) => {
    const v = Number(n) / 40; c.fillStyle = '#040817'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1e2c55'; c.lineWidth = 2; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, h * 0.18 + i * h * 0.11); c.lineTo(w, h * 0.18 + i * h * 0.11); c.stroke(); } write(c, v >= 1 ? 'ERGEBNIS: VERTAGT' : v ? 'ES WIRD GEZÄHLT' : 'WIE STIMMEN SIE?', w / 2, h * 0.1, h * 0.12, w * 0.92, v >= 1 ? '#ffd23c' : '#9fc3ff');
    ([['JA', 12, '#26c065'], ['NEIN', 9, '#e0303f'], ['VERTAGT', 112, '#ffd23c']] as const).forEach(([name, most, ink], i) => { const x = w * (0.2 + i * 0.3), high = Math.min(1, (most / 100) * v) * h * 0.56 * (i < 2 ? 1 + 0.4 * Math.sin(v * 20 + i) * (1 - v) : 1); c.fillStyle = ink; c.fillRect(x - w * 0.1, h * 0.77 - high, w * 0.2, high); write(c, name, x, h * 0.83, h * 0.09, w * 0.26, '#fff'); if (v) write(c, `${Math.round(most * v)} %`, x, Math.max(h * 0.24, h * 0.72 - high), h * 0.09, w * 0.2, i === 2 && high > h * 0.47 ? '#20232c' : '#fff'); });
  }, 0, { bright: 1.15 }); s.mesh.position.set(0, 1.63, -0.19);
  const bar = k.joint(0.42, 2.14, -0.26); k.solid([part(block(0.28, 1, 0.12, 0, 0, 0, 0.02), YELLOW, 0.7)], bar); const top = k.screen(0.8, 0.26, 384, (c, w, h) => { c.fillStyle = '#ffd23c'; c.fillRect(0, 0, w, h); write(c, '112 %', w / 2, h * 0.54, h * 0.9, w * 0.9, '#20232c', 900); }, 0, { bright: 1.1, both: true }), glow = k.halo('#ffd23c', 2.4, 0.42, 2.9, 0), bits = k.beads(40, new PlaneGeometry(0.06, 0.09), ['#26c065', '#e0303f', '#ffd23c', '#9fc3ff']);
  return ({ t, time }) => {
    knobs[0].scale.y = 1 - 0.5 * hill(t, 0, 0.12, 0.25, 0.5); knobs[1].scale.y = t < 0 && time % 6 < 0.4 ? 0.6 : 1; s.put(t < 0 || t > 8.8 ? 0 : Math.round(40 * ramp(t, 0.4, 4.6)));
    const up = ramp(t, 4.2, 5) * (1 - ramp(t, 8, 8.8)); bar.visible = up > 0.01; bar.scale.y = Math.max(0.001, up * 1.15 + Math.sin(t * 14) * 0.05 * hill(t, 4.4, 4.8, 5, 6)); top.mesh.visible = up > 0.3; top.mesh.position.set(0.42, 2.34 + up * 1.15, -0.2); top.mesh.scale.setScalar(up + 0.001); glow.power(up * 0.4);
    for (let i = 0; i < 40; i++) { const u = t - 4.9 - dice(i, 4) * 0.5, a = dice(i) * TAU; bits.set(i, 0.42 + Math.cos(a) * u * (0.3 + dice(i, 1) * 0.6), Math.max(0.03, 3.3 + u * (1.5 + dice(i, 2)) - u * u * 1.4), -0.2 + Math.sin(a) * u * (0.3 + dice(i, 3) * 0.6), u * 5 + i, u * 4, 0, t > 0 && u > 0 && t < 8.6 ? 1 : 0); } bits.done();
  };
};

const ente: Make = (k) => {
  k.shade(1.3, 1.3); k.solid([part(cyl(0.3, 0.34, 0.12, 0, 0, 0, 28), STONE), part(cyl(0.24, 0.27, 0.5, 0, 0.12, 0, 28), STONE), part(cyl(0.3, 0.3, 0.07, 0, 0.62, 0, 28), STONE)]);
  const p = k.screen(0.34, 0.16, 256, (c, w, h) => { c.fillStyle = '#123a56'; c.fillRect(0, 0, w, h); write(c, 'WASSERBEHÖRDE', w / 2, h * 0.32, h * 0.36, w * 0.9, '#eaf6ff'); write(c, 'NICHT DRÜCKEN', w / 2, h * 0.72, h * 0.36, w * 0.9, '#ffd23c'); }); p.mesh.position.set(0, 0.4, 0.275);
  const duck = k.joint(0, 0.69, 0), Y = rgb('#ffc413'); k.solid([part(egg(0.19, 0.135, 0.24, 0, 0.12, -0.02, 28, 20), Y, 0.22), part(new ConeGeometry(0.08, 0.16, 14).rotateX(-1.1).translate(0, 0.2, -0.23), Y, 0.22), part(egg(0.13, 0.125, 0.13, 0, 0.32, 0.1, 26, 18), Y, 0.22), part(egg(0.075, 0.022, 0.07, 0, 0.3, 0.235, 16, 10), rgb('#ff6a13'), 0.3), part(egg(0.06, 0.016, 0.05, 0, 0.275, 0.225, 16, 10), rgb('#d9480a'), 0.2), ...[-1, 1].flatMap((s) => [part(egg(0.028, 0.034, 0.02, s * 0.058, 0.36, 0.205, 12, 10), WHITE, 0.5), part(egg(0.014, 0.019, 0.012, s * 0.06, 0.358, 0.223, 10, 8), DARK), part(egg(0.05, 0.08, 0.14, s * 0.175, 0.14, -0.04, 16, 12), rgb('#f0a800'), 0.2)]), part(new ConeGeometry(0.03, 0.14, 4).rotateX(Math.PI - 0.35).translate(0, 0.16, 0.225), BLUE, 0.4), part(egg(0.024, 0.02, 0.02, 0, 0.235, 0.21), BLUE, 0.4)], duck);
  const glow = k.halo('#ffd23c', 1, 0, 1, 0.1);
  return ({ t, time }) => {
    const up = ramp(t, 0.6, 1.3) * 1.2 + ramp(t, 1.5, 2.2) * 1.4 + ramp(t, 2.4, 3.4) * 1.9, air = ramp(t, 4.2, 6.4), big = 1 + up * (1 - air), wob = Math.sin(time * 13) * 0.05 * hill(t, 0.6, 1, 4, 4.4), a = air * 21, r = 0.9 * hill(t, 4.8, 5.8, 6.8, 7.8);
    const press = hill(t, 0, 0.1, 0.2, 0.45); duck.scale.set(big * (1 + wob + press * 0.2), big * (1 - wob - press * 0.4), big * (1 + wob)); duck.position.set(Math.sin(a) * r, 0.69 + hill(t, 4.6, 5.8, 6.8, 7.8) * (1.3 + Math.sin(a * 2.3) * 0.4), (1 - Math.cos(a)) * r * 0.7); duck.rotation.set(Math.sin(a * 1.7) * r * 0.5, a + (t < 0 ? Math.sin(time * 0.5) * 0.3 : 0), Math.sin(a) * r * 0.5); glow.at.scale.setScalar(big * 1.2); glow.power(t < 0 ? 0.1 : 0.16);
  };
};

const letter = (c: CanvasRenderingContext2D, w: number, h: number) => { c.fillStyle = '#f7f2e4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#a59c86'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, h * 0.5); c.lineTo(w, 0); c.stroke(); c.fillStyle = '#2b5fae'; c.fillRect(w * 0.8, h * 0.08, w * 0.14, h * 0.26); c.save(); c.translate(w * 0.5, h * 0.68); c.rotate(-0.12); c.strokeStyle = '#c4142b'; c.lineWidth = 3; c.strokeRect(-w * 0.4, -h * 0.17, w * 0.8, h * 0.34); write(c, 'ZURÜCK', 0, h * 0.01, h * 0.32, w * 0.7, '#c4142b', 900); c.restore(); };
const briefe: Make = (k) => {
  const V = rgb('#4a3fa8'); k.shade(1.3, 1.2); k.solid([part(cyl(0.05, 0.05, 0.8, 0, 0, -0.05), STEEL), part(cyl(0.24, 0.26, 0.05, 0, 0, -0.05, 24), DARK)]);
  const body = k.joint(0, 0.78, 0); k.solid([part(block(0.62, 0.72, 0.42, 0, 0, 0, 0.09), V), part(block(0.44, 0.07, 0.05, 0, 0.5, 0.2, 0.01), rgb('#0b0918')), part(block(0.66, 0.05, 0.46, 0, 0.7, 0, 0.02), YELLOW, 0.15), part(block(0.5, 0.02, 0.02, 0, 0.12, 0.215), YELLOW, 0.2)], body);
  const flap = k.joint(0, 0.585, 0.215, body); k.solid([part(block(0.48, 0.13, 0.02, 0, -0.13, 0.01, 0.01), YELLOW, 0.1)], flap);
  const s = k.screen(0.5, 0.26, 384, (c, w, h) => { c.fillStyle = '#4a3fa8'; c.fillRect(0, 0, w, h); write(c, 'BRIEFE', w / 2, h * 0.33, h * 0.5, w * 0.9, '#ffd23c', 900); write(c, 'NÄCHSTE LEERUNG: NEIN', w / 2, h * 0.78, h * 0.24, w * 0.94, '#f3efff'); }, 0, { to: body, bright: 0.9 }); s.mesh.position.set(0, 0.3, 0.215);
  const N = 44, all = k.swarm(N, 0.24, 0.16, letter, 0.85), one = k.screen(0.24, 0.16, 128, letter, 0, { to: body, both: true, bright: 0.85 }); one.mesh.position.set(0.05, 0.53, 0.28); one.mesh.rotation.set(-1.2, 0, 0.2); const glow = k.halo('#ffd98a', 1.2, 0, 1.3, 0.3);
  return ({ t, time }) => {
    const swell = t < 0 ? Math.max(0, Math.sin(time * 1.7)) ** 4 * 0.04 : hill(t, 0, 0.3, 4.2, 4.8) * (0.07 + Math.sin(time * 26) * 0.04); body.scale.set(1 + swell, 1 - swell * 0.3, 1 + swell * 1.6); flap.rotation.x = -1.7 * hill(t, 0, 0.3, 4.4, 5) - (t < 0 ? 0.3 + swell * 3 : 0.3); one.mesh.visible = t < 0.4; glow.power(hill(t, 0, 0.4, 4.2, 5) * 0.4);
    for (let i = 0; i < N; i++) { const u = t - 0.4 - i * 0.09, a = (dice(i) - 0.5) * 2.4, d = 1 + dice(i, 1) * 2.1, h = 0.8 + dice(i, 2) * 1.2, k1 = Math.min(1, u / 1.3), flat = k1 >= 1, end = 1 - ramp(t, 8 + dice(i, 3) * 0.8, 8.6 + dice(i, 3) * 0.8); all.set(i, Math.sin(a) * d * k1, between(1.32, 0.03 + (i % 7) * 0.004, k1) + Math.sin(k1 * Math.PI) * h, 0.25 + Math.cos(a) * d * k1, flat ? -Math.PI / 2 : u * 9 + i, flat ? 0 : u * 5, flat ? dice(i, 5) * TAU : u * 3, t < 0 || u < 0 ? 0 : end); } all.done();
  };
};

const uhr: Make = (k) => {
  k.shade(1.6, 1.6); k.solid([part(cyl(0.36, 0.42, 0.14, 0, 0, 0, 32), DARK), part(turned([[0.2, 0.14], [0.1, 0.3], [0.08, 1.5], [0.16, 1.62], [0.16, 1.68], [0, 1.7]]), STEEL), part(cyl(0.6, 0.6, 0.2, 0, 0, 0, 44).translate(0, -0.1, 0).rotateX(Math.PI / 2).translate(0, 2.26, 0), DARK), ...[-0.11, 0.11].map((z) => part(ring(0.6, 0.035, 0, 2.26, z, false, 48), GOLD, 0.2))]);
  const WORDS = ['HEUTE', 'BALD', 'MORGEN', 'NÄCHSTE WOCHE', 'IM HERBST', 'NACH DER WAHL', 'VERTAGT', 'IRGENDWANN', 'GESTERN', 'NIE', 'SPÄTER', 'GLEICH'];
  for (const side of [1, -1]) { const f = k.screen(1.14, 1.14, 512, (c, w) => { const m = w / 2; c.beginPath(); c.arc(m, m, m, 0, TAU); c.clip(); const g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, '#fff7df'); g.addColorStop(1, '#e8d9ae'); c.fillStyle = g; c.fillRect(0, 0, w, w); c.strokeStyle = '#2a2320'; c.lineWidth = 8; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.beginPath(); c.moveTo(m + Math.sin(a) * m * 0.9, m - Math.cos(a) * m * 0.9); c.lineTo(m + Math.sin(a) * m * 0.98, m - Math.cos(a) * m * 0.98); c.stroke(); write(c, WORDS[i], m + Math.sin(a) * m * 0.7, m - Math.cos(a) * m * 0.76, 40, m * 0.44, i === 8 ? '#c4142b' : '#2a2320'); } write(c, 'FRIST', m, m * 1.32, 44, m * 0.5, '#8a7a50'); }, 0, { bright: 1 }); f.mesh.position.set(0, 2.26, side * 0.102); f.mesh.rotation.y = side < 0 ? Math.PI : 0; }
  const hands = [0.3, 0.44].map((l, i) => { const g = k.joint(0, 2.26, 0.125 + i * 0.012); k.solid([part(block(0.05 - i * 0.018, l + 0.08, 0.012, 0, -0.08, 0, 0.004), i ? RED : DARK, i ? 0.3 : 0)], g); return g; });
  const band = k.joint(0, 2.98, 0); k.solid([part(ring(0.42, 0.045, 0, 0, 0, true, 40), GOLD, 0.35), ...Array.from({ length: 12 }, (_, i) => part(block(0.09, 0.14, 0.03, 0, -0.07, 0.42, 0.01).rotateY((i / 12) * TAU), i % 2 ? BLUE : RED, 0.8))], band); k.solid([part(cyl(0.015, 0.015, 0.2, 0, 2.86, 0, 8), STEEL)]);
  const glow = k.halo('#ffe39a', 2.4, 0, 2.26, 0.4), few = k.swarm(18, 0.17, 0.24, sheet), rim = k.clear(new TorusGeometry(0.75, 0.02, 8, 48).translate(0, 2.26, 0), '#ffd76a', 1.2);
  return ({ t, time }) => {
    const fast = hill(t, 0.1, 1.6, 3.6, 4.6), /** twelve whole turns, so that it stands afterwards as if nothing had been */ turn = -0.12 * time - 12 * TAU * ramp(t, 0.1, 4.6);
    // it ends on yesterday
    const aim = (8 / 12) * TAU, stop = hill(t, 4.2, 4.8, 8, 8.9), by = Math.atan2(Math.sin(-aim - turn), Math.cos(-aim - turn)); hands[1].rotation.z = -(turn + by * stop) * -1; hands[0].rotation.z = turn / 12 * (1 - stop) - aim * stop; band.rotation.y = -time * 0.3 + turn * 0.75;
    glow.power(0.22 + fast * 0.5 + stop * 0.2); rim.visible = fast + stop > 0.05; rim.scale.setScalar(1); for (let i = 0; i < 18; i++) { const a = i * 0.7 - t * 3.4, y = ((t * 0.8 + i * 0.17) % 3), on = hill(t, 0.8, 1.4, 4.2, 5); few.set(i, Math.cos(a) * (0.9 + dice(i) * 0.4), 0.3 + y, Math.sin(a) * (0.9 + dice(i) * 0.4), t * 3 + i, a, 0, on); } few.done();
  };
};

/** A traffic cone; `s` is its height, `face` gives it eyes. */
const cone = (s: number, face = false): BufferGeometry[] => { const O = rgb('#ff5a14'), at = (y: number) => between(0.3, 0.055, y); return [part(block(0.78 * s, 0.07 * s, 0.78 * s, 0, 0, 0, 0.02), O, 0.12), ...[[0.07, 0.36, 1], [0.36, 0.52, 0], [0.52, 0.68, 1], [0.68, 0.82, 0], [0.82, 1, 1]].map(([a, b, o]) => part(cyl(at(b) * s, at(a) * s, (b - a) * s, 0, a * s, 0, 24), o ? O : WHITE, o ? 0.12 : 0.35)), ...(face ? [-1, 1].flatMap((d) => [part(egg(0.055 * s, 0.075 * s, 0.03 * s, d * 0.075 * s, 0.6 * s, 0.155 * s, 12, 10), WHITE, 0.5), part(egg(0.026 * s, 0.038 * s, 0.02 * s, d * 0.075 * s, 0.59 * s, 0.18 * s, 10, 8), DARK)]) : [])]; };
const huetchen: Make = (k) => {
  k.shade(1.2, 1.2); const big = k.joint(0, 0, 0); k.solid([...cone(0.95), part(cyl(0.09, 0.09, 0.05, 0, 0.93, 0, 18), DARK), part(egg(0.085, 0.1, 0.085, 0, 1.03, 0, 18, 12), rgb('#ffb000'), 0.9)], big); const lamp = k.halo('#ffb000', 1.5, 0, 1.05, 0, big);
  const kids = Array.from({ length: 6 }, (_, i) => { const g = k.joint(0, 0, 0); k.solid(cone(0.36 + (i % 3) * 0.05, true), g); return g; }), beam = k.clear(new ConeGeometry(0.55, 2.2, 20, 1, true).rotateZ(Math.PI / 2).translate(1.1, 0, 0), '#ffb000', 0.3, big, 1); beam.position.y = 1.03;
  const s = k.screen(0.34, 0.2, 256, (c, w, h) => { c.fillStyle = '#f6c21c'; c.fillRect(0, 0, w, h); write(c, 'BAUENDE:', w / 2, h * 0.3, h * 0.34, w * 0.9, '#15171c'); write(c, 'NÄCHSTE FRAGE', w / 2, h * 0.7, h * 0.32, w * 0.92, '#15171c', 900); }, 0, { to: big }); s.mesh.position.set(0, 0.32, 0.262); s.mesh.rotation.x = -0.24;
  return ({ t, time, x, z }) => {
    const on = hill(t, 0.4, 1.4, 8.4, 9.6), blink = Math.sin(time * 5) > 0.3 ? 1 : 0.15; lamp.power(0.35 + 0.8 * on * blink + 0.2 * blink); beam.visible = on > 0.1; beam.rotation.y = time * 4; big.position.y = on * Math.abs(Math.sin(t * 3.93)) * 0.22; big.rotation.y = on * Math.sin(t * 2) * 0.5;
    kids.forEach((g, i) => {
      // they stand in a row like ducklings, and every now and then one of them moves up
      const rest = [0.62 + (i % 3) * 0.44, (i > 2 ? 0.5 : 0.08) + (i % 2) * 0.1], a = (i / 6) * TAU + t * 1.5, r = 1.15 + 0.25 * Math.sin(t * 2), hop = on > 0.02 ? Math.abs(Math.sin(t * 7.85 + i * 0.5)) : t < 0 && (time * 0.5 + i) % 6 < 0.35 ? Math.sin((((time * 0.5 + i) % 6) / 0.35) * Math.PI) * 0.4 : 0;
      g.position.set(between(rest[0], Math.sin(a) * r, on), hop * 0.2, between(rest[1], Math.cos(a) * r, on)); g.rotation.y = on > 0.02 ? between(0, a + Math.PI / 2, on) : Math.atan2(x - g.position.x, z - g.position.z); g.scale.y = 1 - 0.18 * (1 - hop) * on;
    });
  };
};

const ableger: Make = (k) => {
  k.shade(1.5, 1.5); const T = rgb('#b4572f'); k.solid([part(turned([[0.24, 0], [0.34, 0.42], [0.39, 0.42], [0.4, 0.52], [0.34, 0.52], [0.33, 0.46], [0, 0.46]], 32), T), part(cyl(0.33, 0.33, 0.02, 0, 0.45, 0, 28), rgb('#2c1c12')), ...Array.from({ length: 7 }, (_, i) => { const a = i * 0.9; return part(egg(0.05, 0.015, 0.16, 0, 0, 0.16, 10, 6).rotateX(-0.5).rotateY(a).translate(0, 0.47, 0), GREEN, 0.15); })]);
  const p = k.screen(0.36, 0.13, 256, (c, w, h) => { c.fillStyle = '#efe6cf'; c.fillRect(0, 0, w, h); write(c, 'BITTE GIESSEN', w / 2, h * 0.54, h * 0.76, w * 0.92, '#26402c'); }); p.mesh.position.set(0, 0.28, 0.325); p.mesh.rotation.x = 0.22;
  const g = k.joint(0, 0.46, 0), C = rgb('#c9ccd2'); k.solid([part(turned([[0.075, 0], [0.045, 0.14], [0.032, 0.5], [0.027, 1.02]], 20), C), part(egg(0.13, 0.13, 0.13, 0, 1.08, 0, 24, 16), rgb('#aeb9c6'), 0.1), part(ring(0.128, 0.012, 0, 1.08, 0, true, 32), rgb('#7fe6ff'), 1.4), part(ring(0.11, 0.01, 0, 1.14, 0, true, 28), WHITE, 0.6), part(cyl(0.03, 0.05, 0.1, 0, 1.19, 0, 14), C), ...Array.from({ length: 7 }, (_, i) => part(cyl(0.018 - i * 0.002, 0.02 - i * 0.002, 0.08, 0, 1.29 + i * 0.08, 0, 10), i % 2 ? WHITE : RED, 0.3))], g);
  const top = k.halo('#ff3a3a', 0.5, 0, 1.88, 0, g), ball = k.halo('#8fe8ff', 0.8, 0, 1.08, 0, g), drops = k.beads(30, new SphereGeometry(0.02, 8, 6).scale(1, 1.8, 1), ['#8fd8ff', '#c9f0ff'], 1), leaves = k.beads(14, new SphereGeometry(0.07, 8, 6).scale(1, 0.25, 1.6), ['#3fbf6a', '#7bea6a'], 0.6);
  return ({ t, time }) => {
    const grow = ramp(t, 1.4, 4.6) * (1 - ramp(t, 7.6, 9.4)), s = 0.42 + grow * 0.85 + 0.1 * Math.sin(t * 12) * hill(t, 4.2, 4.6, 4.8, 5.8); g.scale.set(s * (1 - grow * 0.15), s, s * (1 - grow * 0.15)); g.rotation.z = Math.sin(time * 1.6) * 0.04 * (1 - grow); top.power(Math.sin(time * 4) > 0 ? 1 : 0.1); ball.power(0.25 + grow * 0.3);
    for (let i = 0; i < 30; i++) { const u = (t - i * 0.045) * 1.6; drops.set(i, (dice(i) - 0.5) * 0.5 * (1 + Math.max(0, u - 1)), Math.max(0.03, 1.9 - u * u * 1.4), (dice(i, 1) - 0.5) * 0.5, 0, 0, 0, t < 0 || u < 0 || u > 1.15 ? 0 : 1); } drops.done();
    for (let i = 0; i < 14; i++) { const a = i * 2.4 + time * 0.2, h = 0.6 + (i / 14) * 1.1 * grow; leaves.set(i, Math.sin(a) * 0.17, h, Math.cos(a) * 0.17, 0.5, a, 0, grow * (1 - i / 22)); } leaves.done();
  };
};

const schranke: Make = (k) => {
  k.shade(1.1, 1.1); k.solid([part(block(0.46, 1.05, 0.4, 0, 0, 0, 0.05), WHITE), ...[0.12, 0.44, 0.76].map((y) => part(block(0.48, 0.15, 0.42, 0, y, 0, 0.02), RED, 0.1)), part(block(0.5, 0.05, 0.44, 0, 1.04, 0), DARK), part(cyl(0.03, 0.03, 0.55, 0.14, 1.08, -0.1, 12), STEEL), part(block(0.16, 0.34, 0.14, 0.14, 1.6, -0.1, 0.03), DARK), part(block(0.06, 0.9, 0.06, -2.3, 0, 0.1), STEEL), part(block(0.14, 0.04, 0.16, -2.3, 0.88, 0.1), STEEL)]);
  const red = k.halo('#ff2c3c', 0.6, 0.14, 1.85, 0.02), green = k.halo('#3dff8a', 0.7, 0.14, 1.69, 0.02), boom = k.joint(0, 0.93, 0.26); k.solid([...Array.from({ length: 8 }, (_, i) => part(block(0.31, 0.1, 0.05, -0.05 - i * 0.31, -0.05, 0, 0.01), i % 2 ? WHITE : RED, 0.25)), part(block(0.3, 0.2, 0.08, 0.28, -0.1, 0), DARK), part(cyl(0.07, 0.07, 0.09, 0, 0, 0, 18).translate(0, -0.045, 0).rotateX(Math.PI / 2), STEEL)], boom);
  const sign = k.screen(0.62, 0.42, 384, (c, w, h) => { c.fillStyle = '#f7f3e6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c4142b'; c.lineWidth = 16; c.strokeRect(8, 8, w - 16, h - 16); write(c, 'HALT!', w / 2, h * 0.3, h * 0.34, w * 0.8, '#c4142b', 900); write(c, 'NUR MIT SCHEIN 27B', w / 2, h * 0.58, h * 0.16, w * 0.84, '#20232c'); write(c, '(außen herum ist frei)', w / 2, h * 0.79, h * 0.13, w * 0.8, '#5a6070', 600); }, 0, { to: boom, bright: 0.9 }); sign.mesh.position.set(-1.25, -0.29, 0.03);
  const slip = k.screen(0.5, 0.68, 384, (c, w, h) => form(c, w, h, 'PASSIERSCHEIN', 'GENEHMIGT'), 0, { both: true, bright: 0.95 }), bits = k.beads(70, new PlaneGeometry(0.06, 0.1), ['#ff4f6d', '#ffd23c', '#3cd5ff', '#7bea6a', '#ffffff']);
  return ({ t, time }) => {
    const up = hill(t, 1.3, 2.6, 7.2, 8.5); boom.rotation.z = -1.4 * up + (t < 0 ? Math.max(0, Math.sin(time * 1.1)) ** 8 * -0.07 : Math.sin(t * 16) * 0.03 * hill(t, 2.4, 2.6, 2.7, 3.4)); const go = t > 0.8 && t < 8.4; red.power(go ? 0 : 0.6 + Math.sin(time * 3) * 0.3); green.power(go ? 1.2 : 0);
    const s = hill(t, 0, 0.35, 1.7, 2.3); slip.mesh.visible = s > 0.01; slip.mesh.scale.setScalar(s + 0.001); slip.mesh.position.set(0.05, 1.5 + s * 0.2, 0.6); slip.mesh.rotation.y = 0.2;
    for (let i = 0; i < 70; i++) { const u = t - 2.5 - dice(i, 3) * 0.6, a = dice(i) * TAU, v = 0.5 + dice(i, 1) * 1.2; bits.set(i, -1 + Math.cos(a) * u * v, Math.max(0.03, 1.3 + u * (3 + dice(i, 2) * 2) - u * u * 1.7), 0.3 + Math.sin(a) * u * v, u * 6 + i, u * 4, 0, t > 0 && u > 0 ? 1 - ramp(t, 7.4, 8.4) : 0); } bits.done();
  };
};

const stoepsel: Make = (k) => {
  const water = k.swirl(2.6, '#0a4a8a', '#6fe3ff'); water.mesh.rotation.x = -Math.PI / 2; water.mesh.position.y = 0.05; k.solid([part(ring(0.42, 0.05, 0, 0.03, 0, true, 40), STEEL), part(cyl(0.05, 0.06, 0.55, 0.75, 0, -0.3, 14), STEEL), part(egg(0.075, 0.075, 0.075, 0.75, 0.6, -0.3, 14, 10), GOLD, 0.2)]);
  const p = k.screen(0.62, 0.62, 384, (c, w, h) => { c.clearRect(0, 0, w, h); c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, TAU); c.clip(); c.fillStyle = '#3b3f48'; c.fillRect(0, 0, w, h); write(c, 'KANAL', w / 2, h * 0.42, h * 0.26, w * 0.8, '#d7dde8', 900); write(c, 'NICHT ZIEHEN', w / 2, h * 0.64, h * 0.13, w * 0.76, '#ffd23c'); }, 0, { bright: 0.6 });
  const plug = k.joint(0, 0, 0); k.solid([part(turned([[0.26, -0.1], [0.37, 0.06], [0.37, 0.12], [0.3, 0.14], [0, 0.14]], 36), rgb('#30333b')), part(ring(0.07, 0.016, 0, 0.2, 0), STEEL)], plug); plug.add(p.mesh); p.mesh.rotation.x = -Math.PI / 2; p.mesh.position.y = 0.145;
  const links = k.beads(16, new TorusGeometry(0.045, 0.013, 6, 12), ['#c9cfda', '#aab2c0'], 0.6), boat = k.joint(0, 0, 0), B = rgb('#f6f1e2'); k.solid([part(new ConeGeometry(0.2, 0.5, 4, 1).rotateZ(Math.PI / 2).scale(1, 0.45, 0.8).translate(0.2, 0.12, 0), B, 0.15), part(new ConeGeometry(0.2, 0.5, 4, 1).rotateZ(-Math.PI / 2).scale(1, 0.45, 0.8).translate(-0.2, 0.12, 0), B, 0.15), part(new ConeGeometry(0.17, 0.34, 4, 1).scale(1, 1, 0.25).translate(0, 0.32, 0), B, 0.2)], boat);
  const spray = k.beads(50, new SphereGeometry(0.03, 8, 6), ['#9fe8ff', '#dff8ff'], 0.9), glow = k.halo('#4fc8ff', 4.4, 0, 0.5, 0), wet = k.halo('#4fc8ff', 1.1, 0, 0.12, 0);
  return ({ t, time }) => {
    const out = hill(t, 0.2, 1, 8.8, 9.7), sea = ramp(t, 0.9, 3) * (1 - ramp(t, 7.6, 9)); plug.position.set(out * 0.5, 0.0 + out * 1.1 + Math.sin(time * 3) * 0.04 * out, -out * 0.2); plug.rotation.set(out * 0.5, 0, out * (0.9 + Math.sin(time * 2.4) * 0.2)); water.open(sea * 2.5); glow.power(sea * 0.4); wet.power(t < 0 ? 0.25 + Math.sin(time * 2) * 0.1 : 0);
    for (let i = 0; i < 16; i++) { const u = i / 15; links.set(i, between(0.75, plug.position.x, u), between(0.58, plug.position.y + 0.24, u) - Math.sin(u * Math.PI) * 0.16 * (1 - out * 0.5), between(-0.3, plug.position.z, u), 0, i % 2 ? Math.PI / 2 : 0, 1.2); } links.done();
    const a = t * 1.7, r = 1.7 * sea * (1 - ramp(t, 6.8, 8.6) * 0.95); boat.visible = sea > 0.15; boat.scale.setScalar(Math.min(1, sea * 1.4) + 0.001); boat.position.set(Math.cos(a) * r, 0.08 + Math.sin(time * 5) * 0.03, Math.sin(a) * r); boat.rotation.set(Math.sin(time * 4) * 0.12, -a + Math.PI / 2, 0.12);
    for (let i = 0; i < 50; i++) { const u = ((t * 0.9 + dice(i)) % 1) * 1.3, b = dice(i, 1) * TAU, v = 0.4 + dice(i, 2) * 0.8, on = hill(t, 0.6, 1, 2.6, 3.6); spray.set(i, Math.cos(b) * u * v, u * 3.4 - u * u * 2.9, Math.sin(b) * u * v, 0, 0, 0, on); } spray.done();
  };
};

const funkloch: Make = (k) => {
  const hole = k.swirl(0.86, '#1a0436', '#8a4bff'); hole.mesh.rotation.x = -Math.PI / 2; hole.mesh.position.y = 0.035;
  k.solid([...Array.from({ length: 16 }, (_, i) => part(new TorusGeometry(0.92, 0.055, 8, 5, TAU / 16).rotateX(Math.PI / 2).rotateY((i / 16) * TAU).translate(0, 0.05, 0), i % 2 ? YELLOW : DARK, i % 2 ? 0.25 : 0)), ...[-0.16, 0.16].map((x) => part(cyl(0.018, 0.018, 1.2, 0, 0, 0, 8).rotateZ(x * 0.5).translate(-1.2 + x, 0, -0.45), STEEL))]);
  const sign = k.screen(0.72, 0.62, 384, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#ffc928'; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w - 6, h - 8); c.lineTo(6, h - 8); c.fill(); c.strokeStyle = '#15171c'; c.lineWidth = 16; c.lineJoin = 'round'; c.beginPath(); c.moveTo(w / 2, 30); c.lineTo(w - 34, h - 24); c.lineTo(34, h - 24); c.closePath(); c.stroke(); c.fillStyle = '#15171c'; for (let i = 0; i < 4; i++) c.fillRect(w * 0.36 + i * 28, h * 0.66 - i * 24, 18, 24 + i * 24); c.strokeStyle = '#c4142b'; c.lineWidth = 14; c.beginPath(); c.moveTo(w * 0.33, h * 0.42); c.lineTo(w * 0.68, h * 0.72); c.stroke(); write(c, 'FUNKLOCH', w / 2, h * 0.85, h * 0.12, w * 0.6, '#15171c', 900); }, 0, { both: true, bright: 0.9 }); sign.mesh.position.set(-1.2, 1.2, -0.42);
  const phones = Array.from({ length: 5 }, (_, i) => { const g = k.joint(0, 1, 0); k.solid([part(block(0.13, 0.26, 0.018, 0, -0.13, 0, 0.015), rgb(['#30343f', '#8a2f4b', '#2b5fae', '#d8d2c4', '#2f8f57'][i]))], g); const s = k.screen(0.112, 0.23, 128, (c, w, h) => { c.fillStyle = '#071124'; c.fillRect(0, 0, w, h); write(c, 'KEIN', w / 2, h * 0.38, h * 0.16, w * 0.9, '#ff6a7d', 900); write(c, 'NETZ', w / 2, h * 0.56, h * 0.16, w * 0.9, '#ff6a7d', 900); }, 0, { to: g, bright: 1.3 }); s.mesh.position.z = 0.012; return g; });
  const fax = k.joint(0, 0, 0); k.solid([part(block(0.56, 0.2, 0.46, 0, 0, 0, 0.05), rgb('#cfc7b2')), part(block(0.13, 0.08, 0.4, -0.18, 0.19, 0, 0.03), rgb('#a89f88')), ...Array.from({ length: 12 }, (_, i) => part(block(0.045, 0.02, 0.045, 0.04 + (i % 3) * 0.07, 0.195, 0.02 + Math.floor(i / 3) * 0.055, 0.008), i % 5 ? DARK : RED, 0.1)), part(block(0.34, 0.015, 0.03, 0.05, 0.19, -0.12), DARK)], fax);
  const page = k.screen(0.3, 0.44, 256, (c, w, h) => { c.fillStyle = '#fbf6e6'; c.fillRect(0, 0, w, h); write(c, 'TELEFAX', w / 2, h * 0.14, h * 0.13, w * 0.8, '#20232c', 900); write(c, 'Empfang:', w / 2, h * 0.36, h * 0.1, w * 0.8, '#20232c'); write(c, 'ausgezeichnet', w / 2, h * 0.5, h * 0.12, w * 0.86, '#c4142b'); write(c, '(im Jahr 1994)', w / 2, h * 0.68, h * 0.09, w * 0.84, '#5a6070', 600); }, 0, { to: fax, both: true, bright: 0.95 }), glow = k.halo('#8a4bff', 3, 0, 0.5, 0);
  return ({ t, time, x, z }) => {
    const fall = ramp(t, 0.6, 3.4), back = ramp(t, 9.8, 10.9), burp = Math.sin(t * 18) * 0.06 * hill(t, 4.2, 4.6, 5, 5.6); hole.open(0.84 + burp + (t < 0 ? Math.sin(time * 1.3) * 0.02 : 0)); glow.power(0.3 + 0.6 * hill(t, 0.4, 1, 5, 6));
    phones.forEach((g, i) => { const down = fall * (1 - back), a = (i / 5) * TAU + time * 0.5 + fall * 9, r = 0.95 * (1 - down) + 0.05; g.position.set(Math.cos(a) * r, 0.95 + Math.sin(time * 1.5 + i * 2) * 0.12 - down * 1.4, Math.sin(a) * r); g.rotation.set(down * 6, Math.atan2(x, z) + down * 8, 0.15 * Math.sin(time + i)); g.visible = down < 0.97; });
    const jump = ramp(t, 4.6, 5.7), off = ramp(t, 9.5, 10.4); fax.visible = jump > 0.01 && off < 0.99; fax.position.set(between(0, 1.55, jump * (1 - off)), Math.sin(jump * Math.PI) * 1.9 + Math.sin(off * Math.PI) * 1 - (1 - jump) * 0.4 - off * 0.5, between(0, 0.5, jump * (1 - off))); fax.rotation.set(0, (1 - jump) * -9 + 0.2, (1 - jump) * 5); page.mesh.position.set(0.05, 0.2 + 0.4 * ramp(t, 6, 8.4) - 0.2, -0.13); page.mesh.rotation.x = -0.12; page.mesh.visible = t > 6;
  };
};

const zwerge: Make = (k) => {
  k.shade(3, 2.4); k.solid([part(turned([[0.1, 0], [0.08, 0.2], [0.24, 0.24], [0.28, 0.3], [0.2, 0.4], [0, 0.44]], 28), WHITE, 0.05), ...Array.from({ length: 8 }, (_, i) => part(egg(0.04, 0.015, 0.04, Math.cos(i * 2.4) * 0.17, 0.36 + (i % 2) * 0.03, Math.sin(i * 2.4) * 0.17), WHITE, 0.3)), part(turned([[0.283, 0.3], [0.205, 0.405], [0, 0.445]], 28), RED, 0.1)]);
  const gnomes = Array.from({ length: 5 }, (_, i) => {
    const a = -1.25 + (i / 4) * 2.5 + Math.PI, g = k.joint(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.62), C = rgb(['#2b5fae', '#2f8f57', '#8a4bb0', '#c06a1c', '#a12a4a'][i]), H = rgb(['#d02638', '#e0861c', '#d02638', '#2f8f57', '#2b5fae'][i]);
    k.solid([part(turned([[0.13, 0.02], [0.15, 0.12], [0.1, 0.27], [0, 0.29]], 18), C, 0.08), part(egg(0.055, 0.03, 0.08, -0.06, 0.025, 0.05), DARK), part(egg(0.055, 0.03, 0.08, 0.06, 0.025, 0.05), DARK), part(egg(0.085, 0.085, 0.08, 0, 0.33, 0, 16, 12), SKIN, 0.06), part(egg(0.03, 0.026, 0.03, 0, 0.325, 0.085, 10, 8), rgb('#e07f68'), 0.1), part(egg(0.09, 0.11, 0.05, 0, 0.25, 0.065, 14, 10), WHITE, 0.12), part(new ConeGeometry(0.1, 0.24, 18).rotateX(-0.12).translate(0, 0.5, -0.01), H, 0.1), ...[-1, 1].map((s) => part(egg(0.012, 0.016, 0.01, s * 0.032, 0.355, 0.074), DARK)), part(cyl(0.142, 0.15, 0.03, 0, 0.1, 0, 18), DARK), part(block(0.05, 0.035, 0.02, 0, 0.097, 0.145, 0.005), GOLD, 0.3)], g);
    const arm = k.joint(0.12, 0.22, 0, g); k.solid([part(cyl(0.025, 0.032, 0.17, 0, -0.17, 0, 10), C, 0.08), part(egg(0.03, 0.035, 0.03, 0, -0.18, 0), SKIN, 0.1)], arm); return { g, arm, face: Math.atan2(-g.position.x, -g.position.z) };
  });
  const s = k.screen(1.2, 0.34, 512, (c, w, h) => { c.fillStyle = '#0b2a18'; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill(); c.strokeStyle = '#7bffb0'; c.lineWidth = 8; c.strokeRect(12, 12, w - 24, h - 24); write(c, 'EINSTIMMIG!', w / 2, h * 0.54, h * 0.68, w * 0.88, '#c9ffdd', 900); }, 0, { bright: 1.3, both: true }), glow = k.halo('#7bffb0', 2.4, 0, 1.1, 0), lamp = k.halo('#ffcf7a', 1.4, 0, 0.6, 0);
  return ({ t, time, x, z }) => {
    lamp.power(0.3); const all = ramp(t, 5, 5.6) * (1 - ramp(t, 8.6, 9.3)), up = ramp(t, 3.9, 4.6) * (1 - ramp(t, 8.4, 9)); s.mesh.visible = up > 0.01; s.mesh.scale.setScalar(up + 0.001); s.mesh.position.set(0, 0.7 + up * 0.55, 0); s.mesh.rotation.y = Math.atan2(x, z); glow.power(up * 0.3);
    gnomes.forEach(({ g, arm, face }, i) => { const to = Math.atan2(x - g.position.x, z - g.position.z), by = Math.atan2(Math.sin(to - face), Math.cos(to - face)); g.rotation.y = face + by * all + (t < 0 ? Math.sin(time * 0.6 + i * 2) * 0.25 : 0); g.rotation.x = all * 0.25 * Math.max(0, Math.sin(t * 7)); arm.rotation.z = 2.7 * hill(t, 0.8 + i * 0.55, 1.2 + i * 0.55, 7.8, 8.6) + (t < 0 ? 0.15 + 0.1 * Math.sin(time * 2 + i) : 0.15); g.position.y = 0.06 * Math.max(0, Math.sin((t - 0.8 - i * 0.55) * 8)) * hill(t, 0.8 + i * 0.55, 1 + i * 0.55, 1.1 + i * 0.55, 1.4 + i * 0.55); });
  };
};

const pfand: Make = (k) => {
  k.shade(1.8, 1.8); const C = rgb('#b3251f'), n = 9, bottle = (x: number, y: number, z: number, c: Rgb) => part(turned([[0.045, 0], [0.047, 0.17], [0.017, 0.25], [0.017, 0.31], [0, 0.312]], 10).translate(x, y, z), c, 0.4);
  k.solid([part(block(0.92, 0.3, 0.92, 0, 0, 0, 0.03), C), ...[-0.3, 0, 0.3].flatMap((v) => [part(block(0.22, 0.12, 0.02, v, 0.1, 0.462, 0.02), DARK), part(block(0.02, 0.12, 0.22, 0.462, 0.1, v, 0.01), DARK), part(block(0.02, 0.12, 0.22, -0.462, 0.1, v, 0.01), DARK)]), part(block(0.62, 0.26, 0.62, 0, 0.3, 0, 0.03), rgb('#1d6b3a')),
    ...[0, 1, 2, 3].flatMap((l) => [part(cyl(0.29 - l * 0.02, 0.29 - l * 0.02, 0.02, 0, 0.56 + l * 0.33, 0, 24), GOLD, 0.15), ...Array.from({ length: n }, (_, i) => { const a = ((i + (l % 2) / 2) / n) * TAU; return bottle(Math.cos(a) * (0.23 - l * 0.02), 0.58 + l * 0.33, Math.sin(a) * (0.23 - l * 0.02), rgb(i % 3 === 0 ? '#2f9b52' : i % 3 === 1 ? '#8a4a16' : '#9fd8e8')); })]), part(cyl(0.2, 0.24, 0.05, 0, 1.88, 0, 28), GOLD, 0.25)]);
  const p = k.screen(0.7, 0.2, 384, (c, w, h) => { c.fillStyle = '#f6efd8'; c.fillRect(0, 0, w, h); write(c, 'SIEG DES PFANDS', w / 2, h * 0.54, h * 0.76, w * 0.92, '#7a1f18', 900); }); p.mesh.position.set(0, 0.43, 0.32);
  const g = k.joint(0, 1.93, 0), wing = [-1, 1].map((s) => { const w = k.joint(s * 0.04, 0.33, -0.05, g); k.solid([0, 1, 2, 3].map((i) => part(egg(0.15 - i * 0.02, 0.028, 0.012, s * (0.13 - i * 0.012), 0.03 - i * 0.045, 0, 14, 6).rotateZ(s * (0.35 - i * 0.12)), GOLD, 0.45)), w); return w; });
  k.solid([part(turned([[0.11, 0], [0.07, 0.2], [0.055, 0.3], [0.075, 0.38], [0.03, 0.43], [0, 0.43]], 20), GOLD, 0.35), part(egg(0.05, 0.06, 0.05, 0, 0.49, 0, 16, 12), GOLD, 0.35), part(cyl(0.012, 0.016, 0.24, 0, 0, 0, 8).rotateZ(-0.7).translate(0.05, 0.36, 0.03), GOLD, 0.35), part(turned([[0.02, 0], [0.021, 0.08], [0.008, 0.12], [0, 0.14]], 8).translate(0.21, 0.54, 0.03), GREEN, 0.7)], g);
  const trail = k.beads(40, new IcosahedronGeometry(0.03), ['#ffd76a', '#fff1b8'], 1.3), glow = k.halo('#ffd76a', 1.6, 0, 0.3, 0, g), way = (t: number, o: Vector3) => { const on = hill(t, 1, 2.2, 7.4, 8.6), a = (t - 1) * 1.9; return o.set(Math.sin(a) * 2.3 * on, 1.93 + on * (0.9 + Math.sin(a * 2) * 0.35), (1 - Math.cos(a)) * 1.7 * on); }, at = new Vector3(), next = new Vector3();
  return ({ t, time }) => {
    way(Math.max(0, t), at); way(Math.max(0, t) + 0.05, next); const flies = hill(t, 1, 2, 7.6, 8.6); g.position.copy(at); g.rotation.y = flies > 0.02 ? Math.atan2(next.x - at.x, next.z - at.z) * flies : Math.sin(time * 0.4) * 0.2; g.rotation.x = 0.7 * flies; wing.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.25 + Math.sin(time * (flies ? 13 : 1.2)) * (0.1 + flies * 0.6)); }); glow.power(0.22 + flies * 0.4);
    for (let i = 0; i < 40; i++) { const s = t - i * 0.045; way(Math.max(0, s), at); trail.set(i, at.x + (dice(i) - 0.5) * 0.12, at.y + (dice(i, 1) - 0.5) * 0.2, at.z + (dice(i, 2) - 0.5) * 0.12, s, s, 0, (1 - i / 40) * hill(s, 1.1, 1.6, 7.6, 8.4)); } trail.done();
  };
};

const feder: Make = (k) => {
  k.shade(1.4, 1.4); k.solid([part(block(0.7, 0.1, 0.7, 0, 0, 0, 0.04), rgb('#1b1210')), part(turned([[0.3, 0.1], [0.32, 0.22], [0.27, 0.46], [0.15, 0.52], [0.13, 0.58], [0.17, 0.6], [0.17, 0.64], [0.09, 0.64], [0.09, 0.4]], 32), rgb('#132a5c')), part(ring(0.15, 0.02, 0, 0.62, 0, true), GOLD, 0.2)]);
  const plate = k.screen(0.5, 0.09, 256, (c, w, h) => { c.fillStyle = '#d9b45c'; c.fillRect(0, 0, w, h); write(c, 'NUR FÜR GESETZE', w / 2, h * 0.55, h * 0.86, w * 0.92, '#20150c'); }); plate.mesh.position.set(0, 0.055, 0.356);
  const pen = k.joint(0, 0.5, 0), I = rgb('#16151c'); k.solid([part(new ConeGeometry(0.055, 0.3, 4).scale(1, 1, 0.35).rotateX(Math.PI).translate(0, 0.15, 0), GOLD, 0.35), part(cyl(0.085, 0.055, 0.35, 0, 0.28, 0, 22), I), part(ring(0.086, 0.016, 0, 0.63, 0, true), GOLD, 0.3), part(cyl(0.115, 0.1, 0.75, 0, 0.63, 0, 24), I), part(ring(0.116, 0.02, 0, 1.38, 0, true), GOLD, 0.3), part(cyl(0.1, 0.125, 0.72, 0, 1.4, 0, 24), I), part(egg(0.1, 0.06, 0.1, 0, 2.12, 0, 20, 12), GOLD, 0.3), part(block(0.03, 0.55, 0.02, 0, 1.5, 0.13, 0.01), GOLD, 0.35)], pen);
  // a name that nobody can read, as it has to be
  const P: [number, number][] = [[-1.2, 0.1], [-1.05, 0.75], [-0.9, 0.9], [-0.95, 0.3], [-1.15, -0.1], [-0.7, 0.2], [-0.55, 0.42], [-0.5, 0.1], [-0.3, 0.4], [-0.2, 0.08], [0, 0.4], [0.08, 0.1], [0.25, 0.85], [0.3, 0.9], [0.22, 0.1], [0.5, 0.38], [0.6, 0.1], [0.85, 0.35], [1.2, 0.3], [0.6, -0.1], [-0.9, -0.2], [0, -0.28], [1.25, -0.12]], line = new CatmullRomCurve3(P.map(([x, y], i) => new Vector3(x, 1.5 + y, 0.95 + Math.sin(i) * 0.04))), steps = k.fine ? 320 : 180, sides = 6;
  const ink = k.clear(new TubeGeometry(line, steps, 0.022, sides), '#ffd76a', 1.5), whole = ink.geometry.index!.count, glow = k.halo('#ffd76a', 0.9, 0, 0, 0), at = new Vector3();
  return ({ t, time }) => {
    const u = Math.min(1, Math.max(0, (t - 1.1) / 4)), on = hill(t, 0.2, 1.1, 5.3, 6.4), end = 1 - ramp(t, 7.8, 9.2); line.getPointAt(u, at); pen.position.set(at.x * on, between(0.5 + (t < 0 ? Math.sin(time * 1.1) * 0.02 : 0), at.y, on), at.z * on); pen.rotation.set(0.35 * on, 0, (t < 0 ? Math.sin(time * 0.8) * 0.03 : 0) - on * 0.5);
    ink.visible = t > 1.1 && end > 0.01; ink.geometry.setDrawRange(0, Math.floor((whole / 6 / sides) * u) * 6 * sides); ink.material.color.set('#ffd76a').multiplyScalar(1.5 * end); glow.at.position.copy(at); glow.power(t > 1 ? on * 0.9 : 0);
  };
};

const disco: Make = (k) => {
  k.shade(1.5, 1.5); const G = rgb('#7b8794'), names = ['A – F', 'G – Z', 'ABLAGE P', 'STEUER 2019']; k.solid([part(block(0.62, 0.06, 0.6, 0, 0, 0), DARK), part(box(0.6, 1.36, 0.03, 0, 0.74, -0.27), G), part(box(0.03, 1.36, 0.56, -0.29, 0.74, 0), G), part(box(0.03, 1.36, 0.56, 0.29, 0.74, 0), G), part(block(0.64, 0.05, 0.62, 0, 1.41, 0), G)]);
  const drawers = names.map((name, i) => { const g = k.joint(0, 1.08 - i * 0.33, 0); k.solid([part(block(0.56, 0.31, 0.03, 0, 0, 0.27, 0.01), rgb(i === 2 ? '#c03a6a' : '#94a0ad'), i === 2 ? 0.15 : 0), part(block(0.17, 0.025, 0.04, 0, 0.08, 0.3, 0.01), STEEL), part(box(0.52, 0.02, 0.5, 0, 0.03, 0), DARK), ...Array.from({ length: 7 }, (_, j) => part(box(0.46, 0.2, 0.012, 0, 0.15, 0.2 - j * 0.062), rgb(['#e9ddba', '#d5c08a', '#f3efe2', '#c9d6e0'][j % 4]), 0.08))], g); const s = k.screen(0.3, 0.09, 256, (c, w, h) => { c.fillStyle = '#f7f3e6'; c.fillRect(0, 0, w, h); write(c, name, w / 2, h * 0.55, h * 0.82, w * 0.92, '#20232c'); }, 0, { to: g }); s.mesh.position.set(0, 0.21, 0.288); return g; });
  const ball = k.joint(0, 1.45, 0), F = (() => { const s = new SphereGeometry(0.3, 18, 12).toNonIndexed(); s.computeVertexNormals(); return s; })(), hang = k.joint(0, 0, 0, ball), COL = ['#ff3d9a', '#35e8ff', '#ffd23c', '#8a5bff', '#5dff8f'];
  const facets = (lit: boolean) => { const f = F.clone(), p = f.attributes.position; for (let i = 0; i < p.count; i++) if (dice(Math.floor(i / 6)) > 0.5 !== lit) p.setXYZ(i, 0, 0, 0); return f; };
  k.solid([part(facets(true), rgb('#dfe8f6'), 0.2), part(facets(false), rgb('#4a5268'))], hang); const glows = COL.map((c) => k.halo(c, 0.4, 0, 0, 0, ball)), spots = k.beads(k.fine ? 60 : 30, new CylinderGeometry(0.13, 0.13, 0.005, 12), COL, 1.1), few = k.swarm(12, 0.21, 0.3, sheet), mid = k.halo('#ff3d9a', 3.4, 0, 1.4, -0.3), rays = COL.map((c, i) => { const r = k.clear(new ConeGeometry(0.16, 2.6, 12, 1, true).translate(0, -1.3, 0), c, 0.3, ball, 1); r.rotation.set(0.9 + (i % 2) * 0.3, (i / 5) * TAU, 0, 'YXZ'); return r; }), slit = k.halo('#ff3d9a', 0.8, 0, 0.58, 0.35);
  return ({ t, time }) => {
    const on = hill(t, 0.5, 2, 9.4, 10.6), beat = Math.max(0, Math.cos(t * TAU * 2)) ** 3 * on, idle = t < 0 ? Math.max(0, Math.sin(time * 6)) ** 8 * 0.04 : 0; drawers.forEach((g, i) => { g.position.z = on * (0.16 + 0.16 * Math.sin(t * TAU + i * 1.6)) + (i === 2 ? idle + 0.1 * hill(t, 0, 0.3, 0.8, 1.2) : 0); });
    ball.position.y = 1.2 + on * 1.15; ball.visible = on > 0.02; hang.rotation.y = time * 1.6; rays.forEach((r, i) => { r.rotation.y = (i / 5) * TAU + time * 1.1; r.visible = on > 0.4; }); glows.forEach((g, i) => { const a = time * 1.6 + (i / 5) * TAU; g.at.position.set(Math.cos(a) * 0.3, Math.sin(i * 2.1) * 0.18, Math.sin(a) * 0.3); g.power(on * (0.5 + 0.5 * Math.sin(time * 7 + i * 2))); }); mid.power(on * 0.14 + beat * 0.14); slit.power(t < 0 ? 0.15 + idle * 8 : 0);
    for (let i = 0; i < spots.mesh.count; i++) { const a = i * 2.4 + time * (i % 2 ? 0.7 : -0.5), r = 0.8 + dice(i) * 2.2; spots.set(i, Math.cos(a) * r, 0.03, Math.sin(a) * r, 0, 0, 0, on * (0.6 + dice(i, 1) * 0.6)); } spots.done();
    for (let i = 0; i < 12; i++) { const u = Math.abs(Math.sin(t * TAU + i)), a = (i / 12) * TAU + t * 0.6; few.set(i, Math.cos(a) * 0.85, 0.3 + u * 0.5, Math.sin(a) * 0.85, 0, -a + Math.PI / 2 + Math.sin(t * 6 + i) * 0.4, Math.sin(t * TAU + i) * 0.3, on); } few.done();
  };
};

/** What follows somebody around without a sign on it: a drone, and the parcel below it that explains everything. */
export function drone(k: Kit): (time: number, turn: number, warn: number) => void {
  const D = rgb('#2b2f3a'), arms = [0.785, 2.356, 3.927, 5.498]; k.solid([part(egg(0.26, 0.11, 0.34, 0, 0, 0, 22, 14), D), part(egg(0.12, 0.09, 0.1, 0, -0.03, 0.3, 14, 10), rgb('#0b0d12')), ...arms.flatMap((a) => [part(block(0.05, 0.035, 0.42, 0, 0, 0.32, 0.01).rotateY(a), D), part(ring(0.23, 0.018, Math.sin(a) * 0.6, 0.05, Math.cos(a) * 0.6, true, 24), STEEL), part(cyl(0.035, 0.035, 0.08, Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6, 12), D)]), part(block(0.3, 0.22, 0.24, 0, -0.38, 0, 0.02), rgb('#b98a52')), part(block(0.31, 0.03, 0.245, 0, -0.28, 0), rgb('#d8242f'), 0.2), ...[-0.1, 0.1].map((x) => part(cyl(0.008, 0.008, 0.1, x, -0.18, 0, 6), STEEL))]);
  const rotor = arms.map((a) => { const g = k.joint(Math.sin(a) * 0.6, 0.07, Math.cos(a) * 0.6); k.solid([part(box(0.42, 0.008, 0.035, 0, 0, 0), WHITE, 0.3)], g); return g; }), eye = k.halo('#ff2c3c', 1.6, 0, -0.02, 0.42), back = k.halo('#4fd8ff', 1.5, 0, 0.1, -0.35), beam = k.clear(new ConeGeometry(0.6, 1.2, 24, 1, true).translate(0, -1.05, 0.2), '#8fd8ff', 0.06);
  const s = k.screen(0.27, 0.12, 192, (c, w, h) => { c.fillStyle = '#f7f2e4'; c.fillRect(0, 0, w, h); write(c, 'KEINE WURST', w / 2, h * 0.55, h * 0.7, w * 0.92, '#c4142b', 900); }); s.mesh.position.set(0, -0.26, 0.125);
  return (time, turn, warn) => { k.group.rotation.set(0.12, turn, Math.sin(time * 1.7) * 0.06); rotor.forEach((g, i) => { g.rotation.y = time * 34 * (i % 2 ? 1 : -1); }); back.power(0.55); eye.power(warn ? (Math.sin(time * 14) > 0 ? 1.8 : 0.3) : 0.7 + 0.3 * Math.sin(time * 4)); beam.material.color.set(warn ? '#ff5a4a' : '#8fd8ff').multiplyScalar(warn ? 0.14 : 0.07); };
}

/** Somebody who waits for a taxi, with a suitcase and an arm in the air. */
export function guest(k: Kit): (time: number, turn: number) => void {
  const C = rgb('#a8723a'), P = rgb('#2c3350'); k.shade(1.3, 1.3); k.solid([...[-0.1, 0.1].flatMap((x) => [part(cyl(0.085, 0.065, 0.8, x, 0.06, 0, 14), P), part(egg(0.075, 0.05, 0.14, x, 0.05, 0.05), DARK)]), part(turned([[0.24, 0.55], [0.22, 0.95], [0.24, 1.28], [0.17, 1.45], [0.07, 1.5], [0, 1.5]]), C), part(egg(0.08, 0.05, 0.08, 0, 1.5, 0), rgb('#c8202f'), 0.1), part(cyl(0.05, 0.06, 0.1, 0, 1.48, 0, 12), SKIN), part(egg(0.115, 0.14, 0.12, 0, 1.68, 0, 22, 16), SKIN, 0.05), part(egg(0.02, 0.025, 0.03, 0, 1.66, 0.12), SKIN, 0.05), ...[-1, 1].flatMap((s) => [part(egg(0.014, 0.018, 0.01, s * 0.045, 1.7, 0.108), DARK), part(ring(0.032, 0.005, s * 0.045, 1.7, 0.118), DARK)]), part(egg(0.045, 0.012, 0.02, 0, 1.61, 0.108), rgb('#8a4a36')), part(cyl(0.2, 0.2, 0.015, 0, 1.77, 0, 28), DARK), part(turned([[0.125, 1.77], [0.12, 1.87], [0.07, 1.9], [0, 1.9]]), DARK), part(cyl(0.05, 0.045, 0.6, -0.27, 0.78, 0, 12), C), part(egg(0.05, 0.06, 0.05, -0.27, 0.76, 0), SKIN), part(block(0.16, 0.42, 0.56, -0.3, 0.2, 0, 0.04), rgb('#7a3b22')), part(block(0.17, 0.03, 0.57, -0.3, 0.4, 0, 0.01), GOLD, 0.1)]);
  const arm = k.joint(0.24, 1.36, 0), glow = k.halo('#ffd23c', 1.6, 0, 1.4, 0.3); k.solid([part(cyl(0.045, 0.055, 0.55, 0, 0, 0, 12), C), part(egg(0.05, 0.075, 0.035, 0, 0.6, 0), SKIN, 0.05)], arm);
  const s = k.screen(0.3, 0.2, 192, (c, w, h) => { c.fillStyle = '#ffd23c'; c.fillRect(0, 0, w, h); write(c, 'TAXI!', w / 2, h * 0.55, h * 0.72, w * 0.9, '#15171c', 900); }, 0, { to: arm, both: true, bright: 1.1 }); s.mesh.position.set(0, 0.76, 0);
  return (time, turn) => { k.group.rotation.y = turn; arm.rotation.z = -0.25 + Math.sin(time * 6) * 0.22; glow.power(0.18); };
}

export const SHAPES: Readonly<Record<string, Make>> = { telefon, nummer, vorhang, tuer, gully, statue, ausrede, wahl, ente, briefe, uhr, huetchen, ableger, schranke, stoepsel, funkloch, zwerge, pfand, feder, disco };

