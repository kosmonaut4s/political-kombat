import { Color, CylinderGeometry, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, RingGeometry, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { markActor } from '@/game/rendering/PlanarReflection';
import { tr } from '@/i18n';
import { OFFICE_CUES as CUES } from '../cinema/office';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { STEPS } from '../guide/ladder';
import { AROUND, ASIDE, blocks, FRAME, front, hangs, HORSE, isNear, LAWN, lawnAt, lies, PAIRS, PAPER, SIZES, STAMPED, titled } from '../guide/office';
import type { Extra } from '../WorldSession';
import { whole } from './city/LifeShape';
import { type Shared, uStill } from './city/shared';
import { fallLook, flames, type Glow, pieceLook } from './DealLook';
import { hill, Kit, ramp, write } from './EggKit';
import { beam } from './FestLook';
import { type Deed, deedLook, die, disc, FLAMES, type Pieces, piecesOf, TALL, waveLook } from './OfficeLook';
import { type Board, boardOf, groundLook, HUES, neon, strip } from './VoteLook';

type Spot = { x: number; y: number; z: number };
/** Metres from which it is set up, from which its files are fetched, and beyond which it is gone again; and from which on the plain candleholder is enough. */
const FAR = 260, SEEN = 190, GONE = 310, PLAIN = 24;
/** How many times as large as in their files the candleholders are, and how wide the light on the ground around each is, in metres. */
const GREAT = 7.2, POOL = 4.6;
/** Light of candles, and that of the certificate, in front of it. */
const CANDLE: [number, number, number] = [2.6, 1.42, 0.42], PARTS = 6, LAMPS = PAIRS.length * 2;
/** Metres that the stamp falls from; the horse in its file, in metres, and how far its rubber is above the paper when it hits; and how large the wave grows. */
const SKY = 40, FOOT = 0.06, WAVE = 34;
/** What is there for somebody: the office, and whether the certificate still waits for its stamp. */
export interface Standing { n: number; due: boolean; /** per cent of the city from which on the next office is open */ next: number | null }

interface Lamp { root: Group; near: Group; far: Group; glow: Glow; ray: ReturnType<typeof beam>; lit: number }

/** The lawn before the palace: an avenue of huge candleholders, and at its end the certificate for the office somebody has in the city. It is always there, and as large as the office. */
export class OfficeShow implements Extra {
  readonly at: Spot & { yaw: number } = { x: LAWN.x, y: 0, z: LAWN.z, yaw: LAWN.yaw };
  private stage: Stage | null = null; private filmed = -1; private walls: readonly Solid[] = []; private kept: readonly Solid[] | null = null; private n = -1;
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly me: () => Spot, private readonly standing: () => Standing) {}
  get stands(): readonly Solid[] | null { return this.kept; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(LAWN.x - x, LAWN.z - z) < 40 ? this.walls : []; }
  /** Whether all of it is there, so that it can be filmed. */
  get ready(): boolean { return !!this.stage?.dressed; }
  /** The office somebody can be appointed to here and now, or look at once more; 0 for none. */
  nearest(x: number, z: number): number { const { n } = this.standing(); return this.ready && n && isNear(x, z, n) ? n : 0; }
  /** The next picture of the film about it (cinema/office.ts), or null when that is over. */
  film(s: number | null): void { const was = this.filmed; this.filmed = s ?? -1; if (s !== null) this.stage?.update(was < 0 ? 0 : MathUtils.clamp(s - was, 0, 0.1), { ...lawnAt(0, 12), y: this.at.y }, 12, this.standing(), s); }
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(LAWN.x - x, LAWN.z - z); if (this.stage && away > GONE) this.drop(); if (this.filmed >= 0 || away > (this.stage ? GONE : FAR)) return; const now = this.standing();
    if (!this.stage) {
      // not before the ground below all of it is there
      const y = this.ground.top(LAWN.x, LAWN.z); if (y === null || this.ground.deep || [[-14, -10], [14, -10], [-14, 28], [14, 28]].some(([u, v]) => { const p = lawnAt(u, v); return this.ground.top(p.x, p.z) === null; })) return;
      this.at.y = y; this.kept = AROUND(y); this.n = -1; this.stage = new Stage(this.world, this.shared, this.floor, this.at);
    }
    if (this.n !== now.n) { this.n = now.n; this.walls = blocks(now.n, (u, v) => this.floor(u, v) + this.at.y); }
    this.stage.update(dt, this.me(), away, now, null);
  }
  /** Of a place on the lawn, above its middle. */
  private readonly floor = (side: number, ahead: number): number => { const p = lawnAt(side, ahead); return (this.ground.top(p.x, p.z) ?? this.at.y) - this.at.y; };
  private drop(): void { this.stage?.dispose(); this.stage = null; this.kept = null; this.walls = []; }
  dispose(): void { this.drop(); }
}

class Stage {
  dressed = false; private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group(); private readonly low: boolean;
  private readonly lamps: Lamp[]; private readonly title: Board; private readonly pane: Mesh; private readonly core: ReturnType<typeof beam>; private readonly halo: ReturnType<Kit['halo']>; private readonly burst: ReturnType<Kit['halo']>;
  /** the certificate and what is only there for it, thrown away with it */
  private own: { d: Disposer; n: number; deed: Deed; paper: Mesh; ring: Mesh; round: ReturnType<typeof groundLook> } | null = null;
  private readonly sheet = new Group(); private readonly horse = new Group(); private readonly gold: Glow; private readonly white: Glow; private readonly grown = { value: 0 }; private readonly wave: Mesh; private foot: MeshBasicMaterial | null = null; private readonly leaves: ReturnType<Kit['beads']>; private readonly many: number;
  private time = 0; private asked = false; private gone = false;

  constructor(world: Object3D, private readonly shared: Shared, private readonly floor: (side: number, ahead: number) => number, private readonly at: Spot & { yaw: number }) {
    const { d, root, place } = this, low = (this.low = shared.q.id === 'LOW'), kit = (this.kit = new Kit(!low)); place.position.set(at.x, at.y, at.z); place.rotation.y = at.yaw; root.userData.layer = true; root.add(place); place.add(kit.group); world.add(root);
    const glow = (side: number, high: number, ahead: number, hue = CANDLE): Glow => { const p = lawnAt(side, ahead); return { hue: { value: [...hue] }, at: { value: new Vector3(p.x, at.y + high, p.z) }, mood: { value: new Vector3() } }; };
    this.lamps = PAIRS.flatMap((ahead, i) => [-1, 1].map((s): Lamp => {
      const side = s * ASIDE, y = floor(side, ahead), group = new Group(), near = new Group(), far = new Group(), own = glow(side, y + GREAT * FLAMES.y, ahead); group.position.set(side, y - 0.06, ahead); group.rotation.y = s * 0.4 + i; group.add(near, far); place.add(group);
      const spread = new RingGeometry(0.02, POOL, low ? 24 : 40, 5).rotateX(-Math.PI / 2), { position: p, uv } = spread.attributes; for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = p.getZ(k); p.setY(k, floor(u + side, v + ahead) - y + 0.1); uv.setXY(k, Math.atan2(u, v) / (Math.PI * 2), Math.hypot(u, v) / POOL); }
      const pool = new Mesh(d.add(spread), fallLook(d, own, kit.time, true)); pool.position.set(side, y, ahead); pool.renderOrder = 1; place.add(pool);
      // a thin ray goes up from every second one, in the colours of the city
      const hue = HUES[(i + (s > 0 ? 1 : 0)) % 2], ray = beam(d, kit.time, column(0.5, 0.16, 120), hue.map((v) => v / 2.4) as [number, number, number]); ray.mesh.position.set(side, y + GREAT * TALL, ahead); ray.mesh.rotation.z = -s * 0.16; place.add(ray.mesh);
      return { root: group, near, far, glow: own, ray, lit: 0 };
    }));
    this.gold = glow(0, 6, 5, [2.8, 1.75, 0.7]); this.white = glow(0, 6, 5, [1.5, 1.25, 1.05]);
    const look = boardOf(d, kit.time, 11, 2.3, low ? 1024 : 2048, (c, w, h, state) => { const [ink, name, more] = state.split('|'); neon(c, name, w / 2, h * 0.36, h * 0.44, w * 0.94, ink, 900); write(c, more, w / 2, h * 0.79, h * 0.2, w * 0.92, '#dff6ff', 600); }); this.title = look; look.mesh.visible = true;
    this.pane = new Mesh(d.add(new PlaneGeometry(11, 2.3)), d.add(new MeshBasicMaterial({ color: 0x04050d, transparent: true, opacity: 0.62, side: DoubleSide }))); this.pane.position.z = -0.03; this.pane.renderOrder = 3; look.mesh.add(this.pane);
    this.core = beam(d, kit.time, column(1, 0.55, 130), [1, 0.62, 0.2]); this.halo = kit.halo('#ffb640', 1, 0, 0, 0, place); this.burst = kit.halo('#ffd9a0', 1, 0, 0, 0, place); this.wave = new Mesh(disc(d, WAVE), waveLook(d, this.grown)); this.wave.renderOrder = 3; this.wave.visible = false;
    this.many = low ? 60 : 190; this.leaves = kit.beads(this.many, new PlaneGeometry(0.2, 0.13), ['#ffd98a', '#ffb640', '#fff3d6', '#ff5fc4', '#4fe3ff'], 1.15); this.leaves.mesh.visible = false;
    place.add(look.mesh, this.core.mesh, this.wave, this.sheet, this.horse);
  }

  /** The certificate for another office: it is written, and the light around it is laid as wide as it is large. */
  private make(n: number): void {
    this.own?.paper.removeFromParent(); this.own?.ring.removeFromParent(); this.own?.d.dispose();
    const { kit, place, low } = this, d = new Disposer(), deed = deedLook(d, this.shared, n, low ? 1024 : 2048), paper = new Mesh(d.add(new PlaneGeometry(PAPER.w, PAPER.h)), deed.paper), S = SIZES[n], r = Math.max(2.7, S / 2 + 0.9), lift = (u: number, v: number) => this.floor(u, v) + 0.09; paper.position.set(0, PAPER.y, PAPER.z); this.sheet.add(paper); this.sheet.scale.setScalar(S / FRAME);
    const round = groundLook(d, kit.time, `${tr('ERNENNUNG')}  ·  ${tr(STEPS[n].name).toUpperCase()}  ·`, 3, Math.max(1, Math.round((Math.PI * 2 * r) / 11))), circle = Array.from({ length: 81 }, (_, k) => { const a = (k / 80) * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r] as const; }), long = PAIRS[0] + 4;
    const way = (side: number, wide: number, hue: number) => strip(Array.from({ length: 25 }, (_, k) => [side, long + (r + 0.8 - long) * (k / 24)] as const), wide, hue, lift);
    const ring = new Mesh(d.add(whole([strip(circle, 0.85, 3, lift, true), way(0, 3.6, 1), way(-2.7, 0.5, 0), way(2.7, 0.5, 0)])), round.look); ring.renderOrder = 2; place.add(ring); this.own = { d, n, deed, paper, ring, round };
  }

  /** `away`: metres of the player from the middle; `film`: its seconds, or null */
  update(dt: number, me: Spot, away: number, { n, due, next }: Standing, film: number | null): void {
    if (this.own?.n !== n) this.make(n); const { kit, sheet, horse, title, own } = this, still = 1 - uStill.value, dim = 1 - this.shared.uniforms.uCalm.value; this.time += dt; kit.time.value = this.time; const { time } = this; if (!this.asked && (film !== null || away < SEEN)) this.dress();
    const S = SIZES[n], s = film ?? Infinity, plays = film !== null, { deed, round } = own!, up = hangs(S), down = lies(S), lain = plays ? ramp(s, CUES.lies - 1.8, CUES.lies - 0.2) * (1 - ramp(s, CUES.rises, CUES.rises + 1.5)) : 0, since = s - CUES.hits, party = plays ? hill(s, CUES.party, CUES.party + 0.7, CUES.ends, CUES.ends + 1.5) : 0;
    // it comes down like a leaf, and gives way a little under the stamp
    const falls = plays ? 1 - ramp(s, CUES.comes, CUES.lies) : 0, give = since > 0 && since < 2 ? Math.exp(-since * 4.5) * Math.sin(since * 19) * 0.045 * S : 0, y = MathUtils.lerp(up, down, lain) + falls * (8 + S * 1.3) - give + (plays && lain > 0.5 ? 0 : 0.07 * still * Math.sin(time * 0.9));
    sheet.visible = this.dressed && (!plays || s > CUES.comes); sheet.position.set(0, y, 0); sheet.rotation.set(-lain * (Math.PI / 2 - 0.0001), (falls * 5 + (plays ? 0 : 0.05 * Math.sin(time * 0.5))) * still, (1 - lain) * falls * 0.5 * still);
    deed.inked.value = plays ? +(since >= 0) : due || !n ? 0 : 1; deed.hot.value = plays ? (since < 0 ? 0 : 0.08 + 1.1 * Math.exp(-since * 0.75) + 0.06 * party) : 0.1 + 0.04 * Math.sin(time * 1.6) * still; deed.lit.value = plays ? ramp(s, CUES.gold, CUES.gold + 1.3) : 1; deed.power.value = plays ? 0.85 + 0.5 * party : due ? 1 + 0.35 * Math.sin(time * 2.4) * still : 0.75;
    this.stamp(s, plays, S, down - give);
    // as many candles are lit as somebody has risen, and all of them for the film
    const all = Math.max(2, Math.round((n / (STEPS.length - 1)) * LAMPS * PARTS)); let light = 0;
    this.lamps.forEach((l, i) => {
      const pair = i >> 1, { mood } = l.glow, want = plays ? PARTS * ramp(s, CUES.pairs[pair], CUES.pairs[pair] + 0.55) : MathUtils.clamp(all - (LAMPS - 1 - i) * PARTS, 0, PARTS), kick = plays ? Math.exp(-Math.max(0, s - CUES.pairs[pair]) * 2.2) * +(s > CUES.pairs[pair]) : 0;
      l.lit = plays ? want : l.lit + (want - l.lit) * Math.min(1, dt * 3); mood.value.x = l.lit; mood.value.z = 0.9 * kick + 0.5 * party * (0.5 + 0.5 * Math.sin(time * 5 + i) * still) + 0.5 * Math.exp(-Math.abs(since) * 3) * +plays; light += l.lit / (LAMPS * PARTS);
      l.ray.power.value = dim * ((plays ? 0.1 * ramp(s, CUES.pairs[pair], CUES.pairs[pair] + 1) : 0.1 + 0.18 * MathUtils.smoothstep(away, 20, 90)) + 0.75 * party) * (0.25 + (0.75 * l.lit) / PARTS); l.ray.mesh.rotation.x = 0.12 * party * still * Math.sin(time * 0.9 + i);
      const p = lawnAt((i % 2 ? 1 : -1) * ASIDE, PAIRS[pair]), close = Math.hypot(p.x - me.x, p.z - me.z) < PLAIN; l.near.visible = !this.low && (plays || close); l.far.visible = !l.near.visible;
    });
    const warm = 0.2 + 0.45 * light + 0.35 * party + (since > 0 ? 0.9 * Math.exp(-since * 2.5) : 0); deed.warm.value = warm;
    // the gold of a large frame is further away from the same light
    const reach = 1 + 0.09 * S * S, hold = (g: Glow, side: number, high: number, ahead: number, k: number) => { const p = lawnAt(side, ahead); g.at.value.set(p.x, this.at.y + high, p.z); g.mood.value.set(3.5, 0, warm * k); }; this.gold.hue.value = [2.1 * warm * reach, 1.6 * warm * reach, 0.95 * warm * reach]; hold(this.gold, S * 0.3, y + S * 0.3, 1.5 + S * 0.45, 0.8);
    const h = horse.position; hold(this.white, h.x + 1.5, h.y + 3.4, h.z + 3.2, 0.7); this.white.hue.value = [1.6, 1.2, 0.95];
    const { mesh: core } = this.core; core.scale.set(0.5 + S * 0.16, 1, 0.5 + S * 0.16); core.position.set(0, 0, -1.2 - S * 0.55); this.core.power.value = dim * (plays ? 0.1 * ramp(s, CUES.comes - 0.4, CUES.comes + 0.6) + 0.42 * party + 0.5 * Math.exp(-Math.abs(since) * 2.5) : (due ? 0.3 + 0.08 * Math.sin(time * 2.4) * still : 0.08) + 0.16 * MathUtils.smoothstep(away, 25, 120));
    this.halo.at.position.set(0, y, -0.6); this.halo.at.scale.setScalar(S * 2.1); this.halo.power(sheet.visible ? 0.07 + (due && !plays ? 0.08 : 0) + 0.16 * party : 0); round.power.value.set(0.34 + 0.5 * party, 0.42 + 0.7 * light * +plays + (due && !plays ? 0.45 : 0), 0, 0.7 + 0.7 * party);
    // what stands over it
    const name = tr(STEPS[n].name); title.mesh.visible = !plays || s > CUES.party; title.put(plays ? `#ffd98a|${tr('BEFÖRDERT!')}|${tr('Neues Amt: {name}', { name })}` : due ? `#ffd98a|${tr('DEINE URKUNDE IST DA')}|${tr('Tritt vor, der Amtsschimmel stempelt')}` : `#4fe3ff|${tr('ERNENNUNGEN')}|${n ? tr('Dein Amt: {name}', { name }) : tr('Das erste Amt gibt es ab {n} %', { n: next ?? 0 })}`);
    const over = titled(S); title.mesh.scale.setScalar(over.size); title.mesh.position.set(0, over.y + 0.08 * still * Math.sin(time * 0.8), -0.4); title.power.value = plays ? ramp(s, CUES.party, CUES.party + 0.4) * 0.9 : 0.62;
    this.rain(party, S, plays ? s - CUES.party : 0);
  }

  /** The white horse: it stands beside all of it, and comes from the sky to stamp. */
  private stamp(s: number, plays: boolean, S: number, paper: number): void {
    const { horse } = this, since = s - CUES.hits, size = (STAMPED.r * S) / FOOT; if (this.foot) this.foot.color.copy(HOT).multiplyScalar(plays && since < 0 ? 1.9 : 0.5);
    if (!plays) { horse.visible = this.dressed; horse.scale.setScalar(HORSE.high / 0.22); horse.position.set(HORSE.side, this.floor(HORSE.side, HORSE.ahead) - 0.02, HORSE.ahead); horse.rotation.set(0, HORSE.turn, 0); this.wave.visible = false; this.burst.power(0); return; }
    const k = MathUtils.clamp((s - CUES.falls) / (CUES.hits - CUES.falls), 0, 1), lifted = Math.max(0, s - CUES.lifts), high = SKY * (1 - k * k) + SKY * 0.9 * ramp(lifted, 0, 2.2) ** 1.4, hit = since > 0 ? Math.exp(-since * 9) * Math.cos(since * 30) : 0;
    horse.visible = this.dressed && s > CUES.falls && lifted < 2.2; horse.scale.set(size * (1 + 0.07 * hit), size * (1 - 0.16 * hit), size * (1 + 0.07 * hit)); horse.position.set(0, paper + 0.014 * S + high, -STAMPED.y * S); horse.rotation.set(0, HORSE.turn + 0.1 + (1 - k) * 2.4 + lifted * 1.2, 0);
    this.grown.value = since > 0 ? Math.min(1, since / 1.5) : 0; this.wave.visible = since > 0 && since < 1.5; this.wave.position.set(0, 0.22, 0); this.burst.at.position.set(0, paper + 0.1 * S, -STAMPED.y * S); this.burst.at.scale.setScalar(2.5 + S * 1.5); this.burst.power(since > 0 ? 1.5 * Math.exp(-since * 5) : 0);
  }
  /** Gold leaf comes down. */
  private rain(party: number, S: number, t: number): void {
    const { leaves: { mesh, set, done }, many } = this; mesh.visible = party > 0.01; if (!mesh.visible) return; const wide = 5 + S * 0.75, top = 7 + S * 1.25;
    for (let i = 0; i < many; i++) { const a = dice(i, 1), b = dice(i, 2), c = dice(i, 3), speed = 1.5 + 1.6 * c, y = top * (0.35 + b) + top - t * speed * 1.6; set(i, (a * 2 - 1) * wide + 0.5 * Math.sin(t * 1.7 + i), y > 0.1 ? y : -5, -2 + dice(i, 4) * (front(S) + 7), t * (1.5 + 3 * b) + i, t * 1.1 * a + i, i, y > 0.1 ? 0.7 + c : 0); } done();
  }

  private dress(): void {
    this.asked = true; const { d, shared, low, kit } = this;
    void piecesOf(d, low, () => this.gone).then((p: Pieces | null) => {
      if (!p || this.gone) return; const like = (m: Mesh, look: Mesh['material'], to: Object3D, size = 1, shadow = true) => { const o = new Mesh(m.geometry, look); o.scale.copy(m.scale).multiplyScalar(size); o.castShadow = shadow; to.add(o); return o; };
      for (const l of this.lamps) { const brass = pieceLook(d, shared, p.art.lamp, l.glow, [1.2, 1, 0.68], 1.2), shine = flames(d, p.tips.geometry, l.glow, kit.time, low ? 0.5 : 0.62), shines = new Mesh(shine.shape, shine.look); like(p.lamp, brass, l.near, GREAT); like(p.far, brass, l.far, GREAT); shines.scale.copy(p.tips.scale).multiplyScalar(GREAT); shines.renderOrder = 7; l.root.add(shines); markActor(l.root); }
      like(p.frame, pieceLook(d, shared, p.art.frame, this.gold, [1.1, 1, 0.74], 1.5), this.sheet); like(p.horse, pieceLook(d, shared, p.art.horse, this.white, [1.12, 1.1, 1.1], 1.7), this.horse); const { shape, look } = die(d); this.foot = look; this.horse.add(new Mesh(shape, look)); markActor(this.sheet); markActor(this.horse); this.dressed = true;
    }).catch((e: unknown) => console.warn('office', e));
  }
  dispose(): void { this.gone = true; this.own?.d.dispose(); this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
const HOT = new Color(1, 1, 1), dice = (i: number, k: number): number => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };
/** The shape of a beam: as wide as that above and below. */
const column = (top: number, foot: number, high: number): CylinderGeometry => new CylinderGeometry(top, foot, high, 28, 1, true).translate(0, high / 2, 0);
