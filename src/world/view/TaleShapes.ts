import { AdditiveBlending, CircleGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, type Vector3 } from 'three';
import { canvasTexture } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { STAND } from '../guide/tale';
import { type Shared, uStill } from './city/shared';
import { egg } from './city/LifeShape';
import { form, hill, type Kit, ramp, rgb, write } from './EggKit';
import { plate, type Puppet } from './TaleLook';
import type { ClerkRig } from './TalePose';

/** What stands at the places of the story, each with its front to +z. In every picture it is told how it is: `open` from 0 to 1, `left` of the time that it stays so, metres to the player, how many stamps there are, and how far to its left the player is. */
export type Moves = (o: { time: number; open: number; left: number; near: number; nth: number; side: number }) => void;

type Pen = CanvasRenderingContext2D;
const TAU = Math.PI * 2, NAVY = '#1d2a4a', RED = '#c4142b', ENAMEL = '#cfc5aa', PAPER = '#e6dfcc';
const light = (v: Vector3, r: number, g: number, b: number, k: number) => v.set(r, g, b).multiplyScalar(k), roll = (i: number) => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
/** What the weather does to enamel: it chips along the edge, and rust comes out. */
function aged(c: Pen, w: number, h: number): void {
  for (let i = 0; i < 70; i++) { const f = roll(i), d = roll(i + 200) ** 3 * 0.12 * h, side = i % 4, x = side < 2 ? f * w : side < 3 ? d : w - d, y = side > 1 ? f * h : side ? h - d : d, r = h * (0.004 + 0.022 * roll(i + 400) ** 2); for (const [k, ink] of [[1.7, 'rgba(120,58,24,0.55)'], [1, '#21170f']] as const) { c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, r * k, r * k * (0.6 + 0.4 * roll(i + 9)), f * 3, 0, TAU); c.fill(); } }
}
/** Letters made of lamps: what is between them stays dark. */
function lamps(c: Pen, w: number, h: number, step = 5): void { c.fillStyle = 'rgba(0,0,0,0.62)'; for (let x = 0; x < w; x += step) c.fillRect(x, 0, 1.6, h); for (let y = 0; y < h; y += step) c.fillRect(0, y, w, 1.6); }
/** A flash in a triangle on yellow enamel: keep your hands off. */
function warning(c: Pen, w: number, h: number): void {
  c.fillStyle = '#14161b'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2b91e'; c.fillRect(w * 0.03, h * 0.035, w * 0.94, h * 0.93); c.strokeStyle = '#14161b'; c.lineJoin = 'round'; c.lineWidth = w * 0.055; c.beginPath(); c.moveTo(w / 2, h * 0.14); c.lineTo(w * 0.85, h * 0.84); c.lineTo(w * 0.15, h * 0.84); c.closePath(); c.stroke();
  c.fillStyle = '#14161b'; c.beginPath(); for (const [x, y] of [[0.545, 0.33], [0.4, 0.59], [0.49, 0.59], [0.44, 0.78], [0.61, 0.52], [0.52, 0.52]]) c.lineTo(w * x, h * y); c.fill(); aged(c, w, h);
}

/** The power cabinet in which she hides: it rumbles, then both doors fly open, and her place inside is empty from then on. */
export const cabinet = (k: Kit, { root, bones, rest, state }: Puppet, s: Shared): Moves => {
  k.shade(3.2, 2.2); const sign = (to: string, w: number, h: number, x: number, y: number, z: number, dots: number, draw: (c: Pen, w: number, h: number) => void, rough?: number) => { const m = plate(k.d, s, state, w, h, dots, draw, rough); m.position.set(x, y, z); bones[to].add(m); return m; };
  sign('doorR', 0.46, 0.42, 0.448, 1.54, 0.034, 384, warning, 0.3); sign('doorL', 0.66, 0.42, -0.448, 1.54, 0.034, 512, (c, w, h) => { c.fillStyle = NAVY; c.fillRect(0, 0, w, h); c.fillStyle = ENAMEL; c.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.94); write(c, 'STROM FÜR', w / 2, h * 0.26, h * 0.24, w * 0.86, NAVY); write(c, 'GANZ BERLIN', w / 2, h * 0.54, h * 0.28, w * 0.88, RED, 900); write(c, 'Nicht anlehnen', w / 2, h * 0.82, h * 0.15, w * 0.8, NAVY, 600); aged(c, w, h); }, 0.3);
  sign('body', 0.4, 0.27, 0.02, 1.2, -0.29, 384, (c, w, h) => { c.fillStyle = PAPER; c.fillRect(0, 0, w, h); write(c, 'BIN WEG.', w / 2, h * 0.36, h * 0.34, w * 0.86, NAVY, 900); write(c, 'Bitte nicht suchen.', w / 2, h * 0.7, h * 0.2, w * 0.86, NAVY, 600); c.fillStyle = 'rgba(214,190,120,0.75)'; c.fillRect(w * 0.38, 0, w * 0.24, h * 0.13); }, 0.9).rotation.z = -0.07;
  const slit = k.glare('#ff9a3c', 2.6, 0, 1.1, 0.62), inside = k.halo('#ff8a3c', 2.2, 0, 0.8, -0.1), burst = k.glare('#fff0c8', 7, 0, 1.1, 0.7), sparks = k.beads(k.fine ? 26 : 12, egg(0.02, 0.02, 0.05, 0, 0, 0, 6, 4), ['#ffe9b0', '#ffb14a', '#8fe8ff'], 3), n = sparks.mesh.count, [, lamp] = state.uLamps.value; let last = 0, since = -1;
  return ({ time, open, near }) => {
    const dt = Math.min(0.1, Math.max(0, time - last)); if (open <= 0) since = -1; else if (since < 0) since = last ? 0 : 9; else since += dt; last = time;
    // it shakes in fits, the harder the nearer somebody comes
    const fit = since < 0 && near < 16 ? Math.max(0, Math.sin(time * 1.7)) ** 4 * (1 - near / 20) * (uStill.value ? 0.3 : 1) : 0; root.rotation.z = fit * 0.012 * Math.sin(time * 61);
    for (const [name, side] of [['doorL', 1], ['doorR', -1]] as const) { bones[name].rotation.y = side * (since < 0 ? fit * 0.09 * Math.abs(Math.sin(time * 23 + side)) : 2.15 * (1 - Math.exp(-since * 5) * Math.cos(since * 13))); bones[name].position.x = rest[name].x + fit * 0.008 * Math.sin(time * 47 + side); }
    // she glows through the slits; what is left behind is the heat of her socket, and fuses that do not know what to do
    const warm = since < 0 ? 0.3 + fit * 1.1 : 0.42 + 0.08 * Math.sin(time * 7) + 1.4 * Math.exp(-since * 2); light(state.uLamps.value[0], 2.6, 1.05, 0.2, warm); light(state.uFire.value, 1.1, 0.54, 0.2, warm); light(lamp, 0.25, 1.5, 0.7, since < 0 || Math.sin(time * 5.3) * Math.sin(time * 1.9) > -0.35 ? 1 : 0.12);
    slit.power(since < 0 ? 0.05 + fit * 0.45 : 0); inside.power(since < 0 ? 0 : 0.12 + 0.04 * Math.sin(time * 7)); burst.power(since < 0 ? 0 : 1.6 * Math.exp(-since * 4));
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

const FRONTS = ['#3c686d', '#8a5744', '#606b42', '#6a4c62', '#465c7c', '#8a7340'];
/** Seconds the shutter waits after the stamp has come down, so that everybody sees it; how far it goes up, and the height at which it is gone in its box. */
const STAYS = 0.75, LIFT = 1.22, BOX = 2.4;
/** A counter of the office under the open sky. Behind its shutter waits Herr Lampe with a very large stamp, as soon as he has come. */
export const desk = (k: Kit, { bones, rest, state }: Puppet, s: Shared, i: number, seat: { rig: ClerkRig | null }): Moves => {
  k.shade(3.2, 2.2); state.uTint.value.set(...rgb(FRONTS[i % FRONTS.length])); state.uCut.value = BOX;
  const sign = k.screen(1.7, 0.335, 800, (c, w, h, on) => { c.fillStyle = on ? '#031009' : '#100304'; c.fillRect(0, 0, w, h); write(c, tr('SCHALTER {n}', { n: i + 1 }), w * 0.27, h * 0.54, h * 0.74, w * 0.44, on ? '#8dffb4' : '#ff8f7a', 900); write(c, on ? 'GEÖFFNET' : 'GESCHLOSSEN', w * 0.76, h * 0.54, h * 0.54, w * 0.38, on ? '#d8ffe2' : '#ffb3a0', 700); lamps(c, w, h); }, 0, { bright: 1.9 }); sign.mesh.position.set(0, 2.63, 0.335);
  const clerk = k.joint(0, 1.09, -0.12); clerk.scale.setScalar(1.3);
  const shut = plate(k.d, s, state, 1.1, 0.3, 640, (c, w, h) => { c.fillStyle = PAPER; c.fillRect(0, 0, w, h); write(c, ['BIN GLEICH ZURÜCK', 'MITTAGSPAUSE', 'NUR MIT TERMIN', 'SYSTEMUMSTELLUNG', 'BETRIEBSAUSFLUG', 'FALSCHER SCHALTER'][i % 6], w / 2, h * 0.54, h * 0.5, w * 0.9, RED, 900); c.fillStyle = 'rgba(214,190,120,0.75)'; for (const x of [0.03, 0.89]) c.fillRect(w * x, 0, w * 0.08, h * 0.2); }, 0.9); shut.position.set(0, 0.63, 0.036); shut.rotation.z = i % 2 ? 0.05 : -0.04; bones.shutter.add(shut);
  // the time that is left runs out along the counter, and a column of light shows from far away who is open; one stands in the ring
  const bar = k.clear(new PlaneGeometry(1.7, 0.08).translate(0.85, 0, 0), '#ffffff', 1), mat = k.clear(new RingGeometry(STAND - 0.12, STAND, 48).rotateX(-Math.PI / 2), '#6dffa4', 0.9), floor = k.glare('#4dff9a', 3.4, 0, 0.05, 1.2), /* one in the other, so that its edge is soft */ column = [0.12, 0.24, 0.36, 0.46].map((r) => k.clear(new CylinderGeometry(r * 0.75, r, 16, 24, 1, true).translate(0, 10.95, -0.2), '#1a7a3c', 0.5, k.group, -1)), /* behind the counter: in it the walls would cut it */ glow = k.glare('#8dffb4', 5.5, 0, 1.8, -0.7), hit = k.halo('#ffd0c0', 0.8, 0.4, 1.14, 0.5);
  bar.position.set(-0.85, 0.945, 0.315); mat.position.set(0, 0.06, 1.2); floor.at.rotation.x = -Math.PI / 2;
  const lamp = (m: typeof bar, r: number, g: number, b: number) => m.material.color.setRGB(r, g, b), [ceiling, strip] = state.uLamps.value;
  let last = 0, up = 0, was = 0, had = -1, t = 9;
  return ({ time, open, left, near, nth, side }) => {
    const dt = Math.min(0.1, Math.max(0, time - last)); last = time; if (nth > had && had >= 0 && was) t = 0; had = nth; t += dt; if (open) was = 1; else if (t > STAYS) was = 0;
    up += ((open || t < STAYS ? 1 : 0) - up) * Math.min(1, dt * (open ? 9 : 14)); bones.shutter.position.y = rest.shutter.y + LIFT * up; shut.visible = up < 0.45; sign.put(open ? 1 : 0);
    const down = hill(t, 0, 0.09, 0.3, 0.7), hot = left < 0.35 ? 1 : 0; if (seat.rig) { const { root } = seat.rig.fig; if (root.parent !== clerk) clerk.add(root); root.visible = up > 0.02; /* he dives under the counter before the shutter meets his hands */ root.position.set(0, -0.65 * (1 - up), -0.08 * (1 - up)); if (root.visible) seat.rig.pose({ down, hurry: hot, sight: { side: Math.max(-0.9, Math.min(0.9, side)), high: -0.25 / Math.max(1, near), talk: 0 } }, dt); }
    bar.visible = mat.visible = open > 0; for (const c of column) c.visible = open > 0; floor.power(open ? 0.3 : 0); bar.scale.x = Math.max(0.001, left); if (hot) lamp(bar, 2.2, 0.35, 0.2); else lamp(bar, 0.4, 2, 0.8); const beat = 0.75 + 0.25 * Math.sin(time * (hot && !uStill.value ? 14 : 5)); lamp(mat, 0.4 * beat, 1.5 * beat, 0.7 * beat);
    light(ceiling, 2.5, 2.1, 1.5, 0.03 + up); light(state.uFire.value, 0.62, 0.5, 0.36, 0.02 + up); if (open && !hot) light(strip, 0.35, 2, 0.85, 1); else light(strip, 2.2, 0.25, 0.12, open ? beat : 0.28);
    glow.power(up * 0.3 * Math.min(1, 0.3 + near / 14)); hit.power(t > 0.09 && t < 0.7 ? 0.8 * Math.exp((0.09 - t) * 8) : 0);
  };
};

/** The main switch on the roof, which has kept itself for a hundred and forty years: a lever as long as an arm, from "by hand" down to "by itself". */
export const lever = (k: Kit, { bones, state }: Puppet, s: Shared): Moves => {
  k.shade(2.6, 1.9); const sign = k.screen(0.95, 0.202, 640, (c, w, h, on) => { c.fillStyle = on ? '#031009' : '#100a03'; c.fillRect(0, 0, w, h); write(c, on ? 'BERLIN LÄUFT ALLEIN' : 'HAUPTSCHALTER BERLIN', w / 2, h * 0.54, h * 0.66, w * 0.92, on ? '#8dffb4' : '#ffd98a', 900); lamps(c, w, h); }, 0, { bright: 1.9 }); sign.mesh.position.set(0, 2.02, 0.024);
  for (const [text, y] of [['VON HAND', 1.5], ['SELBSTBETRIEB', 0.62]] as const) { const m = plate(k.d, s, state, 0.248, 0.07, 320, (c, w, h) => { c.fillStyle = ENAMEL; c.fillRect(0, 0, w, h); write(c, text, w / 2, h * 0.55, h * 0.78, w * 0.9, NAVY, 800); aged(c, w, h); }, 0.3); m.position.set(0.395, y, -0.01); k.group.add(m); }
  // the machine beside it has a picture of what the city does: a wave that runs through
  const wave = canvasTexture(k.d, 256, 256, (c, w, h) => { c.strokeStyle = 'rgba(120,255,190,0.16)'; c.lineWidth = 1.5; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo((i * w) / 8, 0); c.lineTo((i * w) / 8, h); c.moveTo(0, (i * h) / 8); c.lineTo(w, (i * h) / 8); c.stroke(); } for (const [wide, ink] of [[14, 'rgba(90,255,170,0.25)'], [5, '#b8ffdc']] as const) { c.lineWidth = wide; c.strokeStyle = ink; c.beginPath(); for (let x = -4; x <= w + 4; x += 4) c.lineTo(x, h / 2 - Math.sin((x / w) * TAU * 2) * h * 0.24); c.stroke(); } }, true);
  const tube = k.d.add(new MeshBasicMaterial({ map: wave, blending: AdditiveBlending, transparent: true, depthWrite: false })), glass = new Mesh(k.d.add(new CircleGeometry(0.076, 32)), tube); glass.position.set(0.887, 1.1255, 0.047); k.group.add(glass);
  const off = k.halo('#ff4a35', 0.6, -0.5, 2.31, 0.14), on = k.halo('#6dffa4', 0.6, 0.5, 2.31, 0.14), arc = k.halo('#bfefff', 3, 0, 1.6, 0.3), round = k.clear(new RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2), '#ffd98a', 2.4), beam = k.clear(new CylinderGeometry(0.05, 0.16, 60, 20, 1, true).translate(0, 31, 0), '#ffd98a', 0.5, k.group, -1); round.position.y = 0.4; let last = 0, since = -1;
  return ({ time, open, near }) => {
    const dt = Math.min(0.5, Math.max(0, time - last)); if (open < 0.9) since = -1; else if (since < 0) since = last ? 0 : 99; else since += dt; last = time;
    // the blades leave the upper contacts and go into the lower ones, and there they still tremble
    bones.arm.rotation.x = -0.12 + 3.17 * open + (since >= 0 ? 0.07 * Math.exp(-since * 9) * Math.sin(since * 40) : 0); sign.put(open > 0.5 ? 1 : 0);
    const blink = 0.5 + 0.5 * Math.sin(time * 3), by = 1 - ramp(near, 2, 9), held = open < 0.5, tired = uStill.value ? 0 : 1; off.power(held ? 0.3 + 0.45 * blink * by : 0); on.power(held ? 0 : 0.7); arc.power(since < 0 ? 0 : 1.5 * Math.exp(-since * 3)); round.visible = since >= 0 && since < 1.4; round.scale.setScalar(Math.max(0.01, since * 14)); beam.visible = since >= 0 && since < 2.4; beam.material.color.setRGB(1, 0.8, 0.45).multiplyScalar(0.22 * Math.exp(-Math.max(0, since) * 1.8));
    light(state.uLamps.value[0], 2.8, 0.25, 0.12, held ? 0.45 + 0.55 * blink : 0.05); light(state.uLamps.value[1], 0.35, 2.1, 0.9, held ? 0.04 : 1); light(state.uFire.value, 1, 0.82, 0.6, 0.42);
    // by hand the needles never come to rest; afterwards they stand where they should
    bones.needleV.rotation.z = held ? -0.15 + tired * (0.3 * Math.sin(time * 2.3) + 0.12 * Math.sin(time * 11)) : -0.56; bones.needleH.rotation.z = held ? 0.35 + tired * (0.2 * Math.sin(time * 1.7 + 1) + 0.1 * Math.sin(time * 13)) : 0.02 * Math.sin(time * 1.3);
    wave.offset.x = -time * (held ? 0.9 + tired * 0.5 * Math.sin(time * 2) : 0.5); tube.color.setScalar(held ? 0.35 + 0.35 * tired * Math.max(0, Math.sin(time * 9) * Math.sin(time * 2.1)) : 1.1);
  };
};
