import { Group, type Material, type Mesh, type Object3D, type PerspectiveCamera, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { Play } from '@/game/animation/Animator';
import { identityTransform } from '@/game/animation/Body';
import { audio } from '@/game/audio/AudioManager';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { createFighter } from '@/game/combat/sim';
import type { FighterState, StateId } from '@/game/combat/types';
import type { FighterView } from '@/game/rendering/FighterView';
import type { CharacterConfig } from '@/game/characters/types';
import type { Ground } from '../core/Ground';
import { configOf } from '../fight/passerby';
import { sign, SIGN } from '../fight/Rivals';
import type { Spot } from '../fight/spot';
import { own } from '../fight/StreetFight';

/** The order is part of the message: new ones only at the end. */
const STATES: readonly StateId[] = ['IDLE', 'WALKING', 'RUNNING', 'JUMPING', 'CROUCHING', 'BLOCKING', 'DODGING', 'ATTACKING', 'HITSTUN', 'BLOCKSTUN', 'GRABBED', 'LAUNCHED', 'KNOCKDOWN', 'GETTING_UP', 'DIZZY', 'VICTORY', 'DEFEAT'];
/** state, sf, mf, x, y, vx, vy, facing, dir, side, crouch, share of the life, stun, heavy, contact, contactAt */
export type Row = number[];
export const ROW = 16;
type Scene = [clip: string, frame: number] | null;
/** How a fight of somebody else stands: where it is, both fighters, their moves and the scenes they play. `foe` comes now and then: a fighter of the game, or a look as JSON. */
export interface Standing { at: number[]; f: [Row, Row]; m: [string, string]; s: [Scene, Scene]; foe?: string; /** the opponent is this player */ who?: number }

const cut = (v: number) => Math.round(v * 1000) / 1000;
export const spotRow = (s: Spot): number[] => [s.x, s.y, s.z, s.yaw, s.tilt].map(cut);
export const rowOf = (f: FighterState): Row => [STATES.indexOf(f.state), f.sf, f.mf, f.x, f.y, f.vx, f.vy, f.facing, f.dir, f.side, f.crouch ? 1 : 0, f.hp / f.maxHp, f.stun, f.heavyHit ? 1 : 0, f.contact, f.contactAt].map((v) => cut(Math.max(-9999, Math.min(9999, v))));
export const sceneOf = (p: Play | null | undefined): Scene => (p ? [p.clip, cut(Math.max(0, Math.min(9999, p.frame)))] : null);

/** The fighter as they are `k` of the way from one message to the next, which are `gap` pictures of a sixtieth apart. A move the figure does not know is left out. */
export function between(to: FighterState, a: Row, b: Row | null, move: string, next: string, k: number, gap: number, knows: (move: string) => boolean): FighterState {
  const mix = (i: number) => (b ? a[i] + (b[i] - a[i]) * k : a[i]), same = !!b && a[0] === b[0] && move === next && b[1] >= a[1] && b[2] >= a[2], on = (i: number) => (same ? mix(i) : a[i] + gap * k), state = STATES[a[0]] ?? 'IDLE', known = move !== '' && knows(move);
  return Object.assign(to, {
    state: state === 'ATTACKING' && !known ? 'IDLE' : state, sf: on(1), mf: on(2), move: known ? move : null, x: mix(3), y: mix(4), vx: a[5], vy: a[6], facing: a[7] < 0 ? -1 : 1, dir: Math.sign(a[8]), side: Math.sign(a[9]), crouch: a[10] === 1,
    hp: Math.max(0, Math.min(1, a[11])) * to.maxHp, stun: a[12], heavyHit: a[13] === 1, contact: a[14], contactAt: a[15],
  } as Partial<FighterState>);
}

/** Who somebody fights against; null for a fighter this version does not have. `foe` comes from the network. */
export const foeOf = (foe: string): CharacterConfig | null => (foe.startsWith('{') ? configOf(foe) : CHARACTER_IDS.includes(foe) ? getCharacter(foe) : null);

/** Milliseconds a fight is shown behind its time, like everybody who walks; and after which one that nobody hears of is over. */
const BEHIND = 250, LOST = 20_000;
const BAR = { wide: 0.72, high: 0.09, over: 0.12 }, HEARD = 30;
const at = new Vector3(), to = new Vector3();

/** A fight of somebody else in the middle of the city. The figures get what the fight on the other machine says of them and move by the same rules; nothing is decided here. */
export class Bout {
  readonly place = new Group();
  readonly spot: Spot;
  live = false;
  private readonly past: (Standing & { t: number })[] = [];
  private readonly states: [FighterState, FighterState] | [] = [];
  private readonly before: (FighterState | null)[] = [null, null];
  private readonly xf = [identityTransform(), identityTransform()];
  private readonly bars: Sprite[] = [];
  private readonly undo: (() => void)[] = [];
  private hero: FighterView | null = null; private foe: FighterView | null = null; private name: Sprite | null = null;

  constructor(private readonly root: Object3D, first: Standing, readonly who: number | undefined, readonly rival: string | null) {
    const [x, y, z, yaw, tilt] = first.at;
    this.spot = { x, y, z, yaw, tilt }; this.place.visible = false; this.stand(); this.hear(first);
  }
  private stand() { const { place, spot } = this; place.position.set(spot.x, spot.y, spot.z); place.rotation.set(0, spot.yaw, spot.tilt); }
  hear(s: Standing) { this.past.push({ ...s, t: performance.now() }); if (this.past.length > 60) this.past.shift(); }
  get over(): boolean { return performance.now() - this.past.at(-1)!.t > LOST; }

  /** The opponent has arrived and waits, unseen, until the graphics chip is ready. */
  enter(foe: FighterView, name = foe.cfg.shortName) {
    this.foe = foe; foe.addTo(this.place); foe.group.traverse(own(this.place)); this.root.add(this.place);
    this.name = sign(name, foe.cfg.accent); this.name.visible = false;
    for (const color of ['#0a0b12', '#ff3355', '#0a0b12', '#ff3355']) { const b = new Sprite(new SpriteMaterial({ color, depthWrite: false, fog: false, transparent: true, opacity: 0.9 })); b.visible = false; b.renderOrder = this.bars.length % 2; this.bars.push(b); }
    this.root.add(this.name, ...this.bars);
  }
  /** Both stand opposite each other: the figure of the player comes over from where it has walked. */
  begin(hero: FighterView) {
    this.hero = hero;
    hero.group.traverse((o) => { const m = (o as Mesh).material as Material | undefined; if (!m) return; const { onBeforeRender } = m, { onAfterRender, matrixWorldAutoUpdate } = o; this.undo.push(() => { m.onBeforeRender = onBeforeRender; Object.assign(o, { onAfterRender, matrixWorldAutoUpdate }); }); });
    hero.group.traverse(own(this.place)); hero.addTo(this.place);
    Object.assign(this.states, [createFighter(hero.def, 0), createFighter(this.foe!.def, 1)]);
    this.live = this.place.visible = true;
  }

  /** `d`: metres to whoever sees it; `tag`: the name of the player. */
  update(dt: number, time: number, d: number, tag: Sprite) {
    const { past, states, hero, foe, place, before, xf } = this, t = performance.now() - BEHIND;
    if (!this.live || !hero || !foe || states.length < 2) return;
    while (past.length > 1 && past[1].t <= t) past.shift();
    const [a, b] = past, gap = b ? b.t - a.t : 100, k = Math.max(0, Math.min(1, (t - a.t) / gap)), views = [hero, foe];
    const now = views.map((v, i) => between({ ...states[i]! }, a.f[i], b?.f[i] ?? null, a.m[i], b?.m[i] ?? '', k, gap * 0.06, (m) => !!v.def.moves[m]));
    // everything is calculated around an origin with the floor at 0, as in the fight itself, and only then put where it is
    place.position.set(0, 0, 0); place.quaternion.identity(); place.matrixWorld.identity();
    for (const i of now[0].move === 'throw' ? [1, 0] : [0, 1]) {
      const v = views[i], o = views[1 - i], cur = now[i], prev = before[i] ?? cur, s = a.s[i], n = b?.s[i];
      if (cur.hp < prev.hp - 1) { v.pulse('#ffffff', 0.7); if (d < HEARD) audio.play(cur.heavyHit ? 'hitHeavy' : 'hitLight', { gain: 0.8 * (1 - d / HEARD) }); }
      v.update({
        prev, cur, alpha: 1, df: dt * 60, dt, time, freeze: 0, target: { x: o.x, eye: o.eye + o.y }, foe: o.body, transform: xf[i],
        scene: s && { clip: s[0], frame: n?.[0] === s[0] && n[1] >= s[1] ? s[1] + (n[1] - s[1]) * k : s[1] + gap * 0.06 * k },
      });
      before[i] = cur;
    }
    this.stand(); place.updateMatrix();
    const near = d < 40, size = Math.max(0.3, Math.min(1, (d + 3) / 30));
    views.forEach((v, i) => {
      const life = now[i].hp / now[i].maxHp, [back, fill] = [this.bars[i * 2], this.bars[i * 2 + 1]], name = i ? this.name! : tag;
      at.set(v.x, v.y + v.height + 0.2, 0).applyMatrix4(place.matrix); name.visible = back.visible = near; fill.visible = near && life > 0.01;
      back.position.copy(at); fill.position.copy(at); back.scale.set(BAR.wide + 0.05, BAR.high + 0.05, 1); fill.scale.set(BAR.wide * Math.max(0.01, life), BAR.high, 1); fill.center.x = 0.5 / Math.max(0.01, life);
      name.position.copy(at); name.position.y += BAR.over; name.scale.set(SIGN * size * (name.userData.wide as number), SIGN * size, 1);
    });
  }

  /** Looks at the fight from the side, as near as walls allow. */
  film(lens: PerspectiveCamera, ground: Ground) {
    const { hero, foe, place } = this; if (!hero || !foe) return;
    const mid = (hero.x + foe.x) / 2, wide = Math.abs(hero.x - foe.x), far = Math.max(4.2, wide * 1.1 + 2.6) * Math.max(1, Math.min(2.4, 1.5 / lens.aspect));
    at.set(mid, 1.05, 0).applyMatrix4(place.matrix); to.set(mid, 1.7, far).applyMatrix4(place.matrix).sub(at); const way = to.length(); to.divideScalar(way);
    lens.position.copy(at).addScaledVector(to, Math.max(1.5, ground.sweep(at.x, at.y, at.z, to.x, to.y, to.z, way, 0.25))); lens.lookAt(at);
  }

  /** Gives back the figure of the player; the opponent goes. */
  end() {
    this.live = false; for (const f of this.undo.splice(0)) f(); this.hero = null;
    this.foe?.dispose(); this.foe = null; this.place.removeFromParent();
    for (const s of [this.name, ...this.bars.splice(0)]) if (s) { s.removeFromParent(); s.material.map?.dispose(); s.material.dispose(); }
    this.name = null;
  }
}
