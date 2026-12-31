import { audio, type Desk } from '@/game/audio/AudioManager';
import type { CityId } from '@/game/audio/city';
import type { Cut } from '@/game/audio/Stock';
import type { Aboard } from '../under/Rider';
import { FALL, FLIGHTS, hallOf, inRoom, PLATFORM, type Room, RUN, STAIR, STANDS } from '../under/area';
import { HUMS, inClub } from '../under/club';
import { BANDS } from '../under/net';
import { played, TUNES } from './bandMusic';
import { LoopMusic } from './roofMusic';
import { CHIME, SHUT, SLIDE, toCar, type Train, trainsNear } from '../under/trains';

/** Metres up to which a train is heard at all, and its doors; seconds from one look around to the next. */
const FAR = 170, DOORS = 45, LOOK = 0.1, /** and up to which one hears who plays */ HEARD = 62;
type Loop = 'hall' | 'metro' | 'steps' | 'whine' | 'crowd';
interface Voice { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }
/** What is heard of a train while it stands, one after the other. */
const MOMENTS: readonly [CityId, (t: Train) => boolean, number][] = [['doors', (t) => t.open > 0, 0.5], ['warn', (t) => t.left < SHUT + SLIDE + CHIME, 0.42], ['doors', (t) => t.left < SHUT + SLIDE, 0.6]];

/** What is heard below the city: the halls, the trains that come and go, their doors and their brakes. It is worked out from where the trains are, so nothing has to be told. */
export class UnderSound {
  private readonly cuts = new Map<CityId, Cut[]>(); private readonly loops = new Map<Loop, Voice>(); private out: GainNode | null = null; private wait = 0;
  /** for each train that has been near, what of its stop has been heard already, and how fast it was */
  private readonly known = new Map<string, { done: number; v: number; squeals: boolean }>();
  /** who plays in the stations: where they stand, their loop, and the work on it, which goes on a beat at a time while somebody is near */
  private readonly bands = BANDS.map(({ id, line, tune }) => { const hall: Room = hallOf(line, id), [x, z] = inRoom(hall, STANDS.band.at[0], 0), work = played(TUNES[tune]); let wave: Float32Array<ArrayBuffer> | null = null; return { x, y: hall.floor + PLATFORM.high, z, music: new LoopMusic(() => wave), work: () => { if (wave) return; const { done, value } = work.next(); if (done) wave = value; } }; });
  /** what is danced to in the hidden club; behind its machine only the lowest of it comes through */
  private readonly club = new LoopMusic();
  constructor(private readonly desk: () => Desk | null = () => audio.desk) {}

  private cut(desk: Desk, id: CityId): Cut | null {
    let list = this.cuts.get(id); if (!list) { const all: Cut[] = []; this.cuts.set(id, list = all); void desk.city(id).then((l) => all.push(...l)); } return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  }
  private open(): Desk | null { const desk = this.desk(); if (desk && !this.out) { this.out = desk.ctx.createGain(); this.out.connect(desk.out); for (const id of ['doors', 'warn', 'squeal', 'horn'] as const) this.cut(desk, id); } return desk; }
  private loop(desk: Desk, id: Loop, level: number, side: number, rate: number) {
    const { ctx } = desk, t = ctx.currentTime; let v = this.loops.get(id);
    if (!v) {
      const cut = level > 0.01 && this.cut(desk, id); if (!cut) return; const src = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(); src.buffer = cut.buffer; src.loop = true; src.loopStart = cut.from; src.loopEnd = cut.from + cut.seconds; gain.gain.value = 0;
      src.connect(gain).connect(pan).connect(this.out!); src.start(t, cut.from); this.loops.set(id, v = { src, gain, pan });
    }
    v.gain.gain.setTargetAtTime(level, t, 0.15); v.pan.pan.setTargetAtTime(side, t, 0.12); v.src.playbackRate.setTargetAtTime(rate, t, 0.12);
  }
  shot(id: CityId, level: number, side = 0, rate = 1) {
    const desk = this.open(), cut = desk && level > 0.02 && this.cut(desk, id); if (!desk || !cut) return; const { ctx } = desk, src = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(); src.buffer = cut.buffer; src.playbackRate.value = rate; gain.gain.value = level; pan.pan.value = side;
    src.connect(gain).connect(pan).connect(this.out!); src.onended = () => pan.disconnect(); src.start(ctx.currentTime, cut.from, cut.seconds);
  }

  /** `busy`: how many people there are around, from 0 to 1. */
  update(dt: number, day: number, { x, y, z }: { x: number; y: number; z: number }, yaw: number, aboard: Aboard | null, busy = 0) {
    if ((this.wait -= dt) > 0) return; this.wait = LOOK; const desk = this.open(); if (!desk) return;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), side = (dx: number, dz: number) => (0.85 * (dz * sin - dx * cos)) / Math.max(5, Math.hypot(dx, dz)); let loud = 0, best: Train | null = null, pan = 0;
    const seen = new Set<string>();
    for (const t of trainsNear(day, x, y, z, FAR)) {
      const mine = !!aboard && aboard.line === t.line && aboard.k === t.k, key = `${t.line} ${t.k}`; let far = Infinity, dx = 0, dz = 0; for (const c of t.cars) { const [l, a] = toCar(c, x, z), d = Math.hypot(Math.max(0, Math.abs(l) - 1.4), Math.max(0, Math.abs(a) - 8.1)); if (d < far) { far = d; dx = c.x - x; dz = c.z - z; } }
      const s = mine ? 0 : side(dx, dz), near = 1 / (1 + (far / 16) ** 1.6), level = mine ? 0.75 : near, power = level * Math.min(1, t.v / 12) * (mine ? 1 : 1.15); if (power > loud) { loud = power; best = t; pan = s; }
      seen.add(key); let k = this.known.get(key); if (!k) this.known.set(key, k = { done: t.at ? MOMENTS.reduce((n, [, due], i) => (due(t) ? i + 1 : n), 0) : 0, v: t.v, squeals: false });
      if (!t.at) { if (k.v > t.v + 0.05 && t.v < 6.5 && t.v > 1 && !k.squeals && t.next) { k.squeals = true; this.shot('squeal', 0.4 * (mine ? 0.45 : near), s); } if (t.v > k.v) k.squeals = false; k.done = 0; } else if (k.done < MOMENTS.length && (far < DOORS || mine)) { const [id, due, gain] = MOMENTS[k.done]; if (due(t)) { k.done++; this.shot(id, gain * (mine ? 1 : near), s); } }
      k.v = t.v;
    }
    for (const key of this.known.keys()) if (!seen.has(key)) this.known.delete(key);
    for (const b of this.bands) { const d = Math.hypot(b.x - x, b.z - z), here = Math.abs(b.y - y) < 4 && d < HEARD; if (here) b.work(); const near = here ? (1 - d / HEARD) ** 1.5 / (1 + (d / 16) ** 2) : 0; b.music.update(desk, this.out!, day, near * (aboard ? 0.12 : 0.5), aboard ? 0.35 : 0.45 + 0.55 * near, side(b.x - x, b.z - z)); }
    const dance = inClub(x, y, z), wall = Math.hypot(HUMS.x - x, HUMS.z - z), hum = Math.abs(HUMS.y - y) < 4 && wall < 16 ? 0.4 * (1 - wall / 16) ** 1.5 : 0; this.club.update(desk, this.out!, day, dance ? 0.7 : hum, dance ? 1 : 0.03, dance ? 0 : side(HUMS.x - x, HUMS.z - z));
    // the moving stairs next to the player, from the nearest place of their slope
    let slope = Infinity, off = 0; for (const { hall: r, s } of FLIGHTS) { const dx = x - r.x, dz = z - r.z, u = Math.min(RUN, Math.max(0, s * (dx * r.dx + dz * r.dz) - STAIR.from)), [px, pz] = inRoom(r, s * (STAIR.from + u), 0), d = Math.hypot(px - x, (r.floor + PLATFORM.high + (u / RUN) * FALL - y) * 1.5, pz - z); if (d < slope) { slope = d; off = side(px - x, pz - z); } }
    this.loop(desk, 'steps', slope < 30 && !dance ? (aboard ? 0.15 : 0.75) * (1 - slope / 30) ** 2 : 0, off, 1);
    const v = best?.v ?? 0; this.loop(desk, 'hall', dance ? 0.15 : aboard ? 0.25 : 0.8, 0, 1); this.loop(desk, 'crowd', busy * 0.75, 0, 1); this.loop(desk, 'metro', loud, pan, 0.72 + 0.42 * Math.min(1, v / 24)); this.loop(desk, 'whine', loud * 0.5, pan, 0.45 + 1.15 * Math.min(1, v / 26));
  }
  /** Back in the city: nothing of it is heard up there. */
  stop() { const t = this.out?.context.currentTime ?? 0; for (const v of this.loops.values()) { v.gain.gain.setTargetAtTime(0, t, 0.1); v.src.stop(t + 0.6); v.src.onended = () => v.pan.disconnect(); } this.loops.clear(); this.known.clear(); for (const b of this.bands) b.music.dispose(); this.club.dispose(); }
  dispose() { this.stop(); const { out } = this; this.out = null; if (out) setTimeout(() => out.disconnect(), 700); this.cuts.clear(); }
}
