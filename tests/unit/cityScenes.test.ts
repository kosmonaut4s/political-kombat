import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, Scene, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { CameraDirector, type Framing } from '@/game/cinematic/CameraDirector';
import { Cutscene, type Role } from '@/game/cinematic/Cutscene';
import { schedule, subtitles } from '@/game/cinematic/Dialogue';
import { CALM } from '@/game/cinematic/environment';
import { IdleController } from '@/game/cinematic/idle';
import { canPlay } from '@/game/cinematic/manners';
import { Performer } from '@/game/cinematic/Performer';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { PROFILES } from '@/game/rendering/quality';
import { sanitizeScenes, useScenes } from '@/store/scenes';
import { Rng } from '@/utils/random';
import type { CityScene } from '@/world/cinema/CityFilm';
import { ARENAS } from '@/world/city/arenas';
import { afterFight, arenaFilm, triumph, ARRIVAL, ARRIVAL_SPOT, FINALE, FINALE_SPOT, meeting, SIGHTS } from '@/world/cinema/scenes';
import { BURST_SPOT, BURSTS, LIGHT, LIGHT_SPOT, MEET, MEET_SPOT } from '@/world/cinema/tale';
import { newsFilm } from '@/world/cinema/news';
import { DEAL } from '@/world/cinema/deal';
import { appointment } from '@/world/cinema/office';
import { HOLE } from '@/world/cinema/hole';
import { VOTE } from '@/world/cinema/vote';
import { readCity } from '@/world/city/City';
import { BOARDS, placesIn } from '@/world/city/places';
import { Ground } from '@/world/core/Ground';
import { RIVALS } from '@/world/fight/rivalList';
import { COURT } from '@/world/guide/deal';
import { LAWN, OFFICES } from '@/world/guide/office';
import { PLACES } from '@/world/guide/fests';
import { spotOf } from '@/world/guide/vote';
import { arenaSpot } from '@/world/fight/arenaSpot';
import { nearMemorial, type Spot } from '@/world/fight/spot';
import { Double, Puppet, readMotion } from './stage';

/** Takes every call and does nothing: particles, pictures and lights. */
const silent = new Proxy(() => silent, { get: (_, k): unknown => (k === Symbol.toPrimitive ? () => 0 : silent), apply: (): unknown => silent, set: () => true }) as never;
/** A stage without a graphics card, as in story.test.ts. */
class Boards {
  static shape = 16 / 9;
  readonly scene = new Scene(); readonly arena = { root: new Group(), floor: 0 }; readonly fx = silent; readonly env = { weather: { ...CALM }, light: 1, snap() { /* no light to change */ } };
  readonly director: CameraDirector; readonly idle: IdleController; readonly cast: Performer[] = []; readonly blocks = []; readonly booked = new Set<Performer>();
  fade = 0; blur = 1; time = 0; excitement = 0;
  constructor(first: Framing, seed: number) { this.director = new CameraDirector(first); this.idle = new IdleController(new Rng(seed)); this.director.update(Boards.shape, 0); }
  static open(_: unknown, o: { first: Framing; seed: number }) { return Promise.resolve(new Boards(o.first, o.seed)); }
  hire(id: string, side: 0 | 1) { const p = new Puppet(id), def = buildFighterDef(getCharacter(id)); p.enter({ def: [def, def], rules: { roundsToWin: 1, time: 0, finishers: false } }, side); return Promise.resolve(new Performer(new Double(p, def).view, side)); }
  enter(p: Performer) { this.cast.push(p); return p; }
  flash() { /* nobody is dazzled */ }
  update(dt: number, lens = dt) {
    this.time += dt; this.idle.audience.copy(this.director.cam.position); this.idle.update(this.cast, this.time, this.booked);
    for (const p of this.cast) p.update(dt, this.time, this.cast, this.blocks);
    this.director.update(Boards.shape, lens);
  }
  dispose() { /* nothing to free */ }
}
vi.mock('@/game/cinematic/Theatre', () => ({ Theatre: class { static open = (gr: unknown, o: never) => Boards.open(gr, o); } }));
vi.mock('@/game/cinematic/things', async (original) => ({
  Workshop: class { static open = () => Promise.resolve({ dispose() { /* nothing made */ } }); },
  THINGS: Object.fromEntries(Object.keys((await original<{ THINGS: object }>()).THINGS).map((k) => [k, () => ({ object: new Group(), set() { /* nothing moves about it */ } })])),
}));
vi.mock('@/game/animation/motion', async (original) => ({ ...(await original<object>()), loadMotion: () => Promise.resolve(true) }));
beforeAll(readMotion);

/** on Platz der Republik; the other squares are in vote.test.ts and hole.test.ts */
const VOTE_SPOT: Spot = { ...spotOf(PLACES[0]), y: 0.716, tilt: 0 };
/** the court before the Chancellery */
const DEAL_SPOT: Spot = { ...COURT, y: 0.854, tilt: 0 };
/** the lawn before Bellevue Palace */
const LAWN_SPOT: Spot = { ...LAWN, y: -0.272, tilt: 0 };
/** before a wall at Alexanderplatz; all the others are in news.test.ts */
const NEWS_SPOT: Spot = { x: 2369.99, y: 2.625, z: -180.34, yaw: 2.171, tilt: 0 };
const IDS = RIVALS.map((r) => r.id), STEP = 1 / 20, HERO = 'pistorius';
type Kind = 'meeting' | 'after' | 'sight' | 'arena' | 'triumph' | 'arrival' | 'finale' | 'tale';
/** Seconds a scene of each kind may take. */
const LONG: Readonly<Record<Kind, readonly [number, number]>> = { meeting: [6, 9], after: [4, 6], sight: [8, 12], arena: [8, 13], triumph: [5, 8.5], arrival: [8, 16], finale: [15, 25], tale: [11, 29] };
const ALL: [name: string, kind: Kind, scene: CityScene, rival: string, spot?: Spot | string][] = [
  ...IDS.map((id): (typeof ALL)[number] => [`meeting ${id}`, 'meeting', meeting(id), id]),
  ...IDS.flatMap((id): (typeof ALL)[number][] => [[`won against ${id}`, 'after', afterFight(id, true), id], [`lost against ${id}`, 'after', afterFight(id, false), id]]),
  ...Object.entries(SIGHTS).map(([id, s]): (typeof ALL)[number] => [`sight ${id}`, 'sight', s.scene, HERO, s.spot]),
  ...ARENAS.map(({ id }): (typeof ALL)[number] => [`arena ${id}`, 'arena', arenaFilm(id), HERO, id]),
  ...ARENAS.flatMap(({ id }) => (['champion', 'owner'] as const).map((k): (typeof ALL)[number] => [`${k} ${id}`, 'triumph', triumph(id, k), HERO, id])),
  ['arrival', 'arrival', ARRIVAL, HERO, ARRIVAL_SPOT], ['finale', 'finale', FINALE, HERO, FINALE_SPOT],
  ['tale meet', 'tale', MEET, HERO, MEET_SPOT], ['tale burst', 'tale', BURSTS, HERO, BURST_SPOT], ['tale light', 'tale', LIGHT, HERO, LIGHT_SPOT],
  ['vote', 'tale', VOTE, HERO, VOTE_SPOT], ['hole', 'tale', HOLE, HERO, VOTE_SPOT], ['deal', 'tale', DEAL, HERO, DEAL_SPOT], ...OFFICES.slice(1).map((_, i): (typeof ALL)[number] => [`office ${i + 1}`, 'tale', appointment(i + 1), HERO, LAWN_SPOT]), ['news', 'tale', newsFilm({ up: 15.52, ahead: 27, high: 17.69 }), HERO, NEWS_SPOT],
];
const open = ({ plan, text }: CityScene, rival: string) => Cutscene.open({ quality: PROFILES.LOW, prepare: () => Promise.resolve() } as unknown as GameRenderer, { plan, text, arena: 'brandenburg', hero: { id: HERO }, rival: { id: rival } });
/** Plays a scene to its end and calls for every picture. */
const watch = (s: Cutscene, seen: (t: number) => void = () => {}) => { let t = 0; while (!s.done && t < 60) { s.update(STEP); t += STEP; seen(t); } return t; };
const eye = new Vector3();
/** Where a head is in the picture, -1..1, and metres from the camera. */
const head = (s: Cutscene, r: Role) => { const p = s.who(r), { cam } = s.theatre.director; if (!p?.visible) return null; const far = p.head(eye).distanceTo(cam.position); eye.project(cam); return eye.z < 1 ? { x: eye.x, y: eye.y, far } : null; };

describe('what there is', () => {
  it('has a meeting and both ends of a fight for everybody, and a sight for every board but those of memorials', () => {
    expect([...IDS].sort()).toEqual([...CHARACTER_IDS].sort());
    for (const id of IDS) for (const s of [meeting(id), afterFight(id, true), afterFight(id, false)]) expect(s?.text.join(''), id).toBeTruthy();
    expect(Object.keys(SIGHTS).sort()).toEqual(BOARDS.filter((b) => !b.calm).map((b) => b.id).sort());
    const texts = ALL.flatMap(([, , s]) => s.text); expect(new Set(texts).size).toBe(texts.length);
    for (const r of RIVALS) expect(meeting(r.id).text.join(' '), r.id).not.toContain(r.why);
  });
  it.each(ALL)('%s: a paragraph for every beat, and everything it asks for exists', (_, __, { plan, text }) => {
    const { beats, things = {}, cast = {} } = plan;
    expect(text).toHaveLength(beats.length);
    for (const l of text) { expect(subtitles(l).join(' ')).toBe(l); for (const s of schedule(l, 0)) expect(s.text.length).toBeLessThanOrEqual(96); }
    for (const m of beats.flatMap((b) => b.cues)) {
      if ('who' in m) expect(cast[m.who], `${m.do} ${m.who}`).toBeDefined();
      if (m.do === 'thing') expect(things[m.id], m.id).toBeDefined();
      const pose = m.do === 'act' || m.do === 'rest' ? m.id : m.do === 'stand' ? m.rest : m.do === 'walk' ? m.arms : undefined;
      if (pose && !['present', 'taunt', 'beaten', 'own'].includes(pose)) expect(canPlay(pose), pose).toBe(true);
    }
    // no more than three flashes in any second
    const flashes = beats.map((b) => b.cues.filter((m) => m.do === 'flash').map((m) => m.at)); for (const f of flashes) for (const t of f) expect(f.filter((u) => u >= t && u < t + 1).length).toBeLessThanOrEqual(3);
  });
});

describe('how it is played', () => {
  it.each(ALL)('%s: short enough, nobody is cut off, and it ends the same way when it is skipped', async (_, kind, scene, rival) => {
    const s = await open(scene, rival), both = kind === 'meeting' || kind === 'after', duel = both || kind === 'arena';
    const cut: string[] = [], was = [0, 0]; let near = 9, close = 9, wild = 0;
    const t = watch(s, (t) => {
      const { position: c } = s.theatre.director.cam, a = s.who('hero'), b = s.who('rival'), heads = (['hero', 'rival'] as const).map((r) => head(s, r));
      expect(c.y, `${t.toFixed(1)} s: camera in the ground`).toBeGreaterThan(0.1);
      // the ground a fight has been given is free as far as this
      if (both && (Math.abs(c.x) > 5 || c.z < 0.5 || c.z > 7.4)) wild++;
      for (const h of heads) if (h) close = Math.min(close, h.far);
      // a head is between the bars, or the picture is one of shoes, or the camera is just on its way up to it
      if (both) heads.forEach((h, i) => { if (h && Math.abs(h.x) < 0.8 && h.y > 0.86 && h.y < 1.3 && h.y > was[i] - 0.01) cut.push(`${t.toFixed(1)} s: ${h.y.toFixed(2)}`); was[i] = h?.y ?? 0; });
      if (a?.visible && b?.visible) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
    });
    expect(t).toBeGreaterThan(LONG[kind][0]); expect(t).toBeLessThanOrEqual(LONG[kind][1]);
    expect(cut).toEqual([]); expect(wild * STEP).toBe(0); expect(near).toBeGreaterThan(0.6); expect(close).toBeGreaterThan(0.6);
    const quick = await open(scene, rival); for (let i = 0; i < 15; i++) quick.update(STEP); quick.skip(); quick.update(STEP);
    for (const x of [s, quick]) {
      const { cast, dark } = x.state(); expect(dark).toBe(0);
      if (duel) for (const [r, side] of [['hero', -1], ['rival', 1]] as const) {
        expect(cast[r].x).toBeCloseTo(1.5 * side, 1); expect(cast[r].z).toBeCloseTo(0, 1); expect(Math.abs(cast[r].heading + (side * Math.PI) / 2), `${r} looks elsewhere`).toBeLessThan(0.12);
        // on the last picture both are to be seen
        expect(Math.abs(head(x, r)!.x), `${r} at the end`).toBeLessThan(0.9);
      }
    }
    expect(quick.state().shot).toEqual(s.state().shot); expect(quick.state().things).toEqual(s.state().things);
    if (kind === 'triumph') { for (const x of [s, quick]) expect(Math.abs(head(x, 'hero')!.x), 'the hero is in the middle').toBeLessThan(0.4); }
    if (!duel) return;
    // and on an upright phone; by then the one who has lost sits
    Boards.shape = 9 / 19.5;
    try {
      for (let i = 0; i < 40; i++) quick.update(STEP);
      for (const r of ['hero', 'rival'] as const) { const h = head(quick, r)!; expect(Math.abs(h.x), `${r}, upright`).toBeLessThan(0.97); expect(h.y, `${r}, upright`).toBeLessThan(0.86); }
    } finally { Boards.shape = 16 / 9; }
  });
});

describe('the long rides over the city', () => {
  const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, g = new Ground();
  beforeAll(() => { for (const f of Object.values(chunks)) g.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
  it.each(ALL.filter((e) => e[4]))('%s: stands on the ground, and flies through no wall and not near the memorial', async (_, __, scene, rival, at) => {
    const { x, y, z, yaw } = typeof at === 'string' ? arenaSpot(g, ARENAS.find((a) => a.id === at)!)! : at!, free = (u: number, h: number, v: number) => { const X = x + Math.cos(yaw) * u + Math.sin(yaw) * v, Z = z - Math.sin(yaw) * u + Math.cos(yaw) * v; expect(nearMemorial(X, Z), `memorial: ${X} ${Z}`).toBe(false); return g.clear(X, y + h, Z, 0.2); };
    // the last film of the story is played on a roof
    if (typeof at !== 'string' && at !== LIGHT_SPOT) expect(Math.abs(g.height(x, z)! - y)).toBeLessThan(0.03);
    for (const shape of [16 / 9, 9 / 19.5]) {
      Boards.shape = shape;
      try { const s = await open(scene, rival); watch(s, (t) => { const { x: u, y: h, z: v } = s.theatre.director.cam.position; expect(free(u, h, v), `${t.toFixed(1)} s: ${u.toFixed(0)} ${h.toFixed(0)} ${v.toFixed(0)}`).toBe(true); }); } finally { Boards.shape = 16 / 9; }
    }
  });
});

describe('how the camera moves', () => {
  /** A picture the camera jumps to is a cut. Between two of them neither its place nor its direction may move in jerks. */
  it.each(ALL.filter(([, kind]) => ['arena', 'triumph', 'sight', 'tale'].includes(kind)))('%s: smoothly, but for the cuts', async (_, kind, scene, rival) => {
    const D = 1 / 60;
    for (const shape of [16 / 9, 9 / 19.5]) {
      Boards.shape = shape;
      try {
        const s = await open(scene, rival), { director } = s.theatre, cuts = scene.plan.beats[0].cues.filter((m) => m.do === 'camera' && m.cut !== false).map((m) => m.at), wrong: string[] = [];
        // a shake is meant to be one
        director.shake = () => {};
        let since = 0; const at = new Vector3(), was = new Vector3(), v = new Vector3(), old = new Vector3(), look = new Vector3(), before = new Vector3(), w = new Vector3(), turned = new Vector3();
        for (let t = D; !s.done && t < 30; t += D) {
          s.update(D); at.copy(director.cam.position); director.cam.getWorldDirection(look);
          if (cuts.some((c) => Math.abs(c - t) < D * 1.5)) since = 0;
          // metres and degrees a second, and how much of that comes at once; from further away the same way is less in the picture
          if (since > 0) { v.subVectors(at, was).divideScalar(D); w.subVectors(look, before).multiplyScalar(57.3 / D); }
          if (since > 1) { const far = Math.max(2, director.focus), jerk = v.distanceTo(old) / far, spin = w.distanceTo(turned); if (jerk > 0.35 || spin > 9) wrong.push(`${t.toFixed(2)} s: ${jerk.toFixed(2)} ${spin.toFixed(1)}`); if (kind !== 'arena' && w.length() > 70) wrong.push(`${t.toFixed(2)} s: too fast`); }
          was.copy(at); before.copy(look); old.copy(v); turned.copy(w); since++;
        }
        expect(wrong).toEqual([]);
      } finally { Boards.shape = 16 / 9; }
    }
  });
});

describe('what has been seen', () => {
  it('is kept, and only what makes sense', () => {
    expect(sanitizeScenes(null)).toEqual({ arrived: false, met: [], beaten: [], finale: false, films: [] });
    expect(sanitizeScenes({ arrived: 1, met: ['merz', 'merz', 'nobody', 7], beaten: 'scholz', finale: true, films: ['owner-plenum', 'arena-moon', 3, 'arena-plenum'] })).toEqual({ arrived: false, met: ['merz'], beaten: [], finale: true, films: ['arena-plenum', 'owner-plenum'] });
    const { mark, reset } = useScenes.getState();
    mark({ arrived: true, met: ['trump'] }); mark({ met: [...useScenes.getState().met, 'scholz'], beaten: ['trump', 'nobody'] });
    expect(sanitizeScenes(useScenes.getState())).toEqual({ arrived: true, met: ['scholz', 'trump'], beaten: ['trump'], finale: false, films: [] });
    reset(); expect(sanitizeScenes(useScenes.getState())).toEqual(sanitizeScenes(null));
  });
});
