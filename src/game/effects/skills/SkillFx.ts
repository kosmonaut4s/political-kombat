import { type PerspectiveCamera, Vector3 } from 'three';
import { moveLength } from '@/game/combat/baseMoves';
import type { FighterDef, FighterState, MatchState, MoveDef } from '@/game/combat/types';
import type { QualityProfile } from '@/game/rendering/quality';
import type { Fx } from '../Fx';
import { type Staged, WorldStage } from '../world/WorldStage';
import { Brush, clamp, type Tint, tint, Track } from './brush';
import { Kit } from './kit';
import type { Act, Anchors, Burst, Cast, Flight, Look } from './look';
import { blow, guard, hold, isAnswer, lookOf, plain, rage } from './looks';

/** What the effects need to know about a fighter. */
export interface Actor { at: Anchors; def: FighterDef; accent: string; /** a hero: attacks borrowed from others are shown in the colour of the hero */ own?: boolean }
export interface Contact {
  by: 0 | 1; move: string; x: number; y: number; dir: 1 | -1; blocked: boolean;
  /** weight and colour of a blow whose attack has no look of its own */
  heavy: boolean; css: string;
  /** the attack has no further blow after this one */
  last: boolean;
}

/** seconds in which an interrupted effect goes out */
const OUT = 0.16, FADE = 0.22;
/** contacts that are shown at the same time */
const MOST = 8;
const accents = new Map<string, Tint>();
/** What is painted while an attack runs. */
const running = (m: MoveDef): Look | undefined => lookOf(m) ?? (m.shock ? rage : m.hits.length > 0 && m.kind !== 'grab' && m.kind !== 'throw' ? plain : undefined);
const accent = (css: string): Tint => { let t = accents.get(css); if (!t) { t = tint(css); accents.set(css, t); } return t; };
const colours = (l: Look | undefined, a: Actor): Tint => (a.own ? undefined : l?.tint) ?? accent(a.accent);

/**
 * Runs the effects of all skills. Nothing here is triggered and then left alone: in every picture it reads from the simulation which attack
 * is in which frame and from the skeleton where the bones are, and paints the effect anew. An attack that is interrupted therefore takes
 * its effect with it. Only contacts have a life of their own, because a shock wave stays where it broke loose.
 */
export class SkillFx {
  readonly kit: Kit;
  readonly brush: Brush;
  /** the effects that came with the effect lab */
  readonly world: WorldStage;
  /** how much the picture is darkened, 0..1 */
  dim = 0;
  private cast: [Cast | null, Cast | null] = [null, null];
  private casting: [string, string] = ['', ''];
  private held: [string, string] = ['', ''];
  private bursts: { b: Burst; look: Look; landed: boolean }[] = [];
  private flights = new Map<number, { f: Flight; look: Look; seen: boolean; held: Staged | null }>();
  /** effect of the lab that belongs to the attack a fighter is doing, and the one of a finisher */
  private staged: [Staged | null, Staged | null] = [null, null];
  private finale: Staged | null = null;
  private seed = 0;
  private soft: number;

  constructor(fx: Fx, q: QualityProfile, reducedMotion: boolean) { this.kit = new Kit(q); this.brush = new Brush(this.kit, fx); this.soft = reducedMotion ? 0.4 : 1; this.world = new WorldStage(this.kit, fx, q, reducedMotion ? 0.3 : 1); }

  /** Draws as another quality level wants it; whatever is going on goes on. */
  adapt(q: QualityProfile) { this.kit.adapt(q); this.world.kit.adapt(q); }

  /** Makes the props the attacks of a fighter need, before the fight begins. `once`: not those that are already there. */
  prepare(looks: Iterable<Look | undefined>, once = false) {
    const seen = once ? this.ready : new Set<string>();
    for (const l of looks) if (l?.world) { const { id, style } = l.world, key = `${id}${style ?? ''}`; if (!seen.has(key)) { seen.add(key); this.ready.add(key); this.world.kit.prepare(id, style); } }
  }
  private ready = new Set<string>();

  /** `frozen`: the picture stands still for a blow; the effects then go on slowly. */
  update(camera: PerspectiveCamera, prev: MatchState, cur: MatchState, alpha: number, dt: number, actors: readonly [Actor, Actor], active: boolean, act: { look: Look; c: Act } | null = null) {
    const frozen = cur.freeze > 0, step = dt * (frozen ? 0.3 : 1), { kit, brush } = this;
    kit.begin(camera, step, dt * (frozen ? 0.65 : 1)); brush.dt = step;
    let dim = 0;
    for (const i of [0, 1] as const) dim = Math.max(dim, this.attack(i, cur.f[i], actors, frozen ? 1 : alpha, step, active));
    // the dome of an ultimate is protection enough to look at
    if (active) for (const i of [0, 1] as const) if (!this.cast[i]?.m.flash) hold(brush, cur.f[i], actors[i].at, accent(actors[i].accent), this.absorbed[i]);
    for (const a of this.absorbed) a[3] += step;
    this.fly(prev, cur, frozen ? 1 : alpha, step, actors);
    if (act?.look.act) { const { trail, a } = act.c; trail.push(a.hand.x, a.hand.y, a.hand.z, kit.clock); act.look.act(brush, act.c); dim = Math.max(dim, (act.look.dim?.[0] ?? 0.2) * act.c.p * (act.c.since < 0 ? 1 : 0)); }
    if (act?.look.world) { this.finale ??= this.world.take(actors[0].at === act.c.a ? 0 : 1, { ...act.look.world, tip: false }, act.look.world.size ?? 1.25); this.finale.s.prepare(act.c.p); }
    // cut short before the blow: what was gathering for it goes with the film, otherwise it would stay at the winner's side for good
    else { this.finale?.s.cut(); this.finale = null; }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const { b, look, landed } = this.bursts[i];
      // a flash is over at once even though the blow makes the picture stand still
      kit.gain = 0.45 + 0.55 * Math.exp(-b.real / 0.07);
      b.u = clamp(b.t / b.life); (landed && look.land ? look.land : look.hit)?.(brush, b); b.fresh = false; b.t += step; b.real += dt;
      if (look.dim && !b.blocked) dim = Math.max(dim, look.dim[1] * (1 - b.u) ** 0.7 * Math.min(1, b.k));
      if (b.t >= b.life) this.bursts.splice(i, 1);
    }
    kit.gain = 1;
    this.world.update(step, [actors[0].at, actors[1].at]); dim = Math.max(dim, this.world.dim);
    kit.finish();
    // darkness falls quickly and lifts slowly
    this.dim += (dim * this.soft - this.dim) * (1 - Math.exp(-dt * (dim * this.soft > this.dim ? 16 : 5)));
  }

  private attack(i: 0 | 1, f: FighterState, actors: readonly [Actor, Actor], alpha: number, dt: number, active: boolean): number {
    const m = active && f.state === 'ATTACKING' && f.move ? actors[i].def.moves[f.move] : undefined, look = m && running(m), key = m && (look?.cast || look?.world) ? `${m.id}${f.chain}` : '';
    let c = this.cast[i];
    if (key && m && (!c || this.casting[i] !== key || f.mf < c.mf - 1)) {
      const trail = c?.trail ?? new Track(); trail.clear();
      c = this.cast[i] = { from: new Vector3().copy(actors[i].at.floor), who: i, a: actors[i].at, foe: actors[i ? 0 : 1].at, c: colours(look, actors[i]), m, p: 0, s: 0, mf: 0, k: 1, t: 0, met: -1, trail, blow: [0, 0, 9, 0], fresh: true };
      if (look?.world) this.open(i, m, look);
    }
    this.casting[i] = key;
    if (!c) return 0;
    if (key && m) {
      const mf = Math.max(0, f.mf - 1 + alpha);
      // whoever appears somewhere else has not swung through the whole picture
      if (m.teleport && f.mf >= m.teleport.at && c.mf <= m.teleport.at - 1) c.trail.clear();
      c.mf = mf; c.p = clamp(mf / m.startup); c.s = clamp((mf - m.startup) / Math.max(1, moveLength(m) - m.startup)); c.k = 1;
    } else { c.k -= dt / OUT; if (c.k <= 0) { this.cast[i] = null; return 0; } }
    const l = running(c.m)!;
    // a tool that appears or is put away, or the other hand, takes the striking point somewhere else at once
    if (this.held[i] !== c.a.held) { this.held[i] = c.a.held; c.trail.clear(); }
    c.trail.push(c.a.tip.x, c.a.tip.y, c.a.tip.z, this.kit.clock);
    if (l.world) this.follow(i, c, key !== '');
    l.cast?.(this.brush, c);
    c.fresh = false; c.t += dt; c.blow[2] += dt; if (c.met >= 0) c.met += dt;
    return (l.dim?.[0] ?? 0) * c.k * (c.m.counterWindow ? 0.55 : c.p * (1 - c.s));
  }

  /** An attack with an effect of the lab begins. The answer of a counter takes over what its stance has gathered. */
  private open(i: 0 | 1, m: MoveDef, look: Look) {
    const h = this.staged[i], w = look.world!;
    if (h && isAnswer(m) && h.s.id === w.id && h.s.phase === 'start') return;
    h?.s.end(); this.staged[i] = this.world.take(i, w);
  }
  /** Its preparation goes by the frames of the attack; when that is over, it fades away, and when it was interrupted, at once. */
  private follow(i: 0 | 1, c: Cast, running: boolean) {
    const h = this.staged[i], { m, mf } = c;
    if (!h) return;
    if (!running) { if (mf < moveLength(m) - 2) h.s.cut(); else h.s.end(); this.staged[i] = null; return; }
    if (isAnswer(m)) h.s.prepare(1);
    else if (m.projectile) h.s.prepare(0.47 * Math.min(1, mf / m.projectile.at));
    else { h.s.prepare(mf / (m.counterWindow ? m.counterWindow[1] * 0.7 : m.startup)); if (!m.counterWindow && mf > m.startup + m.active + 1) h.s.end(); }
  }
  /** What an attack of the lab does when it meets somebody. A projectile that flies on leaves a smaller copy behind. */
  private land(e: Contact, m: MoveDef, look: Look, last: boolean) {
    const w = look.world!, size = w.size ?? 1;
    // an ultimate goes on by itself after its first blow
    if (!m.projectile) { if (!this.staged[e.by]?.s.contact(e.x, e.y, 0.1) && e.last && !m.flash) this.world.take(e.by, w, size * 0.7).s.contact(e.x, e.y, 0.1); return; }
    const own = last ? [...this.flights.values()].find((v) => v.look === look && v.f.who === e.by && v.held?.s.phase === 'start') : undefined;
    (own?.held ?? this.world.take(e.by, w, size * (last ? 1 : 0.7))).s.contact(e.x, e.y + (w.lift ?? 0), 0.1);
  }

  private fly(prev: MatchState, cur: MatchState, alpha: number, dt: number, actors: readonly [Actor, Actor]) {
    for (const v of this.flights.values()) v.seen = false;
    for (const p of cur.proj) {
      const m = actors[p.owner].def.moves[p.move], look = lookOf(m), d = m.projectile!;
      if (!look?.flight && !look?.world) continue;
      let v = this.flights.get(p.id);
      if (!v) { v = { look, seen: true, held: look.world ? this.launch(p.owner) : null, f: { k: 1, met: 0, trail: new Track(), id: p.id, who: p.owner, x: p.x, y: p.y, z: 0, dir: p.dir, vx: 0, vy: 0, w: d.w / 2, h: d.h / 2, x0: p.x, t: 0, a: actors[p.owner].at, foe: actors[p.owner ? 0 : 1].at, c: colours(look, actors[p.owner]), fresh: true, down: -1 } }; this.flights.set(p.id, v); }
      const { f } = v, q = prev.proj.find((r) => r.id === p.id) ?? p;
      v.seen = true; f.x = q.x + (p.x - q.x) * alpha; f.y = q.y + (p.y - q.y) * alpha; f.vx = p.vx * 60; f.vy = p.vy * 60;
      if (d.overTarget && f.down < 0 && p.vy === 0 && p.age > 2) { f.down = 0; if (look.hit || look.land) this.add(look, { x: p.x, y: 0.05, dir: p.dir, k: 0.8, c: f.c, foe: f.foe, by: f.a, blocked: false, turn: null, life: look.life ?? 0.7 }, true); v.held?.s.contact(p.x, 0.35, 0.1); }
      // it leaves the body and hangs on the projectile from now on
      if (v.held) { (v.held.pin ??= new Vector3()).set(f.x, f.y + (look.world?.lift ?? 0), 0); v.held.s.prepare(0.47 + 0.53 * Math.min(1, f.t / 0.28)); }
      this.paint(v.look, f, dt);
    }
    // what has met somebody or run out goes out instead of disappearing from one picture to the next
    for (const [id, { look, f, seen, held }] of this.flights) if (!seen) { if (held?.s.phase === 'start') held.s.end(); f.k -= dt / FADE; if (f.k <= 0) this.flights.delete(id); else this.paint(look, f, dt); }
  }

  /** The effect a fighter has prepared goes over to what has just left the hand. */
  private launch(who: 0 | 1): Staged | null { const h = this.staged[who]; this.staged[who] = null; return h; }

  private paint(look: Look, f: Flight, dt: number) {
    f.trail.push(f.x, f.y, f.z, this.kit.clock); look.flight?.(this.brush, f); f.fresh = false; f.t += dt; if (f.down >= 0) f.down += dt;
  }

  private add(look: Look, o: Pick<Burst, 'x' | 'y' | 'dir' | 'k' | 'c' | 'foe' | 'by' | 'blocked' | 'turn' | 'life'>, landed = false) {
    if (this.bursts.length >= MOST) this.bursts.shift();
    this.bursts.push({ look, landed, b: { ...o, foot: o.foe.floor.x, z: 0, t: 0, u: 0, real: 0, seed: (this.seed = (this.seed + 0.317) % 1), fresh: true } });
  }

  /** A blow has met somebody. Returns its look when it has one. */
  contact(e: Contact, actors: readonly [Actor, Actor]): Look | undefined {
    const m = actors[e.by].def.moves[e.move], look = lookOf(m), c = this.cast[e.by], foe = actors[e.by ? 0 : 1].at;
    if (!look) { if (!e.blocked) this.add(blow, { x: e.x, y: e.y, dir: e.dir, k: e.heavy ? 1 : 0.6, c: m.shock ? rage.tint! : accent(e.css), foe, by: actors[e.by].at, blocked: false, turn: null, life: blow.life! * (e.heavy ? 1 : 0.65) }); return undefined; }
    const own = m.kind === 'special' || isAnswer(m) ? 1 : 0.62;
    if (c && c.m === m && !m.projectile) { c.met = 0; c.blow = this.dent(e.x, e.y, actors[e.by]); }
    // of an attack that hits several times the last blow is the big one
    const goes = !!m.projectile && this.hits(e.by, m), more = m.projectile ? (goes ? 0.6 : 1) : m.hits.length > 1 && !e.last ? 0.62 : 1;
    if (look.world) this.land(e, m, look, !goes);
    if (look.hit) this.add(look, { x: e.x, y: e.y, dir: e.dir, k: own * more * (e.blocked ? 0.62 : 1), c: colours(look, actors[e.by]), foe, by: actors[e.by].at, blocked: e.blocked, turn: null, life: (look.life ?? 0.6) * (e.blocked ? 0.75 : 1) });
    return look;
  }
  /** An effect that is started by the direction of a finisher. */
  strike(look: Look, x: number, y: number, dir: 1 | -1, k: number, css: string, foe: Anchors, by: Anchors, life = 1.25) { if (look.world) this.finale?.s.contact(x, y, 0.1); if (look.hit) this.add(look, { x, y, dir, k, c: look.tint ?? accent(css), foe, by, blocked: false, turn: null, life: (look.life ?? 0.6) * life }); }

  /** A guard has caught a blow. */
  guarded(x: number, y: number, dir: 1 | -1, k: number, foe: Anchors, by: Anchors) { this.add(guard, { x, y, dir, k, c: guard.tint!, foe, by, blocked: true, turn: null, life: guard.life! }); }
  colour(css: string): Tint { return accent(css); }
  /** Does this projectile still have a blow left after the one it has just landed? */
  private hits(by: 0 | 1, m: MoveDef): boolean { for (const { f, look } of this.flights.values()) if (f.who === by && look === lookOf(m)) { f.met++; return f.met < (m.projectile!.hits ?? 1); } return false; }

  /** place, strength and age of the last blow that armour or a bubble had to take */
  private absorbed: [number, number, number, number][] = [[0, 0, 1, 9], [0, 0, 1, 9]];
  /** A blow has met the bubble round a fighter: it gives way there and lights up. */
  feel(who: 0 | 1, x: number, y: number, a: Actor) { const { floor, tall } = a.at; this.absorbed[who] = [(x - floor.x) * 1.2, (y - floor.y - tall * 0.5) / (tall * 0.5), 0.55, 0]; }
  /** Armour or a shield has swallowed a blow. */
  absorb(who: 0 | 1, x: number, y: number, a: Actor) {
    const { floor } = a.at, c = this.cast[who];
    this.feel(who, x, y, a);
    if (!c) return;
    c.blow = this.dent(x, y, a);
    const l = lookOf(c.m);
    if (l?.world && c.m.armor) this.world.take(who, l.world, 0.55).s.contact(floor.x + a.at.dir * 0.55, y, 0.1);
    if (l?.hit && c.m.armor) this.add(l, { x: floor.x + a.at.dir * 0.55, y, dir: a.at.dir, k: 0.5, c: c.c, foe: c.foe, by: a.at, blocked: true, turn: null, life: (l.life ?? 0.6) * 0.7 });
  }
  /** Place on a shield in front of the chest that has taken a blow. */
  private dent(x: number, y: number, a: Actor): [number, number, number, number] { const { chest, floor, dir, tall } = a.at; return [clamp((x - chest.x - dir * 0.5) * dir, -0.5, 0.5), clamp((y - floor.y - tall * 0.56) / 0.9, -0.8, 0.8), 0, 1.5]; }

  clear() { this.cast = [null, null]; this.casting = ['', '']; this.staged = [null, null]; this.finale = null; this.world.clear(); this.bursts.length = 0; this.flights.clear(); this.dim = 0; }
  dispose() { this.world.dispose(); this.kit.group.removeFromParent(); this.kit.dispose(); }
}
