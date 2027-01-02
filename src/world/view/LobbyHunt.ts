import { Group, MathUtils, type Object3D, Vector3 } from 'three';
import { audio } from '@/game/audio/AudioManager';
import type { SfxId } from '@/game/audio/sfx';
import { Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { AGAIN, type Bag, Hunt, LOBBY, PUFFS, type Runner } from '../guide/lobby';
import type { Extra } from '../WorldSession';
import { SPARED } from './city/CodeTrail';
import type { Shared } from './city/shared';
import { Kit, type Swarm } from './EggKit';
import { type Lens, speech } from './Speech';
import { puppet, skins } from './TaleLook';
import { BagRig } from './TalePose';

/** Metres up to which one is there at all, from which on the plain one is enough (much earlier on a weak machine), up to which it is heard, and around the district from which on they are fetched. */
const SEEN = 170, PLAIN = 26, WEAK = 9, HEARD = 36, FETCH = 120;
/** How wide the trail of light leaves the nearest one out. */
const WIDE = 0.55;
/** Sheets in the air and on the ground, seconds between two that it loses while it runs, how long each is there, and how many come out when it is caught. */
const SHEETS = { fine: 48, plain: 20 }, LOSES = 0.16, LIES = 7, BURST = 14;
const mid = new Vector3(), away = new Vector3(), { clamp, damp } = MathUtils, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Actor { run: Runner; kit: Kit; halo: ReturnType<Kit['halo']>; rig: BagRig | null; way: number; /** where it is drawn: kerbs are not jumped up */ y: number; step: number; /** seconds since it was caught */ caught: number; loses: number; far: number }
interface Sheet { t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; floor: number; turn: number }
export interface LobbyHost extends Lens {
  me(): { x: number; y: number; z: number; foot: boolean };
  /** something lies over the world: a card, a film, a fight */
  held(): boolean;
  /** one is caught; how many that are now */
  caught(bag: Bag, n: number, all: number): void;
  /** the break is over, and all of them run again */
  again(): void;
}

/** The lobby hunt as it is seen in the city: seven briefcases on legs, what they call out, and the sheets that they lose. Only this player sees any of it. */
export class LobbyHunt implements Extra {
  readonly group = new Group(); readonly hunt: Hunt; /** a film or a duel has the picture, or the admin looks at another stage */ off = false;
  private readonly d = new Disposer(); private readonly all: Actor[]; private readonly talk: Kit; private readonly words: ReturnType<typeof speech>; private readonly speaker = { says: 0, since: 0, size: 1, who: 0 }; private readonly sheets: Sheet[] = []; private readonly swarm: Swarm; private asked = false; private gone = false; private due = false; private time = 0;
  constructor(world: Object3D, private readonly shared: Shared, private readonly ground: Ground, done: readonly string[], private readonly host: LobbyHost) {
    const fine = shared.q.id !== 'LOW'; this.hunt = new Hunt(ground, done); this.group.userData.layer = true; this.group.visible = false; world.add(this.group);
    this.all = this.hunt.runners.map((run) => { const kit = new Kit(fine); kit.shade(1.1, 0.8); kit.group.visible = false; this.group.add(kit.group); const halo = kit.halo('#ffb04a', 2.4, 0, 0.75, 0);
      // it shines from behind it, or it would cut through the leather
      halo.at.onBeforeRender = (_, __, lens) => { mid.setFromMatrixPosition(kit.group.matrixWorld).y += 0.75; halo.at.matrixWorld.setPosition(mid.addScaledVector(away.copy(mid).sub(lens.position).normalize(), 0.6)); };
      return { run, kit, halo, rig: null, way: 0, y: NaN, step: 0, caught: run.mood === 'caught' ? 99 : 0, loses: 0, far: Infinity }; });
    this.talk = new Kit(fine); this.group.add(this.talk.group); this.words = speech(this.talk, () => this.speaker, host);
    this.swarm = this.talk.swarm(fine ? SHEETS.fine : SHEETS.plain, 0.21, 0.297, (c, w, h) => { c.fillStyle = '#efe9da'; c.fillRect(0, 0, w, h); c.fillStyle = '#23252b'; c.fillRect(w * 0.12, h * 0.1, w * 0.5, h * 0.035); for (let i = 0; i < 9; i++) c.fillRect(w * 0.12, h * (0.22 + i * 0.07), w * (i % 4 === 3 ? 0.42 : 0.76), h * (i % 3 === 1 ? 0.045 : 0.012)); c.fillStyle = '#b3202c'; c.fillRect(w * 0.62, h * 0.86, w * 0.24, h * 0.05); }, 0.34);
    this.swarm.mesh.visible = false; this.sheets = Array.from({ length: this.swarm.mesh.count }, () => ({ t: LIES, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, floor: 0, turn: 0 }));
  }
  /** The city is not whole before they are here. */
  get waits(): boolean { return this.due; }
  private fetch(): void {
    if (this.asked) return; this.asked = this.due = true; const gone = () => this.gone;
    void skins(this.d, this.shared, gone, 'briefcase').then(async (worn) => { if (worn) for (const a of this.all) { const fig = await puppet(this.d, this.shared, gone, 'briefcase', worn, 1.3); if (!fig) return; a.rig = new BagRig(fig, a.run.bag.hue); this.group.add(fig.root); } }).catch((e: unknown) => { console.warn('lobby', e); setTimeout(() => { this.asked = false; }, 5000); }).finally(() => { this.due = false; });
  }
  private say(i: number, text: string, seconds: number): void { this.words.put(tr(text)); Object.assign(this.speaker, { who: i, says: seconds, since: seconds }); }
  private ring(id: SfxId, a: Actor, rate: number, gain: number): void { const k = Math.max(0, 1 - a.far / HEARD) ** 1.4 * gain; if (k > 0.02) audio.play(id, { rate, gain: k }); }
  private toss(a: Actor, n: number, up: number): void { for (let i = 0; i < n; i++) { const s = this.sheets.reduce((b, e) => (e.t > b.t ? e : b)), { x, z, yaw } = a.run, r = Math.random; Object.assign(s, { t: 0, x: x - Math.sin(yaw) * 0.1 + (r() - 0.5) * 0.3, y: a.y + 0.85, z: z - Math.cos(yaw) * 0.1 + (r() - 0.5) * 0.3, vx: (r() - 0.5) * 2 * up, vy: (1.2 + r()) * up, vz: (r() - 0.5) * 2 * up, floor: a.y, turn: r() * 6.28 }); } }

  update(dt: number, x: number, z: number): void {
    const near = Math.hypot(x - LOBBY.x, z - LOBBY.z) < LOBBY.r + FETCH; this.group.visible = near && !this.off; if (near) this.fetch(); if (!this.group.visible) { SPARED.bag.w = -1; return; }
    this.time += dt; const me = this.host.me(), held = this.host.held(), { hunt } = this; hunt.update(dt, held ? null : me); if (hunt.again) { this.host.again(); for (const a of this.all) a.caught = 0; }
    let next: Actor | null = null;
    for (const [i, a] of this.all.entries()) {
      const { run: r, kit, rig } = a, d = (a.far = Math.hypot(r.x - me.x, r.z - me.z)), seen = r.there && d < SEEN; kit.group.visible = seen; if (rig) rig.fig.root.visible = seen;
      if (r.cried) { this.say(i, r.bag.cry, 3.2); this.ring('ooh', a, 1.7, 0.7); this.ring('whoosh', a, 1.5, 0.5); this.toss(a, 3, 1); }
      if (r.puffed) this.say(i, PUFFS[i % PUFFS.length], 2.2);
      if (r.got) { a.caught = 1e-3; if (this.speaker.who === i) this.speaker.says = 0; this.toss(a, BURST, 2.2); audio.play('land', { rate: 1.3 }); audio.play('buff', { rate: 1.25, gain: 0.7 }); this.host.caught(r.bag, hunt.runners.length - hunt.left, hunt.runners.length); }
      if (a.caught && r.mood === 'caught') a.caught += dt; if (hunt.again && d < 40) this.say(i, AGAIN, 2.4);
      if (r.mood === 'flees' && (a.loses -= dt) < 0) { a.loses = LOSES * (1 + Math.random()); this.toss(a, 1, 1); }
      if (!seen) { a.y = NaN; continue; } a.way += r.speed * dt; a.y = Number.isNaN(a.y) ? r.y : damp(a.y, r.y, 14, dt); kit.group.position.set(r.x, a.y, r.z); kit.group.rotation.y = r.yaw; if (!next || d < next.far) next = a; if (!rig) continue;
      const { root } = rig.fig, side = wrap(Math.atan2(me.x - r.x, me.z - r.z) - r.yaw), sees = d < 22 && Math.abs(side) < 2.2, talks = this.speaker.who === i && this.speaker.says > 0, { state } = rig.fig;
      root.position.set(r.x, a.y, r.z); root.rotation.y = r.yaw; rig.fig.far(d > (this.shared.q.id === 'LOW' ? WEAK : PLAIN)); state.uThick.value = 0.2; /* or nobody would find it from behind in a city without light */ state.uStage.value = r.mood === 'caught' ? 0 : 0.45; state.uMid.value.set(r.x, a.y + 0.6, r.z);
      rig.pose({ way: a.way, yaw: r.yaw, run: MathUtils.smoothstep(r.speed, 2.4, 5), worn: r.mood === 'worn' ? 1 : 0, caught: r.mood === 'caught' ? a.caught : 0 }, { side: sees ? clamp(side, -1.2, 1.2) : 0.5 * Math.sin(this.time * 0.6 + i), high: sees ? clamp(Math.atan2(me.y + 1.5 - a.y - 0.85, Math.max(0.8, d)), -0.3, 0.7) : 0, talk: talks ? 0.3 + 0.7 * Math.abs(Math.sin(this.time * 9.1) * Math.sin(this.time * 5.7 + 1)) : 0 }, dt);
      a.halo.power(rig.power * (0.1 + 0.4 * MathUtils.smoothstep(d, 4, 30))); const step = Math.floor(rig.walk.phase * 2); if (step !== a.step) { a.step = step; if (rig.walk.much > 0.5) this.ring('tick', a, 0.7 + Math.random() * 0.25, 0.3); }
    }
    if (next) SPARED.bag.set(next.run.x, next.y, next.run.z, WIDE); else SPARED.bag.w = -1; this.speaks(dt, held); this.flutter(dt);
  }
  /** What one of them calls out stays over it. */
  private speaks(dt: number, held: boolean): void {
    const { speaker: s, talk: { group }, words: { mesh } } = this, a = this.all[s.who]; s.says -= dt; mesh.visible = s.says > 0 && a.far < 45 && !held; if (!mesh.visible) return;
    s.size = Math.min(1, s.says / 0.2) * clamp(0.55 + a.far * 0.12, 0.8, 3); mesh.position.set(a.run.x - group.position.x, a.y + 1.25 + 0.46 * s.size, a.run.z - group.position.z);
  }
  /** Sheets sail down from side to side, lie there for a moment, and are gone. */
  private flutter(dt: number): void {
    const { swarm, talk: { group } } = this; let any = false;
    for (const [i, s] of this.sheets.entries()) {
      if (s.t >= LIES) { if (s.turn >= 0) { s.turn = -1; any = true; swarm.set(i, 0, -99, 0, 0, 0, 0, 0); } continue; } any = true; s.t += dt; const lies = s.y <= s.floor + 0.03; if (!lies) { s.vx = damp(s.vx, 0.5 * Math.sin(s.t * 3.1 + s.turn), 2.2, dt); s.vz = damp(s.vz, 0.5 * Math.cos(s.t * 2.7 + s.turn), 2.2, dt); s.vy = damp(s.vy, -0.75, 2.6, dt); s.x += s.vx * dt; s.z += s.vz * dt; s.y = Math.max(s.floor + 0.025, s.y + s.vy * dt); s.floor = Math.min(s.y, this.ground.height(s.x, s.z) ?? s.floor); }
      swarm.set(i, s.x - group.position.x, s.y - group.position.y, s.z - group.position.z, -Math.PI / 2 + (lies ? 0 : 0.9 * Math.sin(s.t * 4.3 + s.turn)), lies ? 0 : 0.7 * Math.sin(s.t * 3.7 + s.turn * 2), s.turn + (lies ? 0 : s.t * 0.8), Math.min(1, (LIES - s.t) / 0.5));
    }
    swarm.mesh.visible = any; if (any) swarm.done();
  }
  /** One that sits there is not walked through. */
  solids(x: number, z: number): readonly Solid[] {
    return this.group.visible ? this.all.filter((a) => a.caught > 0.5 && a.run.mood === 'caught' && Math.hypot(a.run.x - x, a.run.z - z) < 9).map(({ run: r }) => ({ ring: Array.from({ length: 6 }, (_, i) => [r.x + Math.cos((i * Math.PI) / 3) * 0.3, r.z + Math.sin((i * Math.PI) / 3) * 0.3]).flat(), base: r.y - 0.2, top: r.y + 0.8, thin: true })) : [];
  }
  dispose(): void { this.gone = true; SPARED.bag.w = -1; for (const a of this.all) a.kit.dispose(); this.talk.dispose(); this.d.dispose(); this.group.removeFromParent(); }
}
