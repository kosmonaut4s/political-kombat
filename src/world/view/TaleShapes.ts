import { tr } from '@/i18n';
import { CylinderGeometry, type Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import { STAND } from '../guide/tale';
import { uStill } from './city/shared';
import { box, egg } from './city/LifeShape';
import { cyl, ring } from './EggShapes';
import { block, form, hill, type Kit, part, ramp, rgb, write } from './EggKit';

/** What stands at the places of the story, each with its front to +z. In every picture it is told how it is: `open` from 0 to 1, `left` of the time that it stays so, metres to the player, and how many stamps there are. */
export type Moves = (o: { time: number; open: number; left: number; near: number; nth: number }) => void;

const STEEL = rgb('#8d949f'), DARK = rgb('#1b1e25'), GREY = rgb('#5b6b69'), DEEP = rgb('#33413f'), COPPER = rgb('#c9743a'), CERAMIC = rgb('#e9e3d3'), RED = rgb('#c8202f'), WOOD = rgb('#7a4a26'), GOLD = rgb('#f2b632'), WHITE = rgb('#ece8dd');
const TAU = Math.PI * 2;
const flat = (w: number, h: number, x: number, y: number, z: number) => new PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(x, y, z);
/** A flash in a triangle: keep your hands off. */
function warning(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = '#ffc928'; c.strokeStyle = '#14161b'; c.lineJoin = 'round'; c.lineWidth = w * 0.06; c.beginPath(); c.moveTo(w / 2, h * 0.08); c.lineTo(w * 0.94, h * 0.9); c.lineTo(w * 0.06, h * 0.9); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#14161b'; c.beginPath(); for (const [x, y] of [[0.55, 0.3], [0.37, 0.62], [0.49, 0.62], [0.43, 0.84], [0.64, 0.54], [0.52, 0.54]]) c.lineTo(w * x, h * y); c.fill();
}

/** The power cabinet in which she hides: it rumbles, then both doors fly open, and her place inside is empty from then on. */
export const cabinet = (k: Kit): Moves => {
  k.shade(3, 2);
  k.solid([part(block(2, 0.12, 1.1, 0, 0, 0), DEEP), part(block(0.08, 2, 0.9, -0.92, 0.12, -0.02), GREY), part(block(0.08, 2, 0.9, 0.92, 0.12, -0.02), GREY), part(block(1.9, 2, 0.06, 0, 0.12, -0.44), GREY), part(block(2.06, 0.12, 1.14, 0, 2.12, 0.02, 0.05), DEEP), part(block(1.5, 0.07, 0.7, 0, 2.24, 0), DEEP),
    // what is inside: bars of copper, two rows of small ones, and the socket from which she has unscrewed herself
    part(box(1.76, 1.96, 0.02, 0, 1.12, -0.4), DARK), ...[-0.62, 0.62].map((x) => part(block(0.09, 1.8, 0.05, x, 0.2, -0.36), COPPER, 0.35)), part(block(1.3, 0.07, 0.05, 0, 1.6, -0.36), COPPER, 0.35),
    ...Array.from({ length: 12 }, (_, i) => part(cyl(0.05, 0.06, 0.2, -0.45 + (i % 6) * 0.18, i < 6 ? 1.68 : 1.36, -0.33, 14), CERAMIC, 0.2)), part(ring(0.3, 0.06, 0, 0.78, -0.36), COPPER, 0.5), part(ring(0.2, 0.03, 0, 0.78, -0.37), GOLD, 0.6), part(new CylinderGeometry(0.17, 0.17, 0.05, 24).rotateX(Math.PI / 2).translate(0, 0.78, -0.385), rgb('#050608'))]);
  const note = k.screen(0.44, 0.3, 256, (c, w, h) => { c.fillStyle = '#f6f1e4'; c.fillRect(0, 0, w, h); write(c, 'BIN WEG.', w / 2, h * 0.32, h * 0.32, w * 0.86, '#1d2a4a', 900); write(c, 'Bitte nicht suchen.', w / 2, h * 0.66, h * 0.2, w * 0.86, '#1d2a4a', 600); }, 0, { bright: 0.9 }); note.mesh.position.set(0.02, 1.13, -0.33); note.mesh.rotation.z = -0.07;
  const doors = [-1, 1].map((s) => {
    const hinge = k.joint(s * 0.92, 0.14, 0.45), out = -s; k.solid([part(block(0.9, 1.94, 0.05, out * 0.46, 0, 0, 0.015), GREY), ...Array.from({ length: 5 }, (_, i) => part(block(0.6, 0.03, 0.02, out * 0.46, 0.18 + i * 0.075, 0.03, 0.008), DEEP)), part(block(0.05, 0.24, 0.05, out * 0.83, 0.92, 0.04, 0.02), STEEL), part(cyl(0.02, 0.02, 0.2, 0, 0.2, 0.02, 10), STEEL), part(cyl(0.02, 0.02, 0.2, 0, 1.55, 0.02, 10), STEEL)], hinge);
    const sign = s < 0 ? k.screen(0.46, 0.42, 256, warning, 0, { to: hinge, bright: 0.9 }) : k.screen(0.66, 0.42, 384, (c, w, h) => { c.fillStyle = '#e9e3d3'; c.fillRect(0, 0, w, h); write(c, 'STROM FÜR', w / 2, h * 0.26, h * 0.24, w * 0.88, '#1d2a4a'); write(c, 'GANZ BERLIN', w / 2, h * 0.54, h * 0.28, w * 0.9, '#c4142b', 900); write(c, 'Nicht anlehnen', w / 2, h * 0.82, h * 0.16, w * 0.88, '#1d2a4a', 600); }, 0, { to: hinge, bright: 0.8 });
    sign.mesh.position.set(out * 0.46, 1.4, 0.032); return { hinge, s };
  });
  const slit = k.halo('#ff9a3c', 2.6, 0, 1.1, 0.55), inside = k.halo('#ff8a3c', 2.2, 0, 0.8, -0.1), burst = k.halo('#fff0c8', 7, 0, 1.1, 0.7), sparks = k.beads(k.fine ? 26 : 12, egg(0.02, 0.02, 0.05, 0, 0, 0, 6, 4), ['#ffe9b0', '#ffb14a', '#8fe8ff'], 3), n = sparks.mesh.count; let last = 0, since = -1;
  return ({ time, open, near }) => {
    const dt = Math.min(0.1, Math.max(0, time - last)); if (open <= 0) since = -1; else if (since < 0) since = last ? 0 : 9; else since += dt; last = time;
    // it shakes in fits, the harder the nearer somebody comes
    const fit = since < 0 && near < 16 ? Math.max(0, Math.sin(time * 1.7)) ** 4 * (1 - near / 20) * (uStill.value ? 0.3 : 1) : 0; k.group.children[1].rotation.z = fit * 0.012 * Math.sin(time * 61);
    for (const { hinge, s } of doors) { hinge.rotation.y = s * (since < 0 ? fit * 0.09 * Math.abs(Math.sin(time * 23 + s)) : 2.15 * (1 - Math.exp(-since * 5) * Math.cos(since * 13))); hinge.position.x = s * 0.92 + fit * 0.008 * Math.sin(time * 47 + s); }
    slit.power(since < 0 ? 0.1 + fit * 0.8 : 0); inside.power(since < 0 ? 0 : 0.16 + 0.05 * Math.sin(time * 7)); burst.power(since < 0 ? 0 : 1.6 * Math.exp(-since * 4));
    for (let i = 0; i < n; i++) { const a = i * 2.39, u = since * (1 + (i % 5) * 0.12), v = 1.2 + (i % 7) * 0.45, y = 1 + u * (1.4 + (i % 4)) - 4.9 * u * u; if (since < 0 || since > 1.6 || y < 0.03) sparks.set(i, 0, -9, 0, 0, 0, 0, 0); else sparks.set(i, Math.cos(a) * v * u * 0.8, y, 0.5 + Math.abs(Math.sin(a)) * v * u, u * 9, a, 0, 1 - since / 1.7); } sparks.done();
  };
};

/** What she has lost on the way: a time sheet, a form, and a postcard of the sea. It floats over the ground in warm light. */
export const clue = (k: Kit, i: number): Moves => {
  const [w, h] = i === 2 ? [0.72, 0.5] : [0.5, 0.7];
  const paper = k.screen(w, h, i === 2 ? 512 : 384, (c, a, b) => {
    if (i < 2) { form(c, a, b, i ? 'URLAUBSANTRAG' : 'STUNDENZETTEL', i ? 'WIRD GEPRÜFT' : 'NIE BEZAHLT'); return; }
    const sky = c.createLinearGradient(0, 0, 0, b * 0.6); sky.addColorStop(0, '#2f7fc4'); sky.addColorStop(1, '#ffd9a0'); c.fillStyle = '#f6f1e4'; c.fillRect(0, 0, a, b); c.save(); c.beginPath(); c.rect(a * 0.04, b * 0.06, a * 0.92, b * 0.88); c.clip(); c.fillStyle = sky; c.fillRect(0, 0, a, b * 0.6);
    c.fillStyle = '#fff3c9'; c.beginPath(); c.arc(a * 0.72, b * 0.36, b * 0.13, 0, TAU); c.fill(); c.fillStyle = '#1f6f8f'; c.fillRect(0, b * 0.55, a, b * 0.25); c.fillStyle = '#bfeaf0'; for (let n = 0; n < 9; n++) c.fillRect(a * (0.05 + ((n * 0.37) % 0.85)), b * (0.59 + (n % 4) * 0.045), a * 0.1, b * 0.012); c.fillStyle = '#f0d49a'; c.fillRect(0, b * 0.78, a, b * 0.2);
    c.fillStyle = '#d8332f'; c.beginPath(); c.moveTo(a * 0.1, b * 0.62); c.quadraticCurveTo(a * 0.27, b * 0.3, a * 0.44, b * 0.62); c.fill(); c.fillStyle = '#7a4a26'; c.fillRect(a * 0.262, b * 0.6, a * 0.016, b * 0.24); c.restore(); write(c, 'GRÜSSE VOM MEER', a / 2, b * 0.88, b * 0.13, a * 0.84, '#1d2a4a', 900);
  }, 0, { both: true, bright: 0.95 });
  const beam = k.clear(new CylinderGeometry(0.34, 0.5, 2.6, 24, 1, true).translate(0, 1.3, 0), '#ffb35a', 0.22, k.group, -1), round = k.clear(new RingGeometry(0.52, 0.6, 40).rotateX(-Math.PI / 2).translate(0, 0.05, 0), '#ffd08a', 0.9), glow = k.halo('#ffb35a', 1.9, 0, 0.85, 0);
  return ({ time, near }) => { const by = 1 - ramp(near, 1.6, 6); paper.mesh.position.y = 0.85 + 0.05 * Math.sin(time * 1.7) + by * 0.2; paper.mesh.rotation.set(0.12 * Math.sin(time * 1.1), time * (uStill.value ? 0.25 : 0.8) + i, 0); paper.mesh.scale.setScalar(1 + by * 0.35); round.scale.setScalar(1 + 0.08 * Math.sin(time * 3)); glow.power(0.3 + 0.25 * by); beam.material.color.setRGB(1, 0.5, 0.12).multiplyScalar(0.2 + 0.12 * by); };
};

const FRONTS = ['#2f6f7a', '#8a4a34', '#5a6a2f', '#6a3f6d', '#34568b', '#8a6a24'];
/** Seconds the shutter waits after the stamp has come down, so that everybody sees it. */
const STAYS = 0.75;
/** A counter of the office under the open sky. Behind its shutter waits somebody who is made of a lamp, a tie and a very large stamp. */
export const desk = (k: Kit, i: number): Moves => {
  const front = rgb(FRONTS[i % FRONTS.length]), light = front.map((v) => v * 1.7) as unknown as typeof front; k.shade(3, 1.9);
  k.solid([part(block(1.8, 1.02, 0.62, 0, 0, 0), front), ...[-0.56, 0, 0.56].map((x) => part(block(0.46, 0.66, 0.03, x, 0.2, 0.31, 0.02), light)), part(block(1.96, 0.07, 0.84, 0, 1.02, 0.04), WOOD), ...[-0.88, 0.88].map((x) => part(block(0.1, 1.34, 0.56, x, 1.06, -0.03), front)), part(block(1.86, 1.3, 0.05, 0, 1.06, -0.3), DARK), part(block(2.04, 0.5, 0.66, 0, 2.38, 0, 0.05), front), part(block(1.7, 0.05, 0.06, 0, 2.33, 0.3), GOLD, 0.4),
    part(block(0.3, 0.03, 0.22, -0.45, 1.09, 0.18, 0.01), WHITE, 0.2), part(cyl(0.05, 0.05, 0.11, 0.62, 1.09, 0.2, 14), RED, 0.2), part(ring(0.05, 0.012, 0.68, 1.15, 0.2, false, 14), RED, 0.2)]);
  const sign = k.screen(1.7, 0.34, 768, (c, w, h, on) => { c.fillStyle = on ? '#04180c' : '#180405'; c.fillRect(0, 0, w, h); write(c, tr('SCHALTER {n}', { n: i + 1 }), w * 0.27, h * 0.54, h * 0.74, w * 0.44, on ? '#8dffb4' : '#ff8f7a', 900); write(c, on ? 'GEÖFFNET' : 'GESCHLOSSEN', w * 0.76, h * 0.54, h * 0.54, w * 0.38, on ? '#d8ffe2' : '#ffb3a0', 700); }, 0, { bright: 1.5 }); sign.mesh.position.set(0, 2.63, 0.34);
  // who sits there
  const clerk = k.joint(0, 1.1, -0.1); k.solid([part(block(0.42, 0.4, 0.24, 0, 0, 0, 0.09), rgb('#d9d2bf')), part(block(0.09, 0.3, 0.02, 0, 0.04, 0.125, 0.008), RED, 0.3), part(cyl(0.03, 0.03, 0.1, 0, 0.38, 0), STEEL)], clerk);
  const head = k.joint(0, 0.58, 0, clerk); k.solid([part(egg(0.19, 0.15, 0.16, 0, 0, 0, 20, 14), rgb('#e9b63c'), 0.1), part(cyl(0.2, 0.2, 0.02, 0, 0.06, 0.02, 24), DEEP), ...[-1, 1].map((s) => part(egg(0.05, 0.05, 0.03, s * 0.075, 0, 0.145, 12, 8), WHITE, 1)), ...[-1, 1].map((s) => part(egg(0.02, 0.026, 0.012, s * 0.075, -0.004, 0.172, 8, 6), DARK))], head);
  const arm = k.joint(0.34, 0.34, 0.06, clerk); k.solid([part(cyl(0.035, 0.035, 0.3, 0, -0.3, 0), STEEL), part(cyl(0.05, 0.07, 0.12, 0, -0.42, 0, 16), WOOD, 0.1), part(cyl(0.13, 0.13, 0.05, 0, -0.47, 0, 24), RED, 0.25)], arm);
  const shutter = k.joint(0, 2.36, 0.2); k.solid(Array.from({ length: 9 }, (_, n) => part(block(1.66, 0.135, 0.03, 0, -0.14 * (n + 1), 0, 0.012), STEEL)), shutter);
  const shut = k.screen(1.1, 0.3, 512, (c, w, h) => { c.fillStyle = '#f6f1e4'; c.fillRect(0, 0, w, h); write(c, ['BIN GLEICH ZURÜCK', 'MITTAGSPAUSE', 'NUR MIT TERMIN', 'SYSTEMUMSTELLUNG', 'BETRIEBSAUSFLUG', 'FALSCHER SCHALTER'][i % 6], w / 2, h * 0.54, h * 0.5, w * 0.9, '#c4142b', 900); }, 0, { to: shutter, bright: 0.75 }); shut.mesh.position.set(0, -0.6, 0.02); shut.mesh.rotation.z = i % 2 ? 0.05 : -0.04;
  // the time that is left runs out along the counter, and a column of light shows from far away who is open; one stands in the ring
  const bar = k.clear(new PlaneGeometry(1.7, 0.09).translate(0.85, 0, 0), '#ffffff', 1), mat = k.clear(new RingGeometry(STAND - 0.12, STAND, 48).rotateX(-Math.PI / 2), '#6dffa4', 0.9), floor = k.clear(flat(1.2, 0.8, 0, 0, 0), '#6dffa4', 0.14), column = k.clear(new CylinderGeometry(0.5, 0.75, 16, 24, 1, true).translate(0, 11, 0), '#6dffa4', 0.3, k.group, -1), glow = k.halo('#8dffb4', 3.4, 0, 1.7, 0.4), hit = k.halo('#ffd0c0', 2.4, 0.34, 1.2, 0.3);
  bar.position.set(-0.85, 0.94, 0.33); mat.position.set(0, 0.06, 1.2); floor.position.set(0, 0.05, 1.2);
  const lamp = (m: Mesh<never, MeshBasicMaterial> | typeof bar, r: number, g: number, b: number) => (m.material as MeshBasicMaterial).color.setRGB(r, g, b);
  let last = 0, up = 0, was = 0, had = -1, t = 9;
  return ({ time, open, left, near, nth }) => {
    const dt = Math.min(0.1, Math.max(0, time - last)); last = time; if (nth > had && had >= 0 && was) t = 0; had = nth; t += dt; if (open) was = 1; else if (t > STAYS) was = 0;
    up += ((open || t < STAYS ? 1 : 0) - up) * Math.min(1, dt * (open ? 9 : 14)); shutter.scale.y = 1 - 0.94 * up; shut.mesh.visible = up < 0.5; sign.put(open ? 1 : 0);
    const down = hill(t, 0, 0.09, 0.3, 0.7), hot = left < 0.35 ? 1 : 0; arm.rotation.x = -1.35 * (1 - down) - 0.12 * Math.sin(time * 2.3 + i) * (1 - down); arm.position.y = 0.34 - down * 0.02 + 0.12 * (1 - down); head.rotation.set(0.25 * down, 0.5 * Math.sin(time * 0.9 + i) * (1 - down), 0.08 * Math.sin(time * 1.3 + i)); clerk.position.y = 1.1 - 0.05 * down;
    bar.visible = mat.visible = floor.visible = column.visible = open > 0; bar.scale.x = Math.max(0.001, left); if (hot) lamp(bar, 2.2, 0.35, 0.2); else lamp(bar, 0.4, 2, 0.8); const beat = 0.75 + 0.25 * Math.sin(time * (hot && !uStill.value ? 14 : 5)); lamp(mat, 0.4 * beat, 1.5 * beat, 0.7 * beat); lamp(column, 0.12, 0.42, 0.22);
    glow.power(up * 0.35 * Math.min(1, 0.3 + near / 14)); hit.power(t < 0.6 ? 1.1 * Math.exp(-t * 5) : 0);
  };
};

/** The main switch on the roof, which has kept itself for a hundred and forty years: a lever as long as an arm, from "by hand" down to "by itself". */
export const lever = (k: Kit): Moves => {
  k.shade(2.2, 1.6); k.solid([part(block(1.3, 0.14, 0.8, 0, 0, 0), DEEP), part(block(1.04, 1.66, 0.34, 0, 0.14, -0.12, 0.05), rgb('#3b4a58')), part(block(1.14, 0.09, 0.44, 0, 1.78, -0.1), DEEP), part(block(0.8, 1.02, 0.05, 0, 0.42, 0.06, 0.02), rgb('#15181f')), ...[-1, 1].flatMap((s) => [part(block(0.08, 0.2, 0.12, s * 0.17, 1.2, 0.12, 0.02), COPPER, 0.4), part(block(0.08, 0.2, 0.12, s * 0.17, 0.46, 0.12, 0.02), COPPER, 0.4), part(block(0.1, 0.14, 0.14, s * 0.17, 0.84, 0.12, 0.02), STEEL)]), part(cyl(0.05, 0.05, 0.3, 0.44, 1.87, -0.1, 14), STEEL), part(cyl(0.05, 0.05, 0.3, -0.44, 1.87, -0.1, 14), STEEL)]);
  const sign = k.screen(0.94, 0.2, 512, (c, w, h, on) => { c.fillStyle = on ? '#04180c' : '#1a1004'; c.fillRect(0, 0, w, h); write(c, on ? 'BERLIN LÄUFT ALLEIN' : 'HAUPTSCHALTER BERLIN', w / 2, h * 0.54, h * 0.66, w * 0.92, on ? '#8dffb4' : '#ffd98a', 900); }, 0, { bright: 1.5 }); sign.mesh.position.set(0, 1.64, 0.06);
  for (const [text, y] of [['VON HAND', 1.32], ['SELBSTBETRIEB', 0.5]] as const) { const s = k.screen(0.5, 0.1, 256, (c, w, h) => { c.fillStyle = '#e9e3d3'; c.fillRect(0, 0, w, h); write(c, text, w / 2, h * 0.55, h * 0.86, w * 0.92, '#1d2a4a', 800); }, 0, { bright: 0.9 }); s.mesh.position.set(0, y < 1 ? 0.33 : y + 0.13, y < 1 ? 0.09 : 0.09); }
  const arm = k.joint(0, 0.91, 0.16); k.solid([...[-1, 1].map((s) => part(block(0.05, 0.62, 0.03, s * 0.17, 0, 0, 0.012), COPPER, 0.3)), part(block(0.44, 0.06, 0.05, 0, 0.5, 0), STEEL), part(cyl(0.035, 0.035, 0.16, 0, 0.6, 0, 14), STEEL), part(cyl(0.055, 0.055, 0.42, 0, 0, 0, 18).rotateZ(Math.PI / 2).translate(0.21, 0.78, 0), RED, 0.45), part(egg(0.06, 0.06, 0.06, 0.22, 0.78, 0, 14, 10), RED, 0.45), part(egg(0.06, 0.06, 0.06, -0.22, 0.78, 0, 14, 10), RED, 0.45)], arm);
  const off = k.halo('#ff4a35', 0.9, -0.44, 2.06, -0.1), on = k.halo('#6dffa4', 0.9, 0.44, 2.06, -0.1), arc = k.halo('#bfefff', 3, 0, 1.56, 0.3), wave = k.clear(new RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2), '#ffd98a', 2.4), beam = k.clear(new CylinderGeometry(0.05, 0.16, 60, 20, 1, true).translate(0, 31, 0), '#ffd98a', 0.5, k.group, -1); wave.position.y = 0.4; let last = 0, since = -1;
  return ({ time, open, near }) => {
    const dt = Math.min(0.5, Math.max(0, time - last)); if (open < 0.9) since = -1; else if (since < 0) since = last ? 0 : 99; else since += dt; last = time;
    arm.rotation.x = -0.12 + 2.6 * open + (since >= 0 ? 0.12 * Math.exp(-since * 9) * Math.sin(since * 40) : 0); sign.put(open > 0.5 ? 1 : 0);
    const blink = 0.5 + 0.5 * Math.sin(time * 3), by = 1 - ramp(near, 2, 9); off.power(open < 0.5 ? 0.35 + 0.5 * blink * by : 0); on.power(open < 0.5 ? 0 : 0.8); arc.power(since < 0 ? 0 : 1.5 * Math.exp(-since * 3)); wave.visible = since >= 0 && since < 1.4; wave.scale.setScalar(Math.max(0.01, since * 14)); beam.visible = since >= 0 && since < 2.4; beam.material.color.setRGB(1, 0.8, 0.45).multiplyScalar(0.22 * Math.exp(-Math.max(0, since) * 1.8));
  };
};
