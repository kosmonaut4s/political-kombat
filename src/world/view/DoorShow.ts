import { Group, MathUtils, type Object3D } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { type Mover, STEP_SECONDS } from '../core/mover';
import { DOOR, Passage, type Post, pushed, SPEED, toLocal, toWorld, WALKERS, walkerAt, wingAt } from '../guide/door';
import { CAST, type Clip, MOVES } from '../people/cast';
import type { RoofGuest } from '../people/roofGuests';
import type { Extra } from '../WorldSession';
import { type Shared, uStill } from './city/shared';
import { bandOf, carpetOf, type Label, labelOf, stand } from './DoorLook';
import { Kit } from './EggKit';
import { type Puppet, puppet } from './TaleLook';
import type { Board } from './VoteLook';

/** Metres from which it stands there, beyond which it is gone; from which on the plain one is enough, and up to which a title can be read. */
const FAR = 260, GONE = 320, PLAIN = 42, READS = 46;
/** Metres a second and radians a second with which a wing moves whoever is in its way, and seconds the own title stays over the own head. */
const SHOVE = 5, TURNS = 2.6, SHOWN = 12;
/** Metres they keep from the player, and up to which their title makes room for that of the player. */
const SPACE = 0.85, ROOM = 2.6;
/** The groove for its writing: its middle and how high and how far out it is. */
const BAND = { y: 5.94, high: 0.98, r: 3.93 } as const;
const MINT = [0.24, 1.5, 1.36] as const, WARM = [2.3, 1.42, 0.52] as const;
/** What they do who have come out, and the kinds of CAST that walk through it on each level. */
const DOES: readonly Clip[] = ['talk', 'phone', 'text', 'laugh', 'photo', 'phone'], WHO = [3, 8, 14, 19, 6, 11] as const, KINDS = { LOW: 4, MEDIUM: 12, HIGH: 22, ULTRA: 22 } as const;

const arc = (r: number, from: number, to: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return toWorld(r * Math.sin(a), r * Math.cos(a)); }).flat();
const disc = (r: number): number[] => arc(r, 0, Math.PI * 2, 28).slice(0, -2);
/** Its step, its roof, and the glass and the posts on both sides. Nobody's camera is stopped by glass. */
const solidsOf = (y: number): Solid[] => [
  { ring: disc(DOOR.out), base: y - 0.6, top: y + DOOR.step }, { ring: disc(4.1), base: y + DOOR.high, top: y + DOOR.roof }, { ring: disc(1.7), base: y + DOOR.roof, top: y + 8.5 },
  ...[1, -1].flatMap((s) => [0, 1, 2, 3].map((i): Solid => { const long = (Math.PI - 2 * DOOR.half) / 4, a = s * (DOOR.half + long * i), b = s * (DOOR.half + long * (i + 1)); return { ring: [...arc(3.46, a, b, 3), ...arc(3.66, b, a, 3)], base: y, top: y + DOOR.high, thin: true }; })),
  ...[1, -1].flatMap((s) => [DOOR.half, Math.PI - DOOR.half].map((a): Solid => { const [x, z] = [3.66 * Math.sin(a * s), 3.66 * Math.cos(a)]; return { ring: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => toWorld(x + 0.24 * Math.sin((k * Math.PI) / 4), z + 0.24 * Math.cos((k * Math.PI) / 4))), base: y, top: y + DOOR.high, thin: true }; })),
];
/** All of it as one piece, for the crowd and for everything one rides. */
const blockOf = (y: number): Solid[] => [{ ring: disc(4.05), base: y - 0.6, top: y + 9.2 }];

/** The revolving door between government and advice. */
export class DoorShow implements Extra {
  /** the people who walk through it for ever, or nobody any more */ onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  /** the player has gone in, has come out as somebody else, has turned back, or has missed the way out and goes round once more */ onGo: ((what: 'in' | 'new' | 'same' | 'round', post: Post) => void) | null = null;
  /** one more second of waiting is over */ onTick: (() => void) | null = null;
  private stage: Stage | null = null; private y = 0; private walls: readonly Solid[] = []; private block: readonly Solid[] | null = null; private readonly way: Passage; private shown = 0; private second = -1;
  /** `who`: the player, as long as they are on their own feet; `time`: that of the city in seconds */
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly who: () => Mover | null, private readonly time: () => number) { this.way = new Passage(Math.floor(Math.random() * 10)); }
  get stands(): readonly Solid[] | null { return this.block; }
  get ready(): boolean { return !!this.stage?.dressed; }
  get inside(): boolean { return this.way.from !== null; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(DOOR.x - x, DOOR.z - z) > 40 ? [] : this.who() ? this.walls : this.block ?? []; }
  /** One step of the player: the wings take along whoever is between them. */
  carry(m: Mover, time: number): void {
    if (!this.stage?.dressed || Math.abs(m.x - DOOR.x) > 4 || Math.abs(m.z - DOOR.z) > 4 || m.y > this.y + 3) return;
    const [u, v] = toLocal(m.x, m.z), to = pushed(u, v, wingAt(time)); if (!to) return;
    const far = Math.hypot(to[0] - u, to[1] - v), k = Math.min(1, (SHOVE * STEP_SECONDS) / far), [x, z] = toWorld(u + (to[0] - u) * k, v + (to[1] - v) * k), vx = (x - m.x) / STEP_SECONDS, vz = (z - m.z) / STEP_SECONDS, pace = SPEED * Math.hypot(u, v);
    m.x = x; m.z = z; if (Math.hypot(m.vx, m.vz) > 0.9 * pace) return;
    // whoever only stands there walks along in front of the glass
    const l = Math.hypot(vx, vz) || 1, turn = MathUtils.euclideanModulo(Math.atan2(vx, vz) - m.heading + Math.PI, Math.PI * 2) - Math.PI; m.vx = (vx / l) * pace; m.vz = (vz / l) * pace; m.heading += MathUtils.clamp(turn, -TURNS * STEP_SECONDS, TURNS * STEP_SECONDS);
  }
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(DOOR.x - x, DOOR.z - z); if (this.stage && away > GONE) this.drop(); if (away > (this.stage ? GONE : FAR)) return;
    if (!this.stage) {
      // the square is not level: the door stands on the highest place below it, or the pavement would show through its floor
      const tops = [[0, 12], [0, -12], [9, 0], [-9, 0], [0, 0], ...[2, DOOR.out].flatMap((r) => Array.from({ length: 12 }, (_, k) => [r * Math.sin((k * Math.PI) / 6), r * Math.cos((k * Math.PI) / 6)]))].map(([u, v]) => this.ground.top(...toWorld(u, v))); if (this.ground.deep || tops.includes(null)) return; const y = Math.max(...(tops.slice(4) as number[]));
      this.y = y; this.stage = new Stage(this.world, this.shared, y, (u, v) => this.ground.top(...toWorld(u, v)) ?? y); this.onCrowd?.(this.stage.guests);
    }
    // it is in nobody's way before it can be seen
    if (this.stage.dressed && !this.block) { this.walls = solidsOf(this.y); this.block = blockOf(this.y); }
    const m = this.stage.dressed ? this.who() : null, { way } = this; this.shown = Math.max(0, this.shown - dt);
    if (m && m.y < this.y + 3) {
      const [u, v] = toLocal(m.x, m.z), what = way.update(u, v); if (what) { this.shown = what === 'new' ? SHOWN : 0; this.second = -1; this.onGo?.(what, way.post!); }
      if (way.from !== null) { const left = Math.ceil(way.left(u, v)); if (left !== this.second) { if (this.second > left) this.onTick?.(); else if (this.second >= 0 && left > this.second + 6) this.onGo?.('round', way.post!); this.second = left; } }
    } else way.from = null;
    this.stage.update(dt, away, this.time(), m && { ...m, post: this.shown > 0 ? way.post : null, left: way.from !== null ? this.second : null });
  }
  private drop(): void { this.stage?.dispose(); this.stage = null; this.walls = []; this.block = null; this.way.from = null; this.onCrowd?.([]); }
  dispose(): void { this.drop(); }
}

class Stage {
  readonly guests: readonly RoofGuest[]; dressed = false;
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group(); private door: Puppet | null = null; private readonly band: Board; private readonly carpet: ReturnType<typeof carpetOf>; private readonly lamps; private readonly labels: readonly Label[]; private readonly own: Label;
  private readonly light: readonly [number, number, number][]; /** how far each of them has stepped aside */ private readonly aside = Array.from({ length: WALKERS }, () => [0, 0]); private time = 0; private gone = false;

  constructor(world: Object3D, shared: Shared, private readonly y: number, private readonly floor: (u: number, v: number) => number) {
    const { d, root, place } = this, low = shared.q.id === 'LOW', kit = (this.kit = new Kit(!low)); place.position.set(DOOR.x, y, DOOR.z); place.rotation.y = DOOR.turn; place.updateMatrix(); root.userData.layer = true; place.add(kit.group); root.add(place); world.add(root); root.visible = false;
    this.band = bandOf(d, kit.time, low || shared.q.id === 'MEDIUM', BAND.r, BAND.high); this.band.mesh.position.y = BAND.y; this.band.mesh.visible = true; this.carpet = carpetOf(d, kit.time, (u, v) => floor(u, v) - y); place.add(this.band.mesh, this.carpet.mesh);
    this.lamps = [kit.halo('#6ff5e4', 5.4, 0, 7.5, 0), kit.halo('#ffc978', 3.4, 0, 4.9, 2.6), kit.halo('#ffc978', 3.4, 0, 4.9, -2.6)];
    this.light = Array.from({ length: WALKERS }, () => [1, 1, 1]); this.labels = this.light.map(() => labelOf(d)); this.own = labelOf(d); root.add(...this.labels.map((l) => l.sprite), this.own.sprite);
    this.guests = this.light.map((shine, i) => ({ shine, avatar: WHO[i] % KINDS[shared.q.id], own: (0.13 + i * 0.29) % 1, x: DOOR.x, y, z: DOOR.z, px: DOOR.x, pz: DOOR.z, heading: NaN, clips: ['walk'], off: 0, clip: 'walk', at: i * 0.37, from: 'walk', fromAt: 0, mix: 0, umbrella: false, there: 0, tilt: 0, speed: 0, guest: -1, guise: -1 }));
    void puppet(d, shared, () => this.gone, 'revolving', undefined, 12).then((p) => { if (!p) return; const { state } = p; /* nobody runs into it: it never dissolves */ state.uMid.value.set(0, -1e4, 0); state.uStage.value = 0.12; this.door = p; place.add(p.root); root.visible = this.dressed = true; }).catch((e: unknown) => console.warn('revolving', e));
  }

  /** `me`: the player on their feet, the title they have just been given, and the seconds they still have to wait in there */
  update(dt: number, away: number, clock: number, me: (Mover & { post: Post | null; left: number | null }) | null): void {
    const { kit, door, band, carpet, lamps, guests, labels, own, light, y } = this; this.time += dt; kit.time.value = this.time; if (!door) return; const { time } = this, still = 1 - uStill.value, breath = 1 + 0.07 * still * Math.sin(time * 1.9);
    door.far(away > PLAIN); door.bones.wheel.rotation.y = wingAt(clock); door.bones.mark.rotation.y = still ? time * 0.5 : 0.7;
    const { uLamps, uFire } = door.state; uLamps.value[0].set(...MINT).multiplyScalar(0.72 * breath); uLamps.value[1].set(...WARM).multiplyScalar(0.78 + 0.1 * still * Math.sin(time * 5.1)); uFire.value.set(1, 0.74, 0.46).multiplyScalar(0.62 * breath);
    lamps[0].power(0.34 * breath); lamps[1].power(0.2); lamps[2].power(0.2);
    band.power.value = 0.86 * breath; const turn = Math.floor(clock / 7) % 2; band.put(turn ? tr('SEITENWECHSEL DIESE STUNDE: {n}', { n: Math.floor((Math.floor(clock / 7) * 7 * WALKERS) / 24) }) : tr('KARENZZEIT: EINE HALBE DREHUNG'));
    carpet.power.value.set(0.5, 0, 0.62, 0.66); const [mu, mv] = me ? toLocal(me.x, me.z) : [1e4, 1e4], says = me?.left ?? null, shows = !!me && (says !== null || !!me.post);
    for (const [i, g] of guests.entries()) {
      const w = walkerAt(i, clock), side = this.aside[i], far = Math.hypot(w.u - mu, w.v - mv), out = Math.hypot(w.u, w.v), give = Math.max(0, SPACE - far), inner = out < DOOR.out, /* in the door there is only room to the middle and to the glass */ [du, dv] = inner ? [(w.u / out) * (out > Math.hypot(mu, mv) ? 1 : -1), (w.v / out) * (out > Math.hypot(mu, mv) ? 1 : -1)] : [(w.u - mu) / (far || 1), (w.v - mv) / (far || 1)], soft = 1 - Math.exp(-dt * 7);
      side[0] += (du * give - side[0]) * soft; side[1] += (dv * give - side[1]) * soft; w.u += side[0]; w.v += side[1];
      const r = Math.hypot(w.u, w.v), [wx, wz] = toWorld(w.u, w.v), on = MathUtils.smoothstep(r, DOOR.out - 0.12, DOOR.out + 0.2), up = (y + DOOR.step) * (1 - on) + (on > 0 ? this.floor(w.u, w.v) : 0) * on, to = w.face + DOOR.turn, moves = MOVES[CAST[g.avatar].sex], does: Clip = w.walks ? 'walk' : DOES[i];
      const pace = dt > 0 ? Math.hypot(wx - g.x, wz - g.z) / dt : 0; g.x = g.px = wx; g.y = up; g.z = wz; g.there = 1;
      // who stands there looks at whoever else has come out of it
      const heading = w.walks ? to : Math.atan2(DOOR.x - wx, DOOR.z - wz) + 0.5; if (Number.isNaN(g.heading)) g.heading = heading; else { const off = MathUtils.euclideanModulo(heading - g.heading + Math.PI, Math.PI * 2) - Math.PI; g.heading += MathUtils.clamp(off, -dt * 5, dt * 5); }
      if (does !== g.clip) { g.from = g.clip; g.fromAt = g.at; g.clip = does; g.at = 0; g.mix = 1; } const m = moves[g.clip], rate = m.metres ? (Math.min(2, pace) * m.seconds) / m.metres : 1; g.at = (g.at + dt * rate) % m.seconds; g.fromAt = (g.fromAt + dt) % moves[g.from].seconds; g.mix = Math.max(0, g.mix - dt / 0.28);
      const lit = Math.max(0, 1 - r / 5.4); light[i][0] = 0.94 + 0.75 * lit; light[i][1] = 0.94 + 0.5 * lit; light[i][2] = 0.96 + 0.2 * lit;
      const l = labels[i], near = away < READS && !!w.post && !(shows && far < ROOM); l.sprite.visible = near; if (near) { l.post(w.post!); stand(l, wx, up + 1.98, wz, 0.56); }
    }
    own.sprite.visible = shows; if (!me || !shows) return;
    if (says !== null) own.put(tr('Karenzzeit'), tr(says === 1 ? 'noch 1 Sekunde' : 'noch {n} Sekunden', { n: says }), '#ff9ad8'); else own.post(me.post!); stand(own, me.x, me.y + 2.1, me.z, 0.62);
  }
  dispose(): void { this.gone = true; this.root.removeFromParent(); this.kit.dispose(); this.d.dispose(); }
}
