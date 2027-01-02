import { audio } from '@/game/audio/AudioManager';
import { type Cat, type District, DISTRICTS, districtAt, joinWalk, type Show, TILE, type Walked, within } from '../city/life';
import type { Extra, WorldSession } from '../WorldSession';
import { uStill } from './city/shared';

/** Metres somebody has to come through in one go until the wave gets as large as that; after the last one it breaks again every so many metres. */
export const GROWS = [0, 30, 75, 140, 230] as const; const BREAKS = 120;
/** Seconds without new ground until the wave gets smaller, metres it loses in each second then, and seconds after which the same ground counts again. */
const WAITS = 3, FADES = 45, FRESH = 25;
/** A step of the trail in metres, a jump that nobody has walked, how high above the ground it still reaches it, and seconds between two saves. */
const STEP = 3, JUMP = 60, HIGH = 40, KEEP = 4;
/** What each size of the wave breaks as. */
const BURST: readonly Cat[] = ['platz', 'platz', 'bahn', 'strom', 'leute', 'klang'];
const SHOW: Readonly<Record<Show['hue'], Cat>> = { cyan: 'platz', gold: 'haus', pink: 'leute', green: 'klang', ampel: 'bahn', akte: 'klang' };

/** How large the wave is, 0 to 5, and how much of the district somebody is in they have been to, 0 to 1. */
export interface Wave { level: number; share: number }
export interface Told { /** what is to be saved */ keep(walked: Walked): void; wave(w: Wave): void; /** a famous place has its show back; `first`: until now it was dark */ show(s: Show, first: boolean): void; /** all of a district is explored */ whole(d: District): void }

/** Whoever walks, drives or flies low through a dark district brings it to light on both sides of their way, and a trail of code runs behind them. The longer they go on, the larger it gets. */
export class LightWalk implements Extra {
  private last: { x: number; z: number } | null = null; private way = 0; private heat = 0; private idle = 0; private clock = 0; private level = 0; private breaks = 0; private wide = 0; private dirty = false; private since = 0; private ticks = 0;
  private tile = ''; private fresh = false; private readonly trod = new Map<string, number>(); private readonly been = new Map<string, number>(); private readonly shares = new Map<string, number>(); private said = '';
  /** a film or a duel has the picture, or the admin looks at another stage */
  off = false;
  constructor(private readonly s: WorldSession, private readonly told: Told) {}

  /** What stands in the save of the player, from now on. What has not been saved yet is not lost, but whoever puts out their light has all of it dark. */
  recall(walked: Walked, asleep: boolean): void {
    const field = this.s.view.districts; if (!field) return; field.recall(this.dirty && Object.keys(walked).length ? joinWalk(walked, field.walks) : walked, asleep); if (!Object.keys(walked).length) this.dirty = false;
    for (const { id } of DISTRICTS) this.shares.set(id, field.explored(id)); this.said = '';
  }
  update(dt: number, x: number, z: number) {
    const { s, last } = this, { districts: field, revival } = s.view, { y } = s.mover; this.clock += dt; if (!field || !revival) return;
    if ((this.since += dt) > KEEP) this.save();
    const gone = last ? Math.hypot(x - last.x, z - last.z) : Infinity, d = this.off ? null : districtAt(x, z), low = y - (s.ground.height(x, z) ?? y) < HIGH;
    if (!d || !low) { this.last = { x, z }; this.cool(dt); this.say(d); return; }
    if (gone > JUMP) { this.last = { x, z }; this.way = 0; this.step(d, x, y, z, 0); }
    else if ((this.way += gone) >= STEP) { const n = Math.ceil(this.way / STEP); for (let i = 1; i <= n; i++) this.step(d, last!.x + (x - last!.x) * i / n, y, last!.z + (z - last!.z) * i / n, this.way / n); this.way = 0; this.last = { x, z }; }
    else this.last = { x, z };
    this.cool(dt); this.wide += ((s.dials ? 3 : 0.6) - this.wide) * Math.min(1, dt * 4); revival.trail.set(this.level, this.wide); this.say(d);
  }
  private step(d: District, x: number, y: number, z: number, metres: number) {
    const { s, trod, clock } = this, field = s.view.districts!, key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    // whoever runs in circles has no new ground
    if (key !== this.tile) { this.fresh = clock - (trod.get(key) ?? -Infinity) > FRESH; trod.set(key, clock); this.tile = key; }
    if (this.fresh && metres) { this.heat = Math.min(GROWS[4] + BREAKS, this.heat + metres); this.idle = 0; }
    const { level } = this, { vx, vz } = s.mover, v = metres && Math.hypot(vx, vz); this.light(d, x, y, z, 20 + 6 * level, 13 + 4 * level, v ? vx / v : 0, v ? vz / v : 0);
    // the light reaches less far ahead than beside somebody: until it is there, a show has nothing to greet with
    for (const p of d.shows) if (field.walked(p.x, p.z) && Math.hypot(p.x - x, p.z - z) < p.r + 8) { if (clock - (this.been.get(p.id) ?? -Infinity) > 90) this.arrive(p, false); else this.been.set(p.id, clock); }
    this.grow(d, x, z);
  }
  /** From there it gets light to all sides, and that counts as walked. */
  private light(d: District, x: number, y: number, z: number, reach: number, pace: number, hx = 0, hz = 0) {
    const { s, clock } = this, field = s.view.districts!, dark = d.shows.filter((p) => !field.walked(p.x, p.z)), n = field.walk(x, z, reach, pace, hx, hz); s.view.revival!.trail.touch(x, y, z, reach, pace, hx, hz);
    if (n) { this.dirty = true; if (clock - this.ticks > 0.22) { this.ticks = clock; audio.play('tick', { gain: 0.35, rate: 0.8 + 0.14 * this.level }); } const had = this.shares.get(d.id) ?? 0, share = field.explored(d.id); this.shares.set(d.id, share); if (had < 1 && share >= 1) { field.fill(d.id); this.save(); this.told.whole(d); } }
    for (const p of dark) if (field.walked(p.x, p.z)) this.arrive(p, true);
  }
  /** Somebody has won the light of a place back, and it all comes at once. */
  burst(x: number, z: number, reach: number): void {
    const { s } = this, { revival } = s.view, d = districtAt(x, z); if (this.off || !d || !s.view.districts || !revival) return;
    this.light(d, x, s.ground.height(x, z) ?? s.mover.y, z, reach, 26); /* not over whoever stands there, or they would see nothing of it */ const at = this.free(x, z); if (at) revival.wake(at, 'strom', uStill.value ? 1 : 2);
  }
  /** The wave has got larger, or breaks once more at its largest. */
  private grow(d: District, x: number, z: number) {
    const { s } = this, level = GROWS.filter((m) => this.heat > m).length, up = level > this.level, again = level === 5 && this.heat >= GROWS[4] + BREAKS; if (!up && !again) return;
    this.level = level; if (again) { this.heat = GROWS[4] + 1; this.breaks++; } if (level < 2 || within(d, x, z) < 0.95) return;
    const { revival } = s.view, still = !!uStill.value, cat = again ? BURST[2 + (this.breaks % 4)] : BURST[level]; const at = this.free(x, z); if (at) revival?.wake(at, cat, still ? 1 : level);
    audio.play('whoosh', { gain: 0.5 + 0.1 * level, rate: 0.7 + 0.12 * level }); audio.play('buff', { gain: 0.5, rate: 0.85 + 0.12 * level });
    if (level >= 4) { audio.play('hitEnergy', { gain: 0.6 }); if (!still) s.camera.shake = Math.max(s.camera.shake, 0.15 * level); }
    if (level === 5) { audio.play('uiLegend', { gain: 0.7 }); revival?.shine(d.id, 12, false); s.view.celebrate?.(x, z); }
  }
  /** A little ahead of them, so that they run into it and not blindly through it; beside them where a wall is in the way. */
  private free(x: number, z: number): { x: number; z: number } | undefined {
    const { mover: { heading: h, y }, ground } = this.s; return [[h, 13], [h + 1.2, 11], [h - 1.2, 11]].map(([a, r]) => ({ x: x + Math.sin(a) * r, z: z + Math.cos(a) * r })).find((p) => Math.abs((ground.height(p.x, p.z) ?? Infinity) - y) < 2);
  }
  private arrive(p: Show, first: boolean) {
    const { s } = this, { revival } = s.view; this.been.set(p.id, this.clock); revival?.show(p.id); revival?.wake(p, SHOW[p.hue], uStill.value ? 1 : first ? 4 : 2); audio.play('gong', { gain: 0.5, rate: 1.3 }); audio.play('heal', { gain: 0.6 });
    if (first) { audio.play('cheer', { gain: 0.6 }); s.view.celebrate?.(p.x, p.z); } this.told.show(p, first);
  }
  private cool(dt: number) { if ((this.idle += dt) < WAITS) return; this.heat = Math.max(0, this.heat - FADES * dt); this.level = Math.min(this.level, GROWS.filter((m) => this.heat > m).length); this.s.view.revival?.trail.set(this.level, this.wide); }
  private say(d: District | null) { const share = d ? this.shares.get(d.id) ?? 0 : 0, now = `${this.level} ${Math.floor(share * 100)}`; if (now !== this.said) { this.said = now; this.told.wave({ level: this.level, share }); } }
  save(): void { this.since = 0; const field = this.s.view.districts; if (this.dirty && field) { this.dirty = false; this.told.keep(field.walks); } }
  dispose() { this.save(); this.s.view.revival?.trail.set(0, 0.6); }
}
