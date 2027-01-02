import { Color, Group, MathUtils, type Object3D, PlaneGeometry } from 'three';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { ALL, closest, GATE, midAt, type Poster, POSTERS, Promises } from '../guide/posters';
import type { Extra } from '../WorldSession';
import { type Shared, uStill } from './city/shared';
import { Kit } from './EggKit';
import { type Faces, faces, inSight, sayOf, type Sheet, sheetOf, sheetShape } from './PosterLook';
import { type Puppet, puppet, skins } from './TaleLook';
import { type Board, boardOf, HUES, neon } from './VoteLook';

/** Metres from which they are there, beyond which they are gone; from which on the plain projector is enough; where one of them wakes up; and from where a promise can be read. */
const FAR = 250, GONE = 310, PLAIN = 26, WAKES = 34, READS = 30;
/** Seconds: a promise falls apart, the small print stands there alone, and how long it takes until the picture has climbed up. */
const FALLS = 0.45, STANDS = 3.2, CLIMBS = 1.5;
const TITLE = 'Allee der Wahlplakate', COUNT = 'Versprochen: {n} · Gehalten: 0';
const MID = POSTERS.reduce((m, p) => ({ x: m.x + p.x / POSTERS.length, z: m.z + p.z / POSTERS.length }), { x: 0, z: 0 });
/** A projector in the way of a body: its four corners, with the bags in front and the generator behind. */
const ringOf = ({ x, z, turn }: Poster): number[] => { const c = Math.cos(turn), s = Math.sin(turn); return [[-1.8, -0.75], [1.8, -0.75], [1.8, 0.75], [-1.8, 0.75]].flatMap(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); };

/** The avenue of election posters. What one of them promises only changes while nobody looks at it. */
export class PosterShow implements Extra {
  /** it is another promise than before, and somebody saw it for the first time; the small print stands there; everything has been promised */
  onTurn: (() => void) | null = null; onSmall: (() => void) | null = null; onAll: (() => void) | null = null;
  /** kept while it is out of sight: what has been read already */
  private readonly read = new Set<string>(); private readonly all = POSTERS.map((p) => new Promises(p.office.says.length, p.start)); private avenue: Avenue | null = null; private walls: readonly Solid[] = [];
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground) {}
  get promised(): number { return this.read.size; }
  get ready(): boolean { return !!this.avenue?.dressed; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(MID.x - x, MID.z - z) < 90 ? this.walls : []; }
  /** The poster that somebody at this place can ask about its promise, or -1. */
  nearest(x: number, z: number): number { return this.avenue?.dressed ? closest(x, z) : -1; }
  /** False while it still has the last question to deal with. */
  ask(i: number): boolean { const s = this.avenue?.stands[i]; if (!s || s.asked) return false; s.asked = { time: 0, step: 0 }; return true; }
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(MID.x - x, MID.z - z); if (this.avenue && away > GONE) this.dispose();
    if (!this.avenue) {
      if (away > FAR || this.ground.deep) return; const at = [...POSTERS.map((p) => this.ground.top(p.x, p.z)), this.ground.top(GATE.x, midAt(GATE.x))]; if (!at.every((y) => y !== null)) return;
      this.avenue = new Avenue(this.world, this.shared, this.ground, at, this.all); this.walls = POSTERS.map((p, i) => ({ ring: ringOf(p), base: at[i] - 0.5, top: at[i] + 0.78, thin: true }));
    }
    const { avenue } = this; avenue.update(dt, x, z, this.read.size); if (avenue.small) this.onSmall?.();
    for (const [i, s] of avenue.stands.entries()) {
      if (!s.fresh) continue; s.fresh = false; const p = this.all[i], key = `${i}:${p.at}`; if (s.turned) { s.turned = false; this.onTurn?.(); }
      if (p.at >= 0 && !this.read.has(key)) { this.read.add(key); if (this.read.size === ALL) this.onAll?.(); }
    }
  }
  dispose(): void { this.avenue?.dispose(); this.avenue = null; this.walls = []; }
}

interface Stand { sheet: Sheet | null; thing: Puppet | null; root: Group; /** it was in the last picture, close enough to be read */ shown: boolean; /** seconds that what it promises now has been read */ seen: number; fresh: boolean; turned: boolean; asked: { time: number; step: number } | null }
class Avenue {
  readonly stands: Stand[]; dressed = false; /** in this moment the small print is all that is left */ small = false;
  private readonly kit: Kit; private readonly board: Board; private gone = false; private time = 0;
  constructor(world: Object3D, private readonly shared: Shared, ground: Ground, at: readonly (number | null)[], private readonly all: readonly Promises[]) {
    const kit = (this.kit = new Kit(shared.q.id !== 'LOW')), { d, group, time } = kit; world.add(group);
    this.stands = POSTERS.map((p, i) => {
      const root = new Group(); root.position.set(p.x, at[i]!, p.z); root.rotation.y = p.turn; group.add(root);
      // its light on the grass
      const pool = kit.glare(`#${new Color(...HUES[p.office.hue]).multiplyScalar(1 / 3).getHexString()}`, 1, 0, 0, 0), lawn = d.add(new PlaneGeometry(9, 9, 12, 12).rotateX(-Math.PI / 2)), v = lawn.attributes.position, c = Math.cos(p.turn), s = Math.sin(p.turn);
      for (let k = 0; k < v.count; k++) { const a = v.getX(k), b = v.getZ(k) + 1.1; v.setXYZ(k, a, (ground.top(p.x + a * c + b * s, p.z - a * s + b * c) ?? at[i]!) - at[i]! + 0.07, b); } pool.at.geometry = lawn; pool.power(0.33); root.add(pool.at);
      return { sheet: null, thing: null, root, shown: false, seen: 0, fresh: false, turned: false, asked: null };
    });
    const board = (this.board = boardOf(d, time, 6.6, 1.35, 1024, (c, w, h, state) => { const [head, line] = state.split('|'); neon(c, head, w / 2, h * 0.34, h * 0.5, w * 0.94, '#ffd98a', 900); neon(c, line, w / 2, h * 0.79, h * 0.27, w * 0.9, '#5fe0ff', 700); }, 220));
    board.mesh.position.set(GATE.x, at[POSTERS.length]! + GATE.high, midAt(GATE.x)); board.mesh.rotation.y = Math.PI / 2; board.mesh.visible = true; board.power.value = 0.9; group.add(board.mesh); void this.dress();
  }
  private async dress(): Promise<void> {
    const { kit: { d, time }, shared } = this, gone = () => this.gone;
    try {
      const [art, worn]: [Faces | null, Awaited<ReturnType<typeof skins>>] = await Promise.all([faces(d, shared, gone), skins(d, shared, gone, 'projector')]); if (!art || !worn || this.gone) return; const shape = sheetShape(d);
      const things = await Promise.all(POSTERS.map(() => puppet(d, shared, gone, 'projector', worn, 2.4))); if (this.gone) return;
      for (const [i, s] of this.stands.entries()) {
        const { office, x, z } = POSTERS[i], [r, g, b] = HUES[office.hue], thing = things[i]; if (!thing) return; const { state } = thing;
        state.uThick.value = -1e4; state.uMid.value.set(x, s.root.position.y + 0.6, z); state.uStage.value = 0.12; state.uFire.value.set(r, g, b).multiplyScalar(0.28); state.uLamps.value[0].set(r, g, b).multiplyScalar(1.1); state.uLamps.value[1].set(1.9, 1.8, 1.6);
        const sheet = sheetOf(d, shared, time, art, office, shape); sheet.mesh.onBeforeRender = (_r, _s, lens) => { s.shown ||= inSight(sheet.mesh, lens, READS); };
        sheet.put({ name: office.name, says: sayOf(office, this.all[i].at), small: false }); s.root.add(thing.root, sheet.mesh); Object.assign(s, { sheet, thing });
      }
      this.dressed = true;
    } catch (e) { console.warn('posters', e); }
  }
  update(dt: number, x: number, z: number, n: number): void {
    this.time += dt; this.kit.time.value = this.time; this.small = false; this.board.put(`${tr(TITLE).toUpperCase()}|${tr(COUNT, { n }).toUpperCase()}`); if (!this.dressed) return; const still = uStill.value > 0;
    for (const [i, s] of this.stands.entries()) {
      const { office, x: a, z: b } = POSTERS[i], sheet = s.sheet!, p = this.all[i], away = Math.hypot(a - x, b - z); s.thing!.far(away > PLAIN); const { wake, show } = sheet;
      wake.value = MathUtils.clamp(wake.value + (away < WAKES ? dt : -dt) / (still ? 1e-3 : CLIMBS), 0, 1); const words = (small = false) => sheet.put({ name: office.name, says: sayOf(office, p.at), small });
      const looked = s.shown && wake.value > 0.6, now = s.asked; s.shown = false;
      if (!now) { if (p.update(dt, looked)) { s.seen = 0; s.turned = true; } else if (looked) { const was = s.seen; s.seen += dt; if (was < 0.5 && s.seen >= 0.5) s.fresh = true; } words(); continue; }
      // somebody asks: the promise falls apart, the small print stands there, and after that there is another promise
      now.time += dt; const half = still ? 0.01 : FALLS, t = now.time;
      if (now.step === 0) { show.value = Math.max(0, 1 - t / half); if (t >= half) { now.step = 1; now.time = 0; words(true); this.small = true; } }
      else if (now.step === 1) { show.value = Math.min(1, t / half); if (t >= STANDS) { now.step = 2; now.time = 0; } words(true); }
      else if (now.step === 2) { show.value = Math.max(0, 1 - t / half); if (t >= half) { p.next(); s.seen = 0; now.step = 3; now.time = 0; words(); } else words(true); }
      else { show.value = Math.min(1, t / half); if (t >= half) s.asked = null; words(); }
    }
  }
  dispose(): void { this.gone = true; this.kit.dispose(); }
}
