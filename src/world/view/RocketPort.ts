import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, type Object3D, type Vector3 } from 'three';
import { tr } from '@/i18n';
import { ENDS } from '../rocket/links';
import { condition, next, PAD, PARTS, type Rocket } from '../rocket/plan';
import { APRON, CENTRE, HALL, LAMP, MASTS, PROPS, type Prop, PUMP, STORE } from '../rocket/port';
import { box, part, warm } from './city/LifeShape';
import type { Shared } from './city/shared';
import { block, Kit, type Screen, write } from './EggKit';
import { apronLook, paneLook, piece, type Piece, portLook, type Site, thingLook } from './RocketLook';

/** How much the blue lines on a thing shine; what is not here has none. */
const LINES: Partial<Record<Prop, number>> = { terminal: 1, rack: 1, pump: 0.9, crate: 0.9 };
const MORE: Partial<Record<Prop, 'HALL' | 'TRUCK' | 'DESK' | 'COAT'>> = { pump: 'COAT', dish: 'COAT', hangar: 'HALL', truck: 'TRUCK', terminal: 'DESK' };
/** With so many parts in the rocket the centre has power, a computer and somebody to talk to. */
export const ONLINE = PARTS.findIndex((p) => p.id === 'funk') + 1;
type Draw = (c: CanvasRenderingContext2D, w: number, h: number, state: string) => void;
const CYAN = '#3fdcff', PINK = '#ff4fa8', GOLD = '#ffc14d', GREEN = '#7dff9b';

/** The apron with everything on it: control centre, workshop, fuel store, and the signs that lead there. */
export class RocketPort {
  readonly group = new Group(); ready = false; private gone = false; private readonly kit: Kit; private readonly live = { value: 0 }; private screens: { put: Screen; draw: (r: Rocket) => string }[] = []; private dish: Object3D | null = null; private lamps: { power(k: number): void }[] = []; private told = -1;
  constructor(private readonly s: Shared, private readonly state: Site, private readonly foot: { value: Vector3 }, private readonly skin: NonNullable<Piece['maps']>, private readonly fine: boolean) { this.kit = new Kit(fine); this.group.userData.layer = true; this.group.visible = false; this.group.add(this.kit.group); }

  async build(root: Object3D): Promise<void> {
    const { kit, s, state, foot, group } = this, d = kit.d, all: Mesh[] = [], put = (m: Mesh) => { group.add(m); all.push(m); return m; };
    const { x0, x1, z0, z1, top, steps, rise, tread } = APRON, look = apronLook(d, s, state, foot);
    for (let k = 0; k < steps; k++) { const high = rise + (k === steps - 1 ? 1.6 : 0), wide = (k * tread) * 2; const m = put(new Mesh(d.add(new BoxGeometry(x1 - x0 + wide, high, z1 - z0 + wide)), look)); m.position.set((x0 + x1) / 2, top - k * rise - high / 2, (z0 + z1) / 2); }
    const names = Object.keys(PROPS) as Prop[], [port, ...things] = await Promise.all((['port', ...names] as const).map((m) => piece(d, m))); if (this.gone) return;
    // its two shapes are in whole numbers, and one of them is the glass
    const big = portLook(d, s, state, this.skin, foot, this.live), pane = paneLook(d, s, state, foot); [port, ...(port.also ?? [])].forEach((q) => { const m = put(new Mesh(q.shape, q.shape.attributes.position.count < 100 ? pane : big)); m.scale.setScalar(0.0025); m.position.y = PAD.top; if (m.material === pane) m.renderOrder = 3; });
    names.forEach((name, i) => {
      const q = things[i], at = PROPS[name], paint = thingLook(d, s, state, q.maps!, foot, null, LINES[name] ?? 0, MORE[name], this.live), m = at.length > 1 ? new InstancedMesh(q.shape, paint, at.length) : new Mesh(q.shape, paint);
      if (m instanceof InstancedMesh) { at.forEach(([x, z, turn, y = 0], k) => m.setMatrixAt(k, new Matrix4().makeRotationY(turn).setPosition(x, top + y, z))); m.computeBoundingSphere(); d.add(m); } else { const [x, z, turn, y = 0] = at[0]; m.position.set(x, top + y, z); m.rotation.y = turn; }
      if (name === 'dish') this.dish = m; put(m);
    });
    this.signs(); this.lights();
    for (const m of all) { await warm(s, root, m).catch(() => undefined); group.add(m); }
    if (this.gone) return; for (const m of all) m.visible = true; this.ready = true; group.visible = true;
  }
  private screen(w: number, h: number, x: number, y: number, z: number, turn: number, draw: Draw, state: (r: Rocket) => string, bright = 1.1, dots = 512) {
    const q = this.kit.screen(w, h, dots, (c, a, b, text) => { if (text) draw(c, a, b, String(text)); }, '', { bright }); q.mesh.position.set(x, y, z); q.mesh.rotation.y = turn; this.screens.push({ put: q, draw: state });
  }
  private signs() {
    const { kit } = this, top = APRON.top, W = -Math.PI / 2, C = CENTRE;
    const frame = (c: CanvasRenderingContext2D, w: number, h: number, a = CYAN, b = PINK) => { c.fillStyle = '#04070d'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, a); g.addColorStop(1, b); c.strokeStyle = g; c.lineWidth = h * 0.045; c.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9); };
    const plate = (text: string, w: number, h: number, x: number, y: number, z: number, turn: number, ink = '#eaf8ff') => { this.screen(w, h, x, y, z, turn, (c, a, b) => { frame(c, a, b); write(c, text, a / 2, b * 0.53, b * 0.62, a * 0.9, ink, 900); }, () => 'on', 1.25); const g = kit.joint(x, y, z); g.rotation.y = turn; kit.solid([part(block(w + 0.2, h + 0.2, 0.12, 0, -h / 2 - 0.1, -0.08), [0.06, 0.065, 0.08])], g); };
    plate('KONTROLLZENTRUM', 7.6, 1.05, C.x - 5.1, top + C.high + 0.95, C.z, W); plate('WERKSTATT', 5.6, 0.95, HALL.x - HALL.long + 0.35, top + 6.35, HALL.z, W, GOLD); plate('TANKLAGER', 4.2, 0.75, STORE.x - 2, top + 3.3, STORE.z + 4.35, 0, GREEN);
    // what somebody reads who comes from the south
    const sign: readonly [string, string, string][] = [['KONTROLLZENTRUM', '→', CYAN], ['WERKSTATT', '→', GOLD], ['RAKETE', '←', PINK]];
    this.screen(3.2, 1.9, 33.6, top + 2.55, 35.2, 0, (c, w, h) => { frame(c, w, h); sign.forEach(([t, way, ink], i) => { const y = h * (0.22 + i * 0.285); write(c, t, w * 0.45, y, h * 0.19, w * 0.7, '#eaf8ff', 800); write(c, way, w * 0.89, y, h * 0.24, w * 0.14, ink, 900); }); }, () => 'on', 1.15);
    kit.solid([part(block(3.4, 2.1, 0.12, 33.6, top + 1.5, 35.12), [0.06, 0.065, 0.08]), part(block(0.14, 2.6, 0.14, 32.4, top, 35.1), [0.13, 0.14, 0.16]), part(block(0.14, 2.6, 0.14, 34.8, top, 35.1), [0.13, 0.14, 0.16])]);
    // three screens in the centre: the way, the state of the ship, and the word of the day
    const on = (r: Rocket) => r.built >= ONLINE, dead: Draw = (c, w, h) => { frame(c, w, h, '#3a1420', '#3a1420'); write(c, 'KEIN SIGNAL', w / 2, h * 0.42, h * 0.16, w * 0.8, '#ff4d5e', 900); write(c, 'KEIN STROM, KEIN COMPUTER, KEIN FUNK', w / 2, h * 0.62, h * 0.08, w * 0.85, '#8a5a66', 700); };
    const face = (z: number, w: number, draw: Draw, state: (r: Rocket) => string) => this.screen(w, 2.1, C.x + C.deep - 0.56, top + 2.75, z, W, (c, a, b, t) => (t === 'off' ? dead : draw)(c, a, b, t), (r) => (on(r) ? state(r) : 'off'), 1.05, 768);
    face(C.z, 4.2, (c, w, h, t) => {
      frame(c, w, h); write(c, 'FLUGBAHN', w / 2, h * 0.14, h * 0.1, w * 0.8, CYAN, 900); c.strokeStyle = 'rgba(63,220,255,.18)'; c.lineWidth = 2; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo((w * i) / 12, h * 0.2); c.lineTo((w * i) / 12, h * 0.9); c.stroke(); }
      const a = [w * 0.16, h * 0.74] as const, ends = Object.values(ENDS); c.fillStyle = PINK; c.beginPath(); c.arc(...a, h * 0.07, 0, 7); c.fill(); write(c, 'BERLIN', a[0], h * 0.88, h * 0.075, w * 0.24, '#eaf8ff');
      ends.forEach((name, i) => { const x = w * 0.84, y = h * (0.36 + i * 0.34), been = t.split(',')[1].includes(String(i)); c.strokeStyle = been ? GREEN : GOLD; c.lineWidth = 4; c.setLineDash(been ? [] : [14, 10]); c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(w * 0.48, h * (0.12 + i * 0.25), x, y); c.stroke(); c.setLineDash([]); c.fillStyle = been ? GREEN : GOLD; c.fillRect(x - h * 0.045, y - h * 0.045, h * 0.09, h * 0.09); write(c, name.toUpperCase(), x, y + h * 0.11, h * 0.07, w * 0.28, '#eaf8ff'); });
    }, (r) => `b,${Object.keys(ENDS).map((e, i) => (r.been.includes(e as never) ? i : '')).join('')}`);
    face(C.z - 4.3, 3.4, (c, w, h, t) => {
      frame(c, w, h); const [built, fuel, fit, go] = t.split(','); write(c, 'RAKETE', w / 2, h * 0.14, h * 0.1, w * 0.8, CYAN, 900);
      ([['Montage', Number(built) * (100 / PARTS.length)], ['Treibstoff', Number(fuel)], ['Zustand', Number(fit)]] as const).forEach(([n, k], i) => { const y = h * (0.3 + i * 0.17); c.textAlign = 'left'; c.font = `700 ${h * 0.085}px "Barlow Condensed", Arial, sans-serif`; c.fillStyle = '#eaf8ff'; c.fillText(tr(n), w * 0.08, y, w * 0.32); c.fillStyle = '#13202c'; c.fillRect(w * 0.42, y - h * 0.035, w * 0.5, h * 0.07); c.fillStyle = k >= 100 ? GREEN : GOLD; c.fillRect(w * 0.42, y - h * 0.035, (w * 0.5 * k) / 100, h * 0.07); });
      write(c, go === '1' ? 'STARTFREIGABE ERTEILT' : 'FREIGABE STEHT AUS', w / 2, h * 0.85, h * 0.12, w * 0.86, go === '1' ? GREEN : GOLD, 900);
    }, (r) => `${r.built},${r.fuel},${condition(r)},${['fly', 'suit'].includes(next(r).do) ? 1 : 0}`);
    face(C.z + 4.3, 3.4, (c, w, h, t) => { frame(c, w, h, PINK, CYAN); write(c, 'FLÜGE', w / 2, h * 0.16, h * 0.1, w * 0.8, PINK, 900); write(c, t, w / 2, h * 0.48, h * 0.4, w * 0.7, '#eaf8ff', 900); write(c, 'DAVON PÜNKTLICH: ALLE', w / 2, h * 0.82, h * 0.1, w * 0.86, GREEN, 700); }, (r) => String(r.flights));
  }
  private lights() {
    const { kit } = this, top = APRON.top; for (const [x, z] of MASTS) kit.halo('#ffe6bd', 3.4, x, top + LAMP + 0.1, z).power(0.55);
    kit.halo('#39ff9b', 2.4, PUMP.x + 1.1, top + 1.6, PUMP.z - 0.6).power(0.3); this.lamps = [[CENTRE.x + 3.9, top + CENTRE.high + 5.6, CENTRE.z - 6.6], [STORE.x + 7.3, top + 9.75, STORE.z - 0.7]].map(([x, y, z]) => kit.halo('#ff3322', 2.6, x, y, z));
    // where somebody stands who uses the pump or the test
    for (const [x, z, y] of [[PUMP.x, PUMP.z, 0.02], [34.1, -3.3, 0.19]] as const) kit.solid([part(box(0.9, 0.02, 0.05, x, top + y, z + 0.45), [0.1, 0.8, 1], 1.6), part(box(0.9, 0.02, 0.05, x, top + y, z - 0.45), [0.1, 0.8, 1], 1.6), part(box(0.05, 0.02, 0.9, x - 0.45, top + y, z), [0.1, 0.8, 1], 1.6), part(box(0.05, 0.02, 0.9, x + 0.45, top + y, z), [0.1, 0.8, 1], 1.6)]);
  }
  update(dt: number, r: Rocket, time: number, far: number) {
    if (!this.ready) return; this.group.visible = far < (this.fine ? 420 : 260); if (!this.group.visible) return; this.kit.time.value = time; const on = r.built >= ONLINE ? 1 : 0; this.live.value += (on - this.live.value) * Math.min(1, dt * 1.5);
    if (this.dish && on) this.dish.rotation.y = 0.6 + 0.9 * Math.sin(time * 0.13); this.lamps.forEach((l, i) => l.power(Math.sin(time * 2.6 + i) > 0.2 ? 0.9 : 0.05));
    if (time - this.told > 0.5 || time < this.told) { this.told = time; for (const q of this.screens) q.put.put(q.draw(r)); }
  }
  dispose() { this.gone = true; this.kit.dispose(); this.group.removeFromParent(); }
}
